# Architecture & Design Specification — noamzamir.com

## Goal

Serve [noamzamir.com](https://noamzamir.com/) ("Noam Zamir — Make your house a Home") as a fast, zero-server **kitshn Active Site** preserving the brand identity, visual style, photography, and full bilingual (Hebrew RTL default + English LTR) catalog, while keeping `SiteDO` + R2 as the single authoritative source of truth for all site content and uploaded media.

## Technology Stack

- **Framework**: Astro 7 (`output: "static"`, Vite 8, `compressHTML: true` for lossless inline whitespace) + TypeScript 7 (strict)
- **Type checking**: `npm run check` runs `astro sync` and `tsc --noEmit --runExternalCode`; `@astrojs/ts-content-mapper` (in `tsconfig.json`) checks `.astro` files.
- **Styling**: Tailwind CSS v4 (`@tailwindcss/vite`) + custom CSS tokens in `src/styles/global.css`, plus `kitshn-cms/widgets.css` on public pages (with full `kitshn-cms/styles.css` loaded statically on `/admin/` and lazily on public pages only for signed-in owners, `?draft=`, or PR previews), themed with `--cms-accent: #5F0F40` and `--cms-accent-2: #007A60`. Google Fonts load non-render-blocking via `rel="preload"` + `media="print" onload="this.media='all'"`.
- **Shared CMS core**: [`kitshn-cms`](https://github.com/Yarden-zamir/kitshn-cms), pinned by commit in `package.json`. Supplies build-time fetching (`kitshn-cms/fetch`), live hydration + `postMessage` preview receiver (`kitshn-cms/hydrate`), versioned drafts + submissions (`kitshn-cms/drafts`), inline editor + Content Studio + inbox (`kitshn-cms/editor`), Active Site client (`kitshn-cms/client`), and slideshow/lightbox/YouTube facade widgets (`kitshn-cms/widgets`).
- **Interactivity**: `src/scripts/cmsBoot.ts` is the client entry for every public page. Site scripts cover the FAQ accordion, mobile menu drawer, shop cart drawer & sorting, `404.html` dynamic new-item mounting (`src/scripts/newItemPage.ts`), and contact/order forms.
- **Navigation speed**: `public/_headers` sets long-lived `Cache-Control` headers for `/_astro/*`, `/images/*`, and `/favicon.*`. Astro hover prefetch and Chromium speculation rules (`BaseLayout.astro`) skip `/admin` and `/_kitshn/` (`src/components/PrefetchGuard.astro`). `/sw.js` (`src/pages/sw.js.ts`) caches `/_astro/*` and `/images/*` across deploys, caches query-free public HTML in a deterministic per-build cache keyed by Git SHA + `cmsBuildMeta.manifestRevision`, delays background `PRECACHE` (top-level Hebrew pages + `/404.html`) by 3s after load+idle (1 URL at a time, skipped on `?draft=` and preview builds), answers a non-HTML network 404 for a page with this build's `/404.html` (status 404, never stored under the missed path, so a new Studio gallery/product mounts and a later deploy's real page is never shadowed; kitshn serves its SPA fallback only to `Sec-Fetch-Mode: navigate`, which a worker's `fetch` does not send), and always bypasses `/_kitshn/`, `/admin`, `?draft=...`, and query-string HTML requests.
- **Hosting & Storage**: kitshn v3 Active Site (`kitshn.recipe.ts`) on `place-edge` (Cloudflare R2 static output + uploads, `SiteDO` SQLite collections via `/_kitshn/sdk.js`).
- **CI/CD & Backups**: `.github/workflows/kitshn.yml` deploys `main` and pull request previews through `Yarden-zamir/kitshn/.github/workflows/kitshn-deploy.yml@main` (`npm-cache: true`). `.github/workflows/cms-backup.yml` runs daily at 03:00 UTC to export `cms` + `cms_drafts` via `node scripts/cms.mjs export cms-backup.json` and store a 90-day Actions artifact.

## Single Source of Truth (`SiteDO` + R2)

No mutable site copy lives in Git (`src/data/` does not exist). Content flows in one direction from `SiteDO`:

1. **Storage collections (`kitshn.recipe.ts`)**:
   - `cms` (`read: view`, writes `control`): atomic `manifest` row pointing to immutable `sec-<id>-<stamp>` rows for the 4 authoritative sections: `site`, `pages`, `galleries`, `products`.
   - `cms_drafts` (`read: view`, writes `control`, indexed on `id`): public draft metadata rows (`draft-<slug>`) pointing to immutable `dsec-<slug>-<sec>-<stamp>` section rows (or inline `sections`), plus optional `code` metadata (`branch`, `pullRequest`, `previewUrl`).
   - `cms_submissions` (`read/create/update/delete: control`, indexed on `draftId`): agent/CLI draft proposals reviewed and applied to drafts in `/admin/#drafts`.
   - `inquiries` & `orders` (`create: view` rate-limited 5/300s, read/update/delete `control`): public contact form messages and shop order requests.
   - `uploads` (R2, `/_kitshn/uploads/<id>`, `read: view`, create/delete `control`): photos resized to at most 1600 px (HEIC converted to WebP/JPEG in browser).
2. **Build-time fetch (`src/lib/data.ts`)**:
   - Calls `fetchLiveCmsContent` from `kitshn-cms/fetch` against `CMS_ORIGIN` (default `https://noamzamir.com`), optionally overlaying `CMS_DRAFT_ID`.
   - Supports offline builds via `CMS_FIXTURE_FILE` or `CMS_OFFLINE=1` (`.cms-cache.json` populated by `node scripts/cms.mjs pull-cache`).
   - Fails the build if authoritative `site` or `pages` data is absent, preventing an empty build from replacing production.
   - Preserves navigation via `defaultNav` (`src/lib/i18n.ts`) if `site.nav` is omitted after a Studio edit.
3. **Client hydration (`src/lib/cmsConfig.ts`, `src/scripts/cmsBoot.ts`)**:
   - `cmsConfig.ts` derives empty structural defaults via `createEmptyStore(sections)` — zero site copy is bundled into client JS, and `authoritative: true` hides destructive "Reset to built-in default" controls.
   - When served without a kitshn backend (static preview / PR preview before `postMessage`), `hydrateCms` detects zero overrides and leaves the built HTML untouched.
   - On live `noamzamir.com`, non-preview pages embed `<meta name="kcms-built-manifest">` (only when the build fetched every section and overlaid no draft, from `fetchLiveCmsContent().builtManifest`) so `hydrateCms` skips all section fetches when live `cms/manifest` still matches the build (except on `404.html`, where dynamic new-item mounting reads live sections). When live content changes, `hydrateCms` fetches changed sections, caches published overrides in `sessionStorage`, and overlays `?draft=<slug>` when present. Anonymous visitors get a lightweight footer login link (`/_kitshn/login?next=<current page>`) with 0 bytes of `kitshn-cms/editor` or Studio CSS. If the Studio stylesheet fails twice (10s timeout, one cache-busted retry), the owner sees a small reload notice instead of an unstyled editor.

## PR Preview `<iframe>` Bridge

Pull request builds detect `CMS_PREVIEW=1` or `GITHUB_EVENT_NAME=pull_request` in both `astro.config.mjs` (`PUBLIC_CMS_PREVIEW=1`) and `src/lib/data.ts`:

- Build-time `fetchLiveCmsContent` runs with `rewriteUploadsOrigin: "https://noamzamir.com"` so `/_kitshn/uploads/<id>` paths resolve against production R2 even on an isolated preview host.
- Client runtime enables `previewMode` (via `PUBLIC_CMS_PREVIEW === "1"` or PR hostname pattern) so the preview does not write to its own empty preview `SiteDO` and skips registering `/sw.js`.
- Standalone visitors on a PR preview see a quiet banner linking to `productionAdminUrl` (`https://noamzamir.com/admin/`).
- Embedded inside the production Studio's **Live Redesign Preview** `<iframe>`, `connectPreviewReceiver` validates both `event.source === window.parent` and exact `event.origin` against `TRUSTED_PREVIEW_ORIGINS` (`https://noamzamir.com`, `https://noamzamir.yarden-zamir.com`, `http://127.0.0.1:4321`, `http://localhost:4321` — never `"*"`), rewrites upload paths against `baseOrigin`, and calls `runtime.apply(merged, "preview")`. `src/scripts/cmsRender.ts` and `updateCartCatalog` re-render lists, galleries, prices, videos, and cart metadata immediately.

## CLI Helper (`scripts/cms.mjs`)

Zero-dependency Node 20+ CLI (`npm run cms -- <cmd>`):

| Command | Purpose |
| --- | --- |
| `export [out.json]` | Exports live `cms` + resolved `cms_drafts` over public HTTPS (used by `cms-backup.yml`) |
| `list-drafts [--json]` | Lists open public drafts, linked PR previews, and `/?draft=<slug>` links |
| `pull-cache [out.json]` | Saves live `cms` to `.cms-cache.json` for `CMS_OFFLINE=1` dev/builds |
| `draft-set ...` | Creates or updates a `cms_drafts` draft via `kitshn op site.rows_mutate` (`ifVersion` checked, immutable `dsec-*` rows) |
| `submit ...` | Submits a section proposal to `cms_submissions` via `kitshn op site.rows_mutate` |

## Visual Identity

### Color Palette
- `--color-plum`: `#5F0F40` (primary brand — nav links, Read More CTA, portfolio card title bands, Sale badge, Contact footer background, FAQ accordion border)
- `--color-plum-dark`: `#470A30` (hover/active plum)
- `--color-orange`: `#E36414` (home section headings, detail gallery page titles & rule, product titles, pre-footer video rule)
- `--color-teal`: `#02C39A` (top-level page titles & rule, primary pill CTAs, FAQ headers, Add to Cart & Send buttons)
- `--color-teal-dark`: `#02A884` (hover/active teal)
- `--color-whatsapp`: `#25D366` (WhatsApp quick-action CTA)
- `--color-surface`: `#F2F2F2` (home alternating card text panels)
- `--color-bg`: `#FFFFFF` · `--color-ink`: `#1F1F1F` · `--color-muted`: `#666666`

### Typography
- Headings & English Navigation: `Montserrat` (400, 500, 600, 700)
- Body & Hebrew UI/Headings: `Assistant` (400, 600, 700 — Hebrew + Latin)

## Route Structure (Hebrew RTL default + English LTR)

Hebrew lives at `/` and every route has an English twin under `/en/`, linked by header flags and `<link rel="alternate" hreflang="...">` (`x-default` points to Hebrew):

| Page | Hebrew (RTL, default) | English (LTR) |
| --- | --- | --- |
| Home | `/` | `/en/` |
| About | `/about/` | `/en/about/` |
| Projects | `/projects/` | `/en/projects/` |
| Custom Made | `/custom-made/` | `/en/custom-made/` |
| Special Projects | `/special-projects/` | `/en/special-projects/` |
| My Home / הבית על הואדי | `/my-home/` | `/en/my-home/` |
| FAQ | `/faq/` | `/en/faq/` |
| Shop | `/shop/` | `/en/shop/` |
| Product detail | `/product/[slug]/` | `/en/product/[slug]/` |
| Gallery detail | `/[slug]/` | `/en/[slug]/` |
| Content Studio, Drafts & Inbox (`control`) | `/admin/` | `/admin/?lang=en` |

A gallery or product added in Studio (or in a `?draft=<slug>` preview) has no prebuilt HTML until the next build. `spa: { fallback: "404.html" }` serves the not-found page (`noindex`) to navigations (and `/sw.js` serves the same page to returning visitors whose worker-made request kitshn answers with a plain-text 404) and `src/scripts/newItemPage.ts` mounts the item template dynamically from `runtime.store`. Legacy Hebrew percent-encoded URLs and `/he/*` paths redirect via `public/_redirects`.
