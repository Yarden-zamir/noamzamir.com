import { defineApp, site } from "kitshn";

// Static Astro site on place-edge (Cloudflare R2 + SiteDO SQLite for inquiries, shop orders and authoritative CMS content).
// Anonymous visitors hold `view` through the Public apps Room: they read the site, view public drafts (`?draft=<slug>`),
// and submit contact inquiries or shop order requests. Only signed-in Members with `control` can read or update rows,
// edit live content (`cms`), edit drafts (`cms_drafts`), review agent submissions (`cms_submissions`) or upload photos.
export default defineApp(({ zones }) =>
  site({
    build: "npm ci && npm run build",
    output: "dist",
    // A missed page gets the site's own "Page not found" page, which also shows galleries and products the owner
    // added in the Content Studio after the last build (src/scripts/newItemPage.ts).
    spa: { fallback: "404.html" },
    hostname: zones.includes("noamzamir.com") ? ["noamzamir", "noamzamir.com"] : "noamzamir",
    suggest: { room: "Public apps" },
    previews: { suggest: { room: "Public apps" } },
    uploads: {
      enabled: true,
      maxBytes: 20_000_000,
      maxTotalBytes: 1_000_000_000,
      read: "view",
      create: "control",
      delete: "control",
    },
    collections: {
      cms: {
        rules: { read: "view", create: "control", update: "control", delete: "control" },
      },
      cms_drafts: {
        rules: { read: "view", create: "control", update: "control", delete: "control" },
        indexes: ["id"],
      },
      cms_submissions: {
        rules: { read: "control", create: "control", update: "control", delete: "control" },
        indexes: ["draftId"],
      },
      inquiries: {
        shape: {
          fields: {
            name: { type: "string" },
            email: { type: "string" },
            phone: { type: "string", optional: true },
            message: { type: "string" },
            lang: { type: "string" },
            page: { type: "string", optional: true },
            status: { type: "string", optional: true },
          },
        },
        rules: { create: "view", read: "control", update: "control", delete: "control" },
        indexes: ["status", "lang"],
        createRateLimit: { max: 5, windowSec: 300 },
        maxCreateBodyBytes: 8192,
      },
      orders: {
        shape: {
          fields: {
            name: { type: "string" },
            email: { type: "string" },
            phone: { type: "string", optional: true },
            shippingNotes: { type: "string", optional: true },
            itemsJson: { type: "string" },
            totalIls: { type: "number" },
            lang: { type: "string" },
            status: { type: "string", optional: true },
          },
        },
        rules: { create: "view", read: "control", update: "control", delete: "control" },
        indexes: ["status", "lang"],
        createRateLimit: { max: 5, windowSec: 300 },
        maxCreateBodyBytes: 16384,
      },
    },
  }),
);
