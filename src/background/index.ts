/**
 * GitHub Helper - 后台服务
 * 作者：Aurorp1g
 * 根据当前活动标签页是否属于 GitHub，动态屏蔽/恢复用户选择的扩展。
 * Chrome 无法按站点单独禁用扩展，因此这里在进入 GitHub 时全局禁用、离开后恢复。
 */
import { initGitzipBackground } from "../gitzip/background";
import { loadSettings } from "../lib/settings";

const RUNTIME_KEY = "github_blocked_runtime";
const GITHUB_DOMAINS = ["github.com", "githubstatus.com", "github.io"];
const DOWNLOAD_MESSAGE_TYPE = "github-helper:download";

function sanitizeFilename(filename: unknown): string | undefined {
  if (typeof filename !== "string") return undefined;
  const cleaned = filename.replace(/[\u0000-\u001f\\/:*?"<>|]/g, "_").trim();
  return cleaned || undefined;
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message || message.type !== DOWNLOAD_MESSAGE_TYPE) return undefined;

  const url = typeof message.url === "string" ? message.url : "";
  if (!/^https?:/i.test(url)) {
    sendResponse({ ok: false, error: "invalid-url" });
    return undefined;
  }

  chrome.downloads.download(
    {
      url,
      filename: sanitizeFilename(message.filename),
      conflictAction: "uniquify",
      saveAs: false,
    },
    downloadId => {
      const error = chrome.runtime.lastError?.message;
      sendResponse({ ok: downloadId !== undefined && !error, error });
    }
  );

  return true;
});

async function getActiveUrl(): Promise<string | undefined> {
  try {
    const [tab] = await chrome.tabs.query({
      active: true,
      lastFocusedWindow: true,
    });
    return tab?.url;
  } catch {
    return undefined;
  }
}

function isGitHubUrl(url: string | undefined): boolean {
  if (!url) return false;
  try {
    const { hostname } = new URL(url);
    return GITHUB_DOMAINS.some(
      domain => hostname === domain || hostname.endsWith(`.${domain}`)
    );
  } catch {
    return false;
  }
}

async function getRuntimeDisabled(): Promise<string[]> {
  const stored = await chrome.storage.local.get(RUNTIME_KEY);
  const value = stored[RUNTIME_KEY];
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];
}

async function setRuntimeDisabled(ids: string[]): Promise<void> {
  await chrome.storage.local.set({ [RUNTIME_KEY]: ids });
}

async function disableExtension(id: string): Promise<boolean> {
  try {
    const info = await chrome.management.get(id);
    if (info.type !== "extension" || !info.enabled || !info.mayDisable) {
      return false;
    }
    await chrome.management.setEnabled(id, false);
    return true;
  } catch (error) {
    console.warn("[GitHub Helper] 无法屏蔽扩展", id, error);
    return false;
  }
}

async function enableExtension(id: string): Promise<void> {
  try {
    const info = await chrome.management.get(id);
    if (!info.enabled && info.mayDisable) {
      await chrome.management.setEnabled(id, true);
    }
  } catch (error) {
    console.warn("[GitHub Helper] 无法恢复扩展", id, error);
  }
}

async function syncBlockedExtensions(): Promise<void> {
  const settings = await loadSettings();
  const runtimeDisabled = await getRuntimeDisabled();

  if (!settings.enable_extension) {
    for (const id of runtimeDisabled) await enableExtension(id);
    if (runtimeDisabled.length > 0) await setRuntimeDisabled([]);
    return;
  }

  const blocked = settings.github_blocked_extensions;
  const onGitHub = isGitHubUrl(await getActiveUrl());
  const nextRuntime = [...runtimeDisabled];

  if (onGitHub) {
    for (const id of blocked) {
      if (nextRuntime.includes(id)) continue;
      if (await disableExtension(id)) nextRuntime.push(id);
    }
    for (let index = nextRuntime.length - 1; index >= 0; index -= 1) {
      const id = nextRuntime[index];
      if (!blocked.includes(id)) {
        await enableExtension(id);
        nextRuntime.splice(index, 1);
      }
    }
  } else {
    for (const id of nextRuntime) await enableExtension(id);
    nextRuntime.length = 0;
  }

  const changed =
    nextRuntime.length !== runtimeDisabled.length ||
    nextRuntime.some((id, index) => id !== runtimeDisabled[index]);
  if (changed) await setRuntimeDisabled(nextRuntime);
}

let queue: Promise<void> = Promise.resolve();

function scheduleSync(): void {
  queue = queue.then(syncBlockedExtensions).catch(error => {
    console.error("[GitHub Helper] 同步扩展屏蔽状态失败", error);
  });
}

chrome.tabs.onActivated.addListener(() => scheduleSync());
chrome.tabs.onUpdated.addListener((_tabId, changeInfo) => {
  if (changeInfo.url) scheduleSync();
});
chrome.windows.onFocusChanged.addListener(() => scheduleSync());
chrome.runtime.onStartup.addListener(() => scheduleSync());
chrome.runtime.onInstalled.addListener(() => scheduleSync());
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local") return;
  if (changes.github_blocked_extensions || changes.enable_extension) {
    scheduleSync();
  }
});

scheduleSync();
initGitzipBackground();