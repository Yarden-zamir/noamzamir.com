// Re-renders the parts of a page that `data-cms-*` attributes cannot express on their own: lists that change length
// or order, photo galleries with per-photo layout, prices, navigation, policies, and the hero slideshow. Each list
// clones the first item the page was built with (or a sibling `<template data-tpl>` when empty at build time), points
// its `data-cms-*` references at the new index, and lets kitshn-cms fill the clone. Lists with stable keys match
// existing DOM nodes by `data-item-key` so user-sorted grids never scramble on re-hydration.
import { applyCmsToDom, sanitizeUrl, type CmsConfig, type HydrateContext } from "kitshn-cms/hydrate";
import {
  initSlideshow,
  initYouTubeFacades,
  parseYouTubeId,
  youTubeThumbnailUrl,
  type YouTubeFacadesHandle,
} from "kitshn-cms/widgets";
import { defaultNav, formatIls, isNavItemActive, localePath } from "../lib/i18n";
import type { Gallery, HomeCard, Lang, NavItem, Photo, Product, Section, Video } from "../lib/types";

export const pageLang = (): Lang => (document.documentElement.lang === "he" ? "he" : "en");

let youTube: YouTubeFacadesHandle | null = null;
let productThumbsBound = false;

function bindProductThumbs(): void {
  if (productThumbsBound) return;
  productThumbsBound = true;
  document.addEventListener("click", (event) => {
    const thumb = (event.target as Element | null)?.closest<HTMLButtonElement>("[data-product-gallery] [data-thumb]");
    if (!thumb || document.documentElement.dataset.cmsEditing === "true") return;
    const gallery = thumb.closest<HTMLElement>("[data-product-gallery]");
    if (!gallery) return;
    const index = thumb.dataset.thumb;
    for (const slide of gallery.querySelectorAll<HTMLElement>("[data-slide]")) slide.hidden = slide.dataset.slide !== index;
    for (const btn of gallery.querySelectorAll("[data-thumb]")) btn.setAttribute("aria-pressed", String(btn === thumb));
  });
}

/** The lightbox, hero slideshow, product thumbs, and YouTube facades (delegated, so re-rendered items keep working). */
export function startWidgets(): void {
  youTube ??= initYouTubeFacades(document);
  bindProductThumbs();
  for (const root of document.querySelectorAll("[data-slideshow]")) initSlideshow(root);
}

const templates = new WeakMap<Element, Element>();
const renderedKeys = new WeakMap<Element, string>();

function siblingTemplate(el: Element): Element | null {
  const next = el.nextElementSibling;
  if (next instanceof HTMLTemplateElement && next.hasAttribute("data-tpl")) {
    return next.content.firstElementChild;
  }
  return null;
}

/** A fresh copy of the first item `el` was built with, or its sibling `<template data-tpl>` when empty at build time. */
function cloneTemplate(el: Element, selector?: string): Element | null {
  let template = templates.get(el);
  if (!template) {
    const first = (selector ? el.querySelector(selector) : el.firstElementChild) ?? siblingTemplate(el);
    if (!first) return null;
    template = first.cloneNode(true) as Element;
    templates.set(el, template);
  }
  return template.cloneNode(true) as Element;
}

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Points every `data-cms-*` reference under `node` that starts with `listRef[…]` at `listRef[index]`. */
function rebase(node: Element, listRef: string, index: number): void {
  const pattern = new RegExp(`^${escapeRegExp(listRef)}\\[[^\\]]*\\]`);
  for (const el of [node, ...node.querySelectorAll("*")]) {
    for (const name of el.getAttributeNames()) {
      if (!name.startsWith("data-cms-") || name === "data-cms-render") continue;
      const value = el.getAttribute(name) ?? "";
      if (pattern.test(value)) el.setAttribute(name, value.replace(pattern, `${listRef}[${index}]`));
    }
  }
}

/** Fills the `data-cms-*` elements of a detached node from the store. */
function patchNode(node: Element, ctx: HydrateContext): void {
  const holder = document.createElement("div");
  holder.append(node);
  const inner: CmsConfig = { ...ctx.config, onHydrate: undefined };
  applyCmsToDom(ctx.store, inner, holder, ctx.reason);
  node.remove();
}

