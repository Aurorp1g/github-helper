/**
 * GitHub Helper - 弹出窗口交互
 * 作者：Aurorp1g
 */
import { buildRawSources } from "../download/sources";
import { NAMING_PRESETS } from "../gitzip/constants";
import { listGitHubExtensions, type GitHubExtension } from "../lib/extensions";
import { loadSettings, saveSetting, type Settings } from "../lib/settings";

type BooleanSettingKey = {
  [K in keyof Settings]: Settings[K] extends boolean ? K : never;
}[keyof Settings];

type StringSettingKey = {
  [K in keyof Settings]: Settings[K] extends string ? K : never;
}[keyof Settings];

type NumberSettingKey = {
  [K in keyof Settings]: Settings[K] extends number ? K : never;
}[keyof Settings];

const TOGGLE_BINDINGS: ReadonlyArray<readonly [string, BooleanSettingKey]> = [
  ["toggle-extension", "enable_extension"],
  ["toggle-theme", "enable_theme"],
  ["toggle-translation", "enable_translation"],
  ["toggle-file-icons", "enable_file_icons"],
  ["toggle-dir-collapse", "enable_dir_collapse"],
  ["toggle-readme-toc", "enable_readme_toc"],
  ["toggle-raw-accel", "enable_raw_accel"],
  ["toggle-quick-download", "enable_quick_download"],
  ["toggle-git-clone", "enable_git_clone"],
  ["toggle-git-clone-command", "enable_git_clone_command"],
  ["toggle-download-accel", "enable_download_accel"],
  ["toggle-gitzip", "enable_gitzip"],
  ["toggle-gitzip-file-sizes", "gitzip_show_file_sizes"],
  ["toggle-gitzip-double-click", "gitzip_double_click_select"],
  ["toggle-gitzip-notify-show", "gitzip_notify_show"],
  ["toggle-gitzip-notify-sound", "gitzip_notify_sound"],
  ["toggle-gitzip-notify-open", "gitzip_notify_open"],
  ["toggle-back-to-top", "enable_back_to_top"],
  ["toggle-time-format", "enable_time_format"],
  ["toggle-image-layout", "enable_image_layout"],
  ["toggle-image-preview", "enable_image_preview"],
  ["toggle-lang-gradient", "enable_lang_gradient"],
  ["toggle-mascot", "enable_mascot"],
];

const INPUT_BINDINGS: ReadonlyArray<readonly [string, StringSettingKey]> = [
  ["custom-raw-url", "custom_raw_url"],
  ["custom-clone-url", "custom_clone_url"],
  ["custom-download-url", "custom_download_url"],
  ["gitzip-naming-custom", "gitzip_naming_custom"],
  ["gitzip-github-token", "gitzip_github_token"],
  ["time-format-pattern", "time_format_pattern"],
];

const SELECT_BINDINGS: ReadonlyArray<readonly [string, StringSettingKey]> = [
  ["gitzip-naming-preset", "gitzip_naming_preset"],
  ["back-to-top-position", "back_to_top_position"],
  ["image-layout-mode", "image_layout_mode"],
  ["mascot-position", "mascot_position"],
];

const NUMBER_INPUT_BINDINGS: ReadonlyArray<readonly [string, NumberSettingKey]> = [
  ["back-to-top-threshold", "back_to_top_threshold"],
];

const rawSourceSelect = byId<HTMLSelectElement>("raw-source");
const refreshButton = byId<HTMLButtonElement>("refresh-page");
const versionBadge = byId<HTMLElement>("version");
const masterToggle = byId<HTMLInputElement>("toggle-extension");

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

function bindSelect(id: string, key: StringSettingKey): void {
  const element = byId<HTMLSelectElement>(id);
  element.addEventListener("change", () => {
    void saveSetting(key, element.value).catch(reportError);
  });
}

function bindNumberInput(id: string, key: NumberSettingKey): void {
  const element = byId<HTMLInputElement>(id);
  element.addEventListener("change", () => {
    const value = Number.parseInt(element.value, 10);
    if (Number.isNaN(value) || value < 0) {
      if (currentSettings) element.value = String(currentSettings[key]);
      return;
    }
    if (currentSettings) currentSettings[key] = value;
    void saveSetting(key, value).catch(reportError);
  });
}

