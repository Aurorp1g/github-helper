/**
 * GitHub Helper - 文件图标
 * 图标资源来自 aurorp1g.aurora-icon-theme（VS Code 图标主题），仅迁移文件与文件夹图标替换能力。
 * 作者：Aurorp1g
 */
import { safeRuntimeGetURL } from "../lib/messaging";

export const AURORA_ICON_CLASS = "gh-aurora-icon";
export const AURORA_HIDDEN_ATTR = "data-gh-aurora-hidden";

const AURORA_GUTTER_CLASS = "gh-aurora-gutter";
const AURORA_VIRTUAL_ROW_CLASS = "gh-aurora-virtual-row";

/** 展开单个目录时最多渲染的子项数量（文件夹 + 文件），超出部分折叠为「…」行。 */
const MAX_VISIBLE_ENTRIES = 25;

const CHEVRON_SVG =
  '<svg data-component="Octicon" aria-hidden="true" focusable="false" class="octicon octicon-chevron-right" viewBox="0 0 12 12" width="10" height="10" fill="currentColor" display="inline-block" overflow="visible" style="vertical-align: text-bottom;"><path d="M4.7 10c-.2 0-.4-.1-.5-.2-.3-.3-.3-.8 0-1.1L6.9 6 4.2 3.3c-.3-.3-.3-.8 0-1.1.3-.3.8-.3 1.1 0l3.3 3.2c.3.3.3.8 0 1.1L5.3 9.7c-.2.2-.4.3-.6.3Z"></path></svg>';

const ICON_DIR = "aurora-icons";
const THEME_PATH = `${ICON_DIR}/theme.json`;

const FOLDER_CLASSES = [
  "octicon-file-directory-fill",
  "octicon-file-directory",
  "octicon-file-directory-open-fill",
];

const ICON_SELECTOR = [
  ...FOLDER_CLASSES.map(className => `.react-directory-filename-column > svg.${className}`),
  ".react-directory-filename-column > svg.octicon-file",
  ...FOLDER_CLASSES.map(className => `div.Box-row svg.octicon.${className}`),
  "div.Box-row svg.octicon.octicon-file",
  ...FOLDER_CLASSES.map(className => `a[data-testid="up-tree"] svg.${className}`),
].join(", ");

const UP_TREE_SELECTOR = 'a[data-testid="up-tree"]';

const REPO_LIST_SELECTOR = [
  '[data-testid="directory-content"]',
  'table[aria-labelledby="folders-and-files"]',
].join(", ");

const TREE_SCOPE_SELECTOR = [
  "#repos-file-tree-sidebar",
  '[data-testid="repos-file-tree"]',
  '[class*="react-tree-pane-contents"]',
  '[class*="react-tree-pane-overlay"]',
].join(", ");
/** 仓库完整文件树侧边栏：用于沿祖先节点还原仓库相对路径。 */
const TREE_SIDEBAR_SELECTOR = [
  "#repos-file-tree-sidebar",
  '[data-testid="repos-file-tree"]',
].join(", ");
const TREE_ROW_SELECTOR =
  'li[class*="PRIVATE_TreeView-item"], li[class*="prc-TreeView-TreeViewItem"]';
const TREE_NAME_SELECTOR =
  '[class*="PRIVATE_TreeView-item-content-text"], [class*="prc-TreeView-TreeViewItemContentText"]';
const TREE_ICON_SELECTOR =
  "svg.octicon-file-directory-open-fill, svg.octicon-file-directory-fill, svg.octicon-file-directory, svg.octicon-file";

const MUTATION_SELECTOR = `${ICON_SELECTOR}, ${TREE_ICON_SELECTOR}, ${TREE_ROW_SELECTOR}, img.${AURORA_ICON_CLASS}`;

/** 目录链折叠模块改写行名称后广播的事件，用于让图标按新名称重新解析。 */
const DIR_COLLAPSE_CHANGED_EVENT = "gh-helper:dir-collapse-changed";

type IconMode = "dark" | "light";

interface ThemeIconDefinition {
  iconPath?: string;
}

interface ThemeSection {
  fileNames?: Record<string, string>;
  fileExtensions?: Record<string, string>;
  folderNames?: Record<string, string>;
  folderNamesExpanded?: Record<string, string>;
}

interface ThemeFile extends ThemeSection {
  iconDefinitions?: Record<string, ThemeIconDefinition>;
  file?: string;
  folder?: string;
  folderExpanded?: string;
  light?: ThemeSection;
}

interface IconResolver {
  fileNames: Map<string, string>;
  fileNamesLower: Map<string, string>;
  fileExtensions: Map<string, string>;
  folderNames: Map<string, string>;
  folderNamesExpanded: Map<string, string>;
  fileDefault: string;
  folderDefault: string;
  folderExpandedDefault: string;
  definitions: Map<string, string>;
}

interface IconTarget {
  name: string;
  folder: boolean;
  expanded: boolean;
  path?: string;
}

interface AuroraImage extends HTMLImageElement {
  auroraSource?: SVGElement;
  auroraGutter?: HTMLElement;
}

interface AuroraSvg extends SVGElement {
  auroraDisplay?: string;
}

interface RepoContext {
  owner: string;
  repo: string;
  ref: string;
  path: string;
}

interface TreeEntry {
  name: string;
  path: string;
  type: "directory" | "file";
}

let enabled = false;
let darkResolver: IconResolver | null = null;
let lightResolver: IconResolver | null = null;
let loading: Promise<void> | null = null;
let observer: MutationObserver | null = null;
let themeObserver: MutationObserver | null = null;
let listenersRegistered = false;
let scanScheduled = false;
let lastURL = "";

const directoryCache = new Map<string, TreeEntry[]>();
const pendingDirectories = new Map<string, Promise<TreeEntry[] | null>>();
const pendingFolders = new Set<HTMLElement>();
let repoContextCache: { href: string; value: RepoContext | null } | null = null;

export function applyFileIcons(value: boolean): void {
  if (!value || !isSupportedHost()) {
    removeFileIcons();
    return;
  }

  enabled = true;
  lastURL = window.location.href;
  registerListeners();
  observe();

  void ensureTheme()
    .then(scan)
    .catch(error => {
      console.error("[GitHub Helper] 加载文件图标主题失败", error);
    });
}

export function removeFileIcons(): void {
  enabled = false;

  if (observer) {
    observer.disconnect();
    observer = null;
  }

  if (themeObserver) {
    themeObserver.disconnect();
    themeObserver = null;
  }

  clearExpansions();

  document.querySelectorAll<HTMLImageElement>(`img.${AURORA_ICON_CLASS}`).forEach(image => {
    const source = (image as AuroraImage).auroraSource;
    if (source) restoreIcon(source);
    (image as AuroraImage).auroraGutter?.remove();
    image.remove();
  });

  document.querySelectorAll<HTMLElement>(`.${AURORA_GUTTER_CLASS}`).forEach(gutter => gutter.remove());

  document.querySelectorAll<SVGElement>(`svg[${AURORA_HIDDEN_ATTR}]`).forEach(restoreIcon);
}

