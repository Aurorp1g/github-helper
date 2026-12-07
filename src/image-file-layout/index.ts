/**
 * GitHub Helper - 图片文件布局
 * 作者：Aurorp1g
 *
 * 在仓库文件列表中检测图片文件，提供“平铺 / 全宽”两种图库视图，
 * 与原始列表视图一键切换。非图片文件保留图标，方便混合目录浏览。
 */
import style from "./style.css?raw";
import { saveSetting } from "../lib/settings";

const STYLE_ID = "github-helper-image-layout-style";
const BUTTONS_CLASS = "gh-image-layout-buttons";
const BUTTON_CLASS = "gh-image-layout-button";
const GALLERY_CLASS = "gh-image-layout-gallery";
const CELL_SELECTOR = ".react-directory-row-name-cell-large-screen";
const TABLE_SELECTOR = "table.react-directory-row-default-container";
const IMAGE_EXT = /\.(png|jpe?g|gif|tiff?|bmp|svg|webp|ico)$/i;

export type ImageLayoutMode = "list" | "tiled" | "fullw";

let enabled = false;
let mode: ImageLayoutMode = "list";
let observer: MutationObserver | null = null;
let updateTimer = 0;
let gallery: HTMLElement | null = null;
let hiddenTable: HTMLElement | null = null;
let hiddenDisplay = "";
let currentHash: string | null = null;
let listenersRegistered = false;

export function applyImageLayout(options: { mode: string }): void {
  if (window.location.hostname !== "github.com") {
    removeImageLayout();
    return;
  }

  enabled = true;
  mode = normalizeMode(options.mode);
  registerListeners();
  startObserver();
  syncView();
}

export function removeImageLayout(): void {
  enabled = false;
  mode = "list";

  observer?.disconnect();
  observer = null;

  if (updateTimer) {
    window.clearTimeout(updateTimer);
    updateTimer = 0;
  }

  removeButtons();
  exitGallery();
  document.getElementById(STYLE_ID)?.remove();
}

function normalizeMode(value: string): ImageLayoutMode {
  return value === "tiled" || value === "fullw" ? value : "list";
}

function injectStyle(): void {
  if (document.getElementById(STYLE_ID)) return;
  const styleElement = document.createElement("style");
  styleElement.id = STYLE_ID;
  styleElement.textContent = style;
  (document.head ?? document.documentElement).appendChild(styleElement);
}

function registerListeners(): void {
  if (listenersRegistered) return;
  listenersRegistered = true;

  document.addEventListener("DOMContentLoaded", syncView, { once: true });
  window.addEventListener("turbo:load", handlePageChange);
  window.addEventListener("turbo:render", handlePageChange);
  window.addEventListener("popstate", handlePageChange);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) scheduleSync();
  });
}

function handlePageChange(): void {
  currentHash = null;
  scheduleSync();
}

function startObserver(): void {
  if (observer) return;
  observer = new MutationObserver(() => scheduleSync());
  observer.observe(document.documentElement, { childList: true, subtree: true });
}

function scheduleSync(): void {
  if (!enabled || updateTimer) return;
  updateTimer = window.setTimeout(() => {
    updateTimer = 0;
    const hash = computeHash();
    if (hash !== currentHash) syncView();
  }, 150);
}

function syncView(): void {
  if (!enabled) return;

  currentHash = computeHash();
  const rows = getCells();
  const hasImages = rows.some(cellHasImage);

  if (!hasImages) {
    removeButtons();
    exitGallery();
    return;
  }

  injectStyle();
  addButtons();
  applyMode();
}

function applyMode(): void {
  if (mode === "list") {
    exitGallery();
    updateButtonState();
    return;
  }

  const table = getTable();
  if (!table) {
    exitGallery();
    updateButtonState();
    return;
  }

  buildGallery(table);
  hideTable(table);
  updateButtonState();
}

function getCells(): HTMLElement[] {
  return Array.from(document.querySelectorAll<HTMLElement>(CELL_SELECTOR));
}

function computeHash(): string | null {
  const rows = getCells();
  if (rows.length === 0) return null;
  return rows
    .map((cell) => getFileInfo(cell)?.href ?? "")
    .join("|");
}

function getTable(): HTMLElement | null {
  const cell = document.querySelector<HTMLElement>(CELL_SELECTOR);
  if (!cell) return null;
  const table = cell.closest<HTMLElement>(TABLE_SELECTOR) ?? cell.closest<HTMLElement>("table");
  return table ?? cell.parentElement?.parentElement ?? null;
}

interface FileInfo {
  name: string;
  href: string;
}

function getFileInfo(cell: HTMLElement): FileInfo | null {
  const link =
    cell.querySelector<HTMLAnchorElement>("a.Link--primary") ??
    cell.querySelector<HTMLAnchorElement>(".react-directory-truncate > a") ??
    cell.querySelector<HTMLAnchorElement>("a[href]");
  if (!link) return null;
  const name = (link.textContent ?? link.getAttribute("title") ?? "").trim();
  if (!name) return null;
  return { name, href: link.href };
}

function isDirectory(cell: HTMLElement): boolean {
  if (cell.querySelector("img.gh-aurora-icon[data-gh-aurora-folder]")) return true;
  return Boolean(
    cell.querySelector(
      "svg.octicon-file-directory-fill, svg.octicon-file-submodule, svg.octicon-file-directory-open-fill, svg.octicon-file-directory"
    )
  );
}

