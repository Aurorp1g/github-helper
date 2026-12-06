/**
 * GitHub Helper - 弹出窗口交互
 * 作者：Aurorp1g
 */
import { buildRawSources } from "../download/sources";
import { loadSettings, saveSetting, type Settings } from "../lib/settings";

type BooleanSettingKey = {
  [K in keyof Settings]: Settings[K] extends boolean ? K : never;
}[keyof Settings];

type StringSettingKey = {
  [K in keyof Settings]: Settings[K] extends string ? K : never;
}[keyof Settings];

const TOGGLE_BINDINGS: ReadonlyArray<readonly [string, BooleanSettingKey]> = [
  ["toggle-theme", "enable_theme"],
  ["toggle-translation", "enable_translation"],
  ["toggle-readme-toc", "enable_readme_toc"],
  ["toggle-raw-accel", "enable_raw_accel"],
  ["toggle-quick-download", "enable_quick_download"],
  ["toggle-git-clone", "enable_git_clone"],
  ["toggle-git-clone-command", "enable_git_clone_command"],
  ["toggle-download-accel", "enable_download_accel"],
];

const INPUT_BINDINGS: ReadonlyArray<readonly [string, StringSettingKey]> = [
  ["custom-raw-url", "custom_raw_url"],
  ["custom-clone-url", "custom_clone_url"],
  ["custom-download-url", "custom_download_url"],
];

const rawSourceSelect = byId<HTMLSelectElement>("raw-source");
const refreshButton = byId<HTMLButtonElement>("refresh-page");
const versionBadge = byId<HTMLElement>("version");

let currentSettings: Settings | null = null;

function byId<T extends HTMLElement>(id: string): T {
  return document.getElementById(id) as T;
}

function reportError(error: unknown): void {
  console.error("[GitHub Helper] 保存设置失败", error);
}

function bindToggle(id: string, key: BooleanSettingKey): void {
  const element = byId<HTMLInputElement>(id);
  element.addEventListener("change", () => {
    void saveSetting(key, element.checked).catch(reportError);
  });
}

function bindInput(id: string, key: StringSettingKey): void {
  const element = byId<HTMLInputElement>(id);
  element.addEventListener("change", () => {
    const value = element.value.trim();
    void saveSetting(key, value)
      .then(() => {
        if (!currentSettings) return;
        currentSettings[key] = value;
        if (key === "custom_raw_url") populateRawSources();
      })
      .catch(reportError);
  });
}

function populateRawSources(): void {
  if (!currentSettings) return;

  const sources = buildRawSources(currentSettings.custom_raw_url);
  rawSourceSelect.replaceChildren();

  sources.forEach((source, index) => {
    const option = document.createElement("option");
    option.value = String(index);
    option.textContent = `${index}. ${source[1]}`;
    rawSourceSelect.append(option);
  });

  const index = Math.min(
    Math.max(currentSettings.raw_source_index, 0),
    sources.length - 1
  );
  rawSourceSelect.value = String(index);

  if (index !== currentSettings.raw_source_index) {
    currentSettings.raw_source_index = index;
    void saveSetting("raw_source_index", index).catch(reportError);
  }
}

async function init(): Promise<void> {
  try {
    const settings = await loadSettings();
    currentSettings = settings;

    for (const [id, key] of TOGGLE_BINDINGS) {
      byId<HTMLInputElement>(id).checked = settings[key];
    }
    for (const [id, key] of INPUT_BINDINGS) {
      byId<HTMLInputElement>(id).value = settings[key];
    }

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

versionBadge.textContent = `v${chrome.runtime.getManifest().version}`;

for (const [id, key] of TOGGLE_BINDINGS) bindToggle(id, key);
for (const [id, key] of INPUT_BINDINGS) bindInput(id, key);

rawSourceSelect.addEventListener("change", () => {
  const index = Number.parseInt(rawSourceSelect.value, 10);
  if (Number.isNaN(index)) return;
  if (currentSettings) currentSettings.raw_source_index = index;
  void saveSetting("raw_source_index", index).catch(reportError);
});

refreshButton.addEventListener("click", refreshActiveTab);
void init();