/**
 * GitHub Helper - 设置读写
 * 作者：Aurorp1g
 */
export interface Settings {
  enable_theme: boolean;
  enable_translation: boolean;
  enable_readme_toc: boolean;
}

export const SETTING_KEYS = [
  "enable_theme",
  "enable_translation",
  "enable_readme_toc",
] as const;

export const DEFAULT_SETTINGS: Settings = {
  enable_theme: true,
  enable_translation: true,
  enable_readme_toc: true,
};

export async function loadSettings(): Promise<Settings> {
  const stored = await chrome.storage.local.get([...SETTING_KEYS]);
  return {
    enable_theme:
      typeof stored.enable_theme === "boolean"
        ? stored.enable_theme
        : DEFAULT_SETTINGS.enable_theme,
    enable_translation:
      typeof stored.enable_translation === "boolean"
        ? stored.enable_translation
        : DEFAULT_SETTINGS.enable_translation,
    enable_readme_toc:
      typeof stored.enable_readme_toc === "boolean"
        ? stored.enable_readme_toc
        : DEFAULT_SETTINGS.enable_readme_toc,
  };
}

export async function saveSetting<K extends keyof Settings>(
  key: K,
  value: Settings[K]
): Promise<void> {
  await chrome.storage.local.set({ [key]: value });
}