# Architecture & Design Specification — noamzamir.com

## Goal

Rebuild [noamzamir.com](https://noamzamir.com/) ("Noam Zamir — Make your house a Home") as a fast, modern, zero-server **kitshn Active Site** preserving the exact brand identity, visual style, color palette, typography, original photography, and full bilingual (English LTR + Hebrew RTL) content, while applying high-upside modern polish and fixing layout defects from the legacy WordPress/Elementor site.

## Technology Stack

- **Framework**: Astro 5 (`output: "static"`) + TypeScript (strict)
- **Styling**: Tailwind CSS v4 (`@tailwindcss/vite`) + custom CSS tokens in `src/styles/global.css`
- **Interactivity**: Lightweight, zero-dependency TypeScript client modules (Hero slideshow, Photo lightbox, Lazy YouTube facade, FAQ accordion, Mobile menu drawer, Shop cart drawer & sorting, Active Site SDK integration for Contact Form, Shop Order Checkout, and `/admin/` inbox)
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
3. **YouTube Facade Previews**: Replace heavy black iframe rectangles above the footer with instant-loading local thumbnail previews (`yt-UkWJHDQVPkE.jpg`, `yt-LdQDho2PmDo.jpg`), crisp title overlays, and centered play buttons that hydrate the YouTube `nocookie` iframe on click.
4. **Modern Lightbox**: Every gallery image opens in a smooth full-screen lightbox with keyboard navigation (`←`, `→`, `Esc`), touch swipe, image counter (`3 / 18`), caption, and preloading.
5. **Justified/Responsive Masonry Galleries**: Crisp rounded (`8px`) photo tiles using real image aspect ratios (`width` / `height` attributes on every `<img>`) for zero CLS and smooth hover elevation.
6. **Clean Punctuation & Bilingual Completeness**: Fix stray RTL/LTR punctuation artifacts (e.g., `.Each project...`, `...Each piece...`) and add full Hebrew support for the Shop and Product pages (`/he/shop/`, `/he/product/<slug>/`) in addition to English.
7. **Card & Button Micro-interactions**: Subtle hover scale on portfolio & product photos, smooth shadow elevation, accessible focus rings, and `prefers-reduced-motion` support.

## Route Structure (Bilingual EN LTR + HE RTL)

Every English route has a direct Hebrew twin (and vice versa), wired directly into the header flag switcher and `<link rel="alternate" hreflang="...">`:

| Page | English (LTR) | Hebrew (RTL) |
| --- | --- | --- |
| Home | `/` | `/he/` |
| About | `/about/` | `/he/about/` |
| Projects (8 homes) | `/projects/` | `/he/projects/` |
| Custom Made (9 categories) | `/custom-made/` | `/he/custom-made/` |
| Special Projects (3 projects) | `/special-projects/` | `/he/special-projects/` |
| My Home / הבית על הואדי | `/my-home/` | `/he/my-home/` |
| FAQ | `/faq/` | `/he/faq/` |
| Shop (8 products) | `/shop/` | `/he/shop/` |
| Product detail | `/product/[slug]/` | `/he/product/[slug]/` |
| Gallery/Post detail (20 items) | `/[slug]/` | `/he/[slug]/` |
| Owner Inbox (kitshn control) | `/admin/` | `/admin/` |

Legacy Hebrew percent-encoded URLs and the zero-width-space `/wooden-bathtubs%E2%80%8B/` URL are mapped via `public/_redirects` so old bookmarks keep working.

## Active Site Features (`/_kitshn/sdk.js`)

- **Contact Form (`#contact` in footer)**: Submits to `kitshn.collection("inquiries").add(...)`. Includes inline validation, optimistic submitting state, confirmation feedback, rate-limit handling (429), and a graceful fallback button to send directly via WhatsApp / Email if `/_kitshn/sdk.js` is unavailable (e.g., static file preview).
- **Shop Cart & Order Request**: Persistent client-side cart (`localStorage`) with slide-over cart drawer, quantity controls, item removal, and an Order / Inquiry Checkout form submitting to `kitshn.collection("orders").add(...)` (plus optional one-click WhatsApp order summary prefill).
- **Owner Inbox (`/admin/`)**: Checks `await kitshn.me()`. If not signed in with `control`, shows a clean sign-in button (`kitshn.login()`). When authorized (`canControl`), lists incoming `inquiries` and `orders` with status toggles (`new` → `replied` → `archived`) using optimistic revision checks (`ifRevision`).

## Data Architecture

All scraped site content and optimized local WebP image metadata live in `src/data/`:
- `src/data/site.json`: Brand, navigation, footer contact info and videos (EN + HE)
- `src/lib/i18n.ts`: UI labels (EN + HE), path helpers for the `/` ↔ `/he/` twins, and the strings browser scripts receive
- `src/data/pages.json`: Home (hero slides, welcome, 5 split cards), About, Projects intro, Custom Made intro, Special Projects intro, My Home (story + 38 photos), FAQ (intro + Q&A items) — both EN & HE
- `src/data/galleries.json`: All 20 bilingual gallery entries (9 Custom Made, 8 Projects, 3 Special Projects) with paired EN/HE titles, intros, featured images, and full ordered photo lists with `src`, `width`, `height`, `alt`
- `src/data/products.json`: All 8 shop products with EN + HE translations, regular/sale prices (ILS ₪), wood type, dimensions, shipping & policies, tags, and full image galleries