function isSupportedHost(): boolean {
  return window.location.hostname === "github.com";
}

async function ensureTheme(): Promise<void> {
  if (!loading) {
    loading = loadTheme().catch(error => {
      loading = null;
      throw error;
    });
  }
  await loading;
}

async function loadTheme(): Promise<void> {
  const themeUrl = safeRuntimeGetURL(THEME_PATH);
  if (!themeUrl) {
    throw new Error("Extension context invalidated");
  }
  const response = await fetch(themeUrl);
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }

  const data = (await response.json()) as ThemeFile;
  darkResolver = buildResolver(data, false);
  lightResolver = buildResolver(data, true);
}

function registerListeners(): void {
  if (listenersRegistered) return;
  listenersRegistered = true;

  document.addEventListener("DOMContentLoaded", scheduleScan, { once: true });
  document.addEventListener("click", handleGutterClick, true);
  document.addEventListener(DIR_COLLAPSE_CHANGED_EVENT, scheduleScan);
  window.addEventListener("turbo:load", scheduleScan);
  window.addEventListener("turbo:render", scheduleScan);
  window.addEventListener("popstate", scheduleScan);
}

function observe(): void {
  ensureStyles();

  if (!observer) {
    observer = new MutationObserver(handleMutations);
    observer.observe(document, { childList: true, subtree: true });
  }

  if (!themeObserver) {
    themeObserver = new MutationObserver(handleThemeChange);
    themeObserver.observe(document, {
      attributes: true,
      subtree: true,
      attributeFilter: ["data-color-mode", "data-dark-theme", "data-light-theme"],
    });
  }
}

function handleMutations(mutations: MutationRecord[]): void {
  if (!enabled) return;

  if (window.location.href !== lastURL) {
    lastURL = window.location.href;
    clearExpansions();
    scheduleScan();
  }

  for (const mutation of mutations) {
    for (const node of Array.from(mutation.addedNodes)) {
      if (node.nodeType !== Node.ELEMENT_NODE) continue;

      const element = node as Element;
      if (element.matches(MUTATION_SELECTOR) || element.querySelector(MUTATION_SELECTOR)) {
        scheduleScan();
        return;
      }
    }
  }
}

function handleThemeChange(): void {
  if (!enabled) return;
  scheduleScan();
}

function scheduleScan(): void {
  if (!enabled || scanScheduled) return;
  scanScheduled = true;

  window.requestAnimationFrame(() => {
    scanScheduled = false;
    scan();
  });
}

function scan(): void {
  if (!enabled || !darkResolver || !lightResolver) return;

  const mode = currentMode();

  document.querySelectorAll<HTMLImageElement>(`img.${AURORA_ICON_CLASS}`).forEach(image => {
    const source = (image as AuroraImage).auroraSource;
    if (source && (!source.isConnected || source.parentElement !== image.parentElement)) {
      image.remove();
      (image as AuroraImage).auroraGutter?.remove();
      if (source.isConnected) restoreIcon(source);
      return;
    }

    if (source) syncIconTarget(image, source);

    refreshImage(image, mode);
    syncGutter(image, source);
  });

  document.querySelectorAll<SVGElement>(ICON_SELECTOR).forEach(svg => {
    if (svg.hasAttribute(AURORA_HIDDEN_ATTR)) return;

    const target = readTarget(svg);
    if (target) applyIcon(svg, target, mode, shouldUseGutter(svg));
  });

  scanTree(mode);
}

function scanTree(mode: IconMode): void {
  const sidebarPaths = buildSidebarPaths();

  document.querySelectorAll<HTMLElement>(TREE_ROW_SELECTOR).forEach(row => {
    if (!row.closest(TREE_SCOPE_SELECTOR)) return;

    const svg = findOwnElement<SVGElement>(row, TREE_ICON_SELECTOR);

    row.querySelectorAll<HTMLImageElement>(`img.${AURORA_ICON_CLASS}`).forEach(image => {
      if (image.closest(TREE_ROW_SELECTOR) !== row) return;

      const source = (image as AuroraImage).auroraSource;
      if (source === svg) return;

      image.remove();
      (image as AuroraImage).auroraGutter?.remove();
      if (source?.isConnected) restoreIcon(source);
    });

    if (!svg || svg.hasAttribute(AURORA_HIDDEN_ATTR)) return;

    const name = readTreeName(row);
    if (!name) return;

    const folder = FOLDER_CLASSES.some(className => svg.classList.contains(className));
    applyIcon(
      svg,
      {
        name,
        folder,
        expanded: folder && isTreeExpanded(row, svg),
        path: readTreePath(row, sidebarPaths) ?? undefined,
      },
      mode
    );
  });
}

/**
 * 侧边栏文件树的行通常没有可解析的链接（目录靠按钮展开），
 * 因此优先用行自身链接，取不到时用按层级还原出的仓库相对路径
 * （如 `.github` 子树里的 `workflows` 应为 `.github/workflows`）。
 */
function readTreePath(
  row: HTMLElement,
  sidebarPaths: Map<HTMLElement, string> | null
): string | null {
  const anchor = findOwnElement<HTMLAnchorElement>(row, "a[href]");
  const anchorPath = anchor ? readAnchorPath(anchor) : null;
  if (anchorPath) return anchorPath;

  return sidebarPaths?.get(row) ?? null;
}

/**
 * 按文档顺序与层级（aria-level）还原侧边栏各行的仓库相对路径。
 * 同时兼容扁平列表（同级并列 + 缩进层级）与嵌套列表（子项在父项 li 内）两种结构。
 */
function buildSidebarPaths(): Map<HTMLElement, string> | null {
  const sidebar = document.querySelector<HTMLElement>(TREE_SIDEBAR_SELECTOR);
  if (!sidebar) return null;

  const paths = new Map<HTMLElement, string>();
  const stack: string[] = [];

  for (const row of sidebar.querySelectorAll<HTMLElement>(TREE_ROW_SELECTOR)) {
    const name = readTreeSegmentName(row);
    if (!name) continue;

    const level = readTreeLevel(row);
    stack.length = Math.max(0, level - 1);
    stack[level - 1] = name;
    paths.set(row, stack.join("/"));
  }

  return paths;
}

function readTreeLevel(row: HTMLElement): number {
  const parsed = Number.parseInt(row.getAttribute("aria-level") ?? "", 10);
  if (Number.isFinite(parsed) && parsed > 0) return parsed;

  let depth = 1;
  let parent = row.parentElement;
  while (parent) {
    if (parent.matches(TREE_ROW_SELECTOR)) depth += 1;
    parent = parent.parentElement;
  }
  return depth;
}

