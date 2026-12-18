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

initLightbox();
startWidgets();
void (async () => {
  const runtime = await hydrateCms(config);
  // A gallery or product added in the Studio: its address serves the 404 page until the next build.
  if (mountNewItemPage(runtime.store)) runtime.apply(runtime.store, "load");
  // The editor is its own chunk: it renders the footer login for visitors and the toolbar for the owner.
  const { initCmsEditor } = await import("kitshn-cms/editor");
  await initCmsEditor(config);
})();