function populateNamingPresets(): void {
  const select = byId<HTMLSelectElement>("gitzip-naming-preset");
  select.replaceChildren();
  NAMING_PRESETS.forEach(preset => {
    const option = document.createElement("option");
    option.value = preset;
    option.textContent = preset;
    select.append(option);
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

function updateMasterState(enabled: boolean): void {
  document.body.classList.toggle("extension-off", !enabled);
  masterToggle.title = enabled
    ? "扩展总开关：关闭后暂停全部功能，设置会保留"
    : "扩展总开关：已暂停全部功能，开启后按原有设置恢复";

  for (const [id] of TOGGLE_BINDINGS) {
    if (id === "toggle-extension") continue;
    byId<HTMLInputElement>(id).disabled = !enabled;
  }
  for (const [id] of INPUT_BINDINGS) {
    byId<HTMLInputElement>(id).disabled = !enabled;
  }
  for (const [id] of SELECT_BINDINGS) {
    byId<HTMLSelectElement>(id).disabled = !enabled;
  }
  for (const [id] of NUMBER_INPUT_BINDINGS) {
    byId<HTMLInputElement>(id).disabled = !enabled;
  }
  rawSourceSelect.disabled = !enabled;

  const extensionSwitches =
    byId<HTMLElement>("extension-list").querySelectorAll<HTMLInputElement>(
      "input.switch"
    );
  extensionSwitches.forEach(switchElement => {
    switchElement.disabled = !enabled;
  });
}

function updateExtensionCount(count: number): void {
  const badge = byId<HTMLElement>("ext-count");
  badge.textContent = count > 0 ? `已屏蔽 ${count} 个` : "选择屏蔽项";
}

function buildInitialAvatar(name: string): HTMLElement {
  const avatar = document.createElement("span");
  avatar.className = "ext-avatar";
  avatar.textContent = name.trim().charAt(0).toUpperCase() || "?";
  return avatar;
}

function buildExtensionIcon(ext: GitHubExtension): HTMLElement {
  if (!ext.iconUrl) return buildInitialAvatar(ext.name);
  const image = document.createElement("img");
  image.className = "ext-icon";
  image.alt = "";
  image.src = ext.iconUrl;
  image.addEventListener("error", () => {
    image.replaceWith(buildInitialAvatar(ext.name));
  });
  return image;
}

function buildExtensionItem(ext: GitHubExtension): HTMLElement {
  const item = document.createElement("label");
  item.className = "setting ext-item";

  const info = document.createElement("span");
  info.className = "ext-info";

  const meta = document.createElement("span");
  meta.className = "ext-meta";

  const name = document.createElement("span");
  name.className = "ext-name";
  name.textContent = ext.name;

  const desc = document.createElement("span");
  desc.className = "ext-desc";
  desc.textContent = ext.description || "无描述";

  meta.append(name, desc);
  info.append(buildExtensionIcon(ext), meta);

  const toggle = document.createElement("input");
  toggle.type = "checkbox";
  toggle.className = "switch";
  toggle.checked = ext.blocked;
  toggle.disabled = currentSettings?.enable_extension === false;
  toggle.addEventListener("change", () => {
    void toggleBlockedExtension(ext.id, toggle.checked);
  });

  item.append(info, toggle);
  return item;
}

async function toggleBlockedExtension(
  id: string,
  blocked: boolean
): Promise<void> {
  if (!currentSettings) return;
  const current = currentSettings.github_blocked_extensions;
  const next = blocked
    ? current.includes(id)
      ? current
      : [...current, id]
    : current.filter(item => item !== id);

  currentSettings.github_blocked_extensions = next;
  updateExtensionCount(next.length);

  try {
    await saveSetting("github_blocked_extensions", next);
  } catch (error) {
    console.error("[GitHub Helper] 保存扩展屏蔽设置失败", error);
  }
}

async function renderExtensions(blockedIds: string[]): Promise<void> {
  const container = byId<HTMLElement>("extension-list");
  container.replaceChildren();
  updateExtensionCount(blockedIds.length);

  let extensions: GitHubExtension[];
  try {
    extensions = await listGitHubExtensions(blockedIds);
  } catch (error) {
    console.error("[GitHub Helper] 读取扩展列表失败", error);
    const message = document.createElement("p");
    message.className = "ext-empty";
    message.textContent = "无法读取扩展列表，请确认已授予 management 权限";
    container.append(message);
    return;
  }

  if (extensions.length === 0) {
    const message = document.createElement("p");
    message.className = "ext-empty";
    message.textContent = "未检测到在 GitHub 上运行的其他扩展";
    container.append(message);
    return;
  }

  for (const ext of extensions) container.append(buildExtensionItem(ext));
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
    populateNamingPresets();
    for (const [id, key] of SELECT_BINDINGS) {
      byId<HTMLSelectElement>(id).value = settings[key];
    }
    for (const [id, key] of NUMBER_INPUT_BINDINGS) {
      byId<HTMLInputElement>(id).value = String(settings[key]);
    }

    updateMasterState(settings.enable_extension);
    populateRawSources();
    await renderExtensions(settings.github_blocked_extensions);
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
for (const [id, key] of SELECT_BINDINGS) bindSelect(id, key);
for (const [id, key] of NUMBER_INPUT_BINDINGS) bindNumberInput(id, key);

masterToggle.addEventListener("change", () => {
  updateMasterState(masterToggle.checked);
});

rawSourceSelect.addEventListener("change", () => {
  const index = Number.parseInt(rawSourceSelect.value, 10);
  if (Number.isNaN(index)) return;
  if (currentSettings) currentSettings.raw_source_index = index;
  void saveSetting("raw_source_index", index).catch(reportError);
});

refreshButton.addEventListener("click", refreshActiveTab);
void init();