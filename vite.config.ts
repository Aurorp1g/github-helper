/**
 * GitHub Helper - 构建配置
 * 作者：Aurorp1g
 */
import { defineConfig, type Plugin } from "vite";
import webExtension from "vite-plugin-web-extension";
import { cleanIcons } from "./scripts/clean-icons";
import { generateIcons } from "./scripts/generate-icons";
import { postBuild } from "./scripts/post-build";

/**
 * 把图标生成与产物后处理收进 `vite build` 本身：
 * - `configResolved`：早于 publicDir(assets) 拷贝到 dist，先生成/清理 aurora 图标；
 * - `closeBundle`：主构建（含 web-extension 子构建）全部结束后，复制 icons 并修正 manifest。
 */
function unifiedBuild(): Plugin {
  let iconsReady: Promise<void> | null = null;

  const isChildBuild = () =>
    process.env.VITE_PLUGIN_WEB_EXTENSION_CHILD_BUILD === "true";

  const prepareIcons = () => {
    if (!iconsReady) {
      iconsReady = (async () => {
        cleanIcons();
        await generateIcons();
      })();
    }
    return iconsReady;
  };

  return {
    name: "github-helper:unified-build",
    enforce: "post",
    async configResolved() {
      if (isChildBuild()) return;
      await prepareIcons();
    },
    closeBundle() {
      if (isChildBuild()) return;
      postBuild();
    },
  };
}

export default defineConfig({
  base: "./",
  publicDir: "assets",
  plugins: [
    webExtension({
      manifest: "manifest.json",
      skipManifestValidation: true,
    }),
    unifiedBuild(),
  ],
  build: {
    outDir: "dist",
    emptyOutDir: true,
    assetsDir: "assets",
  },
});