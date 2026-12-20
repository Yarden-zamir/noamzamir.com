// The one client entry every public page loads: shared widgets, published content edits, drafts, PR preview bridge,
// and lazy-loaded owner editor + Studio CSS. Anonymous visitors get a lightweight `/admin/` link in the footer with
// 0 bytes of editor JS or Studio CSS; Members with `control` (or `?draft=` / PR previews) dynamically load the editor.
import { getMe } from "kitshn-cms/client";
import { getActiveDraftId } from "kitshn-cms/drafts";
import {
  applyCmsToDom,
  hydrateCms,
  sanitizeUrl,
  type CmsManifest,
  type CmsStore,
  type HydrateRuntime,
  type OnHydrateContext,
} from "kitshn-cms/hydrate";
import { initLightbox } from "kitshn-cms/widgets";
import studioStylesUrl from "kitshn-cms/styles.css?url";
import { cmsBaseConfig } from "../lib/cmsConfig";
import { deriveEmailHref, derivePhoneHref, deriveWhatsappHref, formatIls, localePath, t } from "../lib/i18n";
import type { Gallery, Lang, Product, Site } from "../lib/types";
import { updateCartCatalog } from "./cart";
import { pageLang, renderGallery, renderers, startWidgets, syncProductSpecsUI, syncProductStockUI } from "./cmsRender";
import { localize404Chrome } from "./localize404";
import { mountNewItemPage } from "./newItemPage";

localize404Chrome();

const lang: Lang = pageLang();
const siteName = document.querySelector('meta[property="og:site_name"]')?.getAttribute("content") ?? undefined;
const baseConfig = cmsBaseConfig(lang, siteName);

const SVG_NS = "http://www.w3.org/2000/svg";

let studioStylesPromise: Promise<void> | null = null;

/** Injects the full kitshn-cms Studio/editor stylesheet on demand so anonymous visitors never download it. */
function loadStudioStyles(): Promise<void> {
  if (studioStylesPromise) return studioStylesPromise;
  if (document.querySelector("link[data-kcms-studio-css]")) {
    studioStylesPromise = Promise.resolve();
    return studioStylesPromise;
  }
  studioStylesPromise = new Promise<void>((resolve) => {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = studioStylesUrl;
    link.setAttribute("data-kcms-studio-css", "");
    link.onload = () => resolve();
    link.onerror = () => resolve();
    document.head.append(link);
  });
  return studioStylesPromise;
}

/** Reads the build-time CMS manifest emitted by BaseLayout, except on 404.astro where dynamic mounting needs live sections. */
function readBuiltManifest(): CmsManifest | undefined {
  if (document.querySelector("[data-new-page], [data-not-found]")) return undefined;
  const raw = document.querySelector('meta[name="kcms-built-manifest"]')?.getAttribute("content");
  if (!raw) return undefined;
  try {
    const parsed = JSON.parse(raw) as CmsManifest;
    if (parsed && typeof parsed === "object" && parsed.sections && Object.keys(parsed.sections).length > 0) {
      return parsed;
    }
  } catch {
    // Malformed build manifest metadata falls back to full hydration.
  }
  return undefined;
}

function isEmbeddedStudioPreview(): boolean {
  if (window.parent === window) return false;
  try {
    if (new URLSearchParams(location.search).get("kcms_preview") === "1") return true;
  } catch {
    // Ignore malformed query strings.
  }
  try {
    if ((window.parent as Window & { __kitshnCmsStudio?: unknown }).__kitshnCmsStudio) return true;
  } catch {
    // Cross-origin parent throws SecurityError.
  }
  return false;
}

