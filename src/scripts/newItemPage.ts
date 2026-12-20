// The static build has a page per gallery and product present in SiteDO at build time. One the owner adds in the
// Content Studio (or in a `?draft=` / PR preview) exists only in live/draft content until the next build, so its
// address serves the 404 page; this turns that page into the new item's page.
import type { CmsStore } from "kitshn-cms/hydrate";
import { isNavItemActive } from "../lib/i18n";
import type { Gallery, Lang, Product, Section } from "../lib/types";

const BRAND = { en: "Noam Zamir", he: "נועם זמיר" } as const;

function syncMountedNavSection(section: Section): void {
  document.body.dataset.section = section;
  const syncList = (selector: string, desktop: boolean) => {
    const ul = document.querySelector<HTMLElement>(selector);
    if (!ul) return;
    ul.setAttribute("data-section", section);
    for (const a of ul.querySelectorAll<HTMLAnchorElement>("a")) {
      const href = a.getAttribute("href") ?? "";
      const active = isNavItemActive(href, location.pathname, section);
      if (active) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
      if (desktop) {
        a.classList.toggle("text-orange", active);
        a.classList.toggle("after:scale-x-100", active);
      } else {
        a.classList.toggle("bg-surface", active);
        a.classList.toggle("text-orange", active);
      }
    }
  };
  syncList("[data-nav-desktop]", true);
  syncList("[data-nav-mobile]", false);
}

function itemTitle(item: Gallery | Product, lang: Lang, fallback: string): string {
  const rec = item as unknown as Record<string, unknown>;
  for (const key of [lang, "en", "he"] as const) {
    const copy = rec?.[key];
    if (!copy || typeof copy !== "object") continue;
    const c = copy as { name?: unknown; title?: unknown };
    if (typeof c.name === "string" && c.name.trim()) return c.name.trim();
    if (typeof c.title === "string" && c.title.trim()) return c.title.trim();
  }
  return fallback;
}

/**
 * Mounts the gallery or product page that the address names if `[data-not-found]` is still present.
 * Returns the mounted root element when it mounted, or null when nothing changed (guarded against double-mount).
 */
export function mountNewItemPage(store: CmsStore): HTMLElement | null {
  const notFound = document.querySelector<HTMLElement>("[data-not-found]");
  if (!notFound) return null;
  const match = /^\/(?:(en)\/)?(?:(product)\/)?([^/]+)\/?$/.exec(decodeURI(location.pathname));
  if (!match) return null;
  const lang: Lang = match[1] ? "en" : "he";
  const kind = match[2] ? "product" : "gallery";
  const slug = match[3]!;
  const list = (kind === "product" ? store.products?.items : store.galleries?.items) as (Gallery | Product)[] | undefined;
  const index = Array.isArray(list) ? list.findIndex((item) => item?.slug === slug) : -1;
  if (index < 0) return null;
  const template = document.querySelector<HTMLTemplateElement>(`template[data-new-page="${kind}"][data-lang="${lang}"]`);
  if (!template) return null;

  const ref = `${kind === "product" ? "products" : "galleries"}:items[${index}]`;
  const page = template.content.cloneNode(true) as DocumentFragment;
  const root = page.firstElementChild as HTMLElement | null;
  if (!root) return null;

  for (const el of [root, ...root.querySelectorAll("*")]) {
    for (const name of el.getAttributeNames()) {
      const value = el.getAttribute(name) ?? "";
      if (value.includes("@REF@")) el.setAttribute(name, value.replaceAll("@REF@", ref));
    }
  }

  const item = list![index]!;
  const title = itemTitle(item, lang, slug);

  if (kind === "product") {
    root.setAttribute("data-product-page", slug);
    root.querySelector("[data-add-to-cart]")?.setAttribute("data-add-to-cart", slug);
    root.querySelector("[data-wa-product-slug]")?.setAttribute("data-wa-product-slug", slug);
    root.querySelector("[data-current-slug]")?.setAttribute("data-current-slug", slug);
    root.querySelector("[data-product-gallery]")?.setAttribute("data-name", title);
    syncMountedNavSection("shop");
  } else {
    const gallery = item as Gallery;
    const section: Section = gallery.category || "projects";
    root.setAttribute("data-gallery-page", slug);
    root.querySelector("[data-cms-gallery]")?.setAttribute("aria-label", title);
    root.querySelector("[data-category]")?.setAttribute("data-category", gallery.category || "");
    root.querySelector("[data-exclude]")?.setAttribute("data-exclude", slug);
    syncMountedNavSection(section);
  }

  notFound.replaceWith(root);

  const brand =
    (lang === "he" ? store.site?.brand?.nameHe : store.site?.brand?.nameEn) ||
    document.querySelector('meta[property="og:site_name"]')?.getAttribute("content") ||
    BRAND[lang];
  document.title = `${title} | ${brand}`;
  return root;
}
