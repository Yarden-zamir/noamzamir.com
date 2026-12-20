// The one client entry every public page loads: shared widgets, published content edits, drafts, PR preview bridge,
// and the owner's editor. Anonymous visitors get the footer's quiet "Owner Login" button; Members with `control` get
// the toolbar.
import { applyCmsToDom, hydrateCms, sanitizeUrl, type CmsStore, type OnHydrateContext } from "kitshn-cms/hydrate";
import { initLightbox } from "kitshn-cms/widgets";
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

const config = {
  ...baseConfig,
  renderGallery,
  renderers,
  onHydrate(store: CmsStore, ctx: OnHydrateContext) {
    // Mount newly added or drafted galleries/products on 404.html (including on `kcms:preview-apply` in PR previews).
    const mounted = mountNewItemPage(store);
    if (mounted) {
      applyCmsToDom(store, { ...ctx.config, onHydrate: undefined }, mounted, ctx.reason);
    }

    const products = store.products?.items as Product[] | undefined;
    const hasPublishedProducts =
      Boolean(globalThis.__kitshnCms?.result?.overrides?.products) ||
      Boolean(globalThis.__kitshnCms?.draft?.sections?.products);
    if (
      Array.isArray(products) &&
      (products.length > 0 || ctx.reason === "live" || ctx.reason === "preview" || hasPublishedProducts)
    ) {
      updateCartCatalog(products, lang);
    }
    syncContactLinks(store.site?.contact as Site["contact"] | undefined);
    syncProductPage(store);
    updateWhatsAppLinks(store);
    syncDocumentTitle(store);
  },
};

/** Runs `start` once the page is shown: at once, or when a page Chrome prerendered on hover becomes the visible page. */
function whenActivated(start: () => void): void {
  if ((document as Document & { prerendering?: boolean }).prerendering) {
    document.addEventListener("prerenderingchange", start, { once: true });
  } else start();
}

/**
 * Registers /sw.js (src/pages/sw.js.ts) after the page has loaded and gone idle, then asks it to warm the main
 * pages unless the visitor has Data Saver on. Never on /admin/, never in preview builds, and not under `astro dev`.
 */
function registerServiceWorker(): void {
  if (!import.meta.env.PROD || baseConfig.previewMode || !("serviceWorker" in navigator) || location.pathname.startsWith("/admin")) {
    return;
  }
  const saveData = () => (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true;
  // A deploy's new worker takes over while this page is open; it starts with an empty page cache.
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!saveData()) navigator.serviceWorker.controller?.postMessage({ type: "PRECACHE" });
  });
  const register = async () => {
    try {
      await navigator.serviceWorker.register("/sw.js", { scope: "/" });
      const ready = await navigator.serviceWorker.ready;
      if (!saveData()) ready.active?.postMessage({ type: "PRECACHE" });
    } catch (error) {
      console.warn("[noamzamir] service worker unavailable", error);
    }
  };
  const idle = () =>
    "requestIdleCallback" in window ? requestIdleCallback(() => void register(), { timeout: 4000 }) : setTimeout(() => void register(), 1200);
  if (document.readyState === "complete") idle();
  else window.addEventListener("load", idle, { once: true });
}

initLightbox();
startWidgets();
// A prerendered page reads the published content and the session when it is shown, not while it waits.
whenActivated(() => {
  void (async () => {
    const runtime = await hydrateCms(config);
    // If all products were deleted in live/draft content, `globalThis.__kitshnCms` wasn't set yet during first load.
    if (runtime.result.overrides?.products !== undefined || runtime.draft?.sections?.products !== undefined) {
      const liveProducts = runtime.store.products?.items as Product[] | undefined;
      if (Array.isArray(liveProducts)) updateCartCatalog(liveProducts, lang);
    }
    // The editor is its own chunk: it renders the footer login for visitors, preview banner on PR previews, and the toolbar for the owner.
    const { initCmsEditor } = await import("kitshn-cms/editor");
    await initCmsEditor(config);
  })();
  registerServiceWorker();
});
