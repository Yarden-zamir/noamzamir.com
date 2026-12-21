import { submitCollectionRow } from "kitshn-cms/client";
import { sanitizeUrl } from "kitshn-cms/hydrate";
import { localePath, type ClientStrings } from "../lib/i18n";
import type { Lang, Product } from "../lib/types";
import { compact } from "./compact";
import { localize404Chrome } from "./localize404";

/** One line of an order's `itemsJson`, as the owner inbox lists it. */
interface OrderItem {
  slug: string;
  name: string;
  qty: number;
  priceIls: number;
}

interface CatalogItem {
  slug: string;
  name: string;
  priceIls: number;
  inStock: boolean;
  image: string;
  href: string;
}

interface CartLine {
  slug: string;
  qty: number;
}

const KEY = "noamzamir.cart.v1";
const MAX_QTY = 20;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const ils = (n: number) => `₪${new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(n)}`;

function read(): CartLine[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "[]") as unknown;
    if (!Array.isArray(raw)) return [];
    return raw
      .filter((l): l is CartLine => typeof l?.slug === "string" && Number.isInteger(l?.qty) && l.qty > 0)
      .map((l) => ({ slug: l.slug, qty: Math.min(l.qty, MAX_QTY) }));
  } catch {
    return [];
  }
}

function write(lines: CartLine[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(lines));
  } catch {
    // Storage can be unavailable (private mode); the cart still works for this page view.
  }
}

/** Name, price and photo per slug. Starts from the page's catalog; published shop edits replace it. */
const catalog = new Map<string, CatalogItem>();
let onCatalogChange: (() => void) | null = null;

/** Follows published product edits: new products become orderable and prices stay current. */
export function updateCartCatalog(products: readonly Product[], lang: Lang): void {
  catalog.clear();
  for (const p of products) {
    if (!p?.slug) continue;
    catalog.set(p.slug, {
      slug: p.slug,
      name: p[lang]?.name || p.en?.name || p.slug,
      priceIls: Number(p.priceIls) || 0,
      inStock: p.inStock !== false,
      image: sanitizeUrl(p.images?.[0]?.src) ?? "",
      href:
        sanitizeUrl(localePath(`/product/${encodeURIComponent(p.slug)}/`, lang), { allowMailTel: true }) ??
        localePath("/shop/", lang),
    });
  }
  onCatalogChange?.();
}

let memory: CartLine[] | null = null;
const lines = () => (memory ??= read());
const save = (next: CartLine[]) => {
  memory = next.filter((l) => l.qty > 0);
  write(memory);
};