/** Renders a lightweight localized `/admin/` link in `[data-cms-auth-slot]` with 0 bytes of editor JS or Studio CSS. */
function renderLightweightAuthSlots(currentLang: Lang): void {
  const label = currentLang === "he" ? "כניסת מנהל" : "Owner Login";
  for (const slot of document.querySelectorAll("[data-cms-auth-slot]")) {
    const link = document.createElement("a");
    link.href = "/admin/";
    link.className = "kcms-auth-btn";
    link.setAttribute("data-astro-prefetch", "false");
    link.setAttribute("data-no-prerender", "");
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("width", "13");
    svg.setAttribute("height", "13");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "1.9");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("focusable", "false");
    const path = document.createElementNS(SVG_NS, "path");
    path.setAttribute("d", "M7 11V8a5 5 0 0110 0v3M5.5 11h13v9.5h-13z");
    svg.appendChild(path);
    const span = document.createElement("span");
    span.textContent = label;
    link.append(svg, span);
    slot.replaceChildren(link);
  }
}

function currentBrand(store: CmsStore): string {
  const brand = store.site?.brand as Site["brand"] | undefined;
  return (
    (lang === "he" ? brand?.nameHe : brand?.nameEn)?.trim() ||
    document.querySelector('meta[property="og:site_name"]')?.getAttribute("content") ||
    ""
  );
}

/** Auto-derives phone, email and WhatsApp chat links with sanitized hrefs only. */
function syncContactLinks(contact: Site["contact"] | undefined): void {
  if (!contact) return;
  const applySafe = (selector: string, rawHref: string) => {
    const safeHref = sanitizeUrl(rawHref, { allowMailTel: true });
    for (const a of document.querySelectorAll<HTMLAnchorElement>(selector)) {
      if (safeHref) a.setAttribute("href", safeHref);
      else if (!sanitizeUrl(a.getAttribute("href"), { allowMailTel: true })) a.removeAttribute("href");
    }
  };
  applySafe("a[data-contact-phone]", derivePhoneHref(contact.phoneDisplay, contact.phoneHref));
  applySafe("a[data-contact-email]", deriveEmailHref(contact.email, contact.emailHref));
  applySafe("a[data-contact-whatsapp]", deriveWhatsappHref(contact.whatsappNumber, contact.whatsappHref));
}

/** Rebuilds product WhatsApp texts from live products, then syncs every `a[data-wa-text]` with the WhatsApp number. */
function updateWhatsAppLinks(store: CmsStore): void {
  const contact = store.site?.contact as Site["contact"] | undefined;
  const products = store.products?.items as Product[] | undefined;
  if (Array.isArray(products)) {
    const defaultIntro = t(lang).whatsappProductIntro;
    for (const a of document.querySelectorAll<HTMLAnchorElement>("a[data-wa-product-slug]")) {
      const slug = a.dataset.waProductSlug;
      const product = slug ? products.find((p) => p?.slug === slug) : undefined;
      if (!product) continue;
      const name = product[lang]?.name || product.en?.name || product.he?.name || product.slug;
      const intro = a.dataset.waIntro || defaultIntro;
      const pageUrl = new URL(localePath(`/product/${product.slug}/`, lang), location.origin).href;
      a.dataset.waText = `${intro} ${name} (${formatIls(Number(product.priceIls) || 0)})\n${pageUrl}`;
    }
  }
  const fallbackNum = document.querySelector<HTMLElement>("#cart-drawer")?.dataset.whatsapp ?? "";
  const number = (contact?.whatsappNumber || fallbackNum).replace(/\D/g, "");
  for (const a of document.querySelectorAll<HTMLAnchorElement>("a[data-wa-text]")) {
    const existingNum = /wa\.me\/(\d+)/i.exec(a.getAttribute("href") ?? "")?.[1] ?? "";
    const target = number || existingNum;
    if (!target) continue;
    const safeHref = sanitizeUrl(`https://wa.me/${target}?text=${encodeURIComponent(a.dataset.waText ?? "")}`, {
      allowMailTel: true,
    });
    if (safeHref) a.setAttribute("href", safeHref);
  }
}

