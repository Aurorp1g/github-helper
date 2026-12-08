/**
 * GitHub Helper - 语言栏渐变
 * 作者：Aurorp1g
 *
 * 仓库侧边栏的「Languages」占比条原本由多段纯色拼成。
 * 这里读取每一段的颜色与占比，计算各色在 0~100% 区间上的中点位置，
 * 拼接成 linear-gradient 作为容器背景图覆盖，并隐藏原有分段，让颜色平滑过渡。
 * 兼容新旧两套 DOM：新版为 [data-component="ProgressBar"]，旧版为 span.Progress。
 */
const CONTAINER_SELECTOR = '[data-component="ProgressBar"], span.Progress';
const ITEM_SELECTOR =
  '[data-component="ProgressBar.Item"], [role="progressbar"], .Progress-item';
const MIN_SEGMENTS = 2;

interface Segment {
  percent: number;
  color: string;
}

let enabled = false;
let started = false;
let observer: MutationObserver | null = null;
let frame = 0;

const containerOriginals = new WeakMap<HTMLElement, string>();
const segmentOriginals = new WeakMap<HTMLElement, string>();

export function applyLangGradient(): void {
  if (window.location.hostname !== "github.com") {
    removeLangGradient();
    return;
  }

  enabled = true;

  if (started) {
    schedule();
    return;
  }

  started = true;
  applyAll();
  startObserver();
  document.addEventListener("turbo:render", schedule);
  document.addEventListener("turbo:load", schedule);
  window.addEventListener("popstate", schedule);
}

export function removeLangGradient(): void {
  enabled = false;
  started = false;

  observer?.disconnect();
  observer = null;

  if (frame) {
    window.cancelAnimationFrame(frame);
    frame = 0;
  }

  document.removeEventListener("turbo:render", schedule);
  document.removeEventListener("turbo:load", schedule);
  window.removeEventListener("popstate", schedule);

  restoreAll();
}

function startObserver(): void {
  observer?.disconnect();
  observer = new MutationObserver(records => {
    for (const record of records) {
      for (const node of record.addedNodes) {
        if (node.nodeType !== Node.ELEMENT_NODE) continue;
        const element = node as Element;
        if (
          element.matches(CONTAINER_SELECTOR) ||
          element.matches(ITEM_SELECTOR) ||
          element.querySelector(CONTAINER_SELECTOR)
        ) {
          schedule();
          return;
        }
      }
    }
  });
  observer.observe(document.documentElement, {
    childList: true,
    subtree: true,
  });
}

function schedule(): void {
  if (!enabled || frame) return;
  frame = window.requestAnimationFrame(() => {
    frame = 0;
    applyAll();
  });
}

function applyAll(): void {
  if (!enabled) return;

  const containers = document.querySelectorAll<HTMLElement>(CONTAINER_SELECTOR);
  for (const container of containers) {
    const segments = collectSegments(container);
    if (segments.length < MIN_SEGMENTS) continue;

    const gradient = buildGradient(segments);
    if (!gradient) continue;

    if (!containerOriginals.has(container)) {
      containerOriginals.set(container, container.style.backgroundImage);
    }
    container.style.backgroundImage = gradient;

    for (const child of Array.from(container.children)) {
      const element = child as HTMLElement;
      if (!segmentOriginals.has(element)) {
        segmentOriginals.set(element, element.style.visibility);
      }
      element.style.visibility = "hidden";
    }
  }
}

function collectSegments(container: HTMLElement): Segment[] {
  const segments: Segment[] = [];

  for (const child of Array.from(container.children)) {
    const element = child as HTMLElement;
    const percent = readPercent(element);
    if (percent === null) return [];

    const color = readColor(element);
    if (!color) return [];

    segments.push({ percent, color });
  }

  const total = segments.reduce((sum, segment) => sum + segment.percent, 0);
  if (total <= 0 || total > 105) return [];

  return segments;
}

function readPercent(element: HTMLElement): number | null {
  const label = element.getAttribute("aria-label") ?? "";
  const percentInLabel = label.match(/(\d+(?:\.\d+)?)\s*%/);
  if (percentInLabel) return Number(percentInLabel[1]);

  const trailingNumber = label.match(/(\d+(?:\.\d+)?)\s*$/);
  if (trailingNumber) return Number(trailingNumber[1]);

  const progressWidth = element.style.getPropertyValue("--progress-width");
  const widthMatch = progressWidth.match(/(\d+(?:\.\d+)?)\s*%/);
  if (widthMatch) return Number(widthMatch[1]);

  const styleWidth = element.style.width;
  const styleMatch = styleWidth.match(/(\d+(?:\.\d+)?)\s*%/);
  if (styleMatch) return Number(styleMatch[1]);

  const valueNow = element.getAttribute("aria-valuenow");
  if (valueNow) {
    const parsed = Number(valueNow);
    if (Number.isFinite(parsed)) return parsed;
  }

  return null;
}

function readColor(element: HTMLElement): string {
  const inline = element.style.backgroundColor;
  if (inline) return inline;

  const progressBg = element.style.getPropertyValue("--progress-bg").trim();
  if (progressBg && progressBg !== "initial" && progressBg !== "inherit") {
    return progressBg;
  }

  const computed = getComputedStyle(element).backgroundColor;
  if (computed && computed !== "rgba(0, 0, 0, 0)" && computed !== "transparent") {
    return computed;
  }

  return "";
}

function buildGradient(segments: Segment[]): string {
  const stops: string[] = [];
  let cumulative = 0;

  for (const segment of segments) {
    const midpoint = cumulative + segment.percent / 2;
    stops.push(`${segment.color} ${clampPercent(midpoint)}%`);
    cumulative += segment.percent;
  }

  return `linear-gradient(90deg, ${stops.join(", ")})`;
}

function clampPercent(value: number): number {
  const clamped = Math.min(100, Math.max(0, value));
  return Math.round(clamped * 100) / 100;
}

function restoreAll(): void {
  const containers = document.querySelectorAll<HTMLElement>(CONTAINER_SELECTOR);

  for (const container of containers) {
    const originalBackground = containerOriginals.get(container);
    if (originalBackground !== undefined) {
      container.style.backgroundImage = originalBackground;
    }

    for (const child of Array.from(container.children)) {
      const element = child as HTMLElement;
      const originalVisibility = segmentOriginals.get(element);
      if (originalVisibility !== undefined) {
        element.style.visibility = originalVisibility;
      }
    }
  }
}