export function addToCart(slug: string, qty = 1): boolean {
  const item = catalog.get(slug);
  if (!item || !item.inStock) return false;
  const current = lines();
  const line = current.find((l) => l.slug === slug);
  if (line) line.qty = Math.min(line.qty + qty, MAX_QTY);
  else current.push({ slug, qty });
  save(current);
  return true;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = "", text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function initCart(): void {
  localize404Chrome();
  const dialog = document.querySelector<HTMLDialogElement>("#cart-drawer");
  if (!dialog) return;
  const strings = JSON.parse(dialog.dataset.strings ?? "{}") as ClientStrings;
  if (!catalog.size) {
    for (const p of JSON.parse(dialog.querySelector("[data-catalog]")?.textContent ?? "[]") as CatalogItem[]) {
      catalog.set(p.slug, { ...p, inStock: p.inStock !== false });
    }
  }
  const list = dialog.querySelector<HTMLUListElement>("[data-cart-items]")!;
  const empty = dialog.querySelector<HTMLElement>("[data-cart-empty]")!;
  const checkout = dialog.querySelector<HTMLElement>("[data-cart-checkout]")!;
  const subtotal = dialog.querySelector<HTMLElement>("[data-cart-subtotal]")!;
  const form = dialog.querySelector<HTMLFormElement>("[data-order-form]")!;
  const status = dialog.querySelector<HTMLElement>("[data-order-status]")!;
  const done = dialog.querySelector<HTMLElement>("[data-order-done]")!;
  const submit = dialog.querySelector<HTMLButtonElement>("[data-order-submit]")!;
  const whatsapp = dialog.querySelector<HTMLAnchorElement>("[data-order-whatsapp]")!;

  // The published number once kitshn-cms has loaded it, else the page's own number. When the built manifest matched,
  // kitshn-cms fetched no sections and its store stays empty, so the server-rendered number is authoritative.
  const whatsappNumber = () => {
    const runtime = globalThis.__kitshnCms;
    const builtMatch = runtime?.builtMatch === true || runtime?.result?.builtMatch === true;
    const liveNum = builtMatch ? undefined : runtime?.store?.site?.contact?.whatsappNumber;
    const live = liveNum == null ? "" : String(liveNum).replace(/\D/g, "");
    return live || String(dialog.dataset.whatsapp ?? "").replace(/\D/g, "");
  };

  const items = (): OrderItem[] =>
    lines().flatMap((l) => {
      const p = catalog.get(l.slug);
      return p && p.inStock ? [{ slug: p.slug, name: p.name, qty: l.qty, priceIls: p.priceIls }] : [];
    });
  const total = (list: OrderItem[]) => list.reduce((sum, i) => sum + i.qty * i.priceIls, 0);

  const whatsappHref = (list: OrderItem[]) => {
    const text = [
      strings.whatsappOrderIntro,
      ...list.map((i) => `• ${i.name} × ${i.qty} — ${ils(i.qty * i.priceIls)}`),
      `${strings.total}: ${ils(total(list))}`,
    ].join("\n");
    return `https://wa.me/${whatsappNumber()}?text=${encodeURIComponent(text)}`;
  };

  const updateBadges = () => {
    const count = lines().reduce((n, l) => {
      const p = catalog.get(l.slug);
      return n + (p && p.inStock ? l.qty : 0);
    }, 0);
    for (const badge of document.querySelectorAll<HTMLElement>("[data-cart-count]")) {
      badge.textContent = String(count);
      badge.hidden = count === 0;
    }
  };

  const render = () => {
    const current = items();
    list.replaceChildren(
      ...current.map((item) => {
        const p = catalog.get(item.slug)!;
        const li = el("li", "flex gap-3 py-4");
        const link = el("a", "shrink-0");
        const safeHref = sanitizeUrl(p.href, { allowMailTel: true }) ?? localePath("/shop/", strings.lang);
        const safeImage = sanitizeUrl(p.image);
        link.href = safeHref;
        if (safeImage) {
          const img = el("img", "size-20 rounded-lg bg-surface object-cover");
          img.src = safeImage;
          img.alt = "";
          img.width = 80;
          img.height = 80;
          link.append(img);
        } else {
          const placeholder = el("div", "size-20 rounded-lg bg-surface");
          placeholder.setAttribute("aria-hidden", "true");
          link.append(placeholder);
        }

        const body = el("div", "flex min-w-0 flex-1 flex-col");
        const name = el("a", "font-semibold leading-snug text-orange hover:underline", p.name);
        name.href = safeHref;
        const price = el("bdi", "text-sm text-muted", ils(p.priceIls));

        const row = el("div", "mt-auto flex items-center justify-between gap-2 pt-2");
        const qty = el("div", "inline-flex items-center rounded-full border border-black/15");
        const minus = el("button", "grid size-8 cursor-pointer place-items-center rounded-full text-lg leading-none hover:bg-surface", "−");
        minus.type = "button";
        minus.setAttribute("aria-label", `${strings.decrease}: ${p.name}`);
        minus.addEventListener("click", () => change(item.slug, -1));
        const count = el("span", "w-8 text-center text-sm font-bold tabular-nums", String(item.qty));
        count.setAttribute("aria-label", `${strings.quantity}: ${item.qty}`);
        const plus = el("button", "grid size-8 cursor-pointer place-items-center rounded-full text-lg leading-none hover:bg-surface", "+");
        plus.type = "button";
        plus.setAttribute("aria-label", `${strings.increase}: ${p.name}`);
        plus.disabled = item.qty >= MAX_QTY;
        plus.addEventListener("click", () => change(item.slug, 1));
        qty.append(minus, count, plus);

        const lineTotal = el("bdi", "font-bold text-plum", ils(item.qty * item.priceIls));
        const remove = el("button", "cursor-pointer text-sm text-muted underline-offset-2 hover:text-plum hover:underline", strings.remove);
        remove.type = "button";
        remove.setAttribute("aria-label", `${strings.remove}: ${p.name}`);
        remove.addEventListener("click", () => change(item.slug, -item.qty));
        const right = el("div", "flex flex-col items-end gap-0.5");
        right.append(lineTotal, remove);
        row.append(qty, right);
        body.append(name, price, row);
        li.append(link, body);
        return li;
      }),
    );
    const has = current.length > 0;
    empty.hidden = has || !done.hidden;
    checkout.hidden = !has;
    subtotal.textContent = ils(total(current));
    whatsapp.href = whatsappHref(current);
    updateBadges();
  };

  const change = (slug: string, delta: number) => {
    if (delta > 0 && !catalog.get(slug)?.inStock) return;
    const current = lines();
    const line = current.find((l) => l.slug === slug);
    if (!line) return;
    line.qty = Math.max(0, Math.min(line.qty + delta, MAX_QTY));
    save(current);
    render();
  };

  const open = () => {
    render();
    if (!dialog.open) dialog.showModal();
  };

  document.addEventListener("click", (event) => {
    const target = event.target as Element | null;
    if (target?.closest("[data-cart-open]")) {
      open();
      return;
    }
    const add = target?.closest<HTMLButtonElement>("[data-add-to-cart]");
    if (add) {
      if (add.disabled) return;
      const slug = add.dataset.addToCart ?? "";
      if (!addToCart(slug)) return;
      done.hidden = true;
      const label = add.dataset.label ?? add.textContent ?? "";
      add.textContent = strings.added;
      window.setTimeout(() => {
        if (!add.disabled) add.textContent = label;
      }, 1600);
      open();
    }
  });
  dialog.querySelector("[data-cart-close]")?.addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });
  window.addEventListener("storage", (event) => {
    if (event.key !== KEY) return;
    memory = null;
    render();
  });
  // A page prerendered on hover, or restored from the back/forward cache, may hold an older cart.
  const resync = () => {
    memory = null;
    render();
  };
  document.addEventListener("prerenderingchange", resync);
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) resync();
  });

  // Typing into a flagged field clears its flag, and the message once no field is flagged.
  form.addEventListener("input", (event) => {
    const field = event.target as HTMLElement;
    if (field.getAttribute("aria-invalid") !== "true") return;
    field.setAttribute("aria-invalid", "false");
    if (!form.querySelector('[aria-invalid="true"]') && status.textContent === strings.invalidOrder) status.textContent = "";
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const current = items();
    if (!current.length) return;
    const get = (name: string) => (form.elements.namedItem(name) as HTMLInputElement | null)?.value.trim() ?? "";
    const data = { name: get("name"), email: get("email"), phone: get("phone"), shippingNotes: get("shippingNotes") };
    const invalid = [!data.name && "name", !EMAIL.test(data.email) && "email"].filter(Boolean) as string[];
    for (const name of ["name", "email"]) {
      (form.elements.namedItem(name) as HTMLElement | null)?.setAttribute("aria-invalid", String(invalid.includes(name)));
    }
    if (invalid.length) {
      status.className = "text-center text-sm font-semibold text-orange";
      status.textContent = strings.invalidOrder;
      (form.elements.namedItem(invalid[0]!) as HTMLElement | null)?.focus();
      return;
    }
    submit.disabled = true;
    submit.textContent = strings.sending;
    status.textContent = "";
    const result = await submitCollectionRow(
      "orders",
      compact({
        ...data,
        itemsJson: JSON.stringify(current),
        totalIls: total(current),
        lang: strings.lang,
        status: "new",
      }),
    );
    submit.disabled = false;
    submit.textContent = strings.placeOrder;
    if (result.ok) {
      save([]);
      form.reset();
      done.textContent = strings.orderSent;
      done.hidden = false;
      render();
      return;
    }
    status.className = "text-center text-sm font-semibold text-orange";
    if (result.reason === "unavailable") status.textContent = `${strings.offline} ${strings.orderFallback}`;
    else if (result.reason === "rate_limited") status.textContent = strings.rateLimited;
    else status.textContent = `${strings.sendFailed} ${strings.orderFallback}`;
  });

  onCatalogChange = () => {
    if (dialog.open) render();
    else updateBadges();
  };
  updateBadges();
}
