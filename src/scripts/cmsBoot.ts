// The one client entry every public page loads: shared widgets, published content edits, and the owner's editor.
// Anonymous visitors get the footer's quiet "Owner Login" button; Members with `control` get the toolbar.
import { hydrateCms, type CmsStore } from "kitshn-cms/hydrate";
import { initLightbox } from "kitshn-cms/widgets";
import { cmsBaseConfig } from "../lib/cmsConfig";
import type { Product, Site } from "../lib/types";
import { updateCartCatalog } from "./cart";
import { pageLang, renderGallery, renderers, startWidgets } from "./cmsRender";
import { mountNewItemPage } from "./newItemPage";

/** Links whose WhatsApp text the page wrote (`data-wa-text`) follow the published WhatsApp number. */
function updateWhatsAppLinks(contact: Site["contact"] | undefined): void {
  const number = contact?.whatsappNumber?.replace(/\D/g, "");
  if (!number) return;
  for (const a of document.querySelectorAll<HTMLAnchorElement>("a[data-wa-text]")) {
    a.href = `https://wa.me/${number}?text=${encodeURIComponent(a.dataset.waText ?? "")}`;
  }
}

const lang = pageLang();
const config = {
  ...cmsBaseConfig(lang),
  renderGallery,
  renderers,
  onHydrate(store: CmsStore) {
    const products = store.products?.items as Product[] | undefined;
    if (Array.isArray(products)) updateCartCatalog(products, lang);
    updateWhatsAppLinks(store.site?.contact as Site["contact"] | undefined);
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
 * pages unless the visitor has Data Saver on. Never on /admin/, and not under `astro dev`.
 */
function registerServiceWorker(): void {
  if (!import.meta.env.PROD || !("serviceWorker" in navigator) || location.pathname.startsWith("/admin")) return;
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
    // A gallery or product added in the Studio: its address serves the 404 page until the next build.
    if (mountNewItemPage(runtime.store)) runtime.apply(runtime.store, "load");
    // The editor is its own chunk: it renders the footer login for visitors and the toolbar for the owner.
    const { initCmsEditor } = await import("kitshn-cms/editor");
    await initCmsEditor(config);
  })();
  registerServiceWorker();
});
