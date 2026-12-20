# noamzamir.com

Bilingual static Astro 7 site for Noam Zamir (Hebrew RTL default at `/`, English LTR at `/en/`), deployed as a kitshn v3 Active Site on `place-edge`.

- **Live origin**: `https://noamzamir.com` (alias `https://noamzamir.yarden-zamir.com`)
- **kitshn card ID**: `app-noamzamir-com-1502387784-prod`
- **Detailed operational runbook**: `.claude/skills/noamzamir-site/SKILL.md`
- **Platform & CMS references**: [kitshn install instructions](https://kitshn.com/install/) · [kitshn-cms docs](https://github.com/Yarden-zamir/kitshn-cms)

## Choose the right path

1. **Content or photo change** (copy, prices, galleries, videos, contact info): Do **not** edit Git or create `src/data/*.json`. Stage changes in `cms_drafts` (`node scripts/cms.mjs draft-set ...`) or submit a proposal to `cms_submissions` (`node scripts/cms.mjs submit ...`). Only publish live `cms` when explicitly authorized.
2. **Design, layout, or code change**: Work on a Git branch and open a pull request. GitHub Actions builds a PR preview against live `https://noamzamir.com` content with `PUBLIC_CMS_PREVIEW=1` and rewritten upload URLs; attach the preview URL to a draft to test live editing inside the Studio `<iframe>`.

## Invariants

- **Single source of truth**: `SiteDO` collections (`cms`, `cms_drafts`, `cms_submissions`) and R2 (`/_kitshn/uploads/<id>`) own all mutable copy and uploaded photos. Never commit `src/data/*.json` or bake site copy into client JS.
- **Build-time vs client boundary**: `src/lib/data.ts` runs at build time only (reads Node env / `fetchLiveCmsContent`). Never import `src/lib/data.ts` from `src/lib/cmsConfig.ts` or `src/scripts/*`.
- **Navigation safety**: `defaultNav` lives in `src/lib/i18n.ts` and `Header.astro` / `data.ts` fall back to it, so editing `site` in Studio can never wipe navigation.
- **Preview bridge security**: Never put `"*"` in `TRUSTED_PREVIEW_ORIGINS` (`src/lib/cmsConfig.ts`). Keep exact `https://` or local `127.0.0.1`/`localhost` origins only.
- **Row size limit**: Every kitshn collection row has a 256 KiB cap (stay under 240 KiB per section). Store uploaded image paths as relative `/_kitshn/uploads/<id>` strings in CMS data.
- **Service worker**: `src/pages/sw.js.ts` derives deterministic `VERSION` from Git SHA + `cmsBuildMeta.manifestRevision` and must always bypass `/_kitshn/`, `/admin`, `?draft=...`, and any query-string HTML request.

## Commands

```sh
npm ci                                        # install dependencies
npm run check                                 # astro sync + TypeScript 7 (.ts & .astro)
npm run build                                 # fetch live https://noamzamir.com CMS -> dist/
node --check dist/sw.js                       # verify generated service worker syntax
kitshn check                                  # validate kitshn.recipe.ts
node scripts/cms.mjs export cms-backup.json   # export live cms + cms_drafts over HTTPS
node scripts/cms.mjs list-drafts              # list open public drafts
node scripts/cms.mjs pull-cache               # save .cms-cache.json for CMS_OFFLINE=1 dev/build
```

For offline builds or tests, run `CMS_OFFLINE=1 npm run build` (uses `.cms-cache.json`) or `CMS_FIXTURE_FILE=/path/to/export.json npm run build`.
