/**
 * GitHub Helper - Aurora 文件图标生成
 * 作者：Aurorp1g
 *
 * 移植自 aurorp1g/vscode-aurora-icon-theme 的图标生成流程：
 *   1. 生成基础图标（file.svg、folder.svg、folder-open.svg、folder-root.svg 等）
 *   2. 生成展开态文件夹图标（folder-*-open.svg）
 *   3. 生成克隆图标（*.clone.svg）
 *   4. 输出主题清单 theme.json
 *
 * 静态图标位于 assets/aurora-icons，其余文件均在构建时生成到同一目录。
 */
import { writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import {
  fileIcons,
  folderIcons,
  generateConfiguredFileIconClones,
  generateConfiguredFolderIconClones,
  generateConfiguredLanguageIconClones,
  generateFileIcons,
  generateFolderIcons,
  generateManifest,
  generateRootFolderIcons,
  getDefaultConfig,
  languageIcons,
  resolvePath,
} from "./aurora-icons/core";
import { iconFolderPath } from "./aurora-icons/core/generator/constants";
import { generateOpenFolderIcons } from "./aurora-icons/open-folders";
import { green, yellow } from "./aurora-icons/painter";

const THEME_FILE = resolvePath(iconFolderPath, "theme.json");

/**
 * 生成全部 Aurora 图标产物并写出 theme.json。
 * 既可作为 CLI 直接运行，也会被 vite.config.ts 在构建开始时调用。
 */
export async function generateIcons(): Promise<void> {
  const config = getDefaultConfig();

  console.log("> Aurora Icon Theme:", yellow("Generating base icons..."));
  await generateFileIcons(config.files.color, config.opacity, config.saturation);
  await generateFolderIcons(
    config.folders.color,
    config.opacity,
    config.saturation
  );
  await generateRootFolderIcons(
    config.rootFolders.color,
    config.opacity,
    config.saturation
  );

  const manifest = generateManifest();

  console.log("> Aurora Icon Theme:", yellow("Generating open folder icons..."));
  await generateOpenFolderIcons();

  console.log("> Aurora Icon Theme:", yellow("Generating icon clones..."));
  await generateConfiguredFileIconClones(fileIcons, manifest);
  await generateConfiguredFolderIconClones(folderIcons, manifest);
  await generateConfiguredLanguageIconClones(languageIcons, manifest);

  await writeFile(THEME_FILE, JSON.stringify(manifest), "utf8");

  console.log(
    "> Aurora Icon Theme:",
    green(`Manifest written to ${THEME_FILE}`)
  );
}

const isDirectRun = process.argv[1]
  ? pathToFileURL(process.argv[1]).href === import.meta.url
  : false;

if (isDirectRun) {
  generateIcons().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}