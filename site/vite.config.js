import { resolve } from "node:path";
import { defineConfig } from "vite";
import { dropDevData } from "./plugins/devdata.js";
import { methodsMarkdown } from "./plugins/markdown.js";

export default defineConfig({
  root: import.meta.dirname,
  base: "./",
  plugins: [methodsMarkdown(), dropDevData()],
  build: {
    rollupOptions: {
      input: {
        index: resolve(import.meta.dirname, "index.html"),
        methods: resolve(import.meta.dirname, "methods.html"),
      },
    },
  },
  test: {
    include: ["tests/**/*.test.js"],
  },
});
