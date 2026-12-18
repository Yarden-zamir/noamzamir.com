import type { ClientStrings } from "../lib/i18n";
import {
  compact,
  errorStatus,
  KitshnUnavailableError,
  loadKitshn,
  type InquiryData,
} from "./kitshnClient";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function whatsappLink(number: string, text: string): string {
  return `https://wa.me/${number}?text=${encodeURIComponent(text)}`;
}

export function initContactForm(): void {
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
    const wa = fallbackBox.querySelector<HTMLAnchorElement>("[data-fallback-whatsapp]");
    const mail = fallbackBox.querySelector<HTMLAnchorElement>("[data-fallback-email]");
    if (wa) wa.href = whatsappLink(fallback.whatsappNumber, text);
    if (mail)
      mail.href = `mailto:${fallback.email}?subject=${encodeURIComponent(
        `noamzamir.com — ${data.name}`,
      )}&body=${encodeURIComponent(text)}`;
    fallbackBox.hidden = false;
  };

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
    try {
      const kitshn = await loadKitshn();
      await kitshn.collection<InquiryData>("inquiries").add(
        compact<InquiryData>({
          ...data,
          lang: strings.lang,
          page: location.pathname,
          status: "new",
        }),
      );
      form.reset();
      say(strings.sent, "ok");
    } catch (error) {
      if (error instanceof KitshnUnavailableError) {
        say(`${strings.offline} ${strings.fallbackLead}`, "info");
        showFallback(data);
      } else if (errorStatus(error) === 429) {
        say(strings.rateLimited, "error");
        showFallback(data);
      } else {
        say(`${strings.sendFailed} ${strings.fallbackLead}`, "error");
        showFallback(data);
      }
    } finally {
      submit.disabled = false;
      submit.textContent = strings.send;
    }
  });
}
