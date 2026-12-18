import { defineApp, site } from "kitshn";

// Static Astro site on place-edge (Cloudflare R2 + SiteDO SQLite for inquiries and shop orders).
// Anonymous visitors hold `view` through the Everyone Room: they read the site and submit contact
// inquiries or shop order requests. Only signed-in Members with `control` can read or update rows
// at /admin/ or on the kitshn map.
export default defineApp(({ zones }) =>
  site({
    build: "npm ci && npm run build",
    output: "dist",
    hostname: zones.includes("noamzamir.com") ? ["noamzamir", "noamzamir.com"] : "noamzamir",
    suggest: { room: "Public apps" },
    previews: true,
    kv: true,
    live: true,
    uploads: {
      enabled: true,
      maxBytes: 20_000_000,
      maxTotalBytes: 1_000_000_000,
      read: "view",
      create: "control",
      delete: "control",
    },
    collections: {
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
