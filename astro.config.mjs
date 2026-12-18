// @ts-check
import { defineConfig } from "astro/config";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  site: "https://noamzamir.com",
  output: "static",
  trailingSlash: "always",
  build: { format: "directory" },
  vite: {
    plugins: [tailwindcss()],
    build: {
      rollupOptions: {
        // The Active Site runtime serves this module; it is never bundled.
        external: ["/_kitshn/sdk.js"],
      },
    },
  },
});
