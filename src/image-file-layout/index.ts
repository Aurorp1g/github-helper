/**
 * GitHub Helper - 图片文件布局
 * 作者：Aurorp1g
 *
 * 在仓库文件列表中检测图片文件，提供“平铺 / 全宽”两种图库视图，
 * 与原始列表视图一键切换。非图片文件与文件夹不参与平铺，保留原生行。
 *
 * 图库以“目录层级”为单位渲染：只有真正包含图片的那一层才会生成图库，
 * 且只隐藏该层自己的图片行，因此展开子文件夹时不会影响同级的其它文件与文件夹。
 */
import style from "./style.css?raw";
import { saveSetting } from "../lib/settings";

const STYLE_ID = "github-helper-image-layout-style";
const BUTTONS_CLASS = "gh-image-layout-buttons";
const BUTTON_CLASS = "gh-image-layout-button";
const GALLERY_CLASS = "gh-image-layout-gallery";
const GALLERY_ROW_CLASS = "gh-image-layout-row";
const CELL_SELECTOR = ".react-directory-row-name-cell-large-screen";
const IMAGE_EXT = /\.(png|jpe?g|gif|tiff?|bmp|svg|webp|ico)$/i;

export type ImageLayoutMode = "list" | "tiled" | "fullw";

interface Level {
  key: string;
  kind: "root" | "virtual";
  cells: HTMLElement[];
}

interface GalleryEntry {
  element: HTMLElement;
  hash: string;
  mode: ImageLayoutMode;
  rows: HTMLElement[];
}

let enabled = false;
let mode: ImageLayoutMode = "list";
let observer: MutationObserver | null = null;
let updateTimer = 0;
let currentHash: string | null = null;
let listenersRegistered = false;

const galleries = new Map<string, GalleryEntry>();
const hiddenRows = new Map<HTMLElement, string>();
const containerIds = new WeakMap<HTMLElement, number>();
let containerSeq = 0;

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
  exitGalleries();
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
    if (hash !== currentHash || hasStaleNodes()) syncView();
  }, 150);
}

function hasStaleNodes(): boolean {
  for (const entry of galleries.values()) {
    if (!entry.element.isConnected) return true;
  }
  for (const row of hiddenRows.keys()) {
    if (!row.isConnected) return true;
  }
  return false;
}

function syncView(): void {
  if (!enabled) return;

  currentHash = computeHash();
  const levels = collectLevels();
  const imageLevels = pickImageLevels(levels);

  if (imageLevels.length === 0) {
    removeButtons();
    exitGalleries();
    return;
  }

  injectStyle();
  addButtons();
  applyMode(imageLevels);
}

/**
 * 存在展开的目录（虚拟行）时，只平铺被展开目录自己的行，根目录永远保持原生列表；
 * 没有展开时，才把当前目录这一层作为平铺对象，但仓库根目录例外——根目录下的图片始终不参与平铺。
 * 命中层级里也只有图片单元格会进入图库，非图片文件与文件夹保持原生行。
 */
function pickImageLevels(levels: Level[]): Level[] {
  const hasImages = (level: Level) => level.cells.some(cellHasImage);
  const hasVirtual = levels.some((level) => level.kind === "virtual");

  if (hasVirtual) {
    return levels.filter((level) => level.kind === "virtual" && hasImages(level));
  }

  if (isRepoRoot()) return [];

  return levels.filter((level) => level.kind === "root" && hasImages(level));
}

/**
 * 判断当前是否停留在仓库根目录。
 *
 * 首选判据是文件树页头部的目录名（#file-name-id）：子目录页会显示当前目录名，
 * 仓库根目录没有这个元素。它由 React 在页面切换时同步更新，比内嵌路由数据更及时，
 * 否则从根目录点进子目录时，内嵌数据仍是旧页面，会误判成根目录而跳过平铺。
 * 该元素尚未渲染时，依次退回内嵌路由数据与 URL 路径判断。
 */
