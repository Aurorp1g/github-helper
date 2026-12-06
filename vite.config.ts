/**
 * GitHub Helper - 构建配置
 * 作者：Aurorp1g
 */
import { defineConfig } from "vite";
import webExtension from "vite-plugin-web-extension";

export default defineConfig({
  base: "./",
  publicDir: "assets",
  plugins: [
    webExtension({
      manifest: "manifest.json",
      skipManifestValidation: true,
    }),
  ],
  build: {
    outDir: "dist",
    emptyOutDir: true,
    assetsDir: "assets",
  },
});