/** 只取属于该行自身的后代元素，避免嵌套结构下误取子行内容。 */
function findOwnElement<T extends Element>(row: HTMLElement, selector: string): T | null {
  for (const element of row.querySelectorAll<T>(selector)) {
    if (element.closest(TREE_ROW_SELECTOR) === row) return element;
  }

  return null;
}

function readTreeSegmentName(row: HTMLElement): string {
  const text = findOwnElement<HTMLElement>(row, TREE_NAME_SELECTOR);
  const raw = (text?.textContent ?? "").trim();
  if (raw) return raw.replace(/\/+$/, "");
  return "";
}

function readTreeName(row: HTMLElement): string {
  const text = findOwnElement<HTMLElement>(row, TREE_NAME_SELECTOR);
  const raw = text?.textContent?.trim();
  if (raw) return raw.replace(/\/+$/, "").split("/").pop() ?? "";

  const anchor = findOwnElement<HTMLAnchorElement>(row, "a[href]");
  const title = (anchor?.getAttribute("title") ?? anchor?.textContent ?? "").trim();
  return title.replace(/\/+$/, "").split("/").pop() ?? "";
}

function isTreeExpanded(row: HTMLElement, svg: SVGElement): boolean {
  if (svg.classList.contains("octicon-file-directory-open-fill")) return true;

  const toggle = row.querySelector<HTMLElement>("[aria-expanded]");
  return toggle?.getAttribute("aria-expanded") === "true";
}

