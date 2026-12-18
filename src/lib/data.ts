import siteJson from "../data/site.json";
import pagesJson from "../data/pages.json";
import galleriesJson from "../data/galleries.json";
import productsJson from "../data/products.json";
import type { Category, Gallery, Lang, Pages, Product, Site } from "./types";

export const site: Site = siteJson;
export const pages: Pages = pagesJson;
export const galleries: Gallery[] = galleriesJson as Gallery[];
export const products: Product[] = productsJson;

export const categories: readonly Category[] = ["projects", "custom-made", "special-projects"];

export function galleriesIn(category: Category): Gallery[] {
  return galleries.filter((g) => g.category === category);
}

/** The key of a category's intro in pages.json (and in the "pages" content section). */
export function categoryKey(category: Category): "projects" | "customMade" | "specialProjects" {
  if (category === "projects") return "projects";
  if (category === "custom-made") return "customMade";
  return "specialProjects";
}

export function categoryPage(category: Category): Pages["projects"] {
  return pages[categoryKey(category)];
}

/**
 * The shop's default order, as the original WooCommerce catalogue listed it: by English name, then by id.
 */
export const productsByDefault: Product[] = [...products].sort(
  (a, b) => a.en.name.localeCompare(b.en.name, "en") || a.id - b.id,
);

export function relatedProducts(product: Product, count = 4): Product[] {
  const tags = new Set(product.tags.map((t) => t.toLowerCase()));
  const score = (p: Product) => p.tags.filter((t) => tags.has(t.toLowerCase())).length;
  return productsByDefault
    .filter((p) => p.slug !== product.slug)
    .map((p, index) => ({ p, index, s: score(p) }))
    .sort((a, b) => b.s - a.s || a.index - b.index)
    .slice(0, count)
    .map(({ p }) => p);
}

export function productName(product: Product, lang: Lang): string {
  return product[lang].name;
}
