/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  // "/src" is resolved relative to the project root by Vite, so it works on Windows paths containing spaces
  // (the old new URL(...).pathname form produced "/C:/Users/My%20Name/..." and broke every "@/" import).
  resolve: { alias: { "@": "/src" } },
  server: { port: 5173, proxy: { "/api": { target: "http://127.0.0.1:5000", changeOrigin: true } } },
  test: { environment: "jsdom", setupFiles: ["./src/test/setup.ts"], globals: true, css: false },
});