interface ListOptions<T> {
  /** The reference the item references start with, such as `galleries:items`. */
  readonly listRef: string;
  /** Changes when the items need new elements (count, order, membership); otherwise items update in place. */
  readonly key: string;
  readonly items: ReadonlyArray<{ item: T; index: number }>;
  /** Stable per-item key stored in `data-item-key` so reordered DOM children match by identity instead of position. */
  readonly itemKey?: (item: T, index: number) => string;
  /** Sets what attributes do not cover, on a new or an existing element. */
  readonly fill?: (node: Element, item: T, position: number, index: number) => void;
  readonly selector?: string;
}

function renderList<T>(el: Element, ctx: HydrateContext, opts: ListOptions<T>): void {
  const existing = [...el.children];
  if (renderedKeys.get(el) === opts.key && existing.length === opts.items.length) {
    if (opts.itemKey) {
      const byKey = new Map<string, Element>();
      for (const child of existing) {
        const k = child.getAttribute("data-item-key");
        if (k) byKey.set(k, child);
      }
      if (byKey.size === opts.items.length && opts.items.every(({ item, index }) => byKey.has(opts.itemKey!(item, index)))) {
        opts.items.forEach(({ item, index }, position) => {
          const matched = byKey.get(opts.itemKey!(item, index))!;
          opts.fill?.(matched, item, position, index);
        });
        return;
      }
    } else {
      opts.items.forEach(({ item, index }, position) => opts.fill?.(existing[position]!, item, position, index));
      return;
    }
  }
  if (!cloneTemplate(el, opts.selector)) return;
  const nodes = opts.items.map(({ item, index }, position) => {
    const node = cloneTemplate(el, opts.selector)!;
    if (opts.itemKey) node.setAttribute("data-item-key", opts.itemKey(item, index));
    rebase(node, opts.listRef, index);
    patchNode(node, ctx);
    opts.fill?.(node, item, position, index);
    return node;
  });
  el.replaceChildren(...nodes);
  renderedKeys.set(el, opts.key);
}

const setHidden = (el: Element | null | undefined, hidden: boolean) => el?.toggleAttribute("hidden", hidden);

/** A card photo: the given one, else nothing (a clone must never keep its template's photo). */
function setCardPhoto(img: HTMLImageElement | null, photo: Photo | undefined): void {
  if (!img) return;
  const src = typeof photo?.src === "string" ? photo.src.trim() : "";
  if (src) {
    if (img.getAttribute("src") !== src) img.setAttribute("src", src);
    if (photo?.width) img.setAttribute("width", String(photo.width));
    else img.removeAttribute("width");
    if (photo?.height) img.setAttribute("height", String(photo.height));
    else img.removeAttribute("height");
    img.style.visibility = "";
  } else {
    img.removeAttribute("src");
    img.removeAttribute("width");
    img.removeAttribute("height");
    img.style.visibility = "hidden";
  }
  img.setAttribute("alt", "");
}

function setText(el: Element | null | undefined, text: string): void {
  if (el && el.textContent !== text) el.textContent = text;
}

// ---------------------------------------------------------------------------------------------------------------
// Photos

function setPhoto(img: HTMLImageElement | null, photo: Photo, alt = photo.alt ?? ""): void {
  if (!img) return;
  if (img.getAttribute("src") !== photo.src) img.setAttribute("src", photo.src);
  img.setAttribute("alt", alt);
  if (photo.width) img.setAttribute("width", String(photo.width));
  else img.removeAttribute("width");
  if (photo.height) img.setAttribute("height", String(photo.height));
  else img.removeAttribute("height");
}

const ratioOf = (p: Photo) => (p.width && p.height ? p.width / p.height : 4 / 3);

