/**
 * GitHub Helper - 内容脚本入口
 * 作者：Aurorp1g
 */
import { initI18n, setTranslationEnabled } from "../i18n/engine";
import { loadSettings } from "../lib/settings";
import { applyTheme, removeTheme } from "../theme";
import { applyReadmeToc, removeReadmeToc } from "../toc";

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
  });
}