/** Keeps ProductView / mounted 404 product page stock UI, specs, gallery `data-name`, lightbox captions, and title synced. */
function syncProductPage(store: CmsStore): void {
  const page = document.querySelector<HTMLElement>("[data-product-page]");
  const slug = page?.dataset.productPage;
  const products = store.products?.items as Product[] | undefined;
  if (!page || !slug || !Array.isArray(products)) return;
  const product = products.find((p) => p?.slug === slug);
  if (!product) return;

  const detail = page.querySelector<HTMLElement>("[data-product-detail]") ?? page;
  syncProductStockUI(detail, product);
  syncProductSpecsUI(detail, product);

  const name = product[lang]?.name || product.en?.name || product.he?.name || product.slug;
  const gallery = page.querySelector<HTMLElement>("[data-product-gallery]");
  if (gallery) {
    gallery.setAttribute("data-name", name);
    const slides = gallery.querySelectorAll<HTMLElement>("[data-product-slides] [data-slide]");
    slides.forEach((slide, i) => {
      slide.setAttribute("data-caption", name);
      slide.querySelector("img")?.setAttribute("alt", `${name} — ${i + 1}`);
    });
  }
  const brand = currentBrand(store);
  if (name) document.title = brand ? `${name} | ${brand}` : name;
}

/** Syncs `og:site_name`, home `brand — tagline` title, and gallery page title when CMS brand/content updates. */
function syncDocumentTitle(store: CmsStore): void {
  const brandObj = store.site?.brand as Site["brand"] | undefined;
  const brand = (lang === "he" ? brandObj?.nameHe : brandObj?.nameEn)?.trim();
  const tagline = (lang === "he" ? brandObj?.taglineHe : brandObj?.taglineEn)?.trim();
  if (brand) {
    document.querySelector('meta[property="og:site_name"]')?.setAttribute("content", brand);
  }
  if (document.body.dataset.section === "home" && brand) {
    document.title = tagline ? `${brand} — ${tagline}` : brand;
    return;
  }
  const galleryPage = document.querySelector<HTMLElement>("[data-gallery-page]");
  const slug = galleryPage?.dataset.galleryPage;
  const galleries = store.galleries?.items as Gallery[] | undefined;
  if (slug && Array.isArray(galleries)) {
    const gallery = galleries.find((g) => g?.slug === slug);
    const title = gallery?.[lang]?.title || gallery?.en?.title || gallery?.he?.title;
    const b = brand || currentBrand(store);
    if (title) {
      document.title = b ? `${title} | ${b}` : title;
      galleryPage?.querySelector("[data-cms-gallery]")?.setAttribute("aria-label", title);
    }
  }
}

const builtManifest = readBuiltManifest();

const config = {
  ...baseConfig,
  ...(builtManifest ? { builtManifest } : {}),
  renderGallery,
  renderers,
  onHydrate(store: CmsStore, ctx: OnHydrateContext) {
    // Mount newly added or drafted galleries/products on 404.html (including on `kcms:preview-apply` in PR previews).
    const mounted = mountNewItemPage(store);
    if (mounted) {
      applyCmsToDom(store, { ...ctx.config, onHydrate: undefined }, mounted, ctx.reason);
    }

    const products = store.products?.items as Product[] | undefined;
    const isBuiltMatch = Boolean(globalThis.__kitshnCms?.result?.builtMatch);
    const hasPublishedProducts =
      !isBuiltMatch &&
      (Boolean(globalThis.__kitshnCms?.result?.overrides?.products) ||
        Boolean(globalThis.__kitshnCms?.draft?.sections?.products));
    if (
      !isBuiltMatch &&
      Array.isArray(products) &&
      (products.length > 0 || ctx.reason === "preview" || hasPublishedProducts)
    ) {
      updateCartCatalog(products, lang);
    }
    syncContactLinks(store.site?.contact as Site["contact"] | undefined);
    syncProductPage(store);
    updateWhatsAppLinks(store);
    syncDocumentTitle(store);
  },
};