/** Gallery tiles: a link per photo that opens the lightbox, with the justified layout's aspect ratio. */
function renderPhotos(el: Element, photos: Photo[]): void {
  const key = JSON.stringify(photos);
  if (renderedKeys.get(el) === key) return;
  if (!cloneTemplate(el)) return;
  const label = el.getAttribute("data-open-label") ?? "";
  el.replaceChildren(
    ...photos
      .filter((p) => p && typeof p.src === "string" && p.src)
      .map((photo, i, all) => {
        const node = cloneTemplate(el)! as HTMLElement;
        node.setAttribute("href", photo.src);
        node.setAttribute("data-caption", photo.alt ?? "");
        node.removeAttribute("data-lightbox-src");
        if (node.hasAttribute("data-width")) node.setAttribute("data-width", String(photo.width ?? ""));
        if (node.hasAttribute("data-height")) node.setAttribute("data-height", String(photo.height ?? ""));
        if (node.style.getPropertyValue("--ar")) node.style.setProperty("--ar", ratioOf(photo).toFixed(4));
        if (label) node.setAttribute("aria-label", `${label} ${i + 1} / ${all.length}`);
        const img = node.querySelector("img");
        setPhoto(img, photo);
        img?.setAttribute("loading", i < 4 ? "eager" : "lazy");
        return node;
      }),
  );
  renderedKeys.set(el, key);
}

/** The home hero: one slide per photo, then a fresh slideshow. */
function renderHero(el: Element, photos: Photo[]): void {
  const key = JSON.stringify(photos);
  if (renderedKeys.get(el) === key) return;
  if (!cloneTemplate(el)) return;
  const slides = photos.filter((p) => p && p.src);
  if (!slides.length) return;
  el.replaceChildren(
    ...slides.map((photo, i) => {
      const node = cloneTemplate(el)!;
      node.classList.toggle("is-active", i === 0);
      node.setAttribute("aria-label", `${i + 1} / ${slides.length}`);
      const img = node.querySelector("img");
      setPhoto(img, photo);
      img?.setAttribute("loading", i === 0 ? "eager" : "lazy");
      img?.setAttribute("fetchpriority", i === 0 ? "high" : "low");
      return node;
    }),
  );
  renderedKeys.set(el, key);
  const root = el.closest("[data-slideshow]");
  if (root) initSlideshow(root);
}

/** The product page: the large photos and their thumbnails. */
function renderProductPhotos(el: Element, photos: Photo[]): void {
  const name = el.getAttribute("data-name") ?? "";
  const key = JSON.stringify([name, photos]);
  if (renderedKeys.get(el) === key) return;
  const stage = el.querySelector("[data-product-slides]");
  const thumbs = el.querySelector("[data-product-thumbs]");
  if (!stage || !cloneTemplate(stage, "[data-slide]")) return;
  const label = el.getAttribute("data-view-label") ?? "";
  const list = photos.filter((p) => p && p.src);
  const slides = list.map((photo, i) => {
    const node = cloneTemplate(stage, "[data-slide]")! as HTMLElement;
    node.setAttribute("href", photo.src);
    node.setAttribute("data-slide", String(i));
    node.setAttribute("data-caption", name);
    node.setAttribute("aria-label", `${label} ${i + 1} / ${list.length}`);
    node.hidden = i !== 0;
    setPhoto(node.querySelector("img"), photo, name ? `${name} — ${i + 1}` : "");
    return node;
  });
  stage.querySelectorAll("[data-slide]").forEach((n) => n.remove());
  stage.prepend(...slides);
  if (thumbs) {
    const template = cloneTemplate(thumbs);
    if (template) {
      thumbs.replaceChildren(
        ...list.map((photo, i) => {
          const node = cloneTemplate(thumbs)!;
          node.setAttribute("data-thumb", String(i));
          node.setAttribute("aria-pressed", String(i === 0));
          setPhoto(node.querySelector("img"), photo, "");
          setText(node.querySelector(".sr-only"), `${label} ${i + 1}`);
          return node;
        }),
      );
    }
    setHidden(thumbs, list.length < 2);
  }
  renderedKeys.set(el, key);
}

const galleryRenderers: Record<string, (el: Element, items: Photo[]) => void> = {
  photos: renderPhotos,
  hero: renderHero,
  product: renderProductPhotos,
};

/** `config.renderGallery`: the site's own gallery layouts; `false` falls back to kitshn-cms. */
export function renderGallery(el: Element, items: unknown[]): boolean {
  const render = galleryRenderers[el.getAttribute("data-cms-render") ?? ""];
  if (!render) return false;
  render(el, items as Photo[]);
  return true;
}

