/**
 * GitHub Helper - Aurora 图标清理
 * 作者：Aurorp1g
 *
 * 移植自 aurorp1g/vscode-aurora-icon-theme（src/scripts/icons/cleanIcons.ts）：
 * 删除 `scripts/generate-icons.ts` 生成的全部产物，只保留静态图标。
 */
import { readdirSync, rmSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { iconFolderPath } from './aurora-icons/core/generator/constants';
import { resolvePath } from './aurora-icons/core/helpers/resolvePath';
import { green } from './aurora-icons/painter';

const ICONS_DIR = resolvePath(iconFolderPath);

const generatedBaseIcons = new Set([
  'file.svg',
  'folder.svg',
  'folder-open.svg',
  'folder-root.svg',
  'folder-root-open.svg',
  'theme.json',
]);

const generatedOpenFolderIconRegex =
  /^folder-(?!root-open).+-open(_light|_highContrast)?\.svg$/;

let removed = 0;

for (const file of readdirSync(ICONS_DIR)) {
  const isGeneratedIcon =
    file.includes('~') ||
    file.endsWith('.clone.svg') ||
    generatedOpenFolderIconRegex.test(file) ||
    generatedBaseIcons.has(file);

  if (isGeneratedIcon) {
    unlinkSync(join(ICONS_DIR, file));
    removed++;
  }
}

rmSync(join(ICONS_DIR, 'clones'), { recursive: true, force: true });

console.log('> Aurora Icon Theme:', green(`Removed ${removed} generated file(s)`));