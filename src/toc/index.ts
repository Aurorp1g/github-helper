/**
 * GitHub Helper - README 大纲
 * 作者：Aurorp1g
 *
 * 在 README / Markdown 文档页右下角注入一个悬浮目录面板，
 * 自动收集标题生成可点击跳转的大纲，并随页面滚动高亮当前章节。
 */

const HOST_ID = "github-helper-toc";
const HEADING_SELECTOR = "h1, h2, h3, h4, h5, h6";
const SCROLL_OFFSET = 96;
const REFRESH_DEBOUNCE = 150;

interface TocItem {
  text: string;
  level: number;
  element: HTMLElement;
}

const STYLE = `
:host {
  all: initial;
  position: fixed;
  right: 20px;
  bottom: 20px;
  z-index: 2147483000;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Sans SC", Helvetica, Arial, sans-serif;
  font-size: 13px;
  line-height: 1.5;
  color: #ccc;
}

.toc-toggle {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  padding: 0;
  border: 1px solid #343434;
  border-radius: 10px;
  background: rgba(24, 24, 24, 0.92);
  color: #ccc;
  cursor: pointer;
  box-shadow: 0 6px 20px rgba(0, 0, 0, 0.4);
  -webkit-backdrop-filter: blur(8px);
  backdrop-filter: blur(8px);
  transition: border-color 0.15s ease, background-color 0.15s ease, transform 0.15s ease;
}

.toc-toggle:hover {
  border-color: #4f8cc9;
  transform: translateY(-1px);
}

.toc-toggle:focus-visible {
  outline: 2px solid #4f8cc9;
  outline-offset: 2px;
}

.toc-toggle[aria-expanded="true"] {
  background: #4f8cc9;
  border-color: #4f8cc9;
  color: #181818;
}

.toc-toggle svg {
  width: 18px;
  height: 18px;
  fill: currentColor;
}

.toc-panel {
  position: absolute;
  right: 0;
  bottom: 52px;
  display: flex;
  flex-direction: column;
  width: 240px;
  max-height: min(70vh, 520px);
  border: 1px solid #343434;
  border-radius: 10px;
  background: rgba(24, 24, 24, 0.96);
  -webkit-backdrop-filter: blur(10px);
  backdrop-filter: blur(10px);
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.5);
  overflow: hidden;
  opacity: 0;
  transform: translateY(8px);
  pointer-events: none;
  transition: opacity 0.15s ease, transform 0.15s ease;
}

.toc-panel.open {
  opacity: 1;
  transform: translateY(0);
  pointer-events: auto;
}

.toc-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex: 0 0 auto;
  padding: 10px 12px;
  border-bottom: 1px solid #343434;
}

.toc-title {
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.02em;
  color: #ccc;
}

.toc-close {
  padding: 2px 6px;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: #afafaf;
  font-family: inherit;
  font-size: 14px;
  line-height: 1;
  cursor: pointer;
  transition: color 0.15s ease, background-color 0.15s ease;
}

.toc-close:hover {
  color: #ccc;
  background: #343434;
}

.toc-close:focus-visible {
  outline: 2px solid #4f8cc9;
  outline-offset: 1px;
}

.toc-list {
  flex: 1 1 auto;
  margin: 0;
  padding: 6px 0;
  list-style: none;
  overflow-y: auto;
  overscroll-behavior: contain;
}

.toc-list::-webkit-scrollbar {
  width: 8px;
}

.toc-list::-webkit-scrollbar-thumb {
  border-radius: 8px;
  background: #343434;
}

.toc-item {
  display: block;
  padding: 5px 12px;
  border-left: 2px solid transparent;
  color: #ccc;
  font-size: 12px;
  text-decoration: none;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  cursor: pointer;
  transition: background-color 0.12s ease, color 0.12s ease, border-color 0.12s ease;
}

.toc-item:hover {
  background: #222;
  color: #ccc;
}

.toc-item:focus-visible {
  outline: 2px solid #4f8cc9;
  outline-offset: -2px;
}

.toc-item.active {
  color: #4f8cc9;
  border-left-color: #4f8cc9;
  background: rgba(79, 140, 201, 0.1);
}

.toc-item.level-1 { font-weight: 600; }
.toc-item.level-2 { font-weight: 600; }
.toc-item.level-3 { padding-left: 24px; }
.toc-item.level-4 { padding-left: 36px; }
.toc-item.level-5 { padding-left: 48px; }
.toc-item.level-6 { padding-left: 60px; }

@media (max-width: 900px) {
  .toc-panel { width: 200px; }
}

@media (prefers-reduced-motion: reduce) {
  .toc-toggle,
  .toc-panel,
  .toc-close,
  .toc-item { transition: none; }
}
`;

