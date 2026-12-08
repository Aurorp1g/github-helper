/**
 * GitHub Helper - Aurora 图标清理
 * 作者：Aurorp1g
 *
 * 移植自 aurorp1g/vscode-aurora-icon-theme（src/scripts/icons/cleanIcons.ts）：
 * 删除 `scripts/generate-icons.ts` 生成的全部产物，只保留静态图标。
 */
import { readdirSync, rmSync, unlinkSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { iconFolderPath } from "./aurora-icons/core/generator/constants";
import { resolvePath } from "./aurora-icons/core/helpers/resolvePath";
import { green } from "./aurora-icons/painter";

const generatedBaseIcons = new Set([
  "file.svg",
  "folder.svg",
  "folder-open.svg",
  "folder-root.svg",
  "folder-root-open.svg",
  "theme.json",
]);

const generatedOpenFolderIconRegex =
  /^folder-(?!root-open).+-open(_light|_highContrast)?\.svg$/;

/**
 * 删除上一轮构建生成的图标产物，仅保留手写静态图标。
 * @returns 被删除的文件数量
 */
export function cleanIcons(): number {
  const iconsDir = resolvePath(iconFolderPath);
  let removed = 0;

  for (const file of readdirSync(iconsDir)) {
    const isGeneratedIcon =
      file.includes("~") ||
      file.endsWith(".clone.svg") ||
      generatedOpenFolderIconRegex.test(file) ||
      generatedBaseIcons.has(file);

    if (isGeneratedIcon) {
      unlinkSync(join(iconsDir, file));
      removed++;
    }
  }

  rmSync(join(iconsDir, "clones"), { recursive: true, force: true });

  console.log("> Aurora Icon Theme:", green(`Removed ${removed} generated file(s)`));
  return removed;
}

const isDirectRun = process.argv[1]
  ? pathToFileURL(process.argv[1]).href === import.meta.url
  : false;

if (isDirectRun) {
  cleanIcons();
}