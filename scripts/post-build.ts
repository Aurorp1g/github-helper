/**
 * GitHub Helper - 构建产物处理
 * 作者：Aurorp1g
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = join(__dirname, "..");
const distDir = join(rootDir, "dist");

const ICONS = ["icon16.png", "icon48.png", "icon128.png"];

function normalizeManifest(): void {
  const manifestPath = join(distDir, "manifest.json");
  const manifest = JSON.parse(readFileSync(manifestPath, "utf-8"));

  if (manifest.icons) {
    for (const size of Object.keys(manifest.icons)) {
      manifest.icons[size] = `icons/icon${size}.png`;
    }
  }

  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2), "utf-8");
}

function copyIcons(): void {
  const iconDir = join(distDir, "icons");
  mkdirSync(iconDir, { recursive: true });

  for (const name of ICONS) {
    const source = join(rootDir, "icons", name);
    if (!existsSync(source)) {
      throw new Error(`Missing icon file: icons/${name}`);
    }
    copyFileSync(source, join(iconDir, name));
    console.log(`✓ Copied icon icons/${name}`);
  }
}

normalizeManifest();
copyIcons();
console.log("✓ Build artifacts processed");