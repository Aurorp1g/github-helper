/**
 * GitHub Helper - GitZip 后台服务
 * 功能迁移自 GitZipPro（https://github.com/fthux/GitZipPro）
 * 作者：Aurorp1g
 */
import { loadSettings } from "../lib/settings";
import {
  GZP_CANCEL_DOWNLOAD,
  GZP_CONTEXT_MENU_IDS,
  GZP_DOWNLOAD_CONTEXT_ITEM,
  GZP_DOWNLOAD_FILE,
  GZP_DOWNLOAD_STATUS,
  GZP_SHOW_ERROR_NOTIFICATION,
  GZP_UPDATE_CONTEXT_MENU,
} from "./constants";
import { t } from "./messages";

interface TrackedDownload {
  taskId: string;
  downloadId: number;
  tabId: number | null;
  downloadUrl: string | null;
  filename: string;
  zipSizeBytes: number | null;
  notifyShow: boolean;
  notifyOpen: boolean;
}

const activeDownloads = new Map<number, TrackedDownload>();

const DOWNLOAD_STORAGE_PREFIX = "gzpActiveDownload:";

const FALLBACK_ICON =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";

function trackDownload(download: TrackedDownload): void {
  activeDownloads.set(download.downloadId, download);
  const persisted: TrackedDownload = { ...download, downloadUrl: null };
  try {
    void chrome.storage.session.set({ [`${DOWNLOAD_STORAGE_PREFIX}${download.downloadId}`]: persisted });
  } catch (error) {
    console.warn("[GitHub Helper] 持久化下载任务失败", error);
  }
}

function forgetDownload(downloadId: number): void {
  activeDownloads.delete(downloadId);
  try {
    void chrome.storage.session.remove(`${DOWNLOAD_STORAGE_PREFIX}${downloadId}`);
  } catch (error) {
    console.warn("[GitHub Helper] 清理下载任务失败", error);
  }
}

async function resolveTrackedDownload(downloadId: number): Promise<TrackedDownload | null> {
  const cached = activeDownloads.get(downloadId);
  if (cached) return cached;
  try {
    const key = `${DOWNLOAD_STORAGE_PREFIX}${downloadId}`;
    const stored = await chrome.storage.session.get(key);
    const value = stored[key] as TrackedDownload | undefined;
    if (value) {
      activeDownloads.set(downloadId, value);
      return value;
    }
  } catch (error) {
    console.warn("[GitHub Helper] 读取下载任务失败", error);
  }
  return null;
}

function revokeDownloadUrl(download: TrackedDownload | null): void {
  if (!download || !download.downloadUrl || !download.downloadUrl.startsWith("blob:")) return;
  try {
    URL.revokeObjectURL(download.downloadUrl);
  } catch (error) {
    console.warn("[GitHub Helper] 释放下载链接失败", error);
  }
  download.downloadUrl = null;
}

function createDownloadUrl(base64: string, mimeType: string): string {
  if (
    typeof Blob === "function" &&
    typeof URL !== "undefined" &&
    typeof URL.createObjectURL === "function"
  ) {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) {
      bytes[index] = binary.charCodeAt(index);
    }
    return URL.createObjectURL(new Blob([bytes], { type: mimeType }));
  }
  return `data:${mimeType};base64,${base64}`;
}

function sendDownloadStatus(
  download: TrackedDownload,
  status: string,
  details: Record<string, unknown> = {}
): void {
  if (!download || download.tabId == null || !download.taskId) return;
  try {
    chrome.tabs.sendMessage(
      download.tabId,
      {
        type: GZP_DOWNLOAD_STATUS,
        taskId: download.taskId,
        downloadId: download.downloadId,
        status,
        zipSizeBytes: download.zipSizeBytes,
        ...details,
      },
      () => {
        void chrome.runtime.lastError;
      }
    );
  } catch (error) {
    console.warn("[GitHub Helper] 上报下载状态失败", error);
  }
}

function showNotification(title: string, message: string): void {
  try {
    chrome.notifications.create(
      {
        type: "basic",
        iconUrl: "icons/icon48.png",
        title,
        message,
        priority: 2,
      },
      () => {
        if (chrome.runtime.lastError) {
          chrome.notifications.create(
            {
              type: "basic",
              iconUrl: FALLBACK_ICON,
              title,
              message,
              priority: 2,
            },
            () => {
              void chrome.runtime.lastError;
            }
          );
        }
      }
    );
  } catch (error) {
    console.warn("[GitHub Helper] 显示系统通知失败", error);
  }
}

function findActiveDownload(
  taskId: unknown,
  downloadId: unknown
): [number, TrackedDownload] | null {
  for (const [id, download] of activeDownloads) {
    if (downloadId != null && id === downloadId) return [id, download];
    if (typeof taskId === "string" && download.taskId === taskId) return [id, download];
  }
  return null;
}

