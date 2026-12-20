# noamzamir.com

The bilingual (Hebrew RTL at `/` and English LTR at `/en/`) website of Noam Zamir — handcrafted woodwork from reclaimed wood. Live at [noamzamir.com](https://noamzamir.com/).

The site is a static Astro 7 build running as a [kitshn](https://kitshn.com/install/) Active Site on `place-edge`. All mutable content, public drafts, uploaded photos, contact messages, and shop orders live in kitshn `SiteDO` and R2 — Git stores code, layout, and schemas only. The content editor, drafts workflow, PR preview bridge, inbox, and widgets come from [kitshn-cms](https://github.com/Yarden-zamir/kitshn-cms).

See [ARCHITECTURE.md](ARCHITECTURE.md) for routes, storage, and preview architecture, [kitshn.md](kitshn.md) for hosting details, and [CLAUDE.md](CLAUDE.md) for agent instructions.

## Develop

Requires Node 22.23.4 or later (CI builds with Node 24).

```sh
npm ci
npm run dev      # http://localhost:4321 (fetches live content from https://noamzamir.com)
npm run build    # writes dist/ from live https://noamzamir.com CMS content
npm run check    # astro sync, then TypeScript 7 over .ts and .astro files
```

### Offline and draft builds

```sh
node scripts/cms.mjs pull-cache                # save live content to .cms-cache.json (gitignored)
CMS_OFFLINE=1 npm run dev                      # develop without network access
CMS_OFFLINE=1 npm run build                    # build from .cms-cache.json
CMS_DRAFT_ID=spring-update npm run build       # build with a cms_drafts overlay
CMS_PREVIEW=1 npm run build                    # build with PR preview mode + rewritten upload URLs
```

### Local Active Site runtime

`npm run dev` and `npm run preview` serve static pages without `/_kitshn/sdk.js`, so forms fall back to WhatsApp and email links and built HTML stays intact. To exercise the Active Site collections, drafts, editor, and inbox locally, install [kitshn](https://kitshn.com/install/) and run:

```sh
kitshn check                                   # validate kitshn.recipe.ts
kitshn try                                     # build and serve with the local Active Site runtime
KITSHN_TRY_AS=anonymous kitshn try             # visitor view: footer "Owner Login", writes refused
KITSHN_TRY_AS=owner kitshn try                 # owner view: toolbar, drafts, inline editing, /admin/
```

## Layout

| Path | Holds |
| --- | --- |
| `src/lib/data.ts` | Build-time loader calling `fetchLiveCmsContent` from `kitshn-cms/fetch` (plus offline cache/fixture support) |
| `src/lib/cmsConfig.ts` | Editor schema, empty structural defaults (`createEmptyStore`), drafts config, and trusted preview origins |
| `src/lib/i18n.ts` | UI strings (EN + HE), static navigation fallback (`defaultNav`), and `/` ↔ `/en/` path helpers |
| `src/views/` | One view per page type; each takes `lang` |
| `src/pages/` | Hebrew routes at `/`, English twins under `/en/`, `/admin/` Studio, `/404.html`, and `/sw.js` |
| `src/components/` | Header, footer with contact form and owner login, cart drawer, hero, galleries, cards, prices |
| `src/scripts/` | Client code: `cmsBoot.ts`, `cmsRender.ts`, `adminStudio.ts`, `newItemPage.ts`, contact form, cart |
| `scripts/cms.mjs` | Zero-dependency CLI helper to export backups, list drafts, pull local cache, and stage drafts/submissions |
| `public/` | Bundled optimized site images (`public/images/`), favicon, and `_redirects` for old Hebrew and `/he/` URLs |
| `.github/workflows/` | `kitshn.yml` (deploy + PR previews) and `cms-backup.yml` (daily read-only JSON backup artifact) |

## Editing content, drafts, and PR previews

All site copy, galleries, shop products, and uploaded photos live in `SiteDO` (`cms`, `cms_drafts`, `cms_submissions`) and R2 (`/_kitshn/uploads/<id>`):

- **Owner browser editing**: Open **Owner Login** in the footer or go to `https://noamzamir.com/admin/`. Use **Edit Page** for inline edits or **Content Studio** for full section editing, photo uploads, and the Messages & Orders inbox.
- **Public drafts**: Save work-in-progress edits into `cms_drafts` and share `https://noamzamir.com/?draft=<slug>` (or `/en/?draft=<slug>`) before publishing live.
- **PR redesign previews**: Pull requests automatically build with live production content (`CMS_PREVIEW=1`). Attach a PR preview URL to a draft in `/admin/#drafts` to preview live content and uploaded photo edits inside the Studio `<iframe>` over `postMessage`.
- **CLI & agent workflow**: Use `npm run cms -- <command>` (`node scripts/cms.mjs`):

```sh
node scripts/cms.mjs export cms-backup.json
node scripts/cms.mjs list-drafts
node scripts/cms.mjs draft-set --id my-draft --title "My Draft" --section pages --file pages.json
node scripts/cms.mjs submit --draft my-draft --section products --file products.json --note "Price update"
```

## Backups

`.github/workflows/cms-backup.yml` runs daily at 03:00 UTC (and on `workflow_dispatch`), runs `node scripts/cms.mjs export cms-backup.json` over public HTTPS, and uploads `cms-backup.json` as a GitHub Actions artifact retained for 90 days.

## Messages and orders

The footer contact form writes to `inquiries`, and the cart checkout writes to `orders` (rate-limited to 5 creates per 5 minutes per visitor in `kitshn.recipe.ts`). Only Members with `control` read, update, or reply to them in `/admin/#inbox`.

## License

MIT
