/**
 * GitHub Helper - 文件图标
 * 图标资源来自 aurorp1g.aurora-icon-theme（VS Code 图标主题），仅迁移文件与文件夹图标替换能力。
 * 作者：Aurorp1g
 */

export const AURORA_ICON_CLASS = "gh-aurora-icon";
export const AURORA_HIDDEN_ATTR = "data-gh-aurora-hidden";

const AURORA_GUTTER_CLASS = "gh-aurora-gutter";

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

const TREE_SCOPE_SELECTOR = [
  "#repos-file-tree-sidebar",
  '[data-testid="repos-file-tree"]',
  '[class*="react-tree-pane-contents"]',
  '[class*="react-tree-pane-overlay"]',
].join(", ");
const TREE_ROW_SELECTOR =
  'li[class*="PRIVATE_TreeView-item"], li[class*="prc-TreeView-TreeViewItem"]';
const TREE_NAME_SELECTOR =
  '[class*="PRIVATE_TreeView-item-content-text"], [class*="prc-TreeView-TreeViewItemContentText"]';
const TREE_ICON_SELECTOR =
  "svg.octicon-file-directory-open-fill, svg.octicon-file-directory-fill, svg.octicon-file-directory, svg.octicon-file";

const MUTATION_SELECTOR = `${ICON_SELECTOR}, ${TREE_ICON_SELECTOR}, ${TREE_ROW_SELECTOR}, img.${AURORA_ICON_CLASS}`;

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
}

interface AuroraImage extends HTMLImageElement {
  auroraSource?: SVGElement;
  auroraGutter?: HTMLElement;
}

interface AuroraSvg extends SVGElement {
  auroraDisplay?: string;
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
  const response = await fetch(chrome.runtime.getURL(THEME_PATH));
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
  window.addEventListener("turbo:load", scheduleScan);
  window.addEventListener("turbo:render", scheduleScan);
  window.addEventListener("popstate", scheduleScan);
}

function observe(): void {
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

    refreshImage(image, mode);
  });

  document.querySelectorAll<SVGElement>(ICON_SELECTOR).forEach(svg => {
    if (svg.hasAttribute(AURORA_HIDDEN_ATTR)) return;

    const target = readTarget(svg);
    if (target) applyIcon(svg, target, mode, !svg.closest(UP_TREE_SELECTOR));
  });

  scanTree(mode);
}

function scanTree(mode: IconMode): void {
  document.querySelectorAll<HTMLElement>(TREE_ROW_SELECTOR).forEach(row => {
    if (!row.closest(TREE_SCOPE_SELECTOR)) return;

    const svg = row.querySelector<SVGElement>(TREE_ICON_SELECTOR);

    row.querySelectorAll<HTMLImageElement>(`img.${AURORA_ICON_CLASS}`).forEach(image => {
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
    applyIcon(svg, { name, folder, expanded: folder && isTreeExpanded(row, svg) }, mode);
  });
}

function readTreeName(row: HTMLElement): string {
  const text = row.querySelector<HTMLElement>(TREE_NAME_SELECTOR);
  const raw = text?.textContent?.trim();
  if (raw) return raw.replace(/\/+$/, "").split("/").pop() ?? "";

  const anchor = row.querySelector<HTMLAnchorElement>("a[href]");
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

  return { name, folder, expanded };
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
  const url = iconUrlFor(target.name, target.folder, target.expanded, mode);
  if (!url) return;

  const gutter = withGutter ? createGutter(target.folder) : null;

  const image = document.createElement("img");
  image.className = AURORA_ICON_CLASS;
  image.dataset.ghAuroraName = target.name;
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
  const url = iconUrlFor(name, folder, expanded, mode);

  if (url && image.getAttribute("src") !== url) {
    image.setAttribute("src", url);
  }
}

function iconUrlFor(
  name: string,
  folder: boolean,
  expanded: boolean,
  mode: IconMode
): string | null {
  const resolver = mode === "light" ? lightResolver : darkResolver;
  if (!resolver) return null;

  const iconName = folder
    ? resolveFolderIcon(resolver, name, expanded)
    : resolveFileIcon(resolver, name);
  const fallback = folder
    ? expanded
      ? resolver.folderExpandedDefault
      : resolver.folderDefault
    : resolver.fileDefault;
  const fileName = resolver.definitions.get(iconName) ?? resolver.definitions.get(fallback);
  if (!fileName) return null;

  return chrome.runtime.getURL(`${ICON_DIR}/${fileName}`);
}

function resolveFileIcon(resolver: IconResolver, name: string): string {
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

function resolveFolderIcon(resolver: IconResolver, name: string, expanded: boolean): string {
  const map = expanded ? resolver.folderNamesExpanded : resolver.folderNames;
  const hit = map.get(name.toLowerCase());
  if (hit) return hit;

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
    if (!key || key.includes("/")) continue;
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
    true
  );
  const folderNamesExpanded = buildLookup(
    { ...(source.folderNamesExpanded ?? {}), ...(override.folderNamesExpanded ?? {}) },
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

function buildLookup(source: Record<string, string>, lower: boolean): Map<string, string> {
  const map = new Map<string, string>();

  for (const [key, value] of Object.entries(source)) {
    if (!key || key.includes("/")) continue;
    map.set(lower ? key.toLowerCase() : key, value);
  }

  return map;
}