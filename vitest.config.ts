import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["src/**/*.test.ts"],
    css: true, // a test reads src/drawing.css, which is otherwise left empty
  },
});
