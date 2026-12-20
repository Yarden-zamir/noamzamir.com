// The static build has a page per gallery and product present in SiteDO at build time. One the owner adds in the
// Content Studio (or in a `?draft=` preview) exists only in live/draft content until the next build, so its address
// serves the 404 page; this turns that page into the new item's page.
import type { CmsStore } from "kitshn-cms/hydrate";
import type { Gallery, Lang, Product } from "../lib/types";

const BRAND = { en: "Noam Zamir", he: "נועם זמיר" } as const;

/** Mounts the gallery or product page that the address names. Returns true when it did. */
export function mountNewItemPage(store: CmsStore): boolean {
  const notFound = document.querySelector<HTMLElement>("[data-not-found]");
  if (!notFound) return false;
  const match = /^\/(?:(en)\/)?(?:(product)\/)?([^/]+)\/?$/.exec(decodeURI(location.pathname));
  if (!match) return false;
  const lang: Lang = match[1] ? "en" : "he";
  const kind = match[2] ? "product" : "gallery";
  const slug = match[3];
  const list = (kind === "product" ? store.products?.items : store.galleries?.items) as (Gallery | Product)[] | undefined;
  const index = Array.isArray(list) ? list.findIndex((item) => item?.slug === slug) : -1;
  if (index < 0) return false;
  const template = document.querySelector<HTMLTemplateElement>(`template[data-new-page="${kind}"][data-lang="${lang}"]`);
  if (!template) return false;

  const ref = `${kind === "product" ? "products" : "galleries"}:items[${index}]`;
  const page = template.content.cloneNode(true) as DocumentFragment;
  for (const el of page.querySelectorAll("*")) {
    for (const name of el.getAttributeNames()) {
      const value = el.getAttribute(name) ?? "";
      if (value.includes("@REF@")) el.setAttribute(name, value.replaceAll("@REF@", ref));
    }
  }
  if (kind === "product") page.querySelector("[data-add-to-cart]")?.setAttribute("data-add-to-cart", slug!);
  notFound.replaceWith(page);

  const item = list![index]!;
  const title = "name" in item[lang] ? (item as Product)[lang].name : (item as Gallery)[lang].title;
  const brand =
    (lang === "he" ? store.site?.brand?.nameHe : store.site?.brand?.nameEn) ||
    document.querySelector('meta[property="og:site_name"]')?.getAttribute("content") ||
    BRAND[lang];
  document.title = `${title} | ${brand}`;
  return true;
}