let enabled = false;
let started = false;
let host: HTMLElement | null = null;
let shadow: ShadowRoot | null = null;
let panel: HTMLElement | null = null;
let list: HTMLElement | null = null;
let toggle: HTMLButtonElement | null = null;

let article: HTMLElement | null = null;
let items: TocItem[] = [];
let panelOpen = false;

let refreshTimer = 0;
let activeFrame = 0;
let articleObserver: MutationObserver | null = null;
let bodyObserver: MutationObserver | null = null;

function findArticle(): HTMLElement | null {
  const scoped = document.querySelector<HTMLElement>(
    "#readme article.markdown-body"
  );
  if (scoped) return scoped;

  return document.querySelector<HTMLElement>(
    "article.markdown-body.entry-content"
  );
}

function collectHeadings(root: HTMLElement): TocItem[] {
  return Array.from(root.querySelectorAll<HTMLElement>(HEADING_SELECTOR))
    .map((element) => ({
      element,
      level: Number(element.tagName.slice(1)),
      text: (element.textContent || "").replace(/\s+/g, " ").trim(),
    }))
    .filter((item) => item.text.length > 0);
}

function setPanelOpen(open: boolean): void {
  panelOpen = open;
  panel?.classList.toggle("open", open);
  toggle?.setAttribute("aria-expanded", String(open));
}

function scrollToItem(item: TocItem): void {
  const top =
    item.element.getBoundingClientRect().top + window.scrollY - SCROLL_OFFSET;
  window.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
}

function renderList(): void {
  if (!list) return;

  const fragment = document.createDocumentFragment();

  items.forEach((item, index) => {
    const li = document.createElement("li");
    const link = document.createElement("a");

    link.className = `toc-item level-${item.level}`;
    link.textContent = item.text;
    link.href = "#";
    link.dataset.index = String(index);
    link.addEventListener("click", (event) => {
      event.preventDefault();
      scrollToItem(item);
    });

    li.appendChild(link);
    fragment.appendChild(li);
  });

  list.replaceChildren(fragment);
}

function updateActive(): void {
  if (!list) return;

  const links = list.querySelectorAll<HTMLElement>(".toc-item");
  if (!links.length) return;

  let activeIndex = 0;
  items.forEach((item, index) => {
    if (item.element.getBoundingClientRect().top <= SCROLL_OFFSET) {
      activeIndex = index;
    }
  });

  links.forEach((link, index) => {
    link.classList.toggle("active", index === activeIndex);
  });

  const active = links[activeIndex];
  if (active && panelOpen) {
    const listRect = list.getBoundingClientRect();
    const activeRect = active.getBoundingClientRect();
    if (activeRect.top < listRect.top) {
      list.scrollTop -= listRect.top - activeRect.top;
    } else if (activeRect.bottom > listRect.bottom) {
      list.scrollTop += activeRect.bottom - listRect.bottom;
    }
  }
}

function onScroll(): void {
  if (activeFrame) return;
  activeFrame = window.requestAnimationFrame(() => {
    activeFrame = 0;
    updateActive();
  });
}

function onKeydown(event: KeyboardEvent): void {
  if (event.key === "Escape" && panelOpen) {
    setPanelOpen(false);
  }
}

