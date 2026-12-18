// @ts-check
import { defineConfig } from "astro/config";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  site: "https://noamzamir.com",
  output: "static",
  trailingSlash: "always",
  // Astro 7 defaults to JSX whitespace rules ("jsx"), which drop spaces between inline elements and text. `true`
  // keeps the lossless compression of Astro 5, so inline spacing renders as before.
  compressHTML: true,
  build: { format: "directory" },
  // Hovered or focused links fetch their page ahead of the click. Links to /admin/ and /_kitshn/ opt out
  // (src/components/PrefetchGuard.astro), so prefetch never touches the editor, login or uploads.
  prefetch: { prefetchAll: true, defaultStrategy: "hover" },
  vite: {
    // kitshn-cms loads the Active Site client (/_kitshn/sdk.js) at runtime with a dynamic import; nothing bundles it.
    plugins: [tailwindcss()],
  },
});
