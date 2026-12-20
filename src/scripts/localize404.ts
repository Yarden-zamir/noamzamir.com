// Localizes the shared 404.html chrome (language-switcher flags on both HE & EN, plus full English chrome on `/en/*`)
// before cart, contact form, and CMS hydration scripts read DOM attributes or strings.
import { sanitizeUrl } from "kitshn-cms/hydrate";
import { counterpartPath, isNavItemActive, pathLang, type ClientStrings } from "../lib/i18n";
import type { Lang, NavItem } from "../lib/types";

export interface EnChromeData {
  brandName: string;
  footerNote: string;
  contactTitle: string;
  locationEn: string;
  checkoutLead: string;
  nav: NavItem[];
  videos: { titleEn: string }[];
  catalog: { slug: string; name: string; priceIls: number; inStock: boolean; image: string; href: string }[];
  clientStrings: ClientStrings;
  ui: {
    skip: string;
    menu: string;
    closeMenu: string;
    language: string;
    openCart: string;
    chatOnWhatsapp: string;
    whatsapp: string;
    videos: string;
    play: string;
    name: string;
    email: string;
    phone: string;
    message: string;
    send: string;
    required: string;
    viaWhatsapp: string;
    viaEmail: string;
    hostedOn: string;
    yourCart: string;
    closeCart: string;
    emptyCart: string;
    browseShop: string;
    subtotal: string;
    checkout: string;
    shippingNotes: string;
    placeOrder: string;
    orderWhatsapp: string;
  };
}

let localized = false;

function setInputField(
  form: ParentNode | null,
  name: string,
  placeholder: string,
  labelText: string,
): void {
  if (!form) return;
  const input = form.querySelector<HTMLInputElement | HTMLTextAreaElement>(`[name="${name}"]`);
  if (!input) return;
  input.placeholder = placeholder;
  const sr = input.closest("label")?.querySelector(".sr-only");
  if (sr) sr.textContent = labelText;
}

function swapNavFont(el: Element): void {
  el.classList.remove("font-body", "text-[1.05rem]");
  el.classList.add("font-heading", "text-[0.84rem]", "tracking-wide");
}

function localizeNavList(ul: HTMLElement | null, items: NavItem[], desktop: boolean): void {
  if (!ul) return;
  ul.setAttribute("data-cms-list", "site:nav.en");
  const tpl = ul.nextElementSibling instanceof HTMLTemplateElement && ul.nextElementSibling.hasAttribute("data-tpl")
    ? ul.nextElementSibling
    : null;
  if (tpl) {
    for (const node of tpl.content.querySelectorAll("*")) {
      for (const attr of node.getAttributeNames()) {
        if (!attr.startsWith("data-cms-")) continue;
        const val = node.getAttribute(attr) ?? "";
        if (val.includes("site:nav.he")) node.setAttribute(attr, val.replaceAll("site:nav.he", "site:nav.en"));
      }
      if (node.tagName === "A") swapNavFont(node);
    }
  }
  const sourceItem = tpl?.content.firstElementChild ?? ul.firstElementChild;
  if (!sourceItem) return;
  const nodes = items.map((item, i) => {
    const li = sourceItem.cloneNode(true) as HTMLElement;
    const a = li.querySelector<HTMLAnchorElement>("a");
    if (a) {
      swapNavFont(a);
      const safeHref = sanitizeUrl(item.href, { allowMailTel: true }) ?? "/";
      a.setAttribute("href", safeHref);
      a.setAttribute("data-cms-href", `site:nav.en[${i}].href`);
      const active = isNavItemActive(safeHref, location.pathname);
      if (active) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
      if (desktop) {
        a.classList.toggle("text-orange", active);
        a.classList.toggle("after:scale-x-100", active);
      } else {
        a.classList.toggle("bg-surface", active);
        a.classList.toggle("text-orange", active);
      }
      const labelTarget = a.querySelector<HTMLElement>("[data-cms-text]") ?? a;
      labelTarget.setAttribute("data-cms-text", `site:nav.en[${i}].label`);
      labelTarget.textContent = item.label;
    }
    return li;
  });
  ul.replaceChildren(...nodes);
}

