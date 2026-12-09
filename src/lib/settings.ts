/**
 * GitHub Helper - 设置读写
 * 作者：Aurorp1g
 */
export interface Settings {
  enable_extension: boolean;
  enable_theme: boolean;
  enable_translation: boolean;
  enable_file_icons: boolean;
  enable_dir_collapse: boolean;
  enable_readme_toc: boolean;
  enable_raw_accel: boolean;
  enable_quick_download: boolean;
  enable_git_clone: boolean;
  enable_git_clone_command: boolean;
  enable_download_accel: boolean;
  raw_source_index: number;
  custom_raw_url: string;
  custom_clone_url: string;
  custom_download_url: string;
  github_blocked_extensions: string[];
  enable_gitzip: boolean;
  gitzip_show_file_sizes: boolean;
  gitzip_double_click_select: boolean;
  gitzip_button_position: string;
  gitzip_naming_preset: string;
  gitzip_naming_custom: string;
  gitzip_notify_show: boolean;
  gitzip_notify_sound: boolean;
  gitzip_notify_open: boolean;
  gitzip_github_token: string;
  enable_back_to_top: boolean;
  back_to_top_position: string;
  back_to_top_threshold: number;
  enable_time_format: boolean;
  time_format_pattern: string;
  enable_image_layout: boolean;
  image_layout_mode: string;
  enable_image_preview: boolean;
  enable_lang_gradient: boolean;
  enable_mascot: boolean;
  mascot_position: string;
}

export const SETTING_KEYS = [
  "enable_extension",
  "enable_theme",
  "enable_translation",
  "enable_file_icons",
  "enable_dir_collapse",
  "enable_readme_toc",
  "enable_raw_accel",
  "enable_quick_download",
  "enable_git_clone",
  "enable_git_clone_command",
  "enable_download_accel",
  "raw_source_index",
  "custom_raw_url",
  "custom_clone_url",
  "custom_download_url",
  "github_blocked_extensions",
  "enable_gitzip",
  "gitzip_show_file_sizes",
  "gitzip_double_click_select",
  "gitzip_button_position",
  "gitzip_naming_preset",
  "gitzip_naming_custom",
  "gitzip_notify_show",
  "gitzip_notify_sound",
  "gitzip_notify_open",
  "gitzip_github_token",
  "enable_back_to_top",
  "back_to_top_position",
  "back_to_top_threshold",
  "enable_time_format",
  "time_format_pattern",
  "enable_image_layout",
  "image_layout_mode",
  "enable_image_preview",
  "enable_lang_gradient",
  "enable_mascot",
  "mascot_position",
] as const;

export const DEFAULT_SETTINGS: Settings = {
  enable_extension: true,
  enable_theme: true,
  enable_translation: true,
  enable_file_icons: true,
  enable_dir_collapse: true,
  enable_readme_toc: true,
  enable_raw_accel: true,
  enable_quick_download: true,
  enable_git_clone: true,
  enable_git_clone_command: true,
  enable_download_accel: true,
  raw_source_index: 1,
  custom_raw_url: "",
  custom_clone_url: "",
  custom_download_url: "",
  github_blocked_extensions: [],
  enable_gitzip: true,
  gitzip_show_file_sizes: true,
  gitzip_double_click_select: true,
  gitzip_button_position: "bottom-right",
  gitzip_naming_preset: "{repo}-{branch}-{path}_{ts}",
  gitzip_naming_custom: "",
  gitzip_notify_show: true,
  gitzip_notify_sound: true,
  gitzip_notify_open: false,
  gitzip_github_token: "",
  enable_back_to_top: true,
  back_to_top_position: "right",
  back_to_top_threshold: 300,
  enable_time_format: true,
  time_format_pattern: "YY-MM-DD HH:mm",
  enable_image_layout: true,
  image_layout_mode: "list",
  enable_image_preview: true,
  enable_lang_gradient: true,
  enable_mascot: true,
  mascot_position: "left",
};

