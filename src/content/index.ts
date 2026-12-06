/**
 * GitHub Helper - 内容脚本入口
 * 作者：Aurorp1g
 */
import {
  applyDownloadAcceleration,
  isDownloadAccelerationEnabled,
  removeDownloadAcceleration,
} from "../download";
import { applyFileIcons } from "../file-icons";
import { initI18n, setTranslationEnabled } from "../i18n/engine";
import { DEFAULT_SETTINGS, loadSettings, type Settings } from "../lib/settings";
import { applyTheme, removeTheme } from "../theme";
import { applyReadmeToc, removeReadmeToc } from "../toc";
import { apply as applyReadmeTranslate } from "../readme-translate";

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

applyTheme();
void bootstrap();

async function bootstrap(): Promise<void> {
  let settings;
  try {
    settings = await loadSettings();
  } catch (error) {
    console.error("[GitHub Helper] 读取设置失败，按默认设置运行", error);
    initI18n(true);
    applyReadmeToc();
    applyReadmeTranslate();
    applyFileIcons(DEFAULT_SETTINGS.enable_file_icons);
    applyDownloadAcceleration(DEFAULT_SETTINGS);
    watchSettings();
    return;
  }

  if (!settings.enable_theme) {
    removeTheme();
  }

  if (settings.enable_readme_toc) {
    applyReadmeToc();
  } else {
    removeReadmeToc();
  }

  applyReadmeTranslate();

  applyFileIcons(settings.enable_file_icons);

  if (isDownloadAccelerationEnabled(settings)) {
    applyDownloadAcceleration(settings);
  } else {
    removeDownloadAcceleration();
  }

  initI18n(settings.enable_translation);
  watchSettings();
}

function watchSettings(): void {
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local") return;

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