function isRepoRoot(): boolean {
  const dirName = readCurrentDirName();
  if (dirName !== null) return dirName === "";

  const treePath = readTreePath();
  // 根目录的路由 path 既可能是空串，也可能是 "/"（codeViewRepoRoute 与 tree 根页都是 "/"），
  // 因此必须去掉首尾斜杠后再比较。
  if (treePath !== null) return normalizePath(treePath) === "";

  const segments = window.location.pathname.split("/").filter(Boolean);
  if (segments.length <= 2) return true;
  return segments.length === 4 && segments[2] === "tree";
}

/**
 * 读取文件树页头部显示的当前目录名；仓库根目录没有该元素，返回 null。
 */
function readCurrentDirName(): string | null {
  const heading =
    document.querySelector<HTMLElement>("#file-name-id") ??
    document.querySelector<HTMLElement>('[data-testid="breadcrumbs-filename"] h1');
  return heading ? (heading.textContent ?? "").trim() : null;
}

function normalizePath(value: string): string {
  return value.replace(/^\/+|\/+$/g, "");
}

function readTreePath(): string | null {
  const script = document.querySelector<HTMLScriptElement>(
    'script[data-target="react-app.embeddedData"]'
  );
  const raw = script?.textContent;
  if (!raw) return null;

  try {
    const parsed = JSON.parse(raw) as unknown;
    const root = asRecord(parsed);
    const payload = (root && asRecord(root.payload)) ?? root;
    if (!payload) return null;

    const route =
      asRecord(payload.codeViewTreeRoute) ?? asRecord(payload.codeViewRepoRoute);
    if (!route) return null;

    return typeof route.path === "string" ? route.path : null;
  } catch {
    return null;
  }
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null
    ? (value as Record<string, unknown>)
    : null;
}

function applyMode(levels: Level[]): void {
  if (mode === "list") {
    exitGalleries();
    updateButtonState();
    return;
  }

  const activeKeys = new Set(levels.map((level) => level.key));
  for (const key of Array.from(galleries.keys())) {
    const entry = galleries.get(key);
    if (!entry || !activeKeys.has(key) || !entry.element.isConnected) {
      removeGalleryEntry(key);
    }
  }

  for (const level of levels) buildGallery(level);
  updateButtonState();
}

function getCells(): HTMLElement[] {
  return Array.from(document.querySelectorAll<HTMLElement>(CELL_SELECTOR));
}

function getRow(cell: HTMLElement): HTMLElement | null {
  return (
    cell.closest<HTMLElement>("tr") ??
    cell.closest<HTMLElement>('[role="row"]') ??
    cell.parentElement
  );
}

function containerId(container: HTMLElement): number {
  let id = containerIds.get(container);
  if (id === undefined) {
    containerSeq += 1;
    id = containerSeq;
    containerIds.set(container, id);
  }
  return id;
}

/**
 * 计算单元格所属的“目录层级”。
 * 展开子目录后，子项行由 file-icons 模块写入 data-gh-aurora-virtual / data-gh-aurora-parent，
 * 它们与根目录行同处一张表格，因此必须靠这些标记而不是缩进来区分层级，
 * 这样平铺才能只作用于被展开的那个目录（虚拟行空间）。
 */
function describeLevel(cell: HTMLElement): { key: string; kind: Level["kind"] } | null {
  const row = getRow(cell);
  if (!row) return null;

  const container = row.closest<HTMLElement>("table") ?? row.parentElement;
  if (!container) return null;

  const containerKey = containerId(container);

  if (row.dataset.ghAuroraVirtual === "1") {
    const parent = row.dataset.ghAuroraParent ?? "root";
    return { key: `virtual:${containerKey}:${parent}`, kind: "virtual" };
  }

  return { key: `root:${containerKey}`, kind: "root" };
}

function collectLevels(): Level[] {
  const levels = new Map<string, Level>();

  for (const cell of getCells()) {
    const descriptor = describeLevel(cell);
    if (!descriptor) continue;

    let level = levels.get(descriptor.key);
    if (!level) {
      level = { key: descriptor.key, kind: descriptor.kind, cells: [] };
      levels.set(descriptor.key, level);
    }

    level.cells.push(cell);
  }

  return Array.from(levels.values());
}

