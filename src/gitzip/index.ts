/**
 * GitHub Helper - GitZip 打包下载界面
 * 功能迁移自 GitZipPro（https://github.com/fthux/GitZipPro）
 * 作者：Aurorp1g
 */
import {
  addRuntimeMessageListener,
  removeRuntimeMessageListener,
  safeSendMessage,
} from "../lib/messaging";
import type { Settings } from "../lib/settings";
import {
  DEFAULT_BUTTON_POSITION,
  DEFAULT_NAMING_PRESET,
  GZP_DOWNLOAD_CONTEXT_ITEM,
  GZP_SHOW_ERROR_NOTIFICATION,
  GZP_UPDATE_CONTEXT_MENU,
} from "./constants";
import { resolveGitHubUrl, start as startDownloadCore } from "./downloader";
import { t } from "./messages";
import type { DownloadError, DownloadProgress, DownloadResult, DownloadTask, GitzipSettings } from "./types";
import contentCss from "./content.css?raw";

const STYLE_ID = "github-helper-gitzip-style";
const CARD_SELECT_CLASS = "gzp-card-cb";

const BTN_STATES = {
  IDLE: "idle",
  LOADING: "loading",
  DONE: "done",
  ERROR: "error",
  CANCELLED: "cancelled",
} as const;

const DOWNLOAD_PHASES = ["scan", "download", "compress", "save"] as const;

interface RuntimeSettings {
  showFileSizes: boolean;
  doubleClickSelect: boolean;
  buttonPosition: string;
  download: GitzipSettings;
}

let initialized = false;
let runtime: RuntimeSettings = buildRuntimeFromDefaults();

const selectedItems = new Map<Element, string>();
const fileSizeCache = new Map<string, string>();
const fileSizeRefCache = new Map<string, Promise<string[]>>();
const fileSizeAbortControllers = new Map<string, AbortController>();
const fileSizeDirCache = new Map<string, { sizes: Map<string, number>; expiresAt: number }>();
const fileSizeDirPending = new Map<string, Promise<Map<string, number> | null>>();
const FILE_SIZE_CACHE_TTL_MS = 5 * 60 * 1000;
let fileSizeRateLimitedUntil = 0;

let downloadControl: HTMLElement | null = null;
let downloadBtn: HTMLButtonElement | null = null;
let resultToggleBtn: HTMLButtonElement | null = null;
let downloadPanel: HTMLElement | null = null;
let cleanupTimeout: number | null = null;
let isNavigating = false;

let hoveredContextItem: { row: Element; href: string; itemName: string; itemType: string } | null = null;
let lastRightClickedRow: Element | null = null;
let lastRightClickedHref: string | null = null;

let activeDownload: DownloadTask | null = null;
let lastDownloadItems: Map<Element, string> | null = null;
let lastProgress: DownloadProgress | null = null;
let lastError: DownloadError | null = null;
let lastResult: DownloadResult | null = null;
let isCancelling = false;
let panelCollapsed = false;
let panelState: string = BTN_STATES.IDLE;

const systemThemeQuery: MediaQueryList | null = window.matchMedia
  ? window.matchMedia("(prefers-color-scheme: dark)")
  : null;

let domAbort: AbortController | null = null;

let bodyObserver: MutationObserver | null = null;
let dockObserver: MutationObserver | null = null;

const runtimeMessageListener = (message: any, _sender: chrome.runtime.MessageSender, sendResponse: (resp: any) => void) => {
  if (message && message.type === GZP_DOWNLOAD_CONTEXT_ITEM) {
    const hasCurrentItem = lastRightClickedRow && document.contains(lastRightClickedRow) && lastRightClickedHref;
    if (!hasCurrentItem) {
      sendResponse({ ok: false, error: "Context menu item is no longer available" });
      return false;
    }
    handleContextMenuDownload(lastRightClickedHref as string);
    sendResponse({ ok: true });
    return true;
  }
  return false;
};

function buildRuntimeFromDefaults(): RuntimeSettings {
  return {
    showFileSizes: true,
    doubleClickSelect: true,
    buttonPosition: DEFAULT_BUTTON_POSITION,
    download: {
      namingPreset: DEFAULT_NAMING_PRESET,
      namingCustom: "",
      notifyShow: true,
      notifySound: true,
      notifyOpen: false,
      githubToken: "",
      tokenAccessMode: "anonymous",
    },
  };
}

function buildRuntime(settings: Settings): RuntimeSettings {
  return {
    showFileSizes: settings.gitzip_show_file_sizes !== false,
    doubleClickSelect: settings.gitzip_double_click_select !== false,
    buttonPosition: DEFAULT_BUTTON_POSITION,
    download: {
      namingPreset: settings.gitzip_naming_preset || DEFAULT_NAMING_PRESET,
      namingCustom: settings.gitzip_naming_custom || "",
      notifyShow: settings.gitzip_notify_show !== false,
      notifySound: settings.gitzip_notify_sound !== false,
      notifyOpen: settings.gitzip_notify_open === true,
      githubToken: settings.gitzip_github_token || "",
      tokenAccessMode: settings.gitzip_github_token ? "custom" : "anonymous",
    },
  };
}

function isRepoFilePage(): boolean {
  if (location.hostname !== "github.com") return false;
  const parts = location.pathname.replace(/^\//, "").split("/").filter(Boolean);
  if (parts.length < 2) return false;
  const thirdSegment = parts[2];
  const excluded = new Set([
    "issues", "pull", "pulls", "wiki", "settings",
    "actions", "projects", "security", "pulse", "graphs",
    "releases", "tags", "commits", "compare", "discussions",
    "stargazers", "watchers", "network", "forks", "search",
    "sponsors", "packages",
  ]);
  if (thirdSegment && excluded.has(thirdSegment)) return false;
  return !thirdSegment || thirdSegment === "tree" || thirdSegment === "blob" || parts.length === 2;
}

function isAuroraOverflowRow(row: Element): boolean {
  return row.hasAttribute("data-gh-aurora-overflow");
}

function getFileRows(): HTMLElement[] {
  const selectors = [
    'table[aria-label="Files"] tbody tr',
    "table.react-directory-row-default-container tbody tr",
    'table[class*="DirectoryEntries"] tbody tr',
    'div[role="rowgroup"] > div[role="row"]',
    ".js-navigation-container > .js-navigation-item",
    'tr:has(a[href*="/blob/"]), tr:has(a[href*="/tree/"])',
  ];

  for (const selector of selectors) {
    let rows: NodeListOf<Element>;
    try {
      rows = document.querySelectorAll(selector);
    } catch {
      continue;
    }
    if (rows.length > 0) {
      return Array.from(rows).filter(
        (row) => !row.closest(".markdown-body") && !isAuroraOverflowRow(row)
      ) as HTMLElement[];
    }
  }
  return [];
}

function getPathFromRow(row: Element): string {
  const linkSelectors = [
    "a.Link--primary[href]",
    'a[data-testid="link"]',
    'a[href*="/blob/"]',
    'a[href*="/tree/"]',
    ".js-navigation-open[href]",
    'a[class*="Link"]',
  ];

  for (const selector of linkSelectors) {
    const link = row.querySelector(selector);
    if (link && link.getAttribute("href")) {
      let href = link.getAttribute("href") as string;
      if (href.startsWith("/")) {
        href = location.origin + href;
      }
      return href;
    }
  }

  const anyLink = row.querySelector("a[href*='/']");
  if (anyLink) {
    return anyLink.getAttribute("href") || "";
  }
  return "";
}

function toPathname(value: string): string {
  if (!value) return "";
  try {
    return new URL(value, location.origin).pathname;
  } catch {
    return value;
  }
}

/**
 * 行内选择框（含双击选择、导航清空）变化后，把状态同步回图库卡片上的选择框。
 */
function syncCardCheckbox(row: Element, checked: boolean): void {
  const path = toPathname(getPathFromRow(row));
  if (!path) return;
  document
    .querySelectorAll<HTMLElement>(".gh-image-layout-card[data-gh-image-layout-path]")
    .forEach((card) => {
      if (card.dataset.ghImageLayoutPath !== path) return;
      const cb = card.querySelector<HTMLInputElement>(
        `.${CARD_SELECT_CLASS} .gzp-checkbox`
      );
      if (cb) cb.checked = checked;
    });
}

function formatSize(bytes: number): string {
  const units = ["B", "KB", "MB", "GB"];
  let size = bytes;
  let unitIndex = 0;
  while (size >= 1024 && unitIndex < units.length - 1) {
    size /= 1024;
    unitIndex++;
  }
  return `${size.toFixed(size < 10 ? 1 : 0)} ${units[unitIndex]}`;
}

async function fetchDirectorySizes(
  owner: string,
  repo: string,
  branch: string,
  dirPath: string,
  signal: AbortSignal,
  githubToken: string,
  tokenAccessMode: string
): Promise<Map<string, number> | null> {
  const key = `${owner}/${repo}@${branch}:${dirPath}`;
  const cached = fileSizeDirCache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.sizes;

  const pending = fileSizeDirPending.get(key);
  if (pending) return pending;

  const headers: Record<string, string> = { Accept: "application/vnd.github.v3+json" };
  if (githubToken && tokenAccessMode === "custom") {
    headers.Authorization = `token ${githubToken}`;
  }

  const encodedDir = dirPath.split("/").map(encodeURIComponent).join("/");
  const apiUrl = `https://api.github.com/repos/${owner}/${repo}/contents${dirPath ? `/${encodedDir}` : ""}?ref=${encodeURIComponent(branch)}`;

  const promise = (async (): Promise<Map<string, number> | null> => {
    try {
      const response = await fetch(apiUrl, { headers, signal });
      if (response.status === 403 || response.status === 429) {
        const resetHeader = response.headers.get("x-ratelimit-reset");
        const resetAt = resetHeader ? Number.parseInt(resetHeader, 10) * 1000 : 0;
        fileSizeRateLimitedUntil = resetAt > Date.now() ? resetAt : Date.now() + 60 * 1000;
        console.warn("[GitHub Helper] 文件大小查询触发速率限制，已暂停展示文件大小");
        return null;
      }
      if (!response.ok) return null;

      const data = await response.json();
      const sizes = new Map<string, number>();
      if (Array.isArray(data)) {
        for (const entry of data) {
          if (entry && typeof entry.size === "number" && typeof entry.path === "string") {
            sizes.set(entry.path as string, entry.size as number);
          }
        }
      }
      fileSizeDirCache.set(key, { sizes, expiresAt: Date.now() + FILE_SIZE_CACHE_TTL_MS });
      return sizes;
    } catch (error) {
      if ((error as Error).name !== "AbortError") {
        console.warn("[GitHub Helper] 文件大小查询失败", error);
      }
      return null;
    } finally {
      fileSizeDirPending.delete(key);
    }
  })();

  fileSizeDirPending.set(key, promise);
  return promise;
}

async function fetchFileSize(fileHref: string): Promise<string> {
  if (fileSizeCache.has(fileHref)) {
    return fileSizeCache.get(fileHref) as string;
  }
  if (!runtime.showFileSizes) return "";
  if (Date.now() < fileSizeRateLimitedUntil) {
    fileSizeCache.set(fileHref, "");
    return "";
  }

  const { githubToken, tokenAccessMode } = runtime.download;

  const abortController = new AbortController();
  fileSizeAbortControllers.set(fileHref, abortController);

  try {
    const info = await resolveGitHubUrl(
      fileHref,
      abortController.signal,
      githubToken,
      tokenAccessMode,
      fileSizeRefCache
    );
    if (!info || info.type !== "file" || !info.path) {
      fileSizeCache.set(fileHref, "");
      return "";
    }

    const dirPath = info.path.includes("/") ? info.path.slice(0, info.path.lastIndexOf("/")) : "";
    const sizes = await fetchDirectorySizes(
      info.owner,
      info.repo,
      info.branch,
      dirPath,
      abortController.signal,
      githubToken,
      tokenAccessMode
    );
    const size = sizes ? sizes.get(info.path) : undefined;
    if (typeof size === "number") {
      const sizeStr = formatSize(size);
      fileSizeCache.set(fileHref, sizeStr);
      return sizeStr;
    }

    fileSizeCache.set(fileHref, "");
    return "";
  } catch (e) {
    const err = e as Error;
    if (err.name !== "AbortError") fileSizeCache.set(fileHref, "");
    return "";
  } finally {
    fileSizeAbortControllers.delete(fileHref);
  }
}

function isVirtualRow(row: Element): boolean {
  return row.hasAttribute("data-gh-aurora-virtual");
}

/**
 * 图片布局插入的图库行不是真实文件行，它内部带有 blob/tree 链接，
 * 会被行扫描误判为可下载项。必须排除，否则会在图库里塞入勾选框并改乱列布局。
 */
function isImageLayoutRow(row: Element): boolean {
  return (
    row.classList.contains("gh-image-layout-row") ||
    Boolean(row.querySelector(".gh-image-layout-gallery"))
  );
}

function clearAllFileSizes(): void {
  fileSizeAbortControllers.forEach((controller) => controller.abort());
  fileSizeAbortControllers.clear();
  fileSizeDirPending.clear();

  document.querySelectorAll(".gzp-file-size-cell").forEach((cell) => cell.parentNode?.removeChild(cell));

  document.querySelectorAll("table[data-gzp-colspan-fixed]").forEach((table) => {
    table.removeAttribute("data-gzp-colspan-fixed");
    table.querySelectorAll("[colspan]").forEach((cell) => {
      if (cell.closest('[data-gh-aurora-virtual="1"]')) return;
      if (cell.closest(".gh-image-layout-row")) return;
      const currentColspan = parseInt(cell.getAttribute("colspan") || "0", 10);
      if (currentColspan >= 4 && currentColspan <= 11) {
        cell.setAttribute("colspan", (currentColspan - 1).toString());
      }
    });
  });
}

async function displayFileSizeInRow(row: Element): Promise<void> {
  if (row.querySelector(".gzp-file-size-cell")) return;

  // 虚拟行的名称单元格已跨列且其余列被隐藏，插入大小列会让整张表多出一列。
  if (isVirtualRow(row)) return;

  const dateColumnSelectors = [
    "td:last-child",
    'div[role="gridcell"]:last-child',
    ".js-navigation-item > .js-navigation-cell:last-child",
    "td:has(time)",
    'div[role="gridcell"]:has(time)',
  ];

  let dateColumn: HTMLElement | null = null;
  for (const selector of dateColumnSelectors) {
    let element: Element | null = null;
    try {
      element = row.querySelector(selector);
    } catch {
      element = null;
    }
    if (element) {
      dateColumn = element as HTMLElement;
      break;
    }
  }
  if (!dateColumn) return;

  const sizeCell = document.createElement(dateColumn.tagName) as HTMLElement;
  sizeCell.className = "gzp-file-size-cell";
  sizeCell.textContent = "…";
  sizeCell.style.color = "#8b949e";
  sizeCell.style.fontSize = "12px";
  sizeCell.style.fontFamily =
    "ui-monospace, SFMono-Regular, SF Mono, Menlo, Consolas, Liberation Mono, monospace";
  sizeCell.style.whiteSpace = "nowrap";
  sizeCell.style.textAlign = "right";
  sizeCell.style.paddingRight = "16px";
  sizeCell.style.minWidth = "40px";
  sizeCell.style.width = "40px";

  dateColumn.parentNode?.insertBefore(sizeCell, dateColumn);

  const table = row.closest("table");
  if (table && !table.hasAttribute("data-gzp-colspan-fixed")) {
    table.setAttribute("data-gzp-colspan-fixed", "true");
    table.querySelectorAll("[colspan]").forEach((cell) => {
      if (cell.closest('[data-gh-aurora-virtual="1"]')) return;
      if (cell.closest(".gh-image-layout-row")) return;
      const currentColspan = parseInt(cell.getAttribute("colspan") || "0", 10);
      if (currentColspan >= 3 && currentColspan <= 10) {
        cell.setAttribute("colspan", (currentColspan + 1).toString());
      }
    });
  }

  if (row.querySelector("a[href*='/tree/']")) {
    sizeCell.textContent = "";
    return;
  }

  const fileLink = row.querySelector("a[href*='/blob/']");
  if (!fileLink) {
    sizeCell.textContent = "";
    return;
  }

  const size = await fetchFileSize(fileLink.getAttribute("href") as string);
  sizeCell.textContent = size || "";
}

function getTargetCell(row: Element): HTMLElement {
  const largeScreenCell = row.querySelector(".react-directory-row-name-cell-large-screen") as HTMLElement | null;
  if (largeScreenCell && window.getComputedStyle(largeScreenCell).display !== "none") {
    return largeScreenCell;
  }

  const smallScreenCell = row.querySelector(".react-directory-row-name-cell-small-screen") as HTMLElement | null;
  if (smallScreenCell) {
    smallScreenCell.style.display = "flex";
    smallScreenCell.style.alignItems = "center";
    return smallScreenCell;
  }

  const cellSelectors = [
    "td:first-child",
    'div[role="gridcell"]:first-child',
    ".js-navigation-item > .js-navigation-cell:first-child",
    ".Box-row > div:first-child",
    "td:nth-child(1)",
  ];

  for (const selector of cellSelectors) {
    const cells = row.querySelectorAll(selector);
    for (const cell of cells) {
      const style = window.getComputedStyle(cell);
      if (style.display !== "none" && style.visibility !== "hidden") {
        if (cell.classList.contains("react-directory-row-name-cell-small-screen")) {
          (cell as HTMLElement).style.display = "flex";
          (cell as HTMLElement).style.alignItems = "center";
        }
        return cell as HTMLElement;
      }
    }
  }

  const allCells = row.querySelectorAll("td, div[role='gridcell']");
  for (const cell of allCells) {
    if (window.getComputedStyle(cell).display !== "none") {
      return cell as HTMLElement;
    }
  }

  return row as HTMLElement;
}

function createCheckbox(row: Element, isChecked = false): { wrapper: HTMLElement; cb: HTMLInputElement } {
  const wrapper = document.createElement("span");
  wrapper.className = "gzp-cb-wrapper";
  wrapper.setAttribute("data-gzp-cb-wrapper", "true");
  wrapper.style.display = "inline-flex";
  wrapper.style.alignItems = "center";
  wrapper.style.justifyContent = "center";
  wrapper.style.width = "20px";
  wrapper.style.height = "20px";
  wrapper.style.marginRight = "8px";
  wrapper.style.flexShrink = "0";

  const cb = document.createElement("input");
  cb.type = "checkbox";
  cb.className = "gzp-checkbox";
  cb.setAttribute("aria-label", t("checkbox.select_for_download"));
  cb.checked = isChecked;
  cb.style.width = "16px";
  cb.style.height = "16px";
  cb.style.margin = "0";
  cb.style.cursor = "pointer";

  cb.addEventListener("change", (e) => {
    e.stopPropagation();
    if (cb.checked) {
      selectedItems.set(row, getPathFromRow(row));
      row.classList.add("gzp-row--selected");
    } else {
      selectedItems.delete(row);
      row.classList.remove("gzp-row--selected");
    }
    syncCardCheckbox(row, cb.checked);
    updateDownloadButton();
  });

  cb.addEventListener("click", (e) => e.stopPropagation());
  wrapper.addEventListener("click", (e) => e.stopPropagation());

  wrapper.appendChild(cb);
  return { wrapper, cb };
}

function attachRowBehavior(row: Element): void {
  // 「…」行只用于跳转到目录，不参与打包下载。
  if (isAuroraOverflowRow(row)) {
    row.classList.remove("gzp-row", "gzp-row-initialized", "gzp-row--selected");
    row.querySelectorAll(".gzp-cb-wrapper, .gzp-checkbox, .gzp-file-size-cell").forEach((node) => node.remove());
    selectedItems.delete(row);
    return;
  }

  if (isImageLayoutRow(row)) {
    row.classList.remove("gzp-row", "gzp-row-initialized", "gzp-row--selected");
    row.querySelectorAll(".gzp-cb-wrapper, .gzp-file-size-cell").forEach((node) => node.remove());
    // 图库卡片里的选择框挂在卡片插槽上，不能被当成行选择框清掉。
    row.querySelectorAll(".gzp-checkbox").forEach((node) => {
      if (!node.closest(`.${CARD_SELECT_CLASS}`)) node.remove();
    });
    selectedItems.delete(row);
    return;
  }

  if (row.querySelector(".gzp-cb-wrapper")) {
    row.classList.add("gzp-row-initialized", "gzp-row");
    if (selectedItems.has(row)) row.classList.add("gzp-row--selected");
    syncCardCheckbox(row, selectedItems.has(row));
    return;
  }

  const isParentDirectoryRow =
    row.querySelector(
      'a[aria-label*="Go to parent directory"], a[aria-label="Parent directory"], .js-navigation-open[title=".."]'
    ) !== null;

  if (isParentDirectoryRow) {
    row.classList.add("gzp-row-initialized");
    return;
  }

  if (row.querySelector('.gzp-checkbox, input[type="checkbox"]')) {
    row.classList.add("gzp-row-initialized");
    return;
  }

  row.classList.add("gzp-row-initialized");
  row.classList.add("gzp-row");

  row.querySelectorAll(".gzp-cb-wrapper").forEach((wrapper) => wrapper.parentNode?.removeChild(wrapper));
  row.querySelectorAll(".gzp-checkbox").forEach((cb) => cb.parentNode?.removeChild(cb));
  row.querySelectorAll(".gzp-file-size").forEach((sizeEl) => sizeEl.parentNode?.removeChild(sizeEl));

  const { wrapper, cb } = createCheckbox(row, false);
  const targetCell = getTargetCell(row);

  targetCell.classList.add("gzp-cell");
  if (getComputedStyle(targetCell).position === "static") {
    targetCell.style.position = "relative";
  }
  targetCell.insertBefore(wrapper, targetCell.firstChild);

  if (runtime.showFileSizes) {
    void displayFileSizeInRow(row);
  }

  if (selectedItems.has(row)) {
    cb.checked = true;
    row.classList.add("gzp-row--selected");
    wrapper.classList.add("gzp-cb-wrapper--visible");
  } else {
    row.classList.remove("gzp-row--selected");
  }

  row.addEventListener("mouseenter", () => wrapper.classList.add("gzp-cb-wrapper--visible"));
  row.addEventListener("mouseleave", () => {
    if (!cb.checked) wrapper.classList.remove("gzp-cb-wrapper--visible");
  });
  if (cb.checked) wrapper.classList.add("gzp-cb-wrapper--visible");

  let lastClickTime = 0;
  row.addEventListener("click", (e) => {
    const target = e.target as HTMLElement;
    const clickedCheckbox = target.classList.contains("gzp-checkbox") || target.closest(".gzp-checkbox");
    const clickedWrapper = target.classList.contains("gzp-cb-wrapper") || target.closest(".gzp-cb-wrapper");
    if (clickedCheckbox || clickedWrapper) return;

    const currentTime = Date.now();
    const isDoubleClick = currentTime - lastClickTime < 500;
    lastClickTime = currentTime;

    if (isDoubleClick && runtime.doubleClickSelect) {
      e.stopPropagation();
      e.preventDefault();
      cb.checked = !cb.checked;
      cb.dispatchEvent(new Event("change", { bubbles: false }));
    }
  });

  setupRowContextMenu(row);
}

function getContextMenuItem(row: Element) {
  const href = getPathFromRow(row);
  if (!href) return null;

  const link = row.querySelector('a[href*="/tree/"], a[href*="/blob/"]');
  const itemName = link ? (link.textContent || "").trim() : href.split("/").pop() || "";
  const itemType = href.includes("/blob/") ? "file" : href.includes("/tree/") ? "folder" : "unknown";
  return { row, href, itemName, itemType };
}

function updateContextMenuItem(item: ReturnType<typeof getContextMenuItem>): void {
  safeSendMessage({
    type: GZP_UPDATE_CONTEXT_MENU,
    enabled: Boolean(item),
    href: item ? item.href : null,
    itemName: item ? item.itemName : null,
    itemType: item ? item.itemType : null,
  });
}

function clearContextMenuSelection(): void {
  hoveredContextItem = null;
  lastRightClickedRow = null;
  lastRightClickedHref = null;
  updateContextMenuItem(null);
}

function prepareContextMenuItem(row: Element, lockItem = false): boolean {
  const item = getContextMenuItem(row);
  if (!item) return false;

  hoveredContextItem = item;
  if (lockItem) {
    lastRightClickedRow = row;
    lastRightClickedHref = item.href;
  }
  updateContextMenuItem(item);
  return true;
}

function getContextMenuRow(event: Event): Element | null {
  const target = event.target instanceof Element ? event.target : null;
  return target ? target.closest(".gzp-row-initialized.gzp-row") : null;
}

function setupRowContextMenu(row: Element): void {
  row.addEventListener("mouseenter", () => prepareContextMenuItem(row));
  row.addEventListener("mouseleave", () => {
    if (!hoveredContextItem || hoveredContextItem.row !== row) return;
    hoveredContextItem = null;
  });
}

function handleContextMenuDownload(href: string): void {
  if (!href) return;
  const downloadMap = new Map<Element, string>();
  downloadMap.set(document.createElement("div"), href);
  startDownload(downloadMap);
}

function attachAllRows(): void {
  if (cleanupTimeout) window.clearTimeout(cleanupTimeout);
  cleanupTimeout = window.setTimeout(() => {
    if (!initialized || !isRepoFilePage()) return;
    const rows = getFileRows();
    if (rows.length === 0) {
      window.setTimeout(attachAllRows, 100);
      return;
    }
    rows.forEach(attachRowBehavior);
    attachCardCheckboxes();
  }, 30);
}

/**
 * 图片平铺会把目录行替换成图库卡片，原行虽然还在 DOM 里但被隐藏。
 * 这里把选择框放进卡片的 start 插槽（图片左下角），选择状态仍然记录在原始行上，
 * 因此打包下载、全选、清空等既有逻辑无需改动。
 */
function attachCardCheckboxes(): void {
  const cards = document.querySelectorAll<HTMLElement>(
    ".gh-image-layout-card[data-gh-image-layout-path]"
  );
  if (cards.length === 0) return;

  // 统一用 pathname 作为键：卡片存的是 URL.pathname（已编码），
  // 而行的 href 可能是未编码的原始属性值，直接比较字符串会因空格/中文名而不相等。
  const rowByPath = new Map<string, HTMLElement>();
  for (const row of getFileRows()) {
    // 图库行本身也包含卡片链接，会把卡片的路径错配到图库行上，必须跳过。
    if (isImageLayoutRow(row)) continue;
    const path = toPathname(getPathFromRow(row));
    if (path) rowByPath.set(path, row);
  }

  cards.forEach((card) => {
    const path = card.dataset.ghImageLayoutPath ?? "";
    const row = path ? rowByPath.get(path) : undefined;
    const slot = card.querySelector<HTMLElement>(
      '.gh-image-layout-card-slot[data-gh-image-layout-slot="start"]'
    );
    if (!row || !slot) return;

    let wrapper = slot.querySelector<HTMLElement>(`.${CARD_SELECT_CLASS}`);
    if (!wrapper) {
      wrapper = document.createElement("div");
      wrapper.className = CARD_SELECT_CLASS;

      const cb = document.createElement("input");
      cb.type = "checkbox";
      cb.className = "gzp-checkbox";
      cb.setAttribute("aria-label", t("checkbox.select_for_download"));
      cb.style.width = "16px";
      cb.style.height = "16px";
      cb.style.margin = "0";
      cb.style.cursor = "pointer";

      cb.addEventListener("change", () => {
        if (cb.checked) {
          selectedItems.set(row, getPathFromRow(row));
          row.classList.add("gzp-row--selected");
        } else {
          selectedItems.delete(row);
          row.classList.remove("gzp-row--selected");
        }
        const rowCb = row.querySelector<HTMLInputElement>(".gzp-checkbox");
        if (rowCb) rowCb.checked = cb.checked;
        updateDownloadButton();
      });
      cb.addEventListener("click", (event) => event.stopPropagation());
      wrapper.addEventListener("click", (event) => event.stopPropagation());

      wrapper.appendChild(cb);
      slot.appendChild(wrapper);
    }

    const cb = wrapper.querySelector<HTMLInputElement>(".gzp-checkbox");
    if (cb) cb.checked = selectedItems.has(row);
  });
}

function resolveDownloadTheme(): "dark" | "light" {
  const colorMode = document.documentElement.getAttribute("data-color-mode");
  if (colorMode === "dark") return "dark";
  if (colorMode === "light") return "light";
  return systemThemeQuery && systemThemeQuery.matches ? "dark" : "light";
}

function applyDownloadTheme(): void {
  const resolved = resolveDownloadTheme();
  [downloadControl, downloadBtn, resultToggleBtn, downloadPanel].forEach((element) => {
    if (element) element.dataset.gzpTheme = resolved;
  });
}

function escapeHTML(value: unknown): string {
  return String(value == null ? "" : value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function formatBytes(bytes: number | null | undefined): string {
  if (!Number.isFinite(bytes as number) || (bytes as number) < 0) {
    return t("download_progress.unknown_size");
  }
  const units = ["B", "KB", "MB", "GB"];
  let value = bytes as number;
  let index = 0;
  while (value >= 1024 && index < units.length - 1) {
    value /= 1024;
    index++;
  }
  const digits = value >= 10 || index === 0 ? 0 : 1;
  return `${value.toFixed(digits)} ${units[index]}`;
}

function getPhaseLabel(phase: string): string {
  return t(`download_progress.phase_${phase}`);
}

function getProgressLabel(progress: DownloadProgress | null): string {
  if (!progress) return "";
  if (progress.phase === "scan") {
    const count = Number.isFinite(progress.totalFiles as number) ? (progress.totalFiles as number) : 0;
    const size =
      Number.isFinite(progress.totalBytes as number) && (progress.totalBytes as number) > 0
        ? ` · ${progress.totalBytesKnown ? "" : t("download_progress.at_least")}${formatBytes(progress.totalBytes)}`
        : "";
    return `${count} ${t("download_progress.files")}${size}`;
  }
  if (progress.phase === "download") {
    const files = `${progress.completedFiles || 0} / ${progress.totalFiles || 0}`;
    const bytes =
      Number.isFinite(progress.totalBytes as number) && (progress.totalBytes as number) > 0
        ? ` · ${formatBytes(progress.completedBytes || 0)} / ${progress.totalBytesKnown ? "" : t("download_progress.at_least")}${formatBytes(progress.totalBytes)}`
        : "";
    return `${files} ${t("download_progress.files")}${bytes}`;
  }
  if (progress.phase === "compress") {
    return `${t("download_progress.source_size")} ${formatBytes(progress.totalBytes)}`;
  }
  if (progress.phase === "save") {
    const total = Number.isFinite(progress.zipSizeBytes as number)
      ? (progress.zipSizeBytes as number)
      : progress.totalBytes;
    if (Number.isFinite(progress.completedBytes as number) && (progress.completedBytes as number) > 0 && Number.isFinite(total as number)) {
      return `${formatBytes(progress.completedBytes)} / ${formatBytes(total)}`;
    }
    return `${t("download_progress.zip_size")} ${formatBytes(total)}`;
  }
  return "";
}

function getBtnProgressText(): string {
  if (!lastProgress) return "";
  if (Number.isFinite(lastProgress.phaseProgress as number)) {
    return `${Math.round((lastProgress.phaseProgress as number) * 100)}%`;
  }
  return getPhaseLabel(lastProgress.phase);
}

function getChevronIconHTML(expanded: boolean): string {
  return `
      <svg class="gzp-chevron-icon${expanded ? " gzp-chevron-icon--expanded" : ""}" viewBox="0 0 24 24"
           fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"
           stroke-linejoin="round" aria-hidden="true">
        <path d="m6 9 6 6 6-6"/>
      </svg>`;
}

function getBtnHTML(state: string): string {
  switch (state) {
    case BTN_STATES.IDLE:
      return `
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none"
               stroke="currentColor" stroke-width="2.2" stroke-linecap="round"
               stroke-linejoin="round" class="gzp-icon">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
            <polyline points="7 10 12 15 17 10"/>
            <line x1="12" y1="15" x2="12" y2="3"/>
          </svg>
          <span class="gzp-btn-label">${t("download_btn.idle")}</span>
          <span class="gzp-btn-badge"></span>`;
    case BTN_STATES.LOADING:
      return `
          <span class="gzp-spinner"></span>
          <span class="gzp-btn-label">${isCancelling ? t("download_btn.cancelling") : t("download_btn.loading")}</span>
          <span class="gzp-btn-progress">${escapeHTML(getBtnProgressText())}</span>`;
    default:
      return "";
  }
}

function getResultToggleHTML(): string {
  const hasTerminalStatus = [BTN_STATES.DONE, BTN_STATES.ERROR, BTN_STATES.CANCELLED].includes(panelState as any);
  const statusDot = hasTerminalStatus ? '<span class="gzp-result-status-dot" aria-hidden="true"></span>' : "";
  return `${statusDot}${getChevronIconHTML(!panelCollapsed)}`;
}

function syncDownloadControlState(): void {
  if (!downloadControl || !downloadBtn || !resultToggleBtn) return;
  const downloadHidden = downloadBtn.classList.contains("gzp-download-btn--hidden");
  const toggleHidden = resultToggleBtn.classList.contains("gzp-result-toggle--hidden");
  downloadControl.classList.toggle("gzp-download-control--has-toggle", !toggleHidden);
  downloadControl.classList.toggle("gzp-download-control--hidden", downloadHidden && toggleHidden);
}

function renderResultToggle(): void {
  if (!resultToggleBtn) return;
  const hasDetails = panelState !== BTN_STATES.IDLE;
  resultToggleBtn.classList.toggle("gzp-result-toggle--hidden", !hasDetails);
  if (!hasDetails) {
    syncDownloadControlState();
    return;
  }
  resultToggleBtn.dataset.state = panelState;
  resultToggleBtn.innerHTML = getResultToggleHTML();
  const actionLabel = t(panelCollapsed ? "download_progress.expand" : "download_progress.collapse");
  const stateLabel =
    panelState === BTN_STATES.DONE
      ? t("download_progress.last_download")
      : panelState === BTN_STATES.ERROR
        ? t("download_progress.failed")
        : panelState === BTN_STATES.CANCELLED
          ? t("download_progress.cancelled")
          : "";
  const accessibleLabel = stateLabel ? `${stateLabel}: ${actionLabel}` : actionLabel;
  resultToggleBtn.title = accessibleLabel;
  resultToggleBtn.setAttribute("aria-label", accessibleLabel);
  resultToggleBtn.setAttribute("aria-expanded", String(!panelCollapsed));
  syncDownloadControlState();
}

function setBtnState(state: string): void {
  if (!downloadBtn) return;
  downloadBtn.innerHTML = getBtnHTML(state);
  downloadBtn.dataset.state = state;
  downloadBtn.disabled = state === BTN_STATES.LOADING;
  downloadBtn.setAttribute("aria-busy", String(state === BTN_STATES.LOADING));
  downloadBtn.title = "";
}

function resetBtnToIdle(): void {
  activeDownload = null;
  lastProgress = null;
  lastError = null;
  lastResult = null;
  isCancelling = false;
  panelCollapsed = false;
  panelState = BTN_STATES.IDLE;
  setBtnState(BTN_STATES.IDLE);
  renderResultToggle();
  if (downloadPanel) downloadPanel.classList.add("gzp-download-panel--hidden");
  const badge = downloadBtn && downloadBtn.querySelector(".gzp-btn-badge");
  if (badge) badge.textContent = selectedItems.size ? String(selectedItems.size) : "";
  updateDownloadButton();
}

function getErrorDetails(error: DownloadError | null): string {
  if (!error) return "";
  return [
    `${t("download_progress.error_phase")}: ${getPhaseLabel(error.phase || (lastProgress && lastProgress.phase) || "download")}`,
    `${t("download_progress.error_code")}: ${error.code || "DOWNLOAD_FAILED"}`,
    error.path ? `${t("download_progress.error_file")}: ${error.path}` : "",
    Number.isFinite(error.httpStatus as number) ? `HTTP: ${error.httpStatus}` : "",
    error.requestPath ? `${t("download_progress.error_request")}: ${error.requestPath}` : "",
    `${t("download_progress.error_reason")}: ${error.message || String(error)}`,
  ]
    .filter(Boolean)
    .join("\n");
}

function copyErrorDetails(): void {
  const details = getErrorDetails(lastError);
  if (!details) return;
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(details).catch(() => {});
    return;
  }
  const textarea = document.createElement("textarea");
  textarea.value = details;
  textarea.style.position = "fixed";
  textarea.style.opacity = "0";
  document.body.appendChild(textarea);
  textarea.select();
  document.execCommand("copy");
  textarea.remove();
}

function getStageState(phase: string, buttonState: string): string {
  const activeIndex = lastProgress ? DOWNLOAD_PHASES.indexOf(lastProgress.phase as any) : -1;
  const phaseIndex = DOWNLOAD_PHASES.indexOf(phase as any);
  if (buttonState === BTN_STATES.DONE) return "done";
  if (phaseIndex < activeIndex) return "done";
  if (phaseIndex === activeIndex) {
    if (buttonState === BTN_STATES.ERROR) return "error";
    if (buttonState === BTN_STATES.CANCELLED) return "cancelled";
    return "active";
  }
  return "pending";
}

function setPanelCollapsed(collapsed: boolean): void {
  panelCollapsed = Boolean(collapsed);
  if (activeDownload) setBtnState(BTN_STATES.LOADING);
  renderResultToggle();
  renderProgressPanel();
}

function renderProgressPanel(): void {
  if (!downloadPanel) return;
  applyDownloadTheme();
  const buttonState = panelState;
  if (buttonState === BTN_STATES.IDLE || panelCollapsed) {
    downloadPanel.classList.add("gzp-download-panel--hidden");
    return;
  }

  downloadPanel.classList.remove("gzp-download-panel--hidden");
  const progressPercent =
    lastProgress && Number.isFinite(lastProgress.phaseProgress as number)
      ? Math.max(0, Math.min(100, Math.round((lastProgress.phaseProgress as number) * 100)))
      : null;

  const stages = DOWNLOAD_PHASES.map((phase) => {
    const stageState = getStageState(phase, buttonState);
    const isCurrent = lastProgress && lastProgress.phase === phase;
    const meta = isCurrent ? getProgressLabel(lastProgress) : "";
    const icon =
      stageState === "done"
        ? "&#10003;"
        : stageState === "error"
          ? "!"
          : stageState === "cancelled"
            ? "&#8211;"
            : stageState === "active"
              ? "&#9679;"
              : "&#9675;";
    return `
        <div class="gzp-progress-stage" data-stage-state="${stageState}">
          <span class="gzp-stage-icon">${icon}</span>
          <span class="gzp-stage-name">${escapeHTML(getPhaseLabel(phase))}</span>
          <span class="gzp-stage-meta">${escapeHTML(meta)}</span>
        </div>`;
  }).join("");

  const errorBlock =
    buttonState === BTN_STATES.ERROR && lastError
      ? `
      <div class="gzp-error-detail">
        <strong>${escapeHTML(lastError.message || String(lastError))}</strong>
        <span>${escapeHTML(getErrorDetails(lastError))}</span>
      </div>`
      : "";

  const resultBlock =
    buttonState === BTN_STATES.DONE && lastResult
      ? `
      <div class="gzp-result-detail">
        <div><span>${escapeHTML(t("download_progress.result_filename"))}</span><strong>${escapeHTML(lastResult.filename || "")}</strong></div>
        <div><span>${escapeHTML(t("download_progress.result_file_count"))}</span><strong>${escapeHTML(lastResult.fileCount || 0)}</strong></div>
        <div><span>${escapeHTML(t("download_progress.source_size"))}</span><strong>${escapeHTML(formatBytes(lastResult.sourceSizeBytes))}</strong></div>
        <div><span>${escapeHTML(t("download_progress.zip_size"))}</span><strong>${escapeHTML(formatBytes(lastResult.zipSizeBytes))}</strong></div>
      </div>`
      : "";

  const currentPath =
    lastProgress && lastProgress.currentPath && buttonState === BTN_STATES.LOADING
      ? `<div class="gzp-current-path">${escapeHTML(lastProgress.currentPath)}</div>`
      : "";

  const footer =
    buttonState === BTN_STATES.LOADING
      ? `<button type="button" class="gzp-panel-action gzp-cancel-download" ${isCancelling ? "disabled" : ""}>${escapeHTML(isCancelling ? t("download_btn.cancelling") : t("download_progress.cancel"))}</button>`
      : buttonState === BTN_STATES.ERROR
        ? `<button type="button" class="gzp-panel-action gzp-copy-error">${escapeHTML(t("download_progress.copy_details"))}</button>
           <button type="button" class="gzp-panel-action gzp-retry-download">${escapeHTML(t("download_progress.retry"))}</button>
           <button type="button" class="gzp-panel-action gzp-clear-result">${escapeHTML(t("download_progress.clear_result"))}</button>`
        : `<button type="button" class="gzp-panel-action gzp-new-download">${escapeHTML(t("download_progress.download_again"))}</button>
           <button type="button" class="gzp-panel-action gzp-clear-result">${escapeHTML(t("download_progress.clear_result"))}</button>`;

  const terminalStatus =
    buttonState === BTN_STATES.DONE
      ? t("download_progress.completed")
      : buttonState === BTN_STATES.ERROR
        ? t("download_progress.failed")
        : buttonState === BTN_STATES.CANCELLED
          ? t("download_progress.cancelled")
          : "";

  downloadPanel.innerHTML = `
      <div class="gzp-panel-header">
        <div class="gzp-panel-heading">
          <strong>${escapeHTML(t("download_progress.title"))}</strong>
          <span>${escapeHTML(terminalStatus)}</span>
        </div>
        <button type="button" class="gzp-panel-toggle" title="${escapeHTML(t("download_progress.collapse"))}" aria-label="${escapeHTML(t("download_progress.collapse"))}">${getChevronIconHTML(true)}</button>
      </div>
      <div class="gzp-stage-list">${stages}</div>
      <div class="gzp-progress-track ${progressPercent === null && buttonState === BTN_STATES.LOADING ? "gzp-progress-track--indeterminate" : ""}">
        <span style="width: ${progressPercent === null ? 100 : progressPercent}%"></span>
      </div>
      ${currentPath}
      ${resultBlock}
      ${errorBlock}
      <div class="gzp-panel-footer">${footer}</div>`;

  const cancelButton = downloadPanel.querySelector(".gzp-cancel-download");
  if (cancelButton) {
    cancelButton.addEventListener("click", () => {
      if (!activeDownload || isCancelling) return;
      isCancelling = true;
      setBtnState(BTN_STATES.LOADING);
      renderProgressPanel();
      activeDownload.cancel();
    });
  }
  const copyButton = downloadPanel.querySelector(".gzp-copy-error");
  if (copyButton) copyButton.addEventListener("click", copyErrorDetails);
  const retryButton = downloadPanel.querySelector(".gzp-retry-download");
  if (retryButton) retryButton.addEventListener("click", () => startDownload(lastDownloadItems));
  const newDownloadButton = downloadPanel.querySelector(".gzp-new-download");
  if (newDownloadButton) {
    newDownloadButton.addEventListener("click", () =>
      startDownload(selectedItems.size > 0 ? selectedItems : lastDownloadItems)
    );
  }
  const clearButton = downloadPanel.querySelector(".gzp-clear-result");
  if (clearButton) clearButton.addEventListener("click", resetBtnToIdle);
  const toggleButton = downloadPanel.querySelector(".gzp-panel-toggle");
  if (toggleButton) toggleButton.addEventListener("click", () => setPanelCollapsed(true));
}

function showErrorNotification(error: DownloadError): void {
  if (!runtime.download.notifyShow) return;
  safeSendMessage({ type: GZP_SHOW_ERROR_NOTIFICATION, message: error.message });
}

function startDownload(items: Map<Element, string> | null): void {
  if (!items || items.size === 0) return;
  if (activeDownload && downloadBtn && downloadBtn.dataset.state === BTN_STATES.LOADING) return;

  lastDownloadItems = new Map(items);
  lastProgress = { phase: "scan", phaseProgress: null, totalFiles: 0, totalBytes: 0 };
  lastError = null;
  lastResult = null;
  isCancelling = false;
  panelCollapsed = false;
  panelState = BTN_STATES.LOADING;

  const btn = ensureDownloadButton();
  btn.classList.remove("gzp-download-btn--hidden");
  setBtnState(BTN_STATES.LOADING);
  renderResultToggle();
  renderProgressPanel();

  activeDownload = startDownloadCore(lastDownloadItems, runtime.download, {
    onProgress: (progress) => {
      if (!downloadBtn || downloadBtn.dataset.state !== BTN_STATES.LOADING) return;
      lastProgress = progress;
      setBtnState(BTN_STATES.LOADING);
      renderProgressPanel();
    },
    onDone: (result) => {
      activeDownload = null;
      lastResult = result;
      lastProgress = { ...(lastProgress as DownloadProgress), phase: "save", phaseProgress: 1 };
      panelState = BTN_STATES.DONE;
      setBtnState(BTN_STATES.IDLE);
      updateDownloadButton();
      renderResultToggle();
      renderProgressPanel();
    },
    onCancel: () => {
      activeDownload = null;
      isCancelling = false;
      panelState = BTN_STATES.CANCELLED;
      setBtnState(BTN_STATES.IDLE);
      updateDownloadButton();
      renderResultToggle();
      renderProgressPanel();
    },
    onError: (error) => {
      activeDownload = null;
      isCancelling = false;
      lastError = error;
      panelState = BTN_STATES.ERROR;
      setBtnState(BTN_STATES.IDLE);
      updateDownloadButton();
      renderResultToggle();
      renderProgressPanel();
      showErrorNotification(error);
    },
  });
}

function ensureDownloadButton(): HTMLButtonElement {
  if (downloadControl && downloadBtn && document.body.contains(downloadControl)) {
    updateButtonPosition();
    applyDownloadTheme();
    return downloadBtn;
  }

  const control = document.createElement("div");
  control.id = "gzp-download-control";
  control.className = "gzp-download-control gzp-download-control--hidden";

  const btn = document.createElement("button");
  btn.type = "button";
  btn.id = "gzp-download-btn";
  btn.className = "gzp-download-btn gzp-download-btn--hidden";
  btn.dataset.state = BTN_STATES.IDLE;
  btn.innerHTML = getBtnHTML(BTN_STATES.IDLE);

  btn.addEventListener("click", () => {
    const state = btn.dataset.state || BTN_STATES.IDLE;
    if (state !== BTN_STATES.IDLE) return;
    startDownload(selectedItems);
  });

  const resultButton = document.createElement("button");
  resultButton.type = "button";
  resultButton.id = "gzp-download-result-toggle";
  resultButton.className = "gzp-download-result-toggle gzp-result-toggle--hidden";
  resultButton.setAttribute("aria-controls", "gzp-download-panel");
  resultButton.addEventListener("click", () => setPanelCollapsed(!panelCollapsed));

  control.appendChild(btn);
  control.appendChild(resultButton);
  document.body.appendChild(control);

  const panel = document.createElement("section");
  panel.id = "gzp-download-panel";
  panel.className = "gzp-download-panel gzp-download-panel--hidden";
  panel.setAttribute("aria-live", "polite");
  document.body.appendChild(panel);

  downloadControl = control;
  downloadBtn = btn;
  resultToggleBtn = resultButton;
  downloadPanel = panel;
  applyDownloadTheme();
  updateButtonPosition();
  return btn;
}

function isTocMounted(): boolean {
  return Boolean(document.getElementById("github-helper-toc"));
}

function updateButtonPosition(): void {
  if (!downloadControl) return;
  downloadControl.classList.toggle("gzp-dock-toc", isTocMounted());
}

function setupDockObserver(): void {
  if (dockObserver || !document.body) return;
  dockObserver = new MutationObserver(() => updateButtonPosition());
  dockObserver.observe(document.body, { childList: true, subtree: false });
}

function updateDownloadButton(): void {
  const btn = ensureDownloadButton();
  const count = selectedItems.size;
  if (!btn.dataset.state || btn.dataset.state === BTN_STATES.IDLE) {
    const badge = btn.querySelector(".gzp-btn-badge");
    if (badge) badge.textContent = count > 0 ? String(count) : "";
  }
  if (count > 0) {
    btn.classList.remove("gzp-download-btn--hidden");
  } else if (btn.dataset.state === BTN_STATES.IDLE) {
    btn.classList.add("gzp-download-btn--hidden");
  }
  syncDownloadControlState();
}

function clearAllSelections(): void {
  if (isNavigating) return;
  isNavigating = true;

  clearContextMenuSelection();

  document.querySelectorAll(".gzp-row--selected").forEach((row) => row.classList.remove("gzp-row--selected"));
  document.querySelectorAll(".gzp-checkbox").forEach((cb) => ((cb as HTMLInputElement).checked = false));
  document.querySelectorAll(".gzp-cb-wrapper").forEach((wrapper) => wrapper.classList.remove("gzp-cb-wrapper--visible"));

  selectedItems.clear();
  updateDownloadButton();

  window.setTimeout(() => {
    isNavigating = false;
  }, 100);
}

function interceptLinkClicks(event: Event): void {
  let target = event.target as HTMLElement | null;
  let link: HTMLAnchorElement | null = null;

  while (target && target !== document.body) {
    if (target.tagName === "A" && target.getAttribute("href")) {
      link = target as HTMLAnchorElement;
      break;
    }
    target = target.parentElement;
  }

  if (!link) return;

  // 卡片插槽里的链接是操作按钮（如云下载），点击不应清空已勾选的文件。
  if (link.closest(".gh-image-layout-card-slot")) return;

  const href = link.getAttribute("href");
  if (!href) return;

  if (
    href.startsWith("#") ||
    href.startsWith("javascript:") ||
    href.startsWith("mailto:") ||
    (href.startsWith("http") && !href.includes("github.com"))
  ) {
    return;
  }

  const isRepoNav =
    href.includes("/tree/") ||
    href.includes("/blob/") ||
    (href.match(/\/[^/]+\/[^/]+(\/.*)?/) && !href.includes("/issues") && !href.includes("/pulls"));

  if (isRepoNav) {
    clearAllSelections();
  }
}

function onNavigate(): void {
  if (!initialized) return;
  clearAllSelections();

  document.querySelectorAll(".gzp-row-initialized").forEach((row) => row.classList.remove("gzp-row-initialized"));

  if (cleanupTimeout) window.clearTimeout(cleanupTimeout);
  cleanupTimeout = window.setTimeout(() => {
    attachAllRows();
    window.setTimeout(() => {
      const rows = getFileRows();
      const markedRowsAfter = document.querySelectorAll(".gzp-row-initialized");
      if (rows.length > 0 && rows.length !== markedRowsAfter.length) {
        rows.forEach((row) => row.classList.remove("gzp-row-initialized"));
        attachAllRows();
      }
    }, 500);
  }, 300);
}

function handleVisibilityChange(): void {
  if (document.visibilityState !== "visible") return;
  document.querySelectorAll(".gzp-row-initialized").forEach((row) => row.classList.remove("gzp-row-initialized"));
  window.setTimeout(() => {
    attachAllRows();
  }, 100);
}

function handlePointerDown(event: PointerEvent): void {
  const isRightClick = event.button === 2 || (event.button === 0 && event.ctrlKey);
  if (!isRightClick) return;

  const row = getContextMenuRow(event);
  if (row) {
    prepareContextMenuItem(row, true);
  } else {
    clearContextMenuSelection();
  }
}

function handleContextMenu(event: MouseEvent): void {
  const row = getContextMenuRow(event);
  if (row) {
    prepareContextMenuItem(row, true);
  } else {
    clearContextMenuSelection();
  }
}

function mountStyle(): void {
  let style = document.getElementById(STYLE_ID) as HTMLStyleElement | null;
  if (!style) {
    style = document.createElement("style");
    style.id = STYLE_ID;
    style.textContent = contentCss;
  }
  const parent = document.head ?? document.documentElement;
  if (parent && style.parentElement !== parent) {
    parent.appendChild(style);
  }
}

function setupObserver(): void {
  bodyObserver = new MutationObserver((mutations) => {
    let hasRelevantChanges = false;
    for (const mutation of mutations) {
      if (mutation.type === "childList" && mutation.addedNodes.length > 0) {
        for (const node of Array.from(mutation.addedNodes)) {
          if (node.nodeType === Node.ELEMENT_NODE) {
            const element = node as HTMLElement;
            if (element.classList && element.classList.contains("js-navigation-container")) {
              hasRelevantChanges = true;
              break;
            }
            if (
              element.querySelector &&
              (element.querySelector('a[href*="/blob/"]') ||
                element.querySelector('a[href*="/tree/"]') ||
                element.querySelector('table[aria-label="Files"]') ||
                element.querySelector(".js-navigation-container") ||
                element.querySelector(".react-directory-row-default-container") ||
                element.querySelector(".js-navigation-item"))
            ) {
              hasRelevantChanges = true;
              break;
            }
          }
        }
      }
      if (hasRelevantChanges) break;
    }

    if (hasRelevantChanges) {
      if (cleanupTimeout) window.clearTimeout(cleanupTimeout);
      cleanupTimeout = window.setTimeout(attachAllRows, 50);
    }
  });

  bodyObserver.observe(document.body, { childList: true, subtree: true, attributes: false });
}

const originalPushState = history.pushState;
function patchedPushState(this: History, ...args: Parameters<History["pushState"]>): void {
  originalPushState.apply(this, args);
  window.setTimeout(onNavigate, 100);
}

export function applyGitzip(settings: Settings): void {
  if (location.hostname !== "github.com") {
    removeGitzip();
    return;
  }

  if (!document.body) {
    document.addEventListener("DOMContentLoaded", () => applyGitzip(settings), { once: true });
    return;
  }

  const nextRuntime = buildRuntime(settings);
  const prevShowFileSizes = runtime.showFileSizes;
  runtime = nextRuntime;

  if (!initialized) {
    mountStyle();
    initialized = true;
    setupListeners();
    setupObserver();
    setupDockObserver();
    ensureDownloadButton();
    updateButtonPosition();
    attachAllRows();
    return;
  }

  updateButtonPosition();
  applyDownloadTheme();

  if (runtime.showFileSizes && !prevShowFileSizes) {
    getFileRows().forEach((row) => {
      void displayFileSizeInRow(row);
    });
  } else if (!runtime.showFileSizes && prevShowFileSizes) {
    clearAllFileSizes();
  }

  if (downloadBtn && document.body.contains(downloadBtn)) {
    const currentState = downloadBtn.dataset.state || BTN_STATES.IDLE;
    if (currentState === BTN_STATES.IDLE) {
      setBtnState(currentState);
      const badge = downloadBtn.querySelector(".gzp-btn-badge");
      if (badge) badge.textContent = selectedItems.size ? String(selectedItems.size) : "";
    }
  }
}

function setupListeners(): void {
  domAbort = new AbortController();
  const { signal } = domAbort;

  document.body.addEventListener("click", interceptLinkClicks, { capture: true, signal });
  document.addEventListener("pointerdown", handlePointerDown as EventListener, { capture: true, signal });
  document.addEventListener("contextmenu", handleContextMenu as EventListener, { capture: true, signal });

  window.addEventListener("popstate", onNavigate, { signal });
  document.addEventListener("turbo:load", onNavigate, { signal });
  document.addEventListener("turbo:render", onNavigate, { signal });
  document.addEventListener("pjax:end", onNavigate, { signal });
  document.addEventListener("pjax:success", onNavigate, { signal });
  document.addEventListener("visibilitychange", handleVisibilityChange, { signal });
  window.addEventListener("beforeunload", clearAllSelections, { signal });

  history.pushState = patchedPushState as typeof history.pushState;

  addRuntimeMessageListener(runtimeMessageListener);

  if (systemThemeQuery) {
    const onSystemThemeChange = () => applyDownloadTheme();
    if (typeof systemThemeQuery.addEventListener === "function") {
      systemThemeQuery.addEventListener("change", onSystemThemeChange);
      signal.addEventListener("abort", () => systemThemeQuery.removeEventListener("change", onSystemThemeChange));
    }
  }
}

function teardown(): void {
  initialized = false;

  if (cleanupTimeout) {
    window.clearTimeout(cleanupTimeout);
    cleanupTimeout = null;
  }

  if (bodyObserver) {
    bodyObserver.disconnect();
    bodyObserver = null;
  }

  if (dockObserver) {
    dockObserver.disconnect();
    dockObserver = null;
  }

  if (domAbort) {
    domAbort.abort();
    domAbort = null;
  }

  history.pushState = originalPushState;

  removeRuntimeMessageListener(runtimeMessageListener);

  document.getElementById(STYLE_ID)?.remove();
  document.querySelectorAll(".gzp-cb-wrapper").forEach((el) => el.parentNode?.removeChild(el));
  document.querySelectorAll(`.${CARD_SELECT_CLASS}`).forEach((el) => el.parentNode?.removeChild(el));
  document.querySelectorAll(".gzp-checkbox").forEach((el) => el.parentNode?.removeChild(el));
  document.querySelectorAll(".gzp-file-size-cell").forEach((el) => el.parentNode?.removeChild(el));
  document.querySelectorAll(".gzp-row-initialized").forEach((row) => {
    row.classList.remove("gzp-row-initialized", "gzp-row", "gzp-row--selected");
  });

  downloadControl?.remove();
  downloadPanel?.remove();
  downloadControl = null;
  downloadBtn = null;
  resultToggleBtn = null;
  downloadPanel = null;

  selectedItems.clear();
  fileSizeCache.clear();
  fileSizeRefCache.clear();
  fileSizeDirCache.clear();
  fileSizeDirPending.clear();
  fileSizeAbortControllers.forEach((controller) => controller.abort());
  fileSizeAbortControllers.clear();

  activeDownload = null;
  lastDownloadItems = null;
  lastProgress = null;
  lastError = null;
  lastResult = null;
  isCancelling = false;
  panelCollapsed = false;
  panelState = BTN_STATES.IDLE;
  hoveredContextItem = null;
  lastRightClickedRow = null;
  lastRightClickedHref = null;
}

export function removeGitzip(): void {
  if (!initialized) {
    document.getElementById(STYLE_ID)?.remove();
    return;
  }
  teardown();
}