function mount(): void {
  if (host) return;

  host = document.createElement("div");
  host.id = HOST_ID;
  shadow = host.attachShadow({ mode: "open" });

  const style = document.createElement("style");
  style.textContent = STYLE;
  shadow.appendChild(style);

  toggle = document.createElement("button");
  toggle.type = "button";
  toggle.className = "toc-toggle";
  toggle.setAttribute("aria-expanded", String(panelOpen));
  toggle.setAttribute("aria-label", "README 大纲");
  toggle.title = "README 大纲";
  toggle.innerHTML =
    '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 3.75A.75.75 0 0 1 2.75 3h10.5a.75.75 0 0 1 0 1.5H2.75A.75.75 0 0 1 2 3.75Zm0 4.25a.75.75 0 0 1 .75-.75h10.5a.75.75 0 0 1 0 1.5H2.75A.75.75 0 0 1 2 8Zm.75 3.5a.75.75 0 0 0 0 1.5h10.5a.75.75 0 0 0 0-1.5H2.75Z"/></svg>';
  toggle.addEventListener("click", () => setPanelOpen(!panelOpen));

  panel = document.createElement("div");
  panel.className = "toc-panel";
  panel.classList.toggle("open", panelOpen);

  const header = document.createElement("div");
  header.className = "toc-header";

  const title = document.createElement("span");
  title.className = "toc-title";
  title.textContent = "目录";

  const close = document.createElement("button");
  close.type = "button";
  close.className = "toc-close";
  close.textContent = "×";
  close.setAttribute("aria-label", "收起目录");
  close.addEventListener("click", () => setPanelOpen(false));

  header.append(title, close);

  list = document.createElement("ul");
  list.className = "toc-list";

  panel.append(header, list);
  shadow.append(panel, toggle);

  (document.body ?? document.documentElement).appendChild(host);
}

function unmount(): void {
  articleObserver?.disconnect();
  articleObserver = null;
  article = null;
  items = [];

  host?.remove();
  host = null;
  shadow = null;
  panel = null;
  list = null;
  toggle = null;
}

function observeArticle(): void {
  articleObserver?.disconnect();
  if (!article) return;

  articleObserver = new MutationObserver(() => scheduleRefresh());
  articleObserver.observe(article, { childList: true, subtree: true });
}

function sameItems(a: TocItem[], b: TocItem[]): boolean {
  if (a.length !== b.length) return false;
  return a.every((item, index) => {
    const next = b[index];
    return (
      item.element === next.element &&
      item.level === next.level &&
      item.text === next.text
    );
  });
}

function refresh(): void {
  if (!enabled) return;

  const found = findArticle();
  if (!found) {
    unmount();
    return;
  }

  const collected = collectHeadings(found);
  if (collected.length < 2) {
    unmount();
    return;
  }

  if (!host) mount();

  if (found !== article) {
    article = found;
    observeArticle();
  }

  if (!sameItems(items, collected)) {
    items = collected;
    renderList();
  }

  updateActive();
}

function scheduleRefresh(): void {
  window.clearTimeout(refreshTimer);
  refreshTimer = window.setTimeout(refresh, REFRESH_DEBOUNCE);
}

function isOwnNode(node: Node): boolean {
  return node === host;
}

function startBodyObserver(): void {
  if (!document.body) return;

  bodyObserver = new MutationObserver((mutations) => {
    const relevant = mutations.some((mutation) => {
      const nodes = [...Array.from(mutation.addedNodes), ...Array.from(mutation.removedNodes)];
      return nodes.some((node) => !isOwnNode(node));
    });
    if (relevant) scheduleRefresh();
  });

  bodyObserver.observe(document.body, { childList: true, subtree: false });
}

function registerGlobalListeners(): void {
  window.addEventListener("turbo:load", scheduleRefresh);
  window.addEventListener("turbo:render", scheduleRefresh);
  window.addEventListener("scroll", onScroll, { passive: true });
  document.addEventListener("keydown", onKeydown);

  if (document.body) {
    startBodyObserver();
    refresh();
  } else {
    document.addEventListener(
      "DOMContentLoaded",
      () => {
        startBodyObserver();
        refresh();
      },
      { once: true }
    );
  }
}

function unregisterGlobalListeners(): void {
  window.removeEventListener("turbo:load", scheduleRefresh);
  window.removeEventListener("turbo:render", scheduleRefresh);
  window.removeEventListener("scroll", onScroll);
  document.removeEventListener("keydown", onKeydown);

  bodyObserver?.disconnect();
  bodyObserver = null;

  window.clearTimeout(refreshTimer);
  refreshTimer = 0;

  if (activeFrame) {
    window.cancelAnimationFrame(activeFrame);
    activeFrame = 0;
  }
}

export function applyReadmeToc(): void {
  if (started) return;
  started = true;
  enabled = true;
  registerGlobalListeners();
}

export function removeReadmeToc(): void {
  if (!started) return;
  started = false;
  enabled = false;
  unregisterGlobalListeners();
  unmount();
}