/**
 * 只有图片单元格才会变成图库卡片；同层的非图片文件与文件夹保留原生行，
 * 因此混合目录里文件夹仍可展开、其它文件仍可用原生交互。
 */
function imageCellsOf(level: Level): HTMLElement[] {
  return level.cells.filter(cellHasImage);
}

function imageRowsOf(level: Level): HTMLElement[] {
  const rows: HTMLElement[] = [];
  const seen = new Set<HTMLElement>();
  for (const cell of imageCellsOf(level)) {
    const row = getRow(cell);
    if (!row || seen.has(row)) continue;
    seen.add(row);
    rows.push(row);
  }
  return rows;
}

function computeHash(): string | null {
  const cells = getCells();
  if (cells.length === 0) return null;
  // 把当前目录名并入哈希：页面切换后目录名先于行渲染完成时，目录名变化能触发一次重算，
  // 否则行内容恰好相同就会被 hash 判等而漏掉平铺。
  const dirName = readCurrentDirName() ?? "";
  return `${dirName}::${cells
    .map((cell) => `${describeLevel(cell)?.key ?? ""}@${getFileInfo(cell)?.href ?? ""}`)
    .join("|")}`;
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
  syncView();
  try {
    await saveSetting("image_layout_mode", next);
  } catch (error) {
    console.error("[GitHub Helper] 保存图片布局设置失败", error);
  }
}

function levelHash(level: Level): string {
  return `${level.key}|${mode}|${imageCellsOf(level)
    .map((cell) => getFileInfo(cell)?.href ?? "")
    .join("|")}`;
}

function buildGallery(level: Level): void {
  const cells = imageCellsOf(level);
  const rows = imageRowsOf(level);
  const hash = levelHash(level);
  const existing = galleries.get(level.key);

  if (cells.length === 0 || rows.length === 0) {
    if (existing) removeGalleryEntry(level.key);
    return;
  }

  if (existing && existing.hash === hash && existing.element.isConnected) {
    existing.rows = rows;
    const galleryCell = existing.element.firstElementChild;
    if (galleryCell instanceof HTMLTableCellElement) {
      galleryCell.colSpan = visibleColumnsOf(rows[0]);
    }
    hideRows(rows);
    return;
  }

  if (existing) removeGalleryEntry(level.key);

  // 图库行插在第一张图片行之前：前面的非图片行保持原位，后面的非图片行紧随图库之后。
  const first = rows[0];
  const parent = first?.parentElement;
  if (!first || !parent) return;

  const element = createGalleryRow(cells, first);
  parent.insertBefore(element, first);

  galleries.set(level.key, { element, hash, mode, rows });
  hideRows(rows);
}

function createGalleryRow(cells: HTMLElement[], firstRow: HTMLElement): HTMLElement {
  const row = document.createElement("tr");
  row.className = GALLERY_ROW_CLASS;

  const cell = document.createElement("td");
  cell.colSpan = visibleColumnsOf(firstRow);

  const container = document.createElement("div");
  container.className = GALLERY_CLASS;
  container.dataset.mode = mode;

  for (const source of cells) {
    const card = buildCard(source);
    if (card) container.appendChild(card);
  }

  cell.appendChild(container);
  row.appendChild(cell);
  return row;
}

/**
 * colspan 必须按「可见列」统计：模板行里的移动端名称单元格虽然声明了 colspan=2，
 * 但桌面端是 display:none，虚拟行更是把提交与时间列都隐藏了。
 * 若按全部单元格累加，图库行会声明出多余的列，撑宽整张表并挤乱其它行的列布局。
 */
function visibleColumnsOf(row: HTMLElement): number {
  if (!(row instanceof HTMLTableRowElement)) return 1;

  const visible = Array.from(row.cells).filter(
    (cell) => window.getComputedStyle(cell).display !== "none"
  );
  const columns = visible.reduce((sum, cell) => sum + Math.max(cell.colSpan, 1), 0);

  // GitZip 会给表格补一列文件大小；若此刻该列尚未落到当前行，也要把它算进去。
  const table = row.closest("table");
  const extra =
    table?.hasAttribute("data-gzp-colspan-fixed") &&
    !row.querySelector(".gzp-file-size-cell")
      ? 1
      : 0;

  return Math.max(columns + extra, 1);
}

