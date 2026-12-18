# kitshn

This repository deploys with [kitshn](https://kitshn.yarden-zamir.com).

- `kitshn.recipe.ts` declares one Active `site` app: kitshn builds the Astro 7 site into `dist/` and publishes it to Cloudflare R2 on `place-edge`. No machine, container, or web server runs.
- Active Site collections store public contact form submissions (`inquiries`) and shop order requests (`orders`) in the site's `SiteDO` SQLite database, rate-limited per visitor.
- `kv`, `live` and `uploads` hold the owner's content edits: the shared [`kitshn-cms`](https://github.com/Yarden-zamir/kitshn-cms) editor writes `cms-manifest` and `cms-sec-*` keys and uploads photos, and open pages follow published edits live.
- Visitors see a quiet "Owner Login" in the footer. A Member with `control` gets "Edit Site", the owner toolbar on every page, and `/admin/`: the Content Studio and the Messages & Orders inbox. Give the owner a `control` Wire on the card.
- `spa: { fallback: "404.html" }` serves the site's not-found page for a missed page; it also shows galleries and products added in the Studio before the next build.
- `.github/workflows/kitshn.yml` calls `Yarden-zamir/kitshn/.github/workflows/kitshn-deploy.yml@main` using GitHub OIDC, so the repo requires no deploy secrets.
- Check the recipe with `kitshn check`. Run the site locally with `kitshn try`: `KITSHN_TRY_AS=anonymous kitshn try` shows the visitor's footer login, and `KITSHN_TRY_AS=owner kitshn try` the toolbar, inline editing and `/admin/`. `try` keeps its data only while it runs.