/** Idempotent: rewrites 404 flag hrefs on both HE and EN, and localizes all page chrome on `/en/*`. */
export function localize404Chrome(): void {
  if (localized) return;
  if (!document.querySelector("[data-not-found]")) return;
  localized = true;

  const lang = pathLang(location.pathname);
  // The 404 path is visitor-controlled: only a root-relative same-site href may reach the flags.
  const heHref = sanitizeUrl(counterpartPath(location.pathname, "he")) ?? "/";
  const enHref = sanitizeUrl(counterpartPath(location.pathname, "en")) ?? "/en/";

  // Always rewrite flag switcher links from the real pathname (built 404.html has /404/ and /en/404/).
  for (const a of document.querySelectorAll<HTMLAnchorElement>("header a[hreflang], #mobile-menu a[hreflang]")) {
    const targetLang: Lang = a.getAttribute("hreflang") === "en" ? "en" : "he";
    a.setAttribute("href", targetLang === "en" ? enHref : heHref);
    const current = targetLang === lang;
    if (current) a.setAttribute("aria-current", "true");
    else a.removeAttribute("aria-current");
    if (a.closest("#mobile-menu")) {
      a.classList.toggle("border-plum", current);
      a.classList.toggle("bg-plum", current);
      a.classList.toggle("text-white", current);
      a.classList.toggle("border-black/15", !current);
      a.classList.toggle("text-plum", !current);
      a.classList.toggle("hover:bg-surface", !current);
    } else {
      a.classList.toggle("bg-surface", current);
      a.classList.toggle("ring-1", current);
      a.classList.toggle("ring-plum/25", current);
      a.classList.toggle("opacity-70", !current);
      a.classList.toggle("hover:bg-surface", !current);
      a.classList.toggle("hover:opacity-100", !current);
    }
  }

  if (lang !== "en") return;

  document.documentElement.lang = "en";
  document.documentElement.dir = "ltr";

  const dataEl = document.querySelector<HTMLScriptElement>("#not-found-en-data");
  if (!dataEl?.textContent) return;
  const data = JSON.parse(dataEl.textContent) as EnChromeData;
  const ui = data.ui;

  document.querySelector('meta[property="og:site_name"]')?.setAttribute("content", data.brandName);
  const skip = document.querySelector<HTMLAnchorElement>('body > a[href="#main"]');
  if (skip) skip.textContent = ui.skip;

  // Header & mobile menu
  const homeLink = document.querySelector<HTMLAnchorElement>("[data-brand-home]");
  if (homeLink) {
    homeLink.setAttribute("href", "/en/");
    homeLink.setAttribute("aria-label", `${data.brandName} — Home`);
  }
  const menuOpenSr = document.querySelector("[data-menu-open] .sr-only");
  if (menuOpenSr) menuOpenSr.textContent = ui.menu;
  for (const group of document.querySelectorAll("[data-lang-group]")) {
    group.setAttribute("aria-label", ui.language);
  }
  const desktopNav = document.querySelector("header nav");
  if (desktopNav) desktopNav.setAttribute("aria-label", "Main");
  const mobileDialog = document.querySelector("#mobile-menu");
  if (mobileDialog) mobileDialog.setAttribute("aria-label", ui.menu);
  const mobileCloseSr = document.querySelector("[data-menu-close] .sr-only");
  if (mobileCloseSr) mobileCloseSr.textContent = ui.closeMenu;
  const mobileNav = document.querySelector("#mobile-menu nav");
  if (mobileNav) mobileNav.setAttribute("aria-label", ui.menu);

  localizeNavList(document.querySelector<HTMLElement>("[data-nav-desktop]"), data.nav, true);
  localizeNavList(document.querySelector<HTMLElement>("[data-nav-mobile]"), data.nav, false);

  const cartOpenSr = document.querySelector("[data-cart-open] .sr-only");
  if (cartOpenSr) cartOpenSr.textContent = ui.openCart;
  const headerWa = document.querySelector<HTMLAnchorElement>("[data-header-whatsapp]");
  if (headerWa) {
    headerWa.title = ui.chatOnWhatsapp;
    const sr = headerWa.querySelector(".sr-only");
    if (sr) sr.textContent = ui.chatOnWhatsapp;
  }
  const mobileWaLabel = document.querySelector("[data-mobile-whatsapp-label]");
  if (mobileWaLabel) mobileWaLabel.textContent = ui.chatOnWhatsapp;

  // Videos
  const videosSection = document.querySelector("[data-videos-section]");
  if (videosSection) videosSection.setAttribute("aria-label", ui.videos);
  const videosList = document.querySelector<HTMLElement>('[data-cms-list="site:videos"]');
  if (videosList) {
    videosList.setAttribute("data-play-label", ui.play);
    for (const btn of videosList.querySelectorAll<HTMLElement>("[data-yt-facade]")) {
      const span = btn.querySelector<HTMLElement>("[data-cms-text]");
      const ref = span?.getAttribute("data-cms-text") ?? "";
      const match = /site:videos\[(\d+)\]\./.exec(ref);
      const idx = match ? Number(match[1]) : -1;
      const title = (idx >= 0 ? data.videos[idx]?.titleEn : "") || "";
      if (span && ref) {
        span.setAttribute("data-cms-text", ref.replace(/\.titleHe$/, ".titleEn"));
        if (title) span.textContent = title;
      }
      btn.setAttribute("data-yt-title", title);
      btn.setAttribute("aria-label", `${ui.play}: ${title}`);
    }
    const tpl = videosList.nextElementSibling;
    if (tpl instanceof HTMLTemplateElement) {
      const span = tpl.content.querySelector("[data-cms-text]");
      const ref = span?.getAttribute("data-cms-text");
      if (span && ref) span.setAttribute("data-cms-text", ref.replace(/\.titleHe$/, ".titleEn"));
    }
  }

  // ContactFooter
  const contactTitle = document.querySelector("#contact-title");
  if (contactTitle) {
    contactTitle.setAttribute("data-cms-text", "site:contact.contactTitle.en");
    contactTitle.textContent = data.contactTitle;
  }
  const contactWaLabel = document.querySelector("[data-contact-whatsapp-label]");
  if (contactWaLabel) contactWaLabel.textContent = ui.whatsapp;
  const locationEl = document.querySelector('[data-cms-text="site:contact.locationHe"]');
  if (locationEl) {
    locationEl.setAttribute("data-cms-text", "site:contact.locationEn");
    locationEl.textContent = data.locationEn;
  }
  const contactForm = document.querySelector<HTMLFormElement>("#contact-form");
  if (contactForm) {
    contactForm.dataset.strings = JSON.stringify(data.clientStrings);
    setInputField(contactForm, "name", `${ui.name}*`, `${ui.name} (${ui.required})`);
    setInputField(contactForm, "email", `${ui.email}*`, `${ui.email} (${ui.required})`);
    setInputField(contactForm, "phone", ui.phone, ui.phone);
    setInputField(contactForm, "message", ui.message, `${ui.message} (${ui.required})`);
    const submit = contactForm.querySelector<HTMLButtonElement>("[data-submit]");
    if (submit) submit.textContent = ui.send;
    const fbWa = contactForm.querySelector("[data-fallback-whatsapp-label]");
    if (fbWa) fbWa.textContent = ui.viaWhatsapp;
    const fbMail = contactForm.querySelector("[data-fallback-email-label]");
    if (fbMail) fbMail.textContent = ui.viaEmail;
  }
  const footerBrand = document.querySelector('[data-cms-text="site:brand.nameHe"]');
  if (footerBrand) {
    footerBrand.setAttribute("data-cms-text", "site:brand.nameEn");
    footerBrand.textContent = data.brandName;
  }
  const footerNote = document.querySelector('[data-cms-text="site:brand.footerNote.he"]');
  if (footerNote) {
    footerNote.setAttribute("data-cms-text", "site:brand.footerNote.en");
    footerNote.textContent = data.footerNote;
  }
  const hostedOn = document.querySelector("[data-hosted-on]");
  if (hostedOn) hostedOn.textContent = ui.hostedOn;

  // CartDrawer
  const cartDialog = document.querySelector<HTMLDialogElement>("#cart-drawer");
  if (cartDialog) {
    cartDialog.dataset.strings = JSON.stringify(data.clientStrings);
    const catalogScript = cartDialog.querySelector<HTMLScriptElement>("[data-catalog]");
    if (catalogScript) catalogScript.textContent = JSON.stringify(data.catalog);
    const cartTitle = cartDialog.querySelector("[data-cart-title-text]");
    if (cartTitle) cartTitle.textContent = ui.yourCart;
    const cartCloseSr = cartDialog.querySelector("[data-cart-close] .sr-only");
    if (cartCloseSr) cartCloseSr.textContent = ui.closeCart;
    const emptyText = cartDialog.querySelector("[data-cart-empty] p");
    if (emptyText) emptyText.textContent = ui.emptyCart;
    const browseLink = cartDialog.querySelector<HTMLAnchorElement>("[data-cart-empty] a");
    if (browseLink) {
      browseLink.setAttribute("href", "/en/shop/");
      browseLink.textContent = ui.browseShop;
    }
    const cartItems = cartDialog.querySelector("[data-cart-items]");
    if (cartItems) cartItems.setAttribute("aria-label", ui.yourCart);
    const subtotalLabel = cartDialog.querySelector("[data-cart-subtotal-label]");
    if (subtotalLabel) subtotalLabel.textContent = ui.subtotal;
    const checkoutTitle = cartDialog.querySelector("[data-cart-checkout-title]");
    if (checkoutTitle) checkoutTitle.textContent = ui.checkout;
    const checkoutLead = cartDialog.querySelector('[data-cms-text="pages:shop.he.checkoutLead"]');
    if (checkoutLead) {
      checkoutLead.setAttribute("data-cms-text", "pages:shop.en.checkoutLead");
      checkoutLead.textContent = data.checkoutLead;
    }
    const orderForm = cartDialog.querySelector<HTMLFormElement>("[data-order-form]");
    setInputField(orderForm, "name", `${ui.name}*`, `${ui.name} (${ui.required})`);
    setInputField(orderForm, "email", `${ui.email}*`, `${ui.email} (${ui.required})`);
    setInputField(orderForm, "phone", ui.phone, ui.phone);
    setInputField(orderForm, "shippingNotes", ui.shippingNotes, ui.shippingNotes);
    const orderSubmit = cartDialog.querySelector<HTMLButtonElement>("[data-order-submit]");
    if (orderSubmit) orderSubmit.textContent = ui.placeOrder;
    const orderWaText = cartDialog.querySelector("[data-order-whatsapp-text]");
    if (orderWaText) orderWaText.textContent = ui.orderWhatsapp;
  }
}
