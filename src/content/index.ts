/**
 * GitHub Helper - 内容脚本入口
 * 作者：Aurorp1g
 */
import { applyDirCollapse, removeDirCollapse } from "../dir-collapse";
import {
  applyDownloadAcceleration,
  isDownloadAccelerationEnabled,
  removeDownloadAcceleration,
} from "../download";
import { applyFileIcons } from "../file-icons";
import { applyGitzip, removeGitzip } from "../gitzip";
import { initI18n, setTranslationEnabled } from "../i18n/engine";
import { isExtensionContextAlive, onExtensionContextInvalidated } from "../lib/messaging";
import { DEFAULT_SETTINGS, loadSettings, type Settings } from "../lib/settings";
import { applyTheme, removeTheme } from "../theme";
import { applyReadmeToc, removeReadmeToc } from "../toc";
import { apply as applyReadmeTranslate, remove as removeReadmeTranslate } from "../readme-translate";

let currentSettings: Settings | null = null;
let i18nStarted = false;

const DOWNLOAD_KEYS: Array<keyof Settings> = [
  "enable_raw_accel",
  "enable_quick_download",
  "enable_git_clone",
  "enable_git_clone_command",
  "enable_download_accel",
  "raw_source_index",
  "custom_raw_url",
  "custom_clone_url",
  "custom_download_url",
];

const GITZIP_KEYS: Array<keyof Settings> = [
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
];

void bootstrap();

async function bootstrap(): Promise<void> {
  onExtensionContextInvalidated(() => {
    console.warn("[GitHub Helper] 扩展上下文已失效（扩展被更新或重载），请刷新页面");
    try {
      disableAllFeatures();
    } catch (error) {
      console.warn("[GitHub Helper] 清理失效上下文时出错", error);
    }
  });

  let settings: Settings;
  if (!isExtensionContextAlive()) {
    console.warn("[GitHub Helper] 扩展上下文不可用，跳过初始化（请刷新页面）");
    return;
  }
  try {
    settings = await loadSettings();
  } catch (error) {
    console.error("[GitHub Helper] 读取设置失败，按默认设置运行", error);
    settings = DEFAULT_SETTINGS;
  }

  applySettings(settings);
  watchSettings();
}

function applySettings(settings: Settings): void {
  currentSettings = settings;
  syncTranslation(settings.enable_extension && settings.enable_translation);

  if (!settings.enable_extension) {
    disableAllFeatures();
    return;
  }

  if (settings.enable_theme) {
    applyTheme();
  } else {
    removeTheme();
  }

  if (settings.enable_readme_toc) {
    applyReadmeToc();
  } else {
    removeReadmeToc();
  }

  applyReadmeTranslate();

  applyFileIcons(settings.enable_file_icons);
  applyDirCollapse(settings.enable_dir_collapse);

  if (settings.enable_gitzip) {
    applyGitzip(settings);
  } else {
    removeGitzip();
  }

  if (isDownloadAccelerationEnabled(settings)) {
    applyDownloadAcceleration(settings);
  } else {
    removeDownloadAcceleration();
  }
}

function disableAllFeatures(): void {
  removeTheme();
  removeReadmeToc();
  removeReadmeTranslate();
  applyFileIcons(false);
  removeDirCollapse();
  removeGitzip();
  removeDownloadAcceleration();
}

function syncTranslation(enabled: boolean): void {
  if (!i18nStarted) {
    initI18n(enabled);
    i18nStarted = true;
    return;
  }
  setTranslationEnabled(enabled);
}

function watchSettings(): void {
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local") return;

    if (changes.enable_extension) {
      void loadSettings()
        .then(applySettings)
        .catch(error => {
          console.error("[GitHub Helper] 应用总开关设置失败", error);
        });
      return;
    }

    if (!currentSettings?.enable_extension) return;

    if (changes.enable_theme) {
      if (changes.enable_theme.newValue === false) {
        removeTheme();
      } else {
        applyTheme();
      }
    }

    if (changes.enable_translation) {
      setTranslationEnabled(changes.enable_translation.newValue !== false);
    }

    if (changes.enable_readme_toc) {
      if (changes.enable_readme_toc.newValue === false) {
        removeReadmeToc();
      } else {
        applyReadmeToc();
      }
    }

    if (changes.enable_file_icons) {
      applyFileIcons(changes.enable_file_icons.newValue !== false);
    }

    if (changes.enable_dir_collapse) {
      applyDirCollapse(changes.enable_dir_collapse.newValue !== false);
    }

    if (GITZIP_KEYS.some(key => key in changes)) {
      void loadSettings()
        .then(next => {
          if (next.enable_gitzip) {
            applyGitzip(next);
          } else {
            removeGitzip();
          }
        })
        .catch(error => {
          console.error("[GitHub Helper] 应用 GitZip 设置失败", error);
        });
    }

    if (DOWNLOAD_KEYS.some(key => key in changes)) {
      void loadSettings()
        .then(next => {
          if (isDownloadAccelerationEnabled(next)) {
            applyDownloadAcceleration(next);
          } else {
            removeDownloadAcceleration();
          }
        })
        .catch(error => {
          console.error("[GitHub Helper] 应用高速下载设置失败", error);
        });
    }
  });
}