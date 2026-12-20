# kitshn

This repository deploys to [noamzamir.com](https://noamzamir.com/) with [kitshn](https://kitshn.com/install/).

- `kitshn.recipe.ts` declares one Active `site` app: kitshn builds the Astro 7 site into `dist/` (fetching live content from `https://noamzamir.com/_kitshn/data/cms`) and publishes it to Cloudflare R2 on `place-edge`. No machine, container, or web server runs.
- Active Site `SiteDO` collections hold all authoritative content and submissions:
  - `cms` (`read: view`, writes `control`): atomic `manifest` + immutable `sec-*` section rows.
  - `cms_drafts` (`read: view`, writes `control`): public `?draft=<slug>` previews (`draft-*` + `dsec-*` rows).
  - `cms_submissions` (`control` only): agent/CLI draft proposals reviewed in `/admin/#drafts`.
  - `inquiries` and `orders` (`create: view` rate-limited, read/update/delete `control`): contact form messages and shop order requests.
- `uploads` stores editor-uploaded photos in R2 at `/_kitshn/uploads/<id>`.
- Visitors see a quiet "Owner Login" in the footer. Members with `control` get "Edit Site", the owner toolbar on every page, and `/admin/` (Content Studio, Drafts, and Messages & Orders inbox).
- `spa: { fallback: "404.html" }` serves the not-found page for missed routes and dynamically mounts galleries or products created in Studio before the next build.
- `.github/workflows/kitshn.yml` calls `Yarden-zamir/kitshn/.github/workflows/kitshn-deploy.yml@main` with `npm-cache: true` using GitHub OIDC, so the repo requires no deploy secrets. Pull requests deploy isolated previews with `PUBLIC_CMS_PREVIEW=1`.
- `.github/workflows/cms-backup.yml` runs daily at 03:00 UTC to export live `cms` + `cms_drafts` into a 90-day Actions artifact via `node scripts/cms.mjs export cms-backup.json`.
- Validate the recipe with `kitshn check` and test locally with `kitshn try` (`KITSHN_TRY_AS=anonymous` or `KITSHN_TRY_AS=owner`).
