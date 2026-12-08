import { join } from 'node:path';

/**
 * Resolve a path relative to the project root.
 *
 * 以 `process.cwd()`（项目根目录）为基准，使脚本既能被 tsx 直接运行，
 * 也能被 vite.config.ts 内联导入后正常解析路径。
 */
export const resolvePath = (...paths: string[]): string => {
  return join(process.cwd(), ...paths);
};