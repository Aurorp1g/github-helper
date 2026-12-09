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
import { applyBackToTop, removeBackToTop } from "../back-to-top";
import { applyTimeFormat, removeTimeFormat } from "../time-format";
import { applyImageLayout, removeImageLayout } from "../image-file-layout";
import { applyImagePreview, removeImagePreview } from "../image-preview";
import { applyGitzip, removeGitzip } from "../gitzip";
import { applyLangGradient, removeLangGradient } from "../lang-gradient";
import { applyMascot, removeMascot } from "../mascot";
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

const UI_ENHANCE_KEYS: Array<keyof Settings> = [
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

  applyUiEnhancements(settings);
}

function applyUiEnhancements(settings: Settings): void {
  if (settings.enable_back_to_top) {
    applyBackToTop({
      position: settings.back_to_top_position,
      threshold: settings.back_to_top_threshold,
    });
  } else {
    removeBackToTop();
  }

  if (settings.enable_time_format) {
    applyTimeFormat({ pattern: settings.time_format_pattern });
  } else {
    removeTimeFormat();
  }

  if (settings.enable_image_layout) {
    applyImageLayout({ mode: settings.image_layout_mode });
  } else {
    removeImageLayout();
  }

  if (settings.enable_image_preview) {
    applyImagePreview();
  } else {
    removeImagePreview();
  }

  if (settings.enable_lang_gradient) {
    applyLangGradient();
  } else {
    removeLangGradient();
  }

  if (settings.enable_mascot) {
    applyMascot(settings.mascot_position);
  } else {
    removeMascot();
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
  removeBackToTop();
  removeTimeFormat();
  removeImageLayout();
  removeImagePreview();
  removeLangGradient();
  removeMascot();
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

    if (UI_ENHANCE_KEYS.some(key => key in changes)) {
      void loadSettings()
        .then(next => {
          if (next.enable_extension) applyUiEnhancements(next);
        })
        .catch(error => {
          console.error("[GitHub Helper] 应用界面增强设置失败", error);
        });
    }
  });
}