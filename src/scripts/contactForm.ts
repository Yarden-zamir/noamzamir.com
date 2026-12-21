import { submitCollectionRow } from "kitshn-cms/client";
import { sanitizeUrl } from "kitshn-cms/hydrate";
import type { ClientStrings } from "../lib/i18n";
import { compact } from "./compact";
import { localize404Chrome } from "./localize404";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function whatsappLink(number: string, text: string): string {
  return `https://wa.me/${number}?text=${encodeURIComponent(text)}`;
}

export function initContactForm(): void {
  localize404Chrome();
  const form = document.querySelector<HTMLFormElement>("#contact-form");
  if (!form) return;
  const strings = JSON.parse(form.dataset.strings ?? "{}") as ClientStrings;
  const fallback = JSON.parse(form.dataset.fallback ?? "{}") as { whatsappNumber: string; email: string };
  const status = form.querySelector<HTMLElement>("[data-form-status]")!;
  const fallbackBox = form.querySelector<HTMLElement>("[data-form-fallback]")!;
  const submit = form.querySelector<HTMLButtonElement>("[data-submit]")!;

  const field = (name: string) => form.elements.namedItem(name) as HTMLInputElement | HTMLTextAreaElement | null;
  const value = (name: string) => field(name)?.value.trim() ?? "";

  const say = (text: string, tone: "ok" | "error" | "info") => {
    status.textContent = text;
    status.className = `mt-4 min-h-6 text-center text-[1.02rem] font-semibold ${
      tone === "ok" ? "text-teal" : tone === "error" ? "text-[#ffd2b8]" : "text-white/85"
    }`;
  };

  const showFallback = (data: { name: string; email: string; phone: string; message: string }) => {
    const text = [
      strings.whatsappContactIntro,
      data.message,
      "",
      `${data.name}${data.phone ? ` · ${data.phone}` : ""}${data.email ? ` · ${data.email}` : ""}`,
    ].join("\n");
    // The published contact details, once kitshn-cms has loaded them; the page's own before that.
    const contact = globalThis.__kitshnCms?.store?.site?.contact as { whatsappNumber?: string; email?: string } | undefined;
    const number = String(contact?.whatsappNumber || fallback.whatsappNumber).replace(/\D/g, "");
    const email = contact?.email || fallback.email;
    const wa = fallbackBox.querySelector<HTMLAnchorElement>("[data-fallback-whatsapp]");
    const mail = fallbackBox.querySelector<HTMLAnchorElement>("[data-fallback-email]");
    const waHref = sanitizeUrl(whatsappLink(number, text), { allowMailTel: true });
    const mailHref = sanitizeUrl(
      `mailto:${email}?subject=${encodeURIComponent(`noamzamir.com — ${data.name}`)}&body=${encodeURIComponent(text)}`,
      { allowMailTel: true },
    );
    if (wa && waHref) wa.href = waHref;
    if (mail && mailHref) mail.href = mailHref;
    fallbackBox.hidden = false;
  };

  // Typing into a flagged field clears its flag (and its error border).
  form.addEventListener("input", (event) => {
    const target = event.target as HTMLElement;
    if (target.getAttribute("aria-invalid") === "true") target.setAttribute("aria-invalid", "false");
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    fallbackBox.hidden = true;
    const data = {
      name: value("name"),
      email: value("email"),
      phone: value("phone"),
      message: value("message"),
    };
    // A filled hidden field means a bot; pretend success and store nothing.
    if (value("website")) {
      form.reset();
      say(strings.sent, "ok");
      return;
    }
    const invalid: string[] = [];
    if (!data.name) invalid.push("name");
    if (!EMAIL.test(data.email)) invalid.push("email");
    if (!data.message) invalid.push("message");
    for (const name of ["name", "email", "message"]) {
      field(name)?.setAttribute("aria-invalid", invalid.includes(name) ? "true" : "false");
    }
    if (invalid.length) {
      say(strings.invalidForm, "error");
      field(invalid[0]!)?.focus();
      return;
    }

    submit.disabled = true;
    submit.textContent = strings.sending;
    say("", "info");
    const result = await submitCollectionRow(
      "inquiries",
      compact({ ...data, lang: strings.lang, page: location.pathname, status: "new" }),
    );
    submit.disabled = false;
    submit.textContent = strings.send;
    if (result.ok) {
      form.reset();
      say(strings.sent, "ok");
      return;
    }
    if (result.reason === "unavailable") say(`${strings.offline} ${strings.fallbackLead}`, "info");
    else if (result.reason === "rate_limited") say(strings.rateLimited, "error");
    else say(`${strings.sendFailed} ${strings.fallbackLead}`, "error");
    showFallback(data);
  });
}
