import { resolve } from "node:path";
import { defineConfig } from "vite";

export default defineConfig({
  root: import.meta.dirname,
  base: "./",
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