// ---------------------------------------------------------------------------------------------------------------
// Prices, stock, and products

/** Updates a `[data-price]` block: the current price, and the crossed-out regular price during a sale. */
export function fillPrice(root: Element, product: Pick<Product, "priceIls" | "regularPriceIls" | "onSale">): void {
  const block = root.matches("[data-price]") ? root : root.querySelector("[data-price]");
  if (!block) return;
  const sale = Boolean(product.onSale) && Number(product.regularPriceIls) > Number(product.priceIls);
  setText(block.querySelector("[data-price-value]"), formatIls(Number(product.priceIls) || 0));
  setText(block.querySelector("[data-price-regular-value]"), formatIls(Number(product.regularPriceIls) || 0));
  setHidden(block.querySelector("[data-price-regular]"), !sale);
  setHidden(block.querySelector("[data-price-current-label]"), !sale);
}

/** Updates sold-out badges, stock status, and Add To Cart disabled state on a product card or product page. */
export function syncProductStockUI(root: Element, product: Product): void {
  const lang = pageLang();
  const inStock = product.inStock !== false;
  const name = product[lang]?.name ?? product.en?.name ?? product.he?.name ?? "";
  for (const badge of root.querySelectorAll("[data-sold-out-badge]")) setHidden(badge, inStock);
  for (const status of root.querySelectorAll("[data-sold-out-status]")) setHidden(status, inStock);
  for (const status of root.querySelectorAll("[data-in-stock-status]")) setHidden(status, !inStock);
  const add = root.querySelector<HTMLButtonElement>("[data-add-to-cart]");
  if (add) {
    add.dataset.addToCart = product.slug;
    add.disabled = !inStock;
    add.toggleAttribute("data-sold-out", !inStock);
    if (inStock) add.removeAttribute("aria-disabled");
    else add.setAttribute("aria-disabled", "true");
    const label = inStock ? (add.dataset.label ?? "") : (add.dataset.soldOutLabel ?? add.dataset.label ?? "");
    if (label) {
      setText(add, label);
      add.setAttribute("aria-label", name ? `${label}: ${name}` : label);
    }
  }
}

/** Orders products as the shop lists them: by English name, then by id. */
function sortProducts<T extends Pick<Product, "en" | "id">>(items: readonly { item: T; index: number }[]) {
  return [...items].sort(
    (a, b) => (a.item.en?.name ?? "").localeCompare(b.item.en?.name ?? "", "en") || (a.item.id ?? 0) - (b.item.id ?? 0),
  );
}

function fillProductCard(node: Element, product: Product, position: number): void {
  const lang = pageLang();
  const href = localePath(`/product/${product.slug}/`, lang);
  node.querySelectorAll("a[data-product-link]").forEach((a) => a.setAttribute("href", href));
  const article = node.querySelector("[data-product]");
  article?.setAttribute("data-price", String(product.priceIls ?? 0));
  article?.setAttribute("data-index", String(position));
  setCardPhoto(node.querySelector("img"), product.images?.[0]);
  fillPrice(node, product);
  syncProductStockUI(node, product);
}

function renderNav(el: Element, items: NavItem[], ctx: HydrateContext, desktop: boolean): void {
  const lang = pageLang();
  const raw = Array.isArray(items) && items.length > 0 ? items : defaultNav[lang];
  const valid = raw
    .map((item, index) => ({ item, index }))
    .filter(({ item }) => item && typeof item.label === "string" && item.label.trim() && sanitizeUrl(item.href, { allowMailTel: true }));
  const list = valid.length > 0 ? valid : defaultNav[lang].map((item, index) => ({ item, index }));
  const section = (el.getAttribute("data-section") as Section | null) ?? undefined;
  renderList(el, ctx, {
    listRef: ctx.ref,
    key: JSON.stringify(list.map(({ item, index }) => [index, item.href])),
    items: list,
    fill(node, item) {
      const a = node.querySelector<HTMLAnchorElement>("a");
      if (!a) return;
      const href = sanitizeUrl(item.href, { allowMailTel: true }) ?? "/";
      if (a.getAttribute("href") !== href) a.setAttribute("href", href);
      const labelTarget = a.querySelector<HTMLElement>("[data-cms-text]") ?? a;
      setText(labelTarget, item.label);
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
    },
  });
}

