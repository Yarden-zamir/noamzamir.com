// Build-time authoritative CMS content loader. Fetches live content from SiteDO (`/_kitshn/data/cms`) via
// `kitshn-cms/fetch`, with optional `CMS_DRAFT_ID` overlay and `CMS_FIXTURE_FILE` / `CMS_OFFLINE=1` offline support.
// Imported only by Astro build-time modules (never bundled into client JS).
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { rewriteUploadUrls } from "kitshn-cms/drafts";
import { fetchLiveCmsContent } from "kitshn-cms/fetch";
import { mergeStore, normalizeManifest, sanitizeUrl, type CmsManifest, type CmsStore } from "kitshn-cms/hydrate";
import { defaults, sections } from "./cmsConfig";
import { defaultNav, deriveEmailHref, derivePhoneHref, deriveWhatsappHref, t } from "./i18n";
import type { Category, Gallery, Lang, Pages, Product, ShopCopy, Site } from "./types";

const siteOrigin = (process.env.CMS_ORIGIN || "https://noamzamir.com").replace(/\/+$/, "");
const isPreview = process.env.CMS_PREVIEW === "1" || process.env.GITHUB_EVENT_NAME === "pull_request";
const draftId = process.env.CMS_DRAFT_ID?.trim() || undefined;
const fixturePath =
  process.env.CMS_FIXTURE_FILE?.trim() || (process.env.CMS_OFFLINE === "1" ? ".cms-cache.json" : undefined);

interface LoadedCms {
  content: CmsStore;
  manifest: CmsManifest | null;
  /** Safe to embed as `config.builtManifest`: null when a section was missing or a draft was overlaid. */
  builtManifest: CmsManifest | null;
  manifestRevision: string | null;
}

async function loadFromFile(filePath: string): Promise<LoadedCms> {
  const fullPath = resolve(process.cwd(), filePath);
  let text: string;
  try {
    text = await readFile(fullPath, "utf8");
  } catch (error) {
    const hint =
      process.env.CMS_OFFLINE === "1" && !process.env.CMS_FIXTURE_FILE
        ? " Run `node scripts/cms.mjs pull-cache` first to refresh .cms-cache.json."
        : "";
    throw new Error(`[cms] Could not read offline fixture "${fullPath}".${hint}`, { cause: error });
  }
  const parsed = JSON.parse(text) as Record<string, unknown>;
  const rawSections =
    (parsed.sections && typeof parsed.sections === "object"
      ? (parsed.sections as CmsStore)
      : parsed.content && typeof parsed.content === "object"
        ? (parsed.content as CmsStore)
        : (parsed as CmsStore)) ?? {};
  let content = mergeStore(defaults, rawSections);
  if (isPreview) content = rewriteUploadUrls(content, siteOrigin) as CmsStore;
  const manifest = parsed.manifest && typeof parsed.manifest === "object" ? normalizeManifest(parsed.manifest) : null;
  const manifestRevision = typeof parsed.manifestRevision === "string" ? parsed.manifestRevision : null;
  // A fixture matches its manifest only when every section the manifest names is present.
  const names = manifest ? Object.keys(manifest.sections ?? {}) : [];
  const complete = names.length > 0 && names.every((name) => rawSections[name] !== undefined);
  const builtManifest = complete && !draftId ? manifest : null;
  return { content, manifest, builtManifest, manifestRevision };
}

async function loadCms(): Promise<LoadedCms> {
  if (fixturePath) return loadFromFile(fixturePath);
  const res = await fetchLiveCmsContent({
    siteOrigin,
    draftId,
    rewriteUploadsOrigin: isPreview ? siteOrigin : undefined,
    defaults,
    sections,
  });
  return {
    content: res.content,
    manifest: draftId ? null : res.manifest,
    builtManifest: res.builtManifest,
    manifestRevision: res.manifestRevision,
  };
}

const loaded = await loadCms();

const rawSite = (loaded.content.site ?? {}) as Partial<Site>;
const rawPages = loaded.content.pages as Pages | undefined;
const rawGalleries = loaded.content.galleries as { items?: Gallery[] } | Gallery[] | undefined;
const rawProducts = loaded.content.products as { items?: Product[] } | Product[] | undefined;

if (!rawSite.brand?.nameHe && !rawSite.brand?.nameEn) {
  throw new Error(
    `[cms] Missing authoritative "site" content from ${fixturePath ? fixturePath : siteOrigin}. Seed SiteDO or pull a cache with \`node scripts/cms.mjs pull-cache\`.`,
  );
}
if (!rawPages?.home) {
  throw new Error(
    `[cms] Missing authoritative "pages" content from ${fixturePath ? fixturePath : siteOrigin}.`,
  );
}

