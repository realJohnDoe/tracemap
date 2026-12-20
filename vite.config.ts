import { defineConfig } from "vite-plus";

// Promise mistakes fail silently in the browser, so the two promise rules are errors.
export default defineConfig({
  lint: {
    options: { typeAware: true },
    rules: {
      "typescript/no-floating-promises": "error",
      "typescript/no-misused-promises": "error",
    },
  },
});