export async function loadSettings(): Promise<Settings> {
  const stored = await chrome.storage.local.get([...SETTING_KEYS]);
  return {
    enable_extension: pickBoolean(
      stored.enable_extension,
      DEFAULT_SETTINGS.enable_extension
    ),
    enable_theme: pickBoolean(stored.enable_theme, DEFAULT_SETTINGS.enable_theme),
    enable_translation: pickBoolean(
      stored.enable_translation,
      DEFAULT_SETTINGS.enable_translation
    ),
    enable_readme_toc: pickBoolean(
      stored.enable_readme_toc,
      DEFAULT_SETTINGS.enable_readme_toc
    ),
    enable_file_icons: pickBoolean(
      stored.enable_file_icons,
      DEFAULT_SETTINGS.enable_file_icons
    ),
    enable_dir_collapse: pickBoolean(
      stored.enable_dir_collapse,
      DEFAULT_SETTINGS.enable_dir_collapse
    ),
    enable_raw_accel: pickBoolean(
      stored.enable_raw_accel,
      DEFAULT_SETTINGS.enable_raw_accel
    ),
    enable_quick_download: pickBoolean(
      stored.enable_quick_download,
      DEFAULT_SETTINGS.enable_quick_download
    ),
    enable_git_clone: pickBoolean(
      stored.enable_git_clone,
      DEFAULT_SETTINGS.enable_git_clone
    ),
    enable_git_clone_command: pickBoolean(
      stored.enable_git_clone_command,
      DEFAULT_SETTINGS.enable_git_clone_command
    ),
    enable_download_accel: pickBoolean(
      stored.enable_download_accel,
      DEFAULT_SETTINGS.enable_download_accel
    ),
    raw_source_index: pickIndex(stored.raw_source_index),
    custom_raw_url: pickString(stored.custom_raw_url),
    custom_clone_url: pickString(stored.custom_clone_url),
    custom_download_url: pickString(stored.custom_download_url),
    github_blocked_extensions: pickStringArray(stored.github_blocked_extensions),
    enable_gitzip: pickBoolean(stored.enable_gitzip, DEFAULT_SETTINGS.enable_gitzip),
    gitzip_show_file_sizes: pickBoolean(
      stored.gitzip_show_file_sizes,
      DEFAULT_SETTINGS.gitzip_show_file_sizes
    ),
    gitzip_double_click_select: pickBoolean(
      stored.gitzip_double_click_select,
      DEFAULT_SETTINGS.gitzip_double_click_select
    ),
    gitzip_button_position: pickStringWithFallback(
      stored.gitzip_button_position,
      DEFAULT_SETTINGS.gitzip_button_position
    ),
    gitzip_naming_preset: pickString(stored.gitzip_naming_preset),
    gitzip_naming_custom: pickString(stored.gitzip_naming_custom),
    gitzip_notify_show: pickBoolean(
      stored.gitzip_notify_show,
      DEFAULT_SETTINGS.gitzip_notify_show
    ),
    gitzip_notify_sound: pickBoolean(
      stored.gitzip_notify_sound,
      DEFAULT_SETTINGS.gitzip_notify_sound
    ),
    gitzip_notify_open: pickBoolean(
      stored.gitzip_notify_open,
      DEFAULT_SETTINGS.gitzip_notify_open
    ),
    gitzip_github_token: pickString(stored.gitzip_github_token),
    enable_back_to_top: pickBoolean(
      stored.enable_back_to_top,
      DEFAULT_SETTINGS.enable_back_to_top
    ),
    back_to_top_position: pickStringWithFallback(
      stored.back_to_top_position,
      DEFAULT_SETTINGS.back_to_top_position
    ),
    back_to_top_threshold: pickNumber(
      stored.back_to_top_threshold,
      DEFAULT_SETTINGS.back_to_top_threshold
    ),
    enable_time_format: pickBoolean(
      stored.enable_time_format,
      DEFAULT_SETTINGS.enable_time_format
    ),
    time_format_pattern: pickStringWithFallback(
      stored.time_format_pattern,
      DEFAULT_SETTINGS.time_format_pattern
    ),
    enable_image_layout: pickBoolean(
      stored.enable_image_layout,
      DEFAULT_SETTINGS.enable_image_layout
    ),
    image_layout_mode: pickStringWithFallback(
      stored.image_layout_mode,
      DEFAULT_SETTINGS.image_layout_mode
    ),
    enable_image_preview: pickBoolean(
      stored.enable_image_preview,
      DEFAULT_SETTINGS.enable_image_preview
    ),
    enable_lang_gradient: pickBoolean(
      stored.enable_lang_gradient,
      DEFAULT_SETTINGS.enable_lang_gradient
    ),
    enable_mascot: pickBoolean(stored.enable_mascot, DEFAULT_SETTINGS.enable_mascot),
    mascot_position: pickStringWithFallback(
      stored.mascot_position,
      DEFAULT_SETTINGS.mascot_position
    ),
  };
}

export async function saveSetting<K extends keyof Settings>(
  key: K,
  value: Settings[K]
): Promise<void> {
  await chrome.storage.local.set({ [key]: value });
}

function pickBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
}

function pickIndex(value: unknown): number {
  if (typeof value === "number" && Number.isInteger(value) && value >= 0) {
    return value;
  }
  return DEFAULT_SETTINGS.raw_source_index;
}

function pickNumber(value: unknown, fallback: number): number {
  if (typeof value === "number" && Number.isFinite(value) && value >= 0) {
    return value;
  }
  return fallback;
}

function pickString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function pickStringWithFallback(value: unknown, fallback: string): string {
  return typeof value === "string" && value ? value : fallback;
}

function pickStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string");
}