function currentMode(): IconMode {
  const root = document.documentElement;
  const colorMode = root?.getAttribute("data-color-mode");

  if (colorMode === "light") return "light";
  if (colorMode === "dark") return "dark";

  const lightTheme = root?.getAttribute("data-light-theme") ?? "";
  if (lightTheme.includes("light") && !lightTheme.includes("dark")) return "light";

  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function readTarget(svg: SVGElement): IconTarget | null {
  const folder = FOLDER_CLASSES.some(className => svg.classList.contains(className));
  const expanded = svg.classList.contains("octicon-file-directory-open-fill");

  const upTree = svg.closest<HTMLElement>(UP_TREE_SELECTOR);
  if (upTree) {
    return { name: readUpTreeName(upTree), folder: true, expanded: false };
  }

  const column = svg.closest(".react-directory-filename-column");
  const anchor = column
    ? column.querySelector<HTMLAnchorElement>(".react-directory-truncate > a")
    : findLegacyAnchor(svg);

  if (!anchor || anchor.closest('[data-testid="up-tree"]')) return null;

  const name = (anchor.getAttribute("title") ?? anchor.textContent ?? "").trim();
  if (!name || name === ".." || name === "../") return null;

  return { name, folder, expanded, path: readAnchorPath(anchor, name) ?? undefined };
}

function readAnchorPath(anchor: HTMLAnchorElement, name?: string): string | null {
  const href = anchor.getAttribute("href");
  if (!href) return null;

  const segments = href.split(/[?#]/)[0].split("/").filter(Boolean);
  const kindIndex = segments.findIndex(
    (segment, index) => index >= 2 && (segment === "tree" || segment === "blob")
  );
  if (kindIndex === -1) return null;

  const rest = segments.slice(kindIndex + 1);
  if (rest.length === 0) return null;

  const context = readRepoContext();
  const refSegments = context?.ref
    ? encodePath(context.ref).split("/").filter(Boolean)
    : [];

  if (refSegments.length > 0 && rest.length > refSegments.length) {
    const matched = refSegments.every(
      (segment, index) => decodeSegment(rest[index]) === decodeSegment(segment)
    );
    if (matched) return rest.slice(refSegments.length).map(decodeSegment).join("/");
  }

  // 兜底：拿不到仓库 ref 时（如登录态新版文件树没有 embeddedData），
  // 用显示名反推：锚点最后几段即为该条目相对仓库根的路径。
  if (name) {
    const nameSegments = encodePath(name).split("/").filter(Boolean);
    if (nameSegments.length > 0 && rest.length >= nameSegments.length) {
      const tail = rest.slice(-nameSegments.length);
      const matched = nameSegments.every(
        (segment, index) => decodeSegment(tail[index]) === decodeSegment(segment)
      );
      if (matched) return tail.map(decodeSegment).join("/");
    }
  }

  return null;
}

function decodeSegment(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

function readUpTreeName(upTree: HTMLElement): string {
  const segments = (upTree.getAttribute("href") ?? "").split("/").filter(Boolean);
  if (segments.length <= 4) return "";

  const last = segments[segments.length - 1];
  try {
    return decodeURIComponent(last);
  } catch {
    return last;
  }
}

function findLegacyAnchor(svg: SVGElement): HTMLAnchorElement | null {
  const row = svg.closest(".Box-row") ?? svg.parentElement?.parentElement ?? null;
  if (!row) return null;

  return row.querySelector<HTMLAnchorElement>(
    '[role="rowheader"] > .css-truncate.css-truncate-target.d-block.width-fit > a, .react-directory-truncate > a'
  );
}

function applyIcon(
  svg: SVGElement,
  target: IconTarget,
  mode: IconMode,
  withGutter = false
): void {
  const url = iconUrlFor(target.name, target.folder, target.expanded, mode, target.path);
  if (!url) return;

  const gutter = withGutter ? createGutter(target.folder) : null;
  if (gutter && target.folder) gutter.dataset.ghAuroraToggle = "1";

  const image = document.createElement("img");
  image.className = AURORA_ICON_CLASS;
  image.dataset.ghAuroraName = target.name;
  if (target.path) image.dataset.ghAuroraPath = target.path;
  if (target.folder) image.dataset.ghAuroraFolder = "1";
  if (target.expanded) image.dataset.ghAuroraExpanded = "1";
  image.alt = "";
  image.setAttribute("aria-hidden", "true");
  image.setAttribute("src", url);
  image.style.cssText =
    "width:16px;height:16px;display:inline-block;vertical-align:text-bottom;flex-shrink:0;";
  image.addEventListener(
    "error",
    () => {
      image.remove();
      gutter?.remove();
      restoreIcon(svg);
    },
    { once: true }
  );

  (image as AuroraImage).auroraSource = svg;
  (image as AuroraImage).auroraGutter = gutter ?? undefined;
  (svg as AuroraSvg).auroraDisplay = svg.style.display;

  svg.setAttribute(AURORA_HIDDEN_ATTR, "");
  svg.style.display = "none";
  if (gutter) svg.before(gutter);
  svg.before(image);
}

function createGutter(folder: boolean): HTMLElement {
  const gutter = document.createElement("span");
  gutter.className = AURORA_GUTTER_CLASS;
  gutter.setAttribute("aria-hidden", "true");
  gutter.style.cssText =
    "display:inline-flex;align-items:center;justify-content:center;width:10px;height:16px;margin-right:1px;flex-shrink:0;color:var(--fgColor-muted, currentColor);";
  if (folder) gutter.innerHTML = CHEVRON_SVG;
  return gutter;
}

/**
 * 仅在仓库主页（仓库根目录列表）保留图标前的占位块。
 * 子目录列表会出现「上级目录」(up-tree) 行，据此判定当前不是仓库根目录。
 */
function shouldUseGutter(svg: SVGElement): boolean {
  if (svg.closest(UP_TREE_SELECTOR)) return false;

  const list = svg.closest(REPO_LIST_SELECTOR);
  if (!list) return false;

  return list.querySelector(UP_TREE_SELECTOR) === null;
}

function syncGutter(image: HTMLImageElement, source?: SVGElement): void {
  if (!source) return;

  const wanted = shouldUseGutter(source);
  const folder = image.dataset.ghAuroraFolder === "1";
  const gutter = (image as AuroraImage).auroraGutter;

  if (wanted && !gutter) {
    const next = createGutter(folder);
    if (folder) next.dataset.ghAuroraToggle = "1";
    image.before(next);
    (image as AuroraImage).auroraGutter = next;
  }

  const active = (image as AuroraImage).auroraGutter;
  if (active) {
    if (folder) {
      active.dataset.ghAuroraToggle = "1";
      active.dataset.ghAuroraExpanded = image.dataset.ghAuroraExpanded === "1" ? "true" : "false";
    }
  }

  if (!wanted && gutter) {
    gutter.remove();
    (image as AuroraImage).auroraGutter = undefined;
  }
}

function restoreIcon(svg: SVGElement): void {
  const display = (svg as AuroraSvg).auroraDisplay;
  svg.style.display = display ?? "";
  svg.removeAttribute(AURORA_HIDDEN_ATTR);
  delete (svg as AuroraSvg).auroraDisplay;
}

function refreshImage(image: HTMLImageElement, mode: IconMode): void {
  const name = image.dataset.ghAuroraName;
  if (name === undefined) return;

  const folder = image.dataset.ghAuroraFolder === "1";
  const expanded = image.dataset.ghAuroraExpanded === "1";
  const url = iconUrlFor(name, folder, expanded, mode, image.dataset.ghAuroraPath);

  if (url && image.getAttribute("src") !== url) {
    image.setAttribute("src", url);
  }
}

/**
 * 目录链折叠会把合并链改写成单层目录名（如 `.github/workflows` → `.github`），
 * 而图标是按改写前的名称缓存解析结果的。这里在每次扫描时用当前链接重新解析，
 * 名称变化则更新缓存，使 `.github` 之类有专属图标的目录能正确显示。
 */
function syncIconTarget(image: HTMLImageElement, source: SVGElement): void {
  if (!source.closest(REPO_LIST_SELECTOR)) return;

  const target = readTarget(source);
  if (!target) return;
  if (image.dataset.ghAuroraName === target.name) return;

  image.dataset.ghAuroraName = target.name;

  if (target.path) {
    image.dataset.ghAuroraPath = target.path;
  } else {
    delete image.dataset.ghAuroraPath;
  }

  image.dataset.ghAuroraFolder = target.folder ? "1" : "0";
  image.dataset.ghAuroraExpanded = target.expanded ? "1" : "0";
}

function iconUrlFor(
  name: string,
  folder: boolean,
  expanded: boolean,
  mode: IconMode,
  path?: string
): string | null {
  const resolver = mode === "light" ? lightResolver : darkResolver;
  if (!resolver) return null;

  const iconName = folder
    ? resolveFolderIcon(resolver, name, expanded, path)
    : resolveFileIcon(resolver, name, path);
  const fallback = folder
    ? expanded
      ? resolver.folderExpandedDefault
      : resolver.folderDefault
    : resolver.fileDefault;
  const fileName = resolver.definitions.get(iconName) ?? resolver.definitions.get(fallback);
  if (!fileName) return null;

  return safeRuntimeGetURL(`${ICON_DIR}/${fileName}`);
}

function resolveFileIcon(resolver: IconResolver, name: string, path?: string): string {
  /**
   * 主题里部分文件图标以「路径」为键（如 `.config/graphqlrc`、`src/index.ts`），
   * 仅用文件名无法命中。因此优先按完整路径查，再回退到文件名与扩展名。
   */
  if (path) {
    const pathHit =
      resolver.fileNames.get(path) ?? resolver.fileNamesLower.get(path.toLowerCase());
    if (pathHit) return pathHit;
  }

  const exact = resolver.fileNames.get(name);
  if (exact) return exact;

  const lower = name.toLowerCase();
  const lowerHit = resolver.fileNamesLower.get(lower);
  if (lowerHit) return lowerHit;

  for (let index = lower.indexOf("."); index !== -1; index = lower.indexOf(".", index + 1)) {
    const extension = lower.slice(index + 1);
    const hit = resolver.fileExtensions.get(extension);
    if (hit) return hit;
  }

  return resolver.fileDefault;
}

function resolveFolderIcon(
  resolver: IconResolver,
  name: string,
  expanded: boolean,
  path?: string
): string {
  const map = expanded ? resolver.folderNamesExpanded : resolver.folderNames;

  /**
   * 主题里部分文件夹图标以「路径」为键（如 `.github/workflows`、`src/components`），
   * 仅用目录名 `workflows` 无法命中。因此优先按完整路径查，再回退到目录名。
   */
  for (const candidate of [path, name]) {
    if (!candidate) continue;
    const hit = map.get(candidate.toLowerCase());
    if (hit) return hit;
  }

  return expanded ? resolver.folderExpandedDefault : resolver.folderDefault;
}

function buildResolver(source: ThemeFile, useLight: boolean): IconResolver {
  const override = useLight ? source.light ?? {} : {};

  const definitions = new Map<string, string>();
  for (const [iconName, definition] of Object.entries(source.iconDefinitions ?? {})) {
    const iconPath = definition.iconPath ?? "";
    const fileName = iconPath.split("/").pop() ?? "";
    if (fileName) definitions.set(iconName, fileName);
  }

  const fileNames = new Map<string, string>();
  const fileNamesLower = new Map<string, string>();
  for (const [key, value] of Object.entries({
    ...(source.fileNames ?? {}),
    ...(override.fileNames ?? {}),
  })) {
    if (!key) continue;
    fileNames.set(key, value);
    if (!fileNamesLower.has(key.toLowerCase())) {
      fileNamesLower.set(key.toLowerCase(), value);
    }
  }

  const fileExtensions = buildLookup(
    { ...(source.fileExtensions ?? {}), ...(override.fileExtensions ?? {}) },
    true
  );
  const folderNames = buildLookup(
    { ...(source.folderNames ?? {}), ...(override.folderNames ?? {}) },
    true,
    true
  );
  const folderNamesExpanded = buildLookup(
    { ...(source.folderNamesExpanded ?? {}), ...(override.folderNamesExpanded ?? {}) },
    true,
    true
  );

  return {
    fileNames,
    fileNamesLower,
    fileExtensions,
    folderNames,
    folderNamesExpanded,
    fileDefault: source.file ?? "file",
    folderDefault: source.folder ?? "folder",
    folderExpandedDefault: source.folderExpanded ?? "folder-open",
    definitions,
  };
}

/**
 * 构建名称到图标的查找表。
 * `keepPaths` 为真时保留含 `/` 的键——图标主题里文件夹图标常用完整路径作键
 * （如 `.github/workflows`、`src/components`），过滤掉会导致这些目录退回默认图标。
 */
function buildLookup(
  source: Record<string, string>,
  lower: boolean,
  keepPaths = false
): Map<string, string> {
  const map = new Map<string, string>();

  for (const [key, value] of Object.entries(source)) {
    if (!key) continue;
    if (!keepPaths && key.includes("/")) continue;
    map.set(lower ? key.toLowerCase() : key, value);
  }

  return map;
}

const STYLE_ID = "gh-aurora-inline-styles";

function ensureStyles(): void {
  if (document.getElementById(STYLE_ID)) return;

  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = [
    `.${AURORA_GUTTER_CLASS}[data-gh-aurora-toggle] { cursor: pointer; border-radius: 4px; }`,
    `.${AURORA_GUTTER_CLASS}[data-gh-aurora-toggle]:hover { color: var(--fgColor-accent, #0969da); }`,
    `.${AURORA_GUTTER_CLASS} > svg { pointer-events: none; transition: transform .12s ease; }`,
    `.${AURORA_GUTTER_CLASS}[data-gh-aurora-expanded="true"] > svg { transform: rotate(90deg); }`,
    `.${AURORA_GUTTER_CLASS}[data-gh-aurora-loading="true"] > svg { animation: gh-aurora-spin .8s linear infinite; }`,
    `@keyframes gh-aurora-spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`,
    `.${AURORA_VIRTUAL_ROW_CLASS}:hover { background-color: var(--bgColor-muted, rgba(175, 184, 193, .12)); }`,
    `.${AURORA_VIRTUAL_ROW_CLASS} a { color: inherit; text-decoration: none; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; flex: 1 1 auto; min-width: 0; }`,
    `.${AURORA_VIRTUAL_ROW_CLASS} a:hover { text-decoration: underline; }`,
  ].join("\n");

  document.head.appendChild(style);
}

function handleGutterClick(event: MouseEvent): void {
  if (!enabled) return;

  const target = event.target;
  if (!(target instanceof Element)) return;

  const gutter = target.closest<HTMLElement>(`.${AURORA_GUTTER_CLASS}`);
  if (!gutter || gutter.dataset.ghAuroraToggle !== "1") return;

  const image = gutter.nextElementSibling;
  if (!(image instanceof HTMLImageElement) || !image.classList.contains(AURORA_ICON_CLASS)) return;
  if (image.dataset.ghAuroraFolder !== "1") return;

  const row = resolveRow(gutter);
  if (!row) return;

  if (!row.hasAttribute("data-gh-aurora-virtual") && !gutter.closest('[data-testid="directory-content"]')) {
    return;
  }

  event.preventDefault();
  event.stopPropagation();

  if (image.dataset.ghAuroraExpanded === "1") {
    collapseRow(row);
    setRowExpanded(row, false);
    return;
  }

  if (pendingFolders.has(row)) return;

  pendingFolders.add(row);
  const gutters = row.querySelectorAll<HTMLElement>(`.${AURORA_GUTTER_CLASS}`);
  gutters.forEach(gutter => {
    gutter.dataset.ghAuroraLoading = "true";
  });

  void expandRow(row, image).finally(() => {
    pendingFolders.delete(row);
    gutters.forEach(gutter => {
      delete gutter.dataset.ghAuroraLoading;
    });
  });
}

function resolveRow(gutter: HTMLElement): HTMLElement | null {
  const virtual = gutter.closest<HTMLElement>('[data-gh-aurora-virtual="1"]');
  if (virtual) return virtual;

  const list = gutter.closest<HTMLElement>('[data-testid="directory-content"]');
  if (!list) return null;

  let current: HTMLElement | null = gutter;
  while (current && current !== list) {
    const parent: HTMLElement | null = current.parentElement;
    if (!parent) return null;

    if (
      parent === list ||
      parent.tagName === "UL" ||
      parent.tagName === "OL" ||
      parent.tagName === "TBODY"
    ) {
      return current;
    }

    current = parent;
  }

  return null;
}

function readRepoContextFromRow(row: HTMLElement, name: string): RepoContext | null {
  const anchor = row.querySelector<HTMLAnchorElement>(".react-directory-truncate > a");
  const href = anchor?.getAttribute("href");
  if (!href) return null;

  const segments = href.split(/[?#]/)[0].split("/").filter(Boolean);
  if (segments.length < 2) return null;

  const kindIndex = segments.findIndex(
    (segment, index) => index >= 2 && (segment === "tree" || segment === "blob")
  );
  if (kindIndex === -1) return null;

  const rest = segments.slice(kindIndex + 1);
  const nameSegments = encodePath(name).split("/").filter(Boolean);
  if (nameSegments.length === 0 || rest.length <= nameSegments.length) return null;

  const tail = rest.slice(-nameSegments.length);
  const matched = nameSegments.every(
    (segment, index) => decodeSegment(tail[index]) === decodeSegment(segment)
  );
  if (!matched) return null;

  const ref = rest
    .slice(0, rest.length - nameSegments.length)
    .map(decodeSegment)
    .join("/");
  const owner = decodeSegment(segments[0]);
  const repo = decodeSegment(segments[1]);
  if (!owner || !repo || !ref) return null;

  return { owner, repo, ref, path: "" };
}

async function expandRow(row: HTMLElement, image: HTMLImageElement): Promise<void> {
  const name = image.dataset.ghAuroraName ?? "";
  if (!name) return;

  let context = readRepoContext();
  if (!context) {
    context = readRepoContextFromRow(row, name);
    if (context) {
      repoContextCache = { href: window.location.href, value: context };
    }
  }
  if (!context) {
    console.warn("[GitHub Helper] 无法解析仓库上下文，目录内联展开不可用", {
      href: window.location.href,
      name,
    });
    return;
  }

  const path = resolveExpandPath(row, image, context, name);
  const paddingLeft = computeChildIndent(row, image);

  const entries = await loadDirectory(context, path);
  if (!entries || !row.isConnected) return;

  insertVirtualRows(row, entries, paddingLeft, context, path);
  setRowExpanded(row, true);
}

function resolveExpandPath(
  row: HTMLElement,
  image: HTMLImageElement,
  context: RepoContext,
  name: string
): string {
  /**
   * 目录链折叠（dir-collapse）会在图标扫描之后改写链接 href，
   * 此时 image.dataset.ghAuroraPath 仍是合并链的完整路径。
   * 因此真实行优先从当前 href 实时解析，避免展开到错误的深层目录。
   */
  if (!row.hasAttribute("data-gh-aurora-virtual")) {
    const anchorPath = readRowAnchorPath(row);
    if (anchorPath) return anchorPath;
  }

  const explicit = image.dataset.ghAuroraPath ?? row.dataset.ghAuroraPath;
  if (explicit) return explicit;

  if (name.includes("/")) return joinPath(context.path, name);

  if (context.path === "") {
    const embedded = readEmbeddedPayload();
    const entries = embedded ? extractItems(embedded) : null;
    const hit = entries?.find(entry => entry.name === name);
    if (hit) return hit.path;
  }

  return joinPath(context.path, name);
}

function readRowAnchorPath(row: HTMLElement): string | null {
  const anchor = row.querySelector<HTMLAnchorElement>(".react-directory-truncate > a");
  if (!anchor || anchor.closest(UP_TREE_SELECTOR)) return null;

  const name = (anchor.getAttribute("title") ?? anchor.textContent ?? "").trim();
  return readAnchorPath(anchor, name);
}

function computeChildIndent(row: HTMLElement, image: HTMLImageElement): number {
  const column =
    image.closest<HTMLElement>(".react-directory-filename-column") ??
    row.querySelector<HTMLElement>(".react-directory-filename-column");
  const origin = column ?? row;
  const originRect = origin.getBoundingClientRect();
  const iconRect = image.getBoundingClientRect();
  const relative = iconRect.width > 0 ? iconRect.left - originRect.left : 16;
  const base = relative > 0 ? relative : 16;

  return base + 9;
}

function setRowExpanded(row: HTMLElement, expanded: boolean): void {
  row.querySelectorAll<HTMLImageElement>(`img.${AURORA_ICON_CLASS}`).forEach(image => {
    if (image.dataset.ghAuroraFolder !== "1") return;

    if (expanded) {
      image.dataset.ghAuroraExpanded = "1";
      image.dataset.ghAuroraInline = "1";
    } else {
      delete image.dataset.ghAuroraExpanded;
      delete image.dataset.ghAuroraInline;
    }

    refreshImage(image, currentMode());
  });

  row.querySelectorAll<HTMLElement>(`.${AURORA_GUTTER_CLASS}`).forEach(gutter => {
    if (gutter.dataset.ghAuroraToggle !== "1") return;
    gutter.dataset.ghAuroraExpanded = expanded ? "true" : "false";
  });
}

function collapseRow(row: HTMLElement): void {
  const parent = row.parentElement;
  if (!parent) return;

  const removeIds = new Set<string>([ensureRowId(row)]);
  const nodes: HTMLElement[] = [];

  for (const child of Array.from(parent.children)) {
    if (!(child instanceof HTMLElement)) continue;

    const parentId = child.dataset.ghAuroraParent;
    if (!parentId || !removeIds.has(parentId)) continue;

    nodes.push(child);
    const id = child.dataset.ghAuroraId;
    if (id) removeIds.add(id);
  }

  nodes.forEach(node => node.remove());
}

let virtualRowSeq = 0;

function ensureRowId(row: HTMLElement): string {
  const existing = row.dataset.ghAuroraId;
  if (existing) return existing;

  virtualRowSeq += 1;
  const id = String(virtualRowSeq);
  row.dataset.ghAuroraId = id;
  return id;
}

function insertVirtualRows(
  parentRow: HTMLElement,
  entries: TreeEntry[],
  paddingLeft: number,
  context: RepoContext,
  dirPath: string
): void {
  const parent = parentRow.parentElement;
  if (!parent) return;

  const mode = currentMode();
  const isTableRow = parentRow.tagName === "TR";
  const parentId = ensureRowId(parentRow);
  let anchor: HTMLElement = parentRow;

  const appendRow = (row: HTMLElement): void => {
    row.dataset.ghAuroraParent = parentId;
    parent.insertBefore(row, anchor.nextSibling);
    anchor = row;
  };

  for (const entry of entries.slice(0, MAX_VISIBLE_ENTRIES)) {
    const row = isTableRow
      ? createTableRow(parentRow, entry, paddingLeft, context, mode)
      : createListRow(parentRow, entry, paddingLeft, context, mode);
    appendRow(row);
  }

  if (entries.length > MAX_VISIBLE_ENTRIES) {
    const row = isTableRow
      ? createOverflowTableRow(parentRow, dirPath, paddingLeft, context)
      : createOverflowListRow(parentRow, dirPath, paddingLeft, context);
    appendRow(row);
  }
}

interface VirtualRowShell {
  row: HTMLElement;
  host: HTMLElement;
}

function createListRow(
  template: HTMLElement,
  entry: TreeEntry,
  paddingLeft: number,
  context: RepoContext,
  mode: IconMode
): HTMLElement {
  const { row, host } = prepareListRowShell(template, paddingLeft);
  row.dataset.ghAuroraPath = entry.path;
  host.append(...createVirtualContent(entry, context, mode));
  return row;
}

function prepareListRowShell(template: HTMLElement, paddingLeft: number): VirtualRowShell {
  const row = document.createElement(template.tagName === "LI" ? "li" : "div");
  row.className = AURORA_VIRTUAL_ROW_CLASS;
  row.dataset.ghAuroraVirtual = "1";
  row.dataset.ghAuroraIndent = String(paddingLeft);
  row.style.cssText = `display:flex;align-items:center;min-height:32px;margin:0;list-style:none;padding:0 16px 0 ${paddingLeft}px;font-size:14px;line-height:20px;`;
  return { row, host: row };
}

function createTableRow(
  template: HTMLElement,
  entry: TreeEntry,
  paddingLeft: number,
  context: RepoContext,
  mode: IconMode
): HTMLElement {
  const { row, host } = prepareTableRowShell(template, paddingLeft);
  row.dataset.ghAuroraPath = entry.path;
  host.append(...createVirtualContent(entry, context, mode));
  return row;
}

function prepareTableRowShell(template: HTMLElement, paddingLeft: number): VirtualRowShell {
  const row = template.cloneNode(true) as HTMLElement;
  row.removeAttribute("id");
  row.querySelectorAll("[id]").forEach(node => node.removeAttribute("id"));
  row.classList.add(AURORA_VIRTUAL_ROW_CLASS);
  row.dataset.ghAuroraVirtual = "1";
  row.dataset.ghAuroraIndent = String(paddingLeft);
  delete row.dataset.ghAuroraId;
  delete row.dataset.ghAuroraParent;

  const cells = Array.from(row.querySelectorAll<HTMLTableCellElement>("td"));
  const templateCells = Array.from(template.querySelectorAll<HTMLTableCellElement>("td"));

  const candidates = cells
    .map((cell, index) => ({ cell, index }))
    .filter(({ cell }) => cell.querySelector(".react-directory-filename-column"));

  const visible = candidates.find(({ index }) => {
    const source = templateCells[index];
    return source ? window.getComputedStyle(source).display !== "none" : false;
  });
  const chosen = visible ?? candidates[0] ?? null;
  const nameCell = chosen?.cell ?? cells[0] ?? null;

  /**
   * colspan 统计的是「列」而不是 td 个数：模板行里的名称单元格本身可能已跨列
   * （小屏名称单元格 colSpan=2），而隐藏的单元格不占列。用 td 数量会让虚拟行
   * 声明出多余的列，撑宽整张表并改变所有正常行的列布局。
   */
  const visibleColumns = templateCells
    .filter(cell => window.getComputedStyle(cell).display !== "none")
    .reduce((sum, cell) => sum + Math.max(cell.colSpan, 1), 0);

  cells.forEach(cell => {
    if (cell === nameCell) return;
    cell.textContent = "";
    cell.style.display = "none";
  });

  if (nameCell) {
    nameCell.colSpan = Math.max(visibleColumns, 1);
    if (!visible && chosen) {
      nameCell.style.setProperty("display", "table-cell", "important");
    }
    copyCellBorders(templateCells, nameCell);
  }

  const column = nameCell?.querySelector<HTMLElement>(".react-directory-filename-column");

  if (nameCell && column) {
    Array.from(nameCell.children).forEach(child => {
      if (child === column || child.contains(column)) return;
      child.remove();
    });
    column.textContent = "";
    column.style.cssText = `display:flex;align-items:center;width:100%;min-width:0;padding-left:${paddingLeft}px;`;
    return { row, host: column };
  }

  if (nameCell) {
    nameCell.textContent = "";
    nameCell.style.paddingLeft = `${paddingLeft}px`;
    return { row, host: nameCell };
  }

  return { row, host: row };
}

function createOverflowTableRow(
  template: HTMLElement,
  dirPath: string,
  paddingLeft: number,
  context: RepoContext
): HTMLElement {
  const { row, host } = prepareTableRowShell(template, paddingLeft);
  markOverflowRow(row, dirPath);
  host.append(...createOverflowContent(dirPath, context));
  return row;
}

function createOverflowListRow(
  template: HTMLElement,
  dirPath: string,
  paddingLeft: number,
  context: RepoContext
): HTMLElement {
  const { row, host } = prepareListRowShell(template, paddingLeft);
  markOverflowRow(row, dirPath);
  host.append(...createOverflowContent(dirPath, context));
  return row;
}

/**
 * 标记「…」行：该行仅用于跳转到目录，需排除在 GitZip 打包下载之外。
 * 同时清理从模板行克隆继承的 GitZip 标记类与复选框。
 */
function markOverflowRow(row: HTMLElement, dirPath: string): void {
  row.dataset.ghAuroraPath = dirPath;
  row.dataset.ghAuroraOverflow = "1";
  row.classList.remove("gzp-row", "gzp-row-initialized", "gzp-row--selected");
  row
    .querySelectorAll(".gzp-cb-wrapper, .gzp-checkbox, .gzp-file-size-cell")
    .forEach(node => node.remove());
}

/**
 * 目录项超过上限时追加的「…」行，整体链接到该目录页面。
 * 用等宽占位保持与同级行名称列的对齐。
 */
function createOverflowContent(dirPath: string, context: RepoContext): HTMLElement[] {
  const gutter = createGutter(false);

  const iconSpacer = document.createElement("span");
  iconSpacer.setAttribute("aria-hidden", "true");
  iconSpacer.style.cssText = "display:inline-block;width:16px;height:16px;flex-shrink:0;";

  const link = document.createElement("a");
  link.className = "Link--primary";
  link.href = `${window.location.origin}/${context.owner}/${context.repo}/tree/${encodePath(
    context.ref
  )}/${encodePath(dirPath)}`;
  link.textContent = "…";
  link.setAttribute("aria-label", dirPath);
  link.style.cssText =
    "flex:1 1 auto;min-width:0;margin-left:8px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:inherit;";

  return [gutter, iconSpacer, link];
}

/**
 * 隐藏提交信息与日期列后，原本由单元格绘制分隔线会一并消失。
 * 这里把模板行单元格上真实存在的上下边框复制到保留下来的名称单元格。
 */
function copyCellBorders(templateCells: HTMLTableCellElement[], target: HTMLTableCellElement): void {
  let top: string | null = null;
  let bottom: string | null = null;

  for (const cell of templateCells) {
    const style = window.getComputedStyle(cell);
    if (!top && parseFloat(style.borderTopWidth) > 0) top = style.borderTop;
    if (!bottom && parseFloat(style.borderBottomWidth) > 0) bottom = style.borderBottom;
    if (top && bottom) break;
  }

  if (top) target.style.borderTop = top;
  if (bottom) target.style.borderBottom = bottom;
}

function createVirtualContent(
  entry: TreeEntry,
  context: RepoContext,
  mode: IconMode
): HTMLElement[] {
  const folder = entry.type === "directory";

  const gutter = createGutter(folder);
  if (folder) gutter.dataset.ghAuroraToggle = "1";

  const image = document.createElement("img");
  image.className = AURORA_ICON_CLASS;
  image.dataset.ghAuroraName = entry.name;
  image.dataset.ghAuroraPath = entry.path;
  if (folder) image.dataset.ghAuroraFolder = "1";
  image.alt = "";
  image.setAttribute("aria-hidden", "true");
  image.style.cssText =
    "width:16px;height:16px;display:inline-block;vertical-align:text-bottom;flex-shrink:0;";
  const url = iconUrlFor(entry.name, folder, false, mode, entry.path);
  if (url) image.setAttribute("src", url);
  image.addEventListener("error", () => image.remove(), { once: true });

  const link = document.createElement("a");
  link.className = "Link--primary";
  link.href = `${window.location.origin}/${context.owner}/${context.repo}/${
    folder ? "tree" : "blob"
  }/${encodePath(context.ref)}/${encodePath(entry.path)}`;
  link.textContent = entry.name;
  link.style.cssText =
    "flex:1 1 auto;min-width:0;margin-left:8px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:inherit;";

  return [gutter, image, link];
}

function encodePath(path: string): string {
  return path
    .split("/")
    .filter(Boolean)
    .map(segment => encodeURIComponent(segment))
    .join("/");
}

function joinPath(base: string, name: string): string {
  const trimmed = base.replace(/^\/+|\/+$/g, "");
  return trimmed ? `${trimmed}/${name}` : name;
}

async function loadDirectory(context: RepoContext, path: string): Promise<TreeEntry[] | null> {
  const key = `${context.owner}/${context.repo}@${context.ref}:${path}`;
  const cached = directoryCache.get(key);
  if (cached) return cached;

  const pending = pendingDirectories.get(key);
  if (pending) return pending;

  const request = fetchDirectory(context, path)
    .then(entries => {
      if (entries) {
        if (directoryCache.size > 200) directoryCache.clear();
        directoryCache.set(key, entries);
      }
      return entries;
    })
    .catch(error => {
      console.warn("[GitHub Helper] 加载目录数据失败", error);
      return null;
    })
    .finally(() => pendingDirectories.delete(key));

  pendingDirectories.set(key, request);
  return request;
}

async function fetchDirectory(context: RepoContext, path: string): Promise<TreeEntry[] | null> {
  if (path === context.path) {
    const embedded = readEmbeddedPayload();
    if (embedded) {
      const entries = extractItems(embedded);
      if (entries) return entries;
    }
  }

  const encoded = encodePath(path);
  const url = `${window.location.origin}/${context.owner}/${context.repo}/tree/${encodePath(
    context.ref
  )}${encoded ? `/${encoded}` : ""}`;

  const response = await fetch(url, { headers: { Accept: "application/json" } });
  if (!response.ok) return null;

  const text = await response.text();
  const data = parseDirectoryPayload(text);
  return data ? extractItems(data) : null;
}

function parseDirectoryPayload(text: string): unknown {
  const trimmed = text.trim();
  if (!trimmed) return null;

  // 优先按纯 JSON 解析（未登录旧版 / 服务端仍返回 JSON 时）
  if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
    try {
      return JSON.parse(trimmed) as unknown;
    } catch {
      // 继续尝试 HTML 兜底
    }
  }

  // HTML 兜底：登录态新版页面可能返回完整 HTML，
  // 从其中的 react-app.embeddedData 脚本提取目录数据。
  try {
    const doc = new DOMParser().parseFromString(text, "text/html");
    const script = doc.querySelector<HTMLScriptElement>(
      'script[data-target="react-app.embeddedData"]'
    );
    if (script?.textContent) return JSON.parse(script.textContent) as unknown;
  } catch {
    // 忽略
  }

  return null;
}

function readEmbeddedPayload(): unknown {
  const script = document.querySelector<HTMLScriptElement>('script[data-target="react-app.embeddedData"]');
  const raw = script?.textContent;
  if (!raw) return null;

  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}

function readRepoContextFromUrl(): RepoContext | null {
  const segments = window.location.pathname
    .split("/")
    .filter(Boolean)
    .map(decodeSegment);
  if (segments.length < 2) return null;

  const owner = segments[0];
  const repo = segments[1];
  if (!owner || !repo) return null;

  let ref = "";
  let path = "";
  if (segments.length >= 4 && (segments[2] === "tree" || segments[2] === "blob")) {
    ref = segments[3];
    path = segments.slice(4).join("/");
  }

  if (!ref) return null;

  return { owner, repo, ref, path };
}

function readRepoContext(): RepoContext | null {
  const href = window.location.href;
  if (repoContextCache && repoContextCache.href === href) return repoContextCache.value;

  const root = asRecord(readEmbeddedPayload());
  const payload = (root && asRecord(root.payload)) ?? root;

  let value: RepoContext | null = null;
  if (payload) {
    const layout = asRecord(payload.codeViewLayoutRoute);
    const repo = asRecord(payload.repo) ?? (layout ? asRecord(layout.repo) : null);
    const treeRoute =
      asRecord(payload.codeViewTreeRoute) ?? asRecord(payload.codeViewRepoRoute);
    const refInfo =
      (treeRoute ? asRecord(treeRoute.refInfo) : null) ??
      (layout ? asRecord(layout.refInfo) : null);

    const owner = repo ? repo.ownerLogin ?? asRecord(repo.owner)?.login : undefined;
    const name = repo?.name;
    const ref = refInfo ? refInfo.name ?? refInfo.currentOid ?? refInfo.refName : undefined;
    const path = treeRoute && typeof treeRoute.path === "string" ? treeRoute.path : "";

    if (typeof owner === "string" && typeof name === "string" && typeof ref === "string") {
      value = { owner, repo: name, ref, path };
    }
  }

  if (!value) {
    value = readRepoContextFromUrl();
  }

  repoContextCache = { href, value };
  return value;
}

function extractItems(data: unknown): TreeEntry[] | null {
  const root = asRecord(data);
  const payload = root ? asRecord(root.payload) ?? root : null;
  if (!payload) return null;

  const route =
    asRecord(payload.codeViewTreeRoute) ?? asRecord(payload.codeViewRepoRoute);
  const tree = route ? asRecord(route.tree) : null;
  const items = tree && Array.isArray(tree.items) ? tree.items : findEntryArray(payload, 0);
  if (!items) return null;

  const entries: TreeEntry[] = [];
  for (const item of items) {
    const record = asRecord(item);
    if (!record) continue;

    const name = record.name;
    const path = record.path;
    if (typeof name !== "string" || typeof path !== "string" || !name) continue;

    entries.push({
      name,
      path,
      type: record.contentType === "directory" ? "directory" : "file",
    });
  }

  return entries;
}

function findEntryArray(node: unknown, depth: number): unknown[] | null {
  if (depth > 5 || !node || typeof node !== "object") return null;

  if (Array.isArray(node)) {
    const first = asRecord(node[0]);
    if (first && typeof first.name === "string" && typeof first.path === "string") return node;
    return null;
  }

  const record = node as Record<string, unknown>;
  for (const key of [
    "payload",
    "codeViewTreeRoute",
    "codeViewRepoRoute",
    "tree",
    "items",
    "entries",
    "files",
  ]) {
    const hit = findEntryArray(record[key], depth + 1);
    if (hit) return hit;
  }

  return null;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function clearExpansions(): void {
  pendingFolders.clear();

  document
    .querySelectorAll<HTMLElement>(`.${AURORA_VIRTUAL_ROW_CLASS}`)
    .forEach(row => row.remove());

  document.querySelectorAll<HTMLElement>(`.${AURORA_GUTTER_CLASS}`).forEach(gutter => {
    delete gutter.dataset.ghAuroraExpanded;
  });

  document.querySelectorAll<HTMLImageElement>(`img.${AURORA_ICON_CLASS}`).forEach(image => {
    if (image.dataset.ghAuroraInline !== "1") return;

    delete image.dataset.ghAuroraInline;
    delete image.dataset.ghAuroraExpanded;
    refreshImage(image, currentMode());
  });
}