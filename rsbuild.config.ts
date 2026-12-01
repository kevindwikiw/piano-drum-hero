import { defineConfig } from "@rsbuild/core";

export default defineConfig({
  html: {
    template: "./src/index.html",
    title: "Piano Hero",
  },
  source: {
    entry: {
      index: "./src/index.ts",
    },
  },
});
