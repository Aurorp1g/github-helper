/**
 * GitHub Helper - 构建产物处理
 * 作者：Aurorp1g
 *
 * 将根目录 `icons/` 下的扩展图标复制到 `dist/icons/`，并修正 manifest 中的图标路径。
 * 既可作为 CLI 直接运行，也会被 vite.config.ts 在构建结束时调用。
 */
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { green } from "./aurora-icons/painter";

const ICONS = ["icon16.png", "icon48.png", "icon128.png"];

export function postBuild(): void {
  const rootDir = process.cwd();
  const distDir = join(rootDir, "dist");

  const manifestPath = join(distDir, "manifest.json");
  const manifest = JSON.parse(readFileSync(manifestPath, "utf-8"));

  if (manifest.icons) {
    for (const size of Object.keys(manifest.icons)) {
      manifest.icons[size] = `icons/icon${size}.png`;
    }
  }

  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2), "utf-8");

  const iconDir = join(distDir, "icons");
  mkdirSync(iconDir, { recursive: true });

  for (const name of ICONS) {
    const source = join(rootDir, "icons", name);
    if (!existsSync(source)) {
      throw new Error(`Missing icon file: icons/${name}`);
    }
    copyFileSync(source, join(iconDir, name));
    console.log("> Build artifacts:", green(`Copied icons/${name}`));
  }

  console.log("> Build artifacts:", green("All artifacts processed"));
}

const isDirectRun = process.argv[1]
  ? pathToFileURL(process.argv[1]).href === import.meta.url
  : false;

if (isDirectRun) {
  postBuild();
}