const renderers: Record<string, (el: Element, value: any, ctx: HydrateContext) => void> = {
  /** Desktop header navigation links. */
  navDesktop(el, items: NavItem[], ctx) {
    renderNav(el, items, ctx, true);
  },

  /** Mobile drawer navigation links. */
  navMobile(el, items: NavItem[], ctx) {
    renderNav(el, items, ctx, false);
  },

  /** Optional social links in the footer. */
  socialLinks(el, items: NavItem[], ctx) {
    const valid = Array.isArray(items)
      ? items
          .map((item, index) => ({ item, index }))
          .filter(({ item }) => item && typeof item.label === "string" && item.label.trim() && sanitizeUrl(item.href, { allowMailTel: true }))
      : [];
    renderList(el, ctx, {
      listRef: ctx.ref,
      key: JSON.stringify(valid.map(({ item, index }) => [index, item.href])),
      items: valid,
      fill(node, item) {
        const a = node.querySelector<HTMLAnchorElement>("a");
        const href = sanitizeUrl(item.href, { allowMailTel: true });
        if (a && href) a.setAttribute("href", href);
        setText(a, item.label);
      },
    });
    setHidden(el, valid.length === 0);
  },

  /** Shop policies bullet list on ProductView and 404 product template. */
  shopPolicies(el, items: string[], ctx) {
    if (!Array.isArray(items)) return;
    const valid = items
      .map((item, index) => ({ item: typeof item === "string" ? item.trim() : "", index }))
      .filter(({ item }) => item.length > 0);
    renderList(el, ctx, {
      listRef: ctx.ref,
      key: JSON.stringify(valid.map(({ item }) => item)),
      items: valid,
      fill(node, text) {
        setText(node.querySelector("span:last-child") ?? node, text);
      },
    });
    const heading = el.previousElementSibling;
    if (heading?.hasAttribute("data-policies-heading")) setHidden(heading, valid.length === 0);
    setHidden(el, valid.length === 0);
  },

  /** The home page's alternating feature cards. */
  homeCards(el, cards: HomeCard[], ctx) {
    if (!Array.isArray(cards)) return;
    renderList(el, ctx, {
      listRef: ctx.ref,
      key: String(cards.length),
      items: cards.map((item, index) => ({ item, index })),
      fill(node, card, position) {
        node.classList.toggle("md:flex-row", position % 2 === 0);
        node.classList.toggle("md:flex-row-reverse", position % 2 === 1);
        setCardPhoto(node.querySelector("img"), card?.image);
      },
    });
  },

  /** Portfolio cards of one category (`data-category`), without `data-exclude` (resolving live category for detail pages). */
  galleryCards(el, items: Gallery[], ctx) {
    if (!Array.isArray(items)) return;
    const exclude = el.getAttribute("data-exclude");
    const self = exclude ? items.find((g) => g && g.slug === exclude) : undefined;
    const category = self?.category || el.getAttribute("data-category");
    if (self?.category && el.getAttribute("data-category") !== self.category) {
      el.setAttribute("data-category", self.category);
    }
    const shown = items
      .map((item, index) => ({ item, index }))
      .filter(({ item }) => item && item.category === category && item.slug !== exclude);
    renderList(el, ctx, {
      listRef: ctx.ref,
      key: JSON.stringify(shown.map(({ item, index }) => [index, item.slug])),
      items: shown,
      itemKey: (item) => item.slug,
      fill(node, gallery) {
        node.querySelector("a")?.setAttribute("href", localePath(`/${gallery.slug}/`, pageLang()));
        // A new gallery may have photos but no card photo yet: its first photo stands in.
        setCardPhoto(node.querySelector("img"), gallery.featuredImage?.src ? gallery.featuredImage : gallery.photos?.[0]);
      },
    });
    const section = el.closest<HTMLElement>("[data-hide-when-empty]");
    if (section) section.hidden = shown.length === 0;
  },

  /** Product cards: every product in shop order, or dynamically scored related products for `data-current-slug`. */
  productCards(el, items: Product[], ctx) {
    if (!Array.isArray(items)) return;
    const indexed = items.map((item, index) => ({ item, index })).filter(({ item }) => item && item.slug);
    const currentSlug = el.getAttribute("data-current-slug");
    const limit = Number(el.getAttribute("data-limit")) || 4;
    let shown: { item: Product; index: number }[];
    if (currentSlug) {
      const current = indexed.find(({ item }) => item.slug === currentSlug)?.item;
      const tags = new Set((current?.tags ?? []).map((t) => String(t).toLowerCase()));
      const score = (p: Product) => (p.tags ?? []).filter((t) => tags.has(String(t).toLowerCase())).length;
      shown = sortProducts(indexed)
        .filter(({ item }) => item.slug !== currentSlug)
        .map((entry, order) => ({ ...entry, order, s: score(entry.item) }))
        .sort((a, b) => b.s - a.s || a.order - b.order)
        .slice(0, limit)
        .map(({ item, index }) => ({ item, index }));
    } else {
      shown = sortProducts(indexed);
    }
    renderList(el, ctx, {
      listRef: ctx.ref,
      key: JSON.stringify(shown.map(({ item, index }) => [index, item.slug])),
      items: shown,
      itemKey: (item) => item.slug,
      fill: (node, product, position) => fillProductCard(node, product, position),
    });
    const section = el.closest<HTMLElement>("[data-hide-when-empty]");
    if (section) section.hidden = shown.length === 0;
    el.dispatchEvent(new CustomEvent("products:rendered", { bubbles: true, detail: { count: shown.length } }));
  },

  /** One product's price block. */
  price(el, product: Product) {
    if (product && typeof product === "object") fillPrice(el, product);
  },

  /** The FAQ accordion; open questions stay open. */
  faq(el, items: unknown[], ctx) {
    if (!Array.isArray(items)) return;
    const open = new Set([...el.children].map((c, i) => (c.classList.contains("is-open") ? i : -1)).filter((i) => i >= 0));
    renderList(el, ctx, {
      listRef: ctx.ref,
      key: String(items.length),
      items: items.map((item, index) => ({ item, index })),
      fill(node, _item, i) {
        const isOpen = open.has(i);
        node.classList.toggle("is-open", isOpen);
        node.classList.toggle("border-t", i > 0);
        node.classList.toggle("border-plum", i > 0);
        const button = node.querySelector("button[aria-controls]");
        const panel = node.querySelector("[role=region]");
        button?.setAttribute("id", `faq-q-${i}`);
        button?.setAttribute("aria-controls", `faq-a-${i}`);
        button?.setAttribute("aria-expanded", String(isOpen));
        panel?.setAttribute("id", `faq-a-${i}`);
        panel?.setAttribute("aria-labelledby", `faq-q-${i}`);
      },
    });
  },

  /** The YouTube facades above the footer. */
  videos(el, videos: Video[], ctx) {
    if (!Array.isArray(videos)) return;
    const lang = pageLang();
    const valid = videos
      .map((item, index) => ({ item, index }))
      .filter(({ item }) => item && parseYouTubeId(item.id));
    renderList(el, ctx, {
      listRef: ctx.ref,
      key: JSON.stringify(valid.map(({ item, index }) => [index, item.id, item.thumbnail])),
      items: valid,
      fill(node, video) {
        const id = parseYouTubeId(video.id)!;
        const title = (lang === "he" ? video.titleHe : video.titleEn) || video.titleEn || "";
        node.setAttribute("data-yt-facade", id);
        node.setAttribute("data-yt-title", title);
        node.setAttribute("aria-label", `${el.getAttribute("data-play-label") ?? ""}: ${title}`);
        const img = node.querySelector("img");
        const thumb = video.thumbnail || youTubeThumbnailUrl(id);
        if (img && img.getAttribute("src") !== thumb) img.setAttribute("src", thumb);
      },
    });
    const section = el.closest<HTMLElement>("[data-hide-when-empty]") ?? el.closest("section");
    setHidden(section, valid.length === 0);
    youTube?.refresh();
  },
};

export { renderers };
