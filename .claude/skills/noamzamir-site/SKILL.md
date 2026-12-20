---
name: noamzamir-site
description: Update bilingual content, manage drafts or submissions, run offline builds, or ship code/design PR previews for noamzamir.com (kitshn Active Site + kitshn-cms).
---

# noamzamir.com Operations

Use this skill for any content, media, draft, backup, or code task in the `noamzamir.com` repository.
If `kitshn` is not installed on the machine, follow the [kitshn install instructions](https://kitshn.com/install/) before running write commands. For schema, hydrator, and draft API details, see the [kitshn-cms docs](https://github.com/Yarden-zamir/kitshn-cms).

## Site facts

- **Canonical origin**: `https://noamzamir.com` (alias: `https://noamzamir.yarden-zamir.com`)
- **kitshn card ID**: `app-noamzamir-com-1502387784-prod`
- **Languages**: Hebrew (`he`, RTL, default at `/`), English (`en`, LTR, twin routes at `/en/`)
- **Authoritative sections** (`cms` collection, `schemaVersion: 1`):
  - `site`: `brand` (including `footerNote`), `contact` (including `contactTitle` and `socialLinks`), `nav` (`he` / `en`, falling back to `defaultNav` in `src/lib/i18n.ts`), `videos`
  - `pages`: `home`, `about`, `projects`, `customMade`, `specialProjects`, `myHome`, `faq`, `shop` (title, intro, policies, checkout note, meta description)
  - `galleries`: `{ items: Gallery[] }` (`projects`, `custom-made`, `special-projects`)
  - `products`: `{ items: Product[] }` (prices in ILS ₪, specs, tags, images, bilingual copy)
- **SiteDO collections** (`kitshn.recipe.ts`): `cms`, `cms_drafts`, `cms_submissions`, `inquiries`, `orders`
- **Uploads**: R2 via `/_kitshn/uploads/<id>` (max 20 MB/file, 1 GB total; `read: view`, `create/delete: control`)

## 1. Decide: content change vs code change

- **Copy, prices, galleries, photos, videos, contact details** → Stay out of Git. Never create `src/data/*.json`. Write a draft (`cms_drafts`) or submission (`cms_submissions`).
- **Templates, CSS, routes, scripts, CMS schema, kitshn recipe** → Edit code on a feature branch, open a PR, and verify on the PR preview before merging.
- **Live publish** → Only mutate live `cms` when the user explicitly authorizes publishing live changes. Default to drafts so the owner can preview at `https://noamzamir.com/?draft=<slug>` and publish from `/admin/#drafts`.

## 2. Inspect live content and drafts (read-only, no login required)

```sh
node scripts/cms.mjs export cms-backup.json   # export all 4 live sections + open drafts
node scripts/cms.mjs list-drafts              # list open drafts and preview URLs
node scripts/cms.mjs pull-cache               # write .cms-cache.json for offline dev
```

Always read the current live section before editing it so untouched fields and translations stay intact. Keep both `he` and `en` fields in sync when changing bilingual copy.

## 3. Stage content changes for review

### Option A: Direct public draft (`control` access via `kitshn` CLI)

Creates or updates `draft-<slug>` in `cms_drafts` using immutable `dsec-*` section rows and optimistic locking (`ifVersion`):

```sh
node scripts/cms.mjs draft-set \
  --id spring-update \
  --title "Spring Update" \
  --section pages \
  --file /tmp/pages.json
```

Attach a redesign PR preview URL and metadata to the same draft:

```sh
node scripts/cms.mjs draft-set \
  --id spring-update \
  --preview-url https://noamzamir-com-pr-12.yarden-zamir.com/ \
  --pr 12 \
  --branch redesign/spring
```

- Check the rendered draft at `https://noamzamir.com/?draft=<slug>` and `https://noamzamir.com/en/?draft=<slug>`.
- If `kitshn op` exits `3` (pending Ask), share the printed `/ask/...` link with the owner and wait for approval before retrying.
- Never exceed 240 KiB UTF-8 JSON per section.

### Option B: Agent submission (`cms_submissions`)

Use when proposing a reviewable change that the owner applies in `/admin/#drafts`:

```sh
node scripts/cms.mjs submit \
  --draft spring-update \
  --section products \
  --file /tmp/products.json \
  --note "Updated chair lead time in HE and EN"
```

This writes a proposal row to `cms_submissions` via `kitshn op site.rows_mutate`. Tell the owner to review and click **Apply to Draft** at `https://noamzamir.com/admin/#drafts`.

### Uploading photos

1. Resize images to longest edge <= 1600 px and convert HEIC/TIFF to WebP or JPEG.
2. Upload to the production site via the Studio uploader or `POST https://noamzamir.com/_kitshn/uploads` with `control` credentials.
3. Save the returned relative path `"/_kitshn/uploads/<id>"` (with `width`, `height`, and `alt`) in the section JSON — never hardcode `https://noamzamir.com` inside stored upload paths so PR previews can rewrite them cleanly.

## 4. Code & design changes (Git + PR previews)

1. Branch off `main` and make code/CSS/template changes.
2. Build and test locally:
   - Live build: `npm run check && npm run build && node --check dist/sw.js && kitshn check`
   - Offline build: `node scripts/cms.mjs pull-cache && CMS_OFFLINE=1 npm run build`
   - Draft build: `CMS_DRAFT_ID=<slug> npm run build`
   - PR preview build: `CMS_PREVIEW=1 npm run build` (sets `PUBLIC_CMS_PREVIEW=1` and rewrites `/_kitshn/uploads/...` to `https://noamzamir.com/_kitshn/uploads/...`)
3. Keep `src/lib/data.ts` build-time only. Never import it from `src/lib/cmsConfig.ts` or `src/scripts/*`.
4. Open a PR on GitHub. `.github/workflows/kitshn.yml` builds with `GITHUB_EVENT_NAME=pull_request` (automatically enabling `previewMode`) and deploys an ephemeral PR preview.
5. Verify the PR preview:
   - Standalone open shows the preview banner linking to `https://noamzamir.com/admin/` and leaves built content intact without touching SiteDO.
   - Linked to a draft in `https://noamzamir.com/admin/#drafts`, the **Live Redesign Preview** iframe receives cross-origin `kcms:preview-apply` `postMessage` updates cleanly with zero console errors.

## 5. Verification before reporting done

- **Content task**: Confirm live `cms` is untouched unless live publish was explicitly requested; confirm `https://noamzamir.com/?draft=<slug>` (HE) and `/en/?draft=<slug>` (EN) render expected edits and images load (`naturalWidth > 0`).
- **Code task**: Confirm `npm run check`, `npm run build`, `node --check dist/sw.js`, `kitshn check`, and `npm audit` (0 vulnerabilities) all pass; remove `.cms-cache.json` or scratch JSON files before committing.