function syncCartAfterHydrate(runtime: HydrateRuntime): void {
  if (runtime.result.builtMatch) return;
  if (runtime.result.overrides?.products !== undefined || runtime.draft?.sections?.products !== undefined) {
    const liveProducts = runtime.store.products?.items as Product[] | undefined;
    if (Array.isArray(liveProducts) && liveProducts.length > 0) updateCartCatalog(liveProducts, lang);
  }
}

/** Runs `start` once the page is shown: at once, or when a page Chrome prerendered on hover becomes the visible page. */
function whenActivated(start: () => void): void {
  if ((document as Document & { prerendering?: boolean }).prerendering) {
    document.addEventListener("prerenderingchange", start, { once: true });
  } else start();
}

/**
 * Registers /sw.js (src/pages/sw.js.ts) after the page has loaded and gone idle, then waits 3s + idle before asking it
 * to warm the main pages unless `?draft=`, preview mode, or Data Saver is active. Never on /admin/ or `astro dev`.
 */
function registerServiceWorker(skipPrecache: boolean): void {
  if (!import.meta.env.PROD || baseConfig.previewMode || !("serviceWorker" in navigator) || location.pathname.startsWith("/admin")) {
    return;
  }
  const saveData = () => (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true;
  const canPrecache = () => !skipPrecache && !baseConfig.previewMode && !saveData();
  let precacheTimer: number | null = null;
  const schedulePrecache = (target: ServiceWorker | null | undefined) => {
    if (!target || !canPrecache()) return;
    if (precacheTimer !== null) clearTimeout(precacheTimer);
    precacheTimer = window.setTimeout(() => {
      precacheTimer = null;
      if (!canPrecache()) return;
      const send = () => target.postMessage({ type: "PRECACHE" });
      if ("requestIdleCallback" in window) requestIdleCallback(send, { timeout: 4000 });
      else send();
    }, 3000);
  };
  // A deploy's new worker takes over while this page is open; it starts with an empty page cache.
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    schedulePrecache(navigator.serviceWorker.controller);
  });
  const register = async () => {
    try {
      await navigator.serviceWorker.register("/sw.js", { scope: "/" });
      const ready = await navigator.serviceWorker.ready;
      schedulePrecache(ready.active);
    } catch (error) {
      console.warn("[noamzamir] service worker unavailable", error);
    }
  };
  const idle = () =>
    "requestIdleCallback" in window ? requestIdleCallback(() => void register(), { timeout: 4000 }) : setTimeout(() => void register(), 1200);
  if (document.readyState === "complete") idle();
  else window.addEventListener("load", idle, { once: true });
}

const draftParam = typeof baseConfig.drafts === "object" ? baseConfig.drafts.param : undefined;
const hasDraft = Boolean(getActiveDraftId(undefined, draftParam));
const hasDraftQuery = new URLSearchParams(location.search).has(draftParam ?? "draft");
const previewMode = Boolean(baseConfig.previewMode);

initLightbox();
startWidgets();
// A prerendered page reads the published content and the session when it is shown, not while it waits.
whenActivated(() => {
  void (async () => {
    if (hasDraft || previewMode) {
      const [runtime, , { initCmsEditor }] = await Promise.all([
        hydrateCms(config),
        loadStudioStyles(),
        import("kitshn-cms/editor"),
      ]);
      syncCartAfterHydrate(runtime);
      await initCmsEditor(config);
      return;
    }

    const embedded = isEmbeddedStudioPreview();
    if (!embedded) renderLightweightAuthSlots(lang);

    const [runtime, me] = await Promise.all([hydrateCms(config), getMe()]);
    syncCartAfterHydrate(runtime);

    if (!embedded && me.signedIn && me.canControl) {
      const [, { initCmsEditor }] = await Promise.all([
        loadStudioStyles(),
        import("kitshn-cms/editor"),
      ]);
      for (const slot of document.querySelectorAll("[data-cms-auth-slot]")) slot.replaceChildren();
      await initCmsEditor(config);
    }
  })();
  registerServiceWorker(hasDraft || hasDraftQuery);
});
