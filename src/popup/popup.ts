/**
 * GitHub Helper - 弹出窗口交互
 * 作者：Aurorp1g
 */
import { loadSettings, saveSetting, type Settings } from "../lib/settings";

const themeToggle = document.getElementById("toggle-theme") as HTMLInputElement;
const translationToggle = document.getElementById(
  "toggle-translation"
) as HTMLInputElement;
const tocToggle = document.getElementById(
  "toggle-readme-toc"
) as HTMLInputElement;
const refreshButton = document.getElementById("refresh-page") as HTMLButtonElement;
const versionBadge = document.getElementById("version") as HTMLElement;

versionBadge.textContent = `v${chrome.runtime.getManifest().version}`;

function bindToggle(
  element: HTMLInputElement,
  key: keyof Settings
): void {
  element.addEventListener("change", () => {
    void saveSetting(key, element.checked).catch(error => {
      console.error("[GitHub Helper] 保存设置失败", error);
    });
  });
}

async function init(): Promise<void> {
  try {
    const settings = await loadSettings();
    themeToggle.checked = settings.enable_theme;
    translationToggle.checked = settings.enable_translation;
    tocToggle.checked = settings.enable_readme_toc;
  } catch (error) {
    console.error("[GitHub Helper] 读取设置失败", error);
  }
}

function refreshActiveTab(): void {
  chrome.tabs.query({ active: true, currentWindow: true }, tabs => {
    const tab = tabs[0];
    if (tab?.id !== undefined) {
      chrome.tabs.reload(tab.id);
    }
  });
}

bindToggle(themeToggle, "enable_theme");
bindToggle(translationToggle, "enable_translation");
bindToggle(tocToggle, "enable_readme_toc");
refreshButton.addEventListener("click", refreshActiveTab);
void init();