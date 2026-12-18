# Architecture & Design Specification — noamzamir.com

## Goal

Rebuild [noamzamir.com](https://noamzamir.com/) ("Noam Zamir — Make your house a Home") as a fast, modern, zero-server **kitshn Active Site** preserving the exact brand identity, visual style, color palette, typography, original photography, and full bilingual (English LTR + Hebrew RTL) content, while applying high-upside modern polish and fixing layout defects from the legacy WordPress/Elementor site.

## Technology Stack

- **Framework**: Astro 7 (`output: "static"`, Vite 8, `compressHTML: true` to keep Astro 5's lossless whitespace) + TypeScript 7 (strict)
- **Type checking**: `npm run check` runs `astro sync` and `tsc --noEmit --runExternalCode`; `@astrojs/ts-content-mapper` (registered in `tsconfig.json`) lets TypeScript 7 check `.astro` files. `astro check` does not support TypeScript 7.
- **Styling**: Tailwind CSS v4 (`@tailwindcss/vite`) + custom CSS tokens in `src/styles/global.css`, plus `kitshn-cms/styles.css` branded with `--cms-accent: #5F0F40` and `--cms-accent-2: #02C39A`
- **Shared content core**: [`kitshn-cms`](https://github.com/Yarden-zamir/kitshn-cms), pinned to a commit in `package.json`. It supplies the Active Site client (`kitshn-cms/client`), the live content hydrator, the owner editor and Content Studio, the Messages & Orders inbox, and the slideshow, lightbox and YouTube facade widgets.
- **Interactivity**: `src/scripts/cmsBoot.ts` is the one client entry of every public page: widgets, published content edits, and the editor. Site-specific scripts cover the FAQ accordion, mobile menu drawer, shop cart drawer & sorting, and the contact and order forms.
- **Navigation speed**: Astro prefetches a hovered link's page, and Chrome-family browsers prerender it (speculation rules in `BaseLayout.astro`). `/sw.js` (`src/pages/sw.js.ts`, registered by `cmsBoot.ts` once the page is idle) serves `/_astro/*` and `/images/*` from a cache that outlives deploys and public pages from a per-build cache that refreshes in the background, and warms the main Hebrew pages. None of these touch `/admin` or `/_kitshn/` (`src/components/PrefetchGuard.astro` opts runtime links out of Astro's prefetch).
- **Hosting & Backend**: kitshn v3 Active Site (`kitshn.recipe.ts`) on `place-edge` (Cloudflare R2 + SiteDO SQLite via `/_kitshn/sdk.js`)
- **Build & Runtime**: Node 24 (`npm ci && npm run build`) so `kitshn deploy` builds cleanly both locally and in GitHub Actions without extra toolchains.

## Visual Identity (Faithful to Original)

### Color Palette
- `--color-plum`: `#5F0F40` (primary brand — nav links, Read More CTA, portfolio card title bands, Sale badge, Contact footer background, FAQ accordion border)
- `--color-plum-dark`: `#470A30` (hover/active shade for plum elements)
- `--color-orange`: `#E36414` (home section headings, detail gallery page titles & divider rule, shop product titles, pre-footer video divider rule)
- `--color-teal`: `#02C39A` (top-level page titles & divider rule, primary pill CTAs, FAQ accordion headers, Add to Cart & Send buttons)
- `--color-teal-dark`: `#02A884` (hover/active shade for teal buttons)
- `--color-whatsapp`: `#25D366` (header WhatsApp quick-action icon button)
- `--color-surface`: `#F2F2F2` (home alternating split-panel card text background)
- `--color-bg`: `#FFFFFF` (page canvas)
- `--color-ink`: `#1F1F1F` (body copy)
- `--color-muted`: `#666666` (secondary captions, strikethrough prices)

### Typography
- Headings & English Navigation: `Montserrat` (weights 400, 500, 600, 700)
- Body & Hebrew UI/Headings: `Assistant` (weights 400, 600, 700 — Hebrew + Latin)
- Loaded cleanly via Google Fonts with `display=swap` and proper fallbacks.

### Clear-Upside Visual Polish (Same Visual Style)
1. **Responsive mobile layout**: Fix horizontal text clipping and overflow present on the legacy mobile home page; add a crisp slide-down/drawer mobile menu with language toggle and WhatsApp CTA.
2. **Aligned Contact Footer Form**: Row 1 (`Name*`, `Email*`, `Phone`) spans 3 equal columns aligned flush with Row 2 (`Message` + `Send`), removing the awkward right-side gap on desktop while stacking cleanly on mobile.
3. **YouTube Facade Previews**: Replace heavy black iframe rectangles above the footer with instant-loading local 16:9 thumbnails (`yt-UkWJHDQVPkE.jpg`, `yt-LdQDho2PmDo.jpg`, cropped free of letterbox and pillar bars), crisp title overlays, and centered play buttons; `kitshn-cms` `initYouTubeFacades` loads the YouTube `nocookie` player on click.
4. **Modern Lightbox**: Every gallery image opens in the `kitshn-cms` lightbox with keyboard navigation (`←`, `→`, `Esc`), touch swipe, zoom, image counter (`3 / 18`), caption, and preloading.
5. **Justified/Responsive Masonry Galleries**: Crisp rounded (`8px`) photo tiles using real image aspect ratios (`width` / `height` attributes on every `<img>`) for zero CLS and smooth hover elevation.
6. **Clean Punctuation & Bilingual Completeness**: Fix stray RTL/LTR punctuation artifacts (e.g., `.Each project...`, `...Each piece...`) and add full Hebrew support for the Shop and Product pages (`/shop/`, `/product/<slug>/`) alongside English (`/en/shop/`, `/en/product/<slug>/`).
7. **Card & Button Micro-interactions**: Subtle hover scale on portfolio & product photos, smooth shadow elevation, accessible focus rings, and `prefers-reduced-motion` support.

## Route Structure (Hebrew RTL default + English LTR)

Hebrew is the default language: every Hebrew route lives at the root and has an English twin under `/en/`. The header flag switcher and `<link rel="alternate" hreflang="...">` connect the twins, and `hreflang="x-default"` points at the Hebrew page.

| Page | Hebrew (RTL, default) | English (LTR) |
| --- | --- | --- |
| Home | `/` | `/en/` |
| About | `/about/` | `/en/about/` |
| Projects (8 homes) | `/projects/` | `/en/projects/` |
| Custom Made (9 categories) | `/custom-made/` | `/en/custom-made/` |
| Special Projects (3 projects) | `/special-projects/` | `/en/special-projects/` |
| My Home / הבית על הואדי | `/my-home/` | `/en/my-home/` |
| FAQ | `/faq/` | `/en/faq/` |
| Shop (8 products) | `/shop/` | `/en/shop/` |
| Product detail | `/product/[slug]/` | `/en/product/[slug]/` |
| Gallery/Post detail (20 items) | `/[slug]/` | `/en/[slug]/` |
| Content Studio + Messages & Orders inbox (kitshn control) | `/admin/` | `/admin/?lang=en` |

A gallery or product the owner adds in the Content Studio has no prebuilt page until the next build. The recipe's `spa: { fallback: "404.html" }` serves the not-found page (`noindex`, Hebrew by default and English for an `/en/` address) for a missed page, and `src/scripts/newItemPage.ts` renders the new item there when the address names one. Any other missed address shows the site's own "Page not found".

Legacy Hebrew percent-encoded URLs, every former `/he/...` address (`/he/*` → `/:splat`) and the zero-width-space `/wooden-bathtubs%E2%80%8B/` URL are mapped via `public/_redirects` so old bookmarks keep working.

## Active Site Features (`/_kitshn/sdk.js` through `kitshn-cms`)

- **Contact Form (`#contact` in footer)**: `submitCollectionRow("inquiries", …)` from `kitshn-cms/client`. Inline validation, submitting state, confirmation, rate-limit handling, and a fallback to WhatsApp / email when the Active Site runtime is unavailable (a static preview). The fallback uses the published contact details.
- **Shop Cart & Order Request**: Persistent client-side cart (`localStorage`) with slide-over cart drawer, quantity controls, item removal, and a checkout form that calls `submitCollectionRow("orders", …)` with `itemsJson` and `totalIls` (plus a one-click WhatsApp order summary). Published product edits update the cart's names and prices, and new products become orderable.
- **Owner login**: `<span data-cms-auth-slot>` at the end of the footer's credit line. Visitors see a quiet "Owner Login" / "כניסת מנהל"; a Member with `control` sees "Edit Site" / "עריכת אתר" and the floating owner toolbar (Edit Page, Content Studio, Inbox, Sign Out).
- **Inline editing**: Edit Page outlines every `data-cms-text`, `data-cms-paragraphs`, `data-cms-image`, `data-cms-href` and `data-cms-gallery` element. Text opens a popover with a live preview; photos and galleries open the Studio on that field. Save & Publish writes the changed sections.
- **Content Studio (`/admin/`, or a modal on any page)**: `mountCmsStudio` renders forms from `src/lib/cmsConfig.ts` and the Messages & Orders inbox (status `new` / `replied` / `archived`, email and WhatsApp replies, parsed order lines). Visitors without `control` see a sign-in gate.

## Content Editing (`kitshn-cms`)

The data files in `src/data/` are the defaults and build every page. Published edits live in kitshn KV and patch the pages after load:

| KV key | Holds |
| --- | --- |
| `cms-manifest` | The published section ids; public pages read it first and then only the sections it lists |
| `cms-sec-site` | Brand, logo, contact details, the videos above the footer |
| `cms-sec-pages` | Home (hero slideshow, welcome, feature cards), About (text, portraits, workshop gallery), the three category intros, My Home (text + photos), FAQ |
| `cms-sec-galleries` | All galleries: slug, category, card photo, EN/HE title and paragraphs, photos. New galleries appear on their category page |
| `cms-sec-products` | All products: slug, EN/HE name, description, shipping, lead time, prices, sale, stock, specifications, photos |

- `src/lib/cmsConfig.ts` holds the schema, the defaults and the inbox collections. Every field edits something a visitor sees.
- Elements carry `data-cms-*` references such as `pages:home.en.welcomeTitle` or `galleries:items[slug=wooden-sinks].photos`.
- `src/scripts/cmsRender.ts` re-renders what attributes cannot express: the hero slideshow, justified galleries, product photos, home cards, portfolio and product cards, prices, the FAQ and the videos. A list clones the first item the page was built with, so the markup stays defined once in the Astro components.
- Photos uploaded in the editor are resized to at most 1600 px and stored with `kitshn.upload` (`/_kitshn/uploads/<id>`).
- With `live: true`, open pages follow published edits without a reload.

## Data Architecture

All scraped site content and optimized local WebP image metadata live in `src/data/`:
- `src/data/site.json`: Brand, navigation, footer contact info and videos (EN + HE)
- `src/lib/i18n.ts`: UI labels (EN + HE), path helpers for the Hebrew `/` ↔ English `/en/` twins, and the strings browser scripts receive
- `src/data/pages.json`: Home (hero slides, welcome, 5 split cards), About, Projects intro, Custom Made intro, Special Projects intro, My Home (story + 38 photos), FAQ (intro + Q&A items) — both EN & HE
- `src/data/galleries.json`: All 20 bilingual gallery entries (9 Custom Made, 8 Projects, 3 Special Projects) with paired EN/HE titles, intros, featured images, and full ordered photo lists with `src`, `width`, `height`, `alt`
- `src/data/products.json`: All 8 shop products with EN + HE translations, regular/sale prices (ILS ₪), wood type, dimensions, shipping, lead time, a short description, tags, and full image galleries
- `src/lib/cmsConfig.ts`: The content editor's schema over these files (see Content Editing)