export const cmsBuildMeta: {
  readonly manifest: CmsManifest | null;
  /** Null after a partial fetch or a draft overlay, so clients never skip a live fetch they need. */
  readonly builtManifest: CmsManifest | null;
  readonly manifestRevision: string | null;
  readonly isPreview: boolean;
} = {
  manifest: loaded.manifest,
  builtManifest: loaded.builtManifest,
  manifestRevision: loaded.manifestRevision,
  isPreview,
};

function normalizeShopCopy(raw: Partial<ShopCopy> | undefined, lang: Lang): ShopCopy {
  const s = t(lang);
  return {
    title: raw?.title?.trim() || s.shop,
    paragraphs: Array.isArray(raw?.paragraphs) ? raw.paragraphs.filter((p) => typeof p === "string") : [],
    policiesTitle: raw?.policiesTitle?.trim() || s.shopPolicies,
    policies: Array.isArray(raw?.policies) ? raw.policies.filter((p) => typeof p === "string") : [...s.policies],
    checkoutLead: raw?.checkoutLead?.trim() || s.checkoutLead,
    metaDescription: raw?.metaDescription?.trim() || s.shopMetaDescription,
  };
}

const rawBrand = rawSite.brand!;
const rawContact = rawSite.contact!;

export const site: Site = {
  brand: {
    ...rawBrand,
    footerNote: {
      en: rawBrand.footerNote?.en?.trim() || t("en").footerNote,
      he: rawBrand.footerNote?.he?.trim() || t("he").footerNote,
    },
  },
  contact: {
    ...rawContact,
    contactTitle: {
      en: rawContact.contactTitle?.en?.trim() || t("en").contactMe,
      he: rawContact.contactTitle?.he?.trim() || t("he").contactMe,
    },
    phoneHref: derivePhoneHref(rawContact.phoneDisplay, rawContact.phoneHref),
    emailHref: deriveEmailHref(rawContact.email, rawContact.emailHref),
    whatsappHref: deriveWhatsappHref(rawContact.whatsappNumber, rawContact.whatsappHref),
    mapsHref: sanitizeUrl(rawContact.mapsHref, { allowMailTel: true }) ?? "",
    socialLinks: Array.isArray(rawContact.socialLinks)
      ? rawContact.socialLinks
          .map((l) => ({ label: l?.label?.trim() ?? "", href: sanitizeUrl(l?.href, { allowMailTel: true }) ?? "" }))
          .filter((l) => Boolean(l.label && l.href))
      : [],
  },
  videos: Array.isArray(rawSite.videos) ? rawSite.videos : [],
  nav: {
    en: (() => {
      const valid = (rawSite.nav?.en ?? [])
        .map((item) => ({ label: item?.label?.trim() ?? "", href: sanitizeUrl(item?.href, { allowMailTel: true }) ?? "" }))
        .filter((item) => Boolean(item.label && item.href));
      return valid.length ? valid : defaultNav.en;
    })(),
    he: (() => {
      const valid = (rawSite.nav?.he ?? [])
        .map((item) => ({ label: item?.label?.trim() ?? "", href: sanitizeUrl(item?.href, { allowMailTel: true }) ?? "" }))
        .filter((item) => Boolean(item.label && item.href));
      return valid.length ? valid : defaultNav.he;
    })(),
  },
};

export const pages: Pages = {
  ...rawPages,
  shop: {
    en: normalizeShopCopy(rawPages.shop?.en, "en"),
    he: normalizeShopCopy(rawPages.shop?.he, "he"),
  },
};

export const galleries: Gallery[] = Array.isArray(rawGalleries)
  ? rawGalleries
  : Array.isArray(rawGalleries?.items)
    ? rawGalleries.items
    : [];

export const products: Product[] = Array.isArray(rawProducts)
  ? rawProducts
  : Array.isArray(rawProducts?.items)
    ? rawProducts.items
    : [];

export function galleriesIn(category: Category): Gallery[] {
  return galleries.filter((g) => g.category === category);
}

/** The key of a category's intro in the "pages" content section. */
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
  (a, b) => (a.en?.name ?? "").localeCompare(b.en?.name ?? "", "en") || (a.id ?? 0) - (b.id ?? 0),
);

export function relatedProducts(product: Product, count = 4): Product[] {
  const tags = new Set((product.tags ?? []).map((t) => t.toLowerCase()));
  const score = (p: Product) => (p.tags ?? []).filter((t) => tags.has(t.toLowerCase())).length;
  return productsByDefault
    .filter((p) => p.slug !== product.slug)
    .map((p, index) => ({ p, index, s: score(p) }))
    .sort((a, b) => b.s - a.s || a.index - b.index)
    .slice(0, count)
    .map(({ p }) => p);
}
