/**
 * GitHub Helper - GitZip 打包下载常量
 * 作者：Aurorp1g
 */

export const GITHUB_API_BASE = "https://api.github.com";
export const GITHUB_RAW_BASE = "https://raw.githubusercontent.com";

export const CONCURRENCY_LIMIT = 5;
export const MAX_FILE_COUNT = 500;
export const MAX_GITHUB_FILE_SIZE = 100 * 1024 * 1024;

export const DEFAULT_NAMING_PRESET = "{repo}-{branch}-{path}_{ts}";

export const DEFAULT_BUTTON_POSITION = "bottom-right";

export const BUTTON_POSITIONS = [
  "bottom-right",
  "top-left",
  "top-right",
  "bottom-left",
  "top-center",
  "bottom-center",
  "left-center",
  "right-center",
] as const;

export type ButtonPosition = (typeof BUTTON_POSITIONS)[number];

export const NAMING_PRESETS = [
  "{repo}",
  "{repo}-{branch}",
  "{repo}_{ts}",
  "{owner}-{repo}",
  "{repo}_{path}",
  "{repo}_{path}_{ts}",
  "{repo}_{datetime}",
  DEFAULT_NAMING_PRESET,
] as const;

export const GZP_DOWNLOAD_FILE = "github-helper:gitzip:download-file";
export const GZP_CANCEL_DOWNLOAD = "github-helper:gitzip:cancel-download";
export const GZP_DOWNLOAD_STATUS = "github-helper:gitzip:download-status";
export const GZP_UPDATE_CONTEXT_MENU = "github-helper:gitzip:update-context-menu";
export const GZP_DOWNLOAD_CONTEXT_ITEM = "github-helper:gitzip:download-context-item";
export const GZP_SHOW_ERROR_NOTIFICATION = "github-helper:gitzip:show-error-notification";

export const GZP_CONTEXT_MENU_IDS = {
  ROOT: "github-helper-gitzip-download",
  CHECKED: "github-helper-gitzip-checked-items",
  SEPARATOR: "github-helper-gitzip-separator",
  SELECTED: "github-helper-gitzip-selected-item",
} as const;