function createContextMenus(): void {
  chrome.contextMenus.removeAll(() => {
    void chrome.runtime.lastError;
    chrome.contextMenus.create({
      id: GZP_CONTEXT_MENU_IDS.ROOT,
      title: t("context_menu.root"),
      contexts: ["page", "link", "selection"],
      documentUrlPatterns: ["https://github.com/*"],
    });
    chrome.contextMenus.create({
      id: GZP_CONTEXT_MENU_IDS.CHECKED,
      parentId: GZP_CONTEXT_MENU_IDS.ROOT,
      title: t("context_menu.checked_items"),
      contexts: ["page", "link", "selection"],
      documentUrlPatterns: ["https://github.com/*"],
      enabled: false,
    });
    chrome.contextMenus.create({
      id: GZP_CONTEXT_MENU_IDS.SEPARATOR,
      parentId: GZP_CONTEXT_MENU_IDS.ROOT,
      type: "separator",
      contexts: ["page", "link", "selection"],
      documentUrlPatterns: ["https://github.com/*"],
    });
    chrome.contextMenus.create({
      id: GZP_CONTEXT_MENU_IDS.SELECTED,
      parentId: GZP_CONTEXT_MENU_IDS.ROOT,
      title: t("context_menu.selected_item", { name: "(none)" }),
      contexts: ["page", "link", "selection"],
      documentUrlPatterns: ["https://github.com/*"],
      enabled: false,
    });
  });
}

async function ensureContextMenus(): Promise<void> {
  const settings = await loadSettings();
  if (!settings.enable_extension || !settings.enable_gitzip) {
    chrome.contextMenus.removeAll(() => {
      void chrome.runtime.lastError;
    });
    return;
  }
  createContextMenus();
}

let contextMenuChain: Promise<void> = Promise.resolve();

function queueContextMenus(): void {
  contextMenuChain = contextMenuChain
    .then(() => ensureContextMenus())
    .catch((error) => {
      console.warn("[GitHub Helper] 初始化右键菜单失败", error);
    });
}

function handleDownloadFile(
  message: any,
  sender: chrome.runtime.MessageSender,
  sendResponse: (response: any) => void
): true {
  const {
    taskId,
    filename,
    base64,
    mimeType = "application/zip",
    zipSizeBytes,
    notifyShow,
    notifyOpen,
  } = message;

  if (typeof base64 !== "string" || base64.length === 0) {
    sendResponse({ ok: false, error: "empty-payload" });
    return true;
  }

  let downloadUrl: string | null = null;
  try {
    const safeFilename = String(filename || "download.zip").replace(/(^|\/)[.~]/g, "$1_");
    downloadUrl = createDownloadUrl(base64, mimeType);

    chrome.downloads.download(
      { url: downloadUrl, filename: safeFilename, saveAs: false, conflictAction: "uniquify" },
      (downloadId) => {
        const error = chrome.runtime.lastError?.message;
        if (error || downloadId == null) {
          if (downloadUrl && downloadUrl.startsWith("blob:")) {
            try {
              URL.revokeObjectURL(downloadUrl);
            } catch {
              // ignore
            }
          }
          sendResponse({ ok: false, error: error || "Download failed to start" });
          return;
        }

        const tracked: TrackedDownload = {
          taskId,
          downloadId,
          tabId: sender.tab && sender.tab.id != null ? sender.tab.id : null,
          downloadUrl,
          filename: safeFilename,
          zipSizeBytes: Number.isFinite(zipSizeBytes) ? zipSizeBytes : null,
          notifyShow: notifyShow !== false,
          notifyOpen: notifyOpen === true,
        };
        trackDownload(tracked);
        sendDownloadStatus(tracked, "started", {
          bytesReceived: 0,
          totalBytes: tracked.zipSizeBytes,
          progress: 0,
        });
        sendResponse({ ok: true, downloadId });
      }
    );
  } catch (error) {
    if (downloadUrl && downloadUrl.startsWith("blob:")) {
      try {
        URL.revokeObjectURL(downloadUrl);
      } catch {
        // ignore
      }
    }
    sendResponse({ ok: false, error: (error as Error).message });
  }

  return true;
}

function handleCancelDownload(
  message: any,
  sendResponse: (response: any) => void
): true {
  void cancelDownload(message, sendResponse);
  return true;
}

async function cancelDownload(message: any, sendResponse: (response: any) => void): Promise<void> {
  let entry: TrackedDownload | null = null;
  let downloadId: number | null = null;

  if (message.downloadId != null) {
    const tracked = await resolveTrackedDownload(message.downloadId);
    if (tracked) {
      entry = tracked;
      downloadId = tracked.downloadId;
    }
  }

  if (!entry) {
    const found = findActiveDownload(message.taskId, message.downloadId);
    if (found) {
      [downloadId, entry] = found;
    }
  }

  if (!entry || downloadId == null) {
    sendResponse({ ok: false, error: "Download task not found" });
    return;
  }

  const tracked = entry;
  const targetId = downloadId;

  chrome.downloads.cancel(targetId, () => {
    if (chrome.runtime.lastError) {
      sendResponse({ ok: false, error: chrome.runtime.lastError.message });
      return;
    }
    forgetDownload(targetId);
    revokeDownloadUrl(tracked);
    sendDownloadStatus(tracked, "cancelled");
    sendResponse({ ok: true });
  });
}

function handleUpdateContextMenu(
  message: any,
  sendResponse: (response: any) => void
): true {
  const { enabled, href, itemName, itemType } = message;
  const menuEnabled = enabled !== false && Boolean(href);
  const displayName = itemName || (href ? String(href).split("/").pop() : "unknown");
  let menuTitle = t("context_menu.selected_item", { name: "(none)" });

  if (menuEnabled && itemType === "file") {
    menuTitle = t("context_menu.selected_file", { name: displayName });
  } else if (menuEnabled && itemType === "folder") {
    menuTitle = t("context_menu.selected_folder", { name: displayName });
  } else if (menuEnabled) {
    menuTitle = t("context_menu.selected_item", { name: displayName });
  }

  chrome.contextMenus.update(
    GZP_CONTEXT_MENU_IDS.SELECTED,
    { title: menuTitle, enabled: menuEnabled },
    () => {
      const error = chrome.runtime.lastError;
      sendResponse(error ? { ok: false, error: error.message } : { ok: true });
    }
  );

  return true;
}

async function handleDownloadDelta(delta: chrome.downloads.DownloadDelta): Promise<void> {
  if (delta.id == null) return;

  const tracked = await resolveTrackedDownload(delta.id);
  if (!tracked) return;

  const deltaProgress = delta as unknown as {
    bytesReceived?: { current?: number };
    totalBytes?: { current?: number };
  };
  const bytesReceived =
    deltaProgress.bytesReceived && Number.isFinite(deltaProgress.bytesReceived.current)
      ? (deltaProgress.bytesReceived.current as number)
      : null;
  const totalBytes =
    deltaProgress.totalBytes && Number.isFinite(deltaProgress.totalBytes.current)
      ? (deltaProgress.totalBytes.current as number)
      : tracked.zipSizeBytes;

  if (bytesReceived !== null) {
    sendDownloadStatus(tracked, "progress", {
      bytesReceived,
      totalBytes,
      progress:
        Number.isFinite(totalBytes as number) && (totalBytes as number) > 0
          ? bytesReceived / (totalBytes as number)
          : null,
    });
  }

  if (delta.state && delta.state.current === "complete") {
    forgetDownload(delta.id);
    revokeDownloadUrl(tracked);
    sendDownloadStatus(tracked, "complete", {
      bytesReceived: tracked.zipSizeBytes,
      totalBytes: tracked.zipSizeBytes,
      progress: 1,
    });

    if (tracked.notifyShow) {
      showNotification(
        t("notifications.download_complete_title"),
        t("notifications.download_complete_msg")
      );
    }

    if (tracked.notifyOpen) {
      try {
        chrome.downloads.show(delta.id);
      } catch (error) {
        console.warn("[GitHub Helper] 打开下载目录失败", error);
      }
    }
  } else if (delta.state && delta.state.current === "interrupted") {
    forgetDownload(delta.id);
    revokeDownloadUrl(tracked);
    const code = delta.error && delta.error.current ? delta.error.current : "SAVE_INTERRUPTED";
    sendDownloadStatus(tracked, "interrupted", {
      code,
      message: t("downloader.save_interrupted"),
    });
  }
}

export function initGitzipBackground(): void {
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (!message || typeof message.type !== "string") return false;

    if (message.type === GZP_DOWNLOAD_FILE) {
      return handleDownloadFile(message, sender, sendResponse);
    }

    if (message.type === GZP_CANCEL_DOWNLOAD) {
      return handleCancelDownload(message, sendResponse);
    }

    if (message.type === GZP_UPDATE_CONTEXT_MENU) {
      return handleUpdateContextMenu(message, sendResponse);
    }

    if (message.type === GZP_SHOW_ERROR_NOTIFICATION) {
      const errorMessage = typeof message.message === "string" ? message.message : "";
      showNotification(t("notifications.download_failed_title"), errorMessage);
      sendResponse({ ok: true });
      return false;
    }

    return false;
  });

  chrome.contextMenus.onClicked.addListener((info, tab) => {
    if (info.menuItemId !== GZP_CONTEXT_MENU_IDS.SELECTED || !tab || tab.id == null) return;
    chrome.tabs.sendMessage(tab.id, { type: GZP_DOWNLOAD_CONTEXT_ITEM }, () => {
      void chrome.runtime.lastError;
    });
  });

  chrome.downloads.onChanged.addListener((delta) => {
    if (!delta.id) return;
    void handleDownloadDelta(delta);
  });

  chrome.runtime.onInstalled.addListener(() => {
    queueContextMenus();
  });

  chrome.runtime.onStartup.addListener(() => {
    queueContextMenus();
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local") return;
    if (changes.enable_gitzip || changes.enable_extension) {
      queueContextMenus();
    }
  });

  queueContextMenus();
}