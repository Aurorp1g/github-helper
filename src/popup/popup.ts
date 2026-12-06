/**
 * GitHub Helper - 弹出窗口交互
 * 作者：Aurorp1g
 */
import { buildRawSources } from "../download/sources";
import { loadSettings, saveSetting, type Settings } from "../lib/settings";

const themeToggle = document.getElementById("toggle-theme") as HTMLInputElement;
const translationToggle = document.getElementById(
  "toggle-translation"
) as HTMLInputElement;
const tocToggle = document.getElementById(
  "toggle-readme-toc"
) as HTMLInputElement;
const rawAccelToggle = document.getElementById(
  "toggle-raw-accel"
) as HTMLInputElement;
const quickDownloadToggle = document.getElementById(
  "toggle-quick-download"
) as HTMLInputElement;
const gitCloneToggle = document.getElementById(
  "toggle-git-clone"
) as HTMLInputElement;
const downloadAccelToggle = document.getElementById(
  "toggle-download-accel"
) as HTMLInputElement;
const rawSourceSelect = document.getElementById("raw-source") as HTMLSelectElement;
const customRawInput = document.getElementById(
  "custom-raw-url"
) as HTMLInputElement;
const customCloneInput = document.getElementById(
  "custom-clone-url"
) as HTMLInputElement;
const customDownloadInput = document.getElementById(
  "custom-download-url"
) as HTMLInputElement;
const refreshButton = document.getElementById("refresh-page") as HTMLButtonElement;
const versionBadge = document.getElementById("version") as HTMLElement;

let currentSettings: Settings | null = null;

type BooleanSettingKey = {
  [K in keyof Settings]: Settings[K] extends boolean ? K : never;
}[keyof Settings];

type StringSettingKey = {
  [K in keyof Settings]: Settings[K] extends string ? K : never;
}[keyof Settings];

versionBadge.textContent = `v${chrome.runtime.getManifest().version}`;

function bindToggle(element: HTMLInputElement, key: BooleanSettingKey): void {
  element.addEventListener("change", () => {
    void saveSetting(key, element.checked).catch(error => {
      console.error("[GitHub Helper] 保存设置失败", error);
    });
  });
}

function bindTextInput(element: HTMLInputElement, key: StringSettingKey): void {
  element.addEventListener("change", () => {
    const value = element.value.trim();
    void saveSetting(key, value)
      .then(() => {
        if (!currentSettings) return;
        if (key === "custom_raw_url") {
          currentSettings.custom_raw_url = value;
          populateRawSources();
        } else if (key === "custom_clone_url") {
          currentSettings.custom_clone_url = value;
        } else if (key === "custom_download_url") {
          currentSettings.custom_download_url = value;
        }
      })
      .catch(error => {
        console.error("[GitHub Helper] 保存设置失败", error);
      });
  });
}

function populateRawSources(): void {
  if (!currentSettings) return;

  const sources = buildRawSources(currentSettings.custom_raw_url);
  rawSourceSelect.innerHTML = "";

  sources.forEach((source, index) => {
    const option = document.createElement("option");
    option.value = String(index);
    option.textContent = `${index}. ${source[1]}`;
    rawSourceSelect.appendChild(option);
  });

  const index = Math.min(
    Math.max(currentSettings.raw_source_index, 0),
    sources.length - 1
  );
  rawSourceSelect.value = String(index);

  if (index !== currentSettings.raw_source_index) {
    currentSettings.raw_source_index = index;
    void saveSetting("raw_source_index", index).catch(error => {
      console.error("[GitHub Helper] 保存设置失败", error);
    });
  }
}

async function init(): Promise<void> {
  try {
    const settings = await loadSettings();
    currentSettings = settings;

    themeToggle.checked = settings.enable_theme;
    translationToggle.checked = settings.enable_translation;
    tocToggle.checked = settings.enable_readme_toc;
    rawAccelToggle.checked = settings.enable_raw_accel;
    quickDownloadToggle.checked = settings.enable_quick_download;
    gitCloneToggle.checked = settings.enable_git_clone;
    downloadAccelToggle.checked = settings.enable_download_accel;
    customRawInput.value = settings.custom_raw_url;
    customCloneInput.value = settings.custom_clone_url;
    customDownloadInput.value = settings.custom_download_url;

    populateRawSources();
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
bindToggle(rawAccelToggle, "enable_raw_accel");
bindToggle(quickDownloadToggle, "enable_quick_download");
bindToggle(gitCloneToggle, "enable_git_clone");
bindToggle(downloadAccelToggle, "enable_download_accel");
bindTextInput(customRawInput, "custom_raw_url");
bindTextInput(customCloneInput, "custom_clone_url");
bindTextInput(customDownloadInput, "custom_download_url");

rawSourceSelect.addEventListener("change", () => {
  const index = Number.parseInt(rawSourceSelect.value, 10);
  if (Number.isNaN(index)) return;
  if (currentSettings) currentSettings.raw_source_index = index;
  void saveSetting("raw_source_index", index).catch(error => {
    console.error("[GitHub Helper] 保存设置失败", error);
  });
});

refreshButton.addEventListener("click", refreshActiveTab);
void init();