/**
 * GitHub Helper - 时间格式化
 * 作者：Aurorp1g
 *
 * 将页面上的 <relative-time>（“3 天前”之类）直接改写为固定格式的绝对时间，
 * 悬浮显示完整时间，兼容 GitHub 的 Turbo 导航与动态内容。
 */
const SELECTOR = "relative-time";
const DEFAULT_PATTERN = "YY-MM-DD HH:mm";
const FULL_PATTERN = "YYYY-MM-DD HH:mm:ss";
const CACHE_LIMIT = 500;
const LOCKED_FORMAT = "datetime";

interface OriginalState {
  text: string;
  title: string | null;
  format: string | null;
  prefix: string | null;
}

let enabled = false;
let pattern = DEFAULT_PATTERN;
let observer: MutationObserver | null = null;
let frame = 0;
let started = false;
const originals = new WeakMap<Element, OriginalState>();
const formatCache = new Map<string, string>();

export function applyTimeFormat(options: { pattern: string }): void {
  if (window.location.hostname !== "github.com") {
    removeTimeFormat();
    return;
  }

  const nextPattern = options.pattern?.trim() || DEFAULT_PATTERN;
  if (nextPattern !== pattern) formatCache.clear();
  pattern = nextPattern;
  enabled = true;

  if (started) {
    formatAll();
    return;
  }

  started = true;
  formatAll();
  startObserver();
  document.addEventListener("turbo:render", scheduleFormat);
  document.addEventListener("turbo:load", scheduleFormat);
  window.addEventListener("popstate", scheduleFormat);
  document.addEventListener("visibilitychange", onVisibilityChange);
}

export function removeTimeFormat(): void {
  enabled = false;
  started = false;

  observer?.disconnect();
  observer = null;

  if (frame) {
    window.cancelAnimationFrame(frame);
    frame = 0;
  }

  document.removeEventListener("turbo:render", scheduleFormat);
  document.removeEventListener("turbo:load", scheduleFormat);
  window.removeEventListener("popstate", scheduleFormat);
  document.removeEventListener("visibilitychange", onVisibilityChange);

  restoreAll();
}

function onVisibilityChange(): void {
  if (!document.hidden) scheduleFormat();
}

function startObserver(): void {
  observer?.disconnect();
  observer = new MutationObserver((records) => {
    if (!enabled) return;
    for (const record of records) {
      if (record.type !== "childList") continue;
      for (const node of record.addedNodes) {
        if (node.nodeType !== Node.ELEMENT_NODE) continue;
        const element = node as Element;
        if (element.matches(SELECTOR)) formatElement(element as HTMLElement);
        for (const child of element.querySelectorAll<HTMLElement>(SELECTOR)) {
          formatElement(child);
        }
      }
    }
    scheduleFormat();
  });
  observer.observe(document.documentElement, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["datetime", "format"],
  });
}

function scheduleFormat(): void {
  if (!enabled || frame) return;
  frame = window.requestAnimationFrame(() => {
    frame = 0;
    formatAll();
  });
}

function formatAll(): void {
  if (!enabled) return;
  const elements = document.querySelectorAll<HTMLElement>(SELECTOR);
  for (const element of elements) {
    formatElement(element);
  }
}

function formatElement(element: HTMLElement): void {
  const datetime = element.getAttribute("datetime");
  if (!datetime) return;

  const rawFormat = element.getAttribute("format");
  if (rawFormat === "duration" || rawFormat === "elapsed") return;

  if (!originals.has(element)) {
    originals.set(element, {
      text: readText(element),
      title: element.getAttribute("title"),
      format: rawFormat,
      prefix: element.getAttribute("prefix"),
    });
  }

  const tooltip = formatTime(datetime, FULL_PATTERN);
  if (element.getAttribute("title") !== tooltip) {
    element.setAttribute("title", tooltip);
  }

  if (element.hasAttribute("prefix")) element.removeAttribute("prefix");

  const text = formatTime(datetime, pattern);
  const formatChanged = rawFormat !== LOCKED_FORMAT;
  if (formatChanged) element.setAttribute("format", LOCKED_FORMAT);

  writeText(element, text);

  if (formatChanged) {
    queueMicrotask(() => {
      if (enabled) writeText(element, formatTime(datetime, pattern));
    });
  }
}

function restoreAll(): void {
  const elements = document.querySelectorAll<HTMLElement>(SELECTOR);
  for (const element of elements) {
    const original = originals.get(element);
    if (!original) continue;

    if (original.title === null) element.removeAttribute("title");
    else element.setAttribute("title", original.title);

    if (original.format === null) element.removeAttribute("format");
    else element.setAttribute("format", original.format);

    if (original.prefix === null) element.removeAttribute("prefix");
    else element.setAttribute("prefix", original.prefix);

    writeText(element, original.text);
  }
}

function readText(element: HTMLElement): string {
  return (element.shadowRoot ?? element).textContent ?? "";
}

function writeText(element: HTMLElement, value: string): void {
  const target = element.shadowRoot ?? element;
  if (target.textContent !== value) {
    target.textContent = value;
  }
}

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

function formatTime(datetime: string, template: string): string {
  const key = `${template}|${datetime}`;
  const cached = formatCache.get(key);
  if (cached !== undefined) return cached;

  const date = new Date(datetime);
  if (Number.isNaN(date.getTime())) return datetime;

  const map: Record<string, string> = {
    YYYY: String(date.getFullYear()),
    YY: String(date.getFullYear()).slice(-2),
    MM: pad(date.getMonth() + 1),
    DD: pad(date.getDate()),
    HH: pad(date.getHours()),
    mm: pad(date.getMinutes()),
    ss: pad(date.getSeconds()),
  };

  const result = template.replace(/YYYY|YY|MM|DD|HH|mm|ss/g, (token) => map[token]);

  if (formatCache.size >= CACHE_LIMIT) formatCache.clear();
  formatCache.set(key, result);
  return result;
}