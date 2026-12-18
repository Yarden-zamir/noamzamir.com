# kitshn

This repository deploys with [kitshn](https://kitshn.yarden-zamir.com).

- `kitshn.recipe.ts` declares one Active `site` app: kitshn builds the Astro site into `dist/` and publishes it to Cloudflare R2 on `place-edge`. No machine, container, or web server runs.
- Active Site collections store public contact form submissions (`inquiries`) and shop order requests (`orders`) in the site's `SiteDO` SQLite database, rate-limited per visitor. Only signed-in Members with `control` can inspect or update them at `/admin/` or from the kitshn map.
- `.github/workflows/kitshn.yml` calls `Yarden-zamir/kitshn/.github/workflows/kitshn-deploy.yml@main` using GitHub OIDC, so the repo requires no deploy secrets.
- Check the recipe with `kitshn check`. Run the site locally with `kitshn try` (or `KITSHN_TRY_AS=owner kitshn try` to test `/admin/`).