/**
 * 每张卡片都会暴露两个空的「插槽」：start（左下）与 end（右下）。
 * GitZip 把选择框放进 start，高速下载把云下载图标放进 end；
 * 卡片同时写入 path / href / name / kind，其他模块据此定位对应的原始行与下载地址。
 */
function buildCard(source: HTMLElement): HTMLElement | null {
  const info = getFileInfo(source);
  if (!info) return null;

  const directory = isDirectory(source);
  const image = !directory && IMAGE_EXT.test(info.name);

  const card = document.createElement("div");
  card.className = "gh-image-layout-card";
  card.dataset.ghImageLayoutKind = directory ? "directory" : image ? "image" : "file";
  card.dataset.ghImageLayoutHref = info.href;
  card.dataset.ghImageLayoutPath = pathOf(info.href);
  card.dataset.ghImageLayoutName = info.name;

  const media = document.createElement("div");
  media.className = "gh-image-layout-card-media";
  const start = createSlot("start");
  const end = createSlot("end");

  if (image) {
    const anchor = document.createElement("a");
    anchor.href = info.href;
    anchor.target = "_blank";
    anchor.rel = "noreferrer noopener";

    const picture = document.createElement("img");
    picture.src = `${info.href}?raw=true`;
    picture.alt = info.name;
    picture.loading = "lazy";

    anchor.appendChild(picture);
    media.append(anchor, start, end);
  } else {
    media.classList.add("gh-image-layout-card-media--row");

    const body = document.createElement(directory ? "a" : "div");
    body.className = "gh-image-layout-card-other";
    if (body instanceof HTMLAnchorElement) body.href = info.href;

    const icon = cloneIcon(source);
    if (icon) body.appendChild(icon);

    media.append(start, body, end);
  }

  const name = document.createElement("span");
  name.className = "gh-image-layout-card-name";
  name.textContent = info.name;

  if (image) {
    card.append(media, name);
    return card;
  }

  const body = media.querySelector(".gh-image-layout-card-other");
  body?.appendChild(name);
  card.appendChild(media);
  return card;
}

function createSlot(side: "start" | "end"): HTMLElement {
  const slot = document.createElement("div");
  slot.className = "gh-image-layout-card-slot";
  slot.dataset.ghImageLayoutSlot = side;
  return slot;
}

/**
 * 取仓库内的相对路径（/owner/repo/blob/branch/...），高速下载据此拼接加速源地址。
 */
function pathOf(href: string): string {
  try {
    return new URL(href, window.location.origin).pathname;
  } catch {
    return href;
  }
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

function hideRows(rows: HTMLElement[]): void {
  for (const row of rows) {
    if (hiddenRows.has(row)) continue;
    if (isExpansionParent(row)) continue;

    hiddenRows.set(row, row.style.display);
    row.style.display = "none";
  }
}

/**
 * 已经被展开的目录行必须保留可见，否则它展开出来的子项会失去所属的父行，
 * 折叠时也无法再从这一行回溯清理。
 */
function isExpansionParent(row: HTMLElement): boolean {
  const id = row.dataset.ghAuroraId;
  if (!id) return false;

  const parent = row.parentElement;
  if (!parent) return false;

  return Array.from(parent.children).some(
    (child) => child instanceof HTMLElement && child.dataset.ghAuroraParent === id
  );
}

function showRow(row: HTMLElement): void {
  const display = hiddenRows.get(row);
  if (display === undefined) return;
  row.style.display = display;
  hiddenRows.delete(row);
}

function removeGalleryEntry(key: string): void {
  const entry = galleries.get(key);
  if (!entry) return;

  entry.element.remove();
  for (const row of entry.rows) showRow(row);
  galleries.delete(key);
}

function exitGalleries(): void {
  for (const key of Array.from(galleries.keys())) removeGalleryEntry(key);
  for (const [row, display] of Array.from(hiddenRows)) {
    row.style.display = display;
  }
  hiddenRows.clear();
}