function cellHasImage(cell: HTMLElement): boolean {
  if (isDirectory(cell)) return false;
  const info = getFileInfo(cell);
  return Boolean(info && IMAGE_EXT.test(info.name));
}

function findToolbarAnchor(): HTMLElement | null {
  const byTestId = document.querySelector<HTMLElement>(
    '[data-testid="tree-overflow-menu-anchor"]'
  );
  if (byTestId) return byTestId;

  const kebab = document.querySelector<HTMLElement>("svg.octicon-kebab-horizontal");
  const kebabButton = kebab?.closest<HTMLElement>("button");
  if (kebabButton) return kebabButton;

  return document.querySelector<HTMLElement>('button[aria-label="More options"]');
}

function addButtons(): void {
  if (document.querySelector(`.${BUTTONS_CLASS}`)) return;

  const anchor = findToolbarAnchor();
  if (!anchor || !anchor.parentElement) return;

  const buttons = document.createElement("div");
  buttons.className = BUTTONS_CLASS;
  buttons.innerHTML =
    '<button type="button" class="' +
    BUTTON_CLASS +
    '" data-mode="tiled" title="平铺预览" aria-label="平铺预览">' +
    '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="5" r="1"/><circle cx="19" cy="5" r="1"/><circle cx="5" cy="5" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/><circle cx="12" cy="19" r="1"/><circle cx="19" cy="19" r="1"/><circle cx="5" cy="19" r="1"/></svg>' +
    "</button>" +
    '<button type="button" class="' +
    BUTTON_CLASS +
    '" data-mode="fullw" title="全宽预览" aria-label="全宽预览">' +
    '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5h16"/><path d="M4 12h16"/><path d="M4 19h16"/></svg>' +
    "</button>";

  buttons.addEventListener("click", (event) => {
    const target = event.target as HTMLElement | null;
    const button = target?.closest<HTMLElement>(`.${BUTTON_CLASS}`);
    if (!button) return;
    const next = normalizeMode(button.dataset.mode ?? "");
    void switchMode(next === mode ? "list" : next);
  });

  anchor.insertAdjacentElement("afterend", buttons);
  updateButtonState();
}

function removeButtons(): void {
  document.querySelector(`.${BUTTONS_CLASS}`)?.remove();
}

function updateButtonState(): void {
  document
    .querySelectorAll<HTMLElement>(`.${BUTTON_CLASS}`)
    .forEach((button) => {
      button.classList.toggle("is-active", button.dataset.mode === mode);
    });
}

async function switchMode(next: ImageLayoutMode): Promise<void> {
  mode = next;
  applyMode();
  try {
    await saveSetting("image_layout_mode", next);
  } catch (error) {
    console.error("[GitHub Helper] 保存图片布局设置失败", error);
  }
}

let builtHash: string | null = null;

function buildGallery(table: HTMLElement): void {
  if (
    gallery &&
    gallery.dataset.mode === mode &&
    builtHash === currentHash &&
    gallery.isConnected
  ) {
    return;
  }

  gallery?.remove();

  const container = document.createElement("div");
  container.className = GALLERY_CLASS;
  container.dataset.mode = mode;

  for (const cell of getCells()) {
    if (isDirectory(cell)) continue;
    const info = getFileInfo(cell);
    if (!info) continue;

    const card = document.createElement("div");
    card.className = "gh-image-layout-card";

    if (IMAGE_EXT.test(info.name)) {
      const anchor = document.createElement("a");
      anchor.href = info.href;
      anchor.target = "_blank";
      anchor.rel = "noreferrer noopener";

      const image = document.createElement("img");
      image.src = `${info.href}?raw=true`;
      image.alt = info.name;
      image.loading = "lazy";

      const name = document.createElement("span");
      name.className = "gh-image-layout-card-name";
      name.textContent = info.name;

      anchor.append(image, name);
      card.appendChild(anchor);
    } else {
      const other = document.createElement("div");
      other.className = "gh-image-layout-card-other";

      const icon = cloneIcon(cell);
      if (icon) other.appendChild(icon);

      const name = document.createElement("span");
      name.className = "gh-image-layout-card-name";
      name.textContent = info.name;

      other.appendChild(name);
      card.appendChild(other);
    }

    container.appendChild(card);
  }

  const parent = table.parentElement;
  if (!parent) return;
  parent.insertBefore(container, table);
  gallery = container;
  builtHash = currentHash;
}

function cloneIcon(cell: HTMLElement): Element | null {
  const image = cell.querySelector<HTMLImageElement>("img.gh-aurora-icon");
  if (image) {
    const clone = image.cloneNode(true) as HTMLImageElement;
    clone.removeAttribute("data-gh-aurora-folder");
    clone.removeAttribute("data-gh-aurora-hidden");
    return clone;
  }

  const svg = cell.querySelector<SVGElement>("svg.octicon");
  if (svg) {
    const clone = svg.cloneNode(true) as SVGElement;
    clone.removeAttribute("data-gh-aurora-hidden");
    clone.removeAttribute("style");
    return clone;
  }

  return null;
}

function hideTable(table: HTMLElement): void {
  if (hiddenTable === table) return;
  if (hiddenTable) restoreTable();

  hiddenTable = table;
  hiddenDisplay = table.style.display;
  table.style.display = "none";
}

function restoreTable(): void {
  if (!hiddenTable) return;
  hiddenTable.style.display = hiddenDisplay;
  hiddenTable = null;
  hiddenDisplay = "";
}

function exitGallery(): void {
  gallery?.remove();
  gallery = null;
  builtHash = null;
  restoreTable();
}