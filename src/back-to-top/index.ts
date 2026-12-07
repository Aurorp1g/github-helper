/**
 * GitHub Helper - 返回顶部
 * 作者：Aurorp1g
 *
 * 页面滚动超过阈值后，在视口角落显示一个悬浮按钮，点击平滑回到顶部。
 * 按钮会自动避让右下角已有的悬浮元素（README 大纲、GitZip 下载按钮），
 * 避免与本扩展的其他功能相互遮挡。
 */
import style from "./style.css?raw";

const BUTTON_ID = "github-helper-back-to-top";
const STYLE_ID = "github-helper-back-to-top-style";
const TOC_HOST_ID = "github-helper-toc";
const GITZIP_CONTROL_ID = "gzp-download-control";
const GITZIP_PANEL_ID = "gzp-download-panel";
const EDGE = 20;
const GAP = 12;

export interface BackToTopOptions {
  position: string;
  threshold: number;
}

let enabled = false;
let button: HTMLButtonElement | null = null;
let position: "right" | "left" = "right";
let threshold = 300;
let frame = 0;
let dockObserver: ResizeObserver | null = null;
let listenersRegistered = false;

export function applyBackToTop(options: BackToTopOptions): void {
  if (window.location.hostname !== "github.com") {
    removeBackToTop();
    return;
  }

  enabled = true;
  position = options.position === "left" ? "left" : "right";
  threshold = Number.isFinite(options.threshold) ? options.threshold : 300;

  mount();
  startDockObserver();
  registerListeners();
  scheduleUpdate();
}

export function removeBackToTop(): void {
  enabled = false;

  if (frame) {
    window.cancelAnimationFrame(frame);
    frame = 0;
  }

  stopDockObserver();

  if (button) {
    button.remove();
    button = null;
  }

  document.getElementById(STYLE_ID)?.remove();
}

function injectStyle(): void {
  if (document.getElementById(STYLE_ID)) return;
  const styleElement = document.createElement("style");
  styleElement.id = STYLE_ID;
  styleElement.textContent = style;
  (document.head ?? document.documentElement).appendChild(styleElement);
}

function mount(): void {
  if (button) return;

  if (!document.body) {
    document.addEventListener("DOMContentLoaded", mount, { once: true });
    return;
  }

  injectStyle();

  const element = document.createElement("button");
  element.type = "button";
  element.id = BUTTON_ID;
  element.title = "返回顶部";
  element.setAttribute("aria-label", "返回顶部");
  element.innerHTML =
    '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 13V3.5"/><path d="M3.5 8 8 3.5 12.5 8"/></svg>';
  element.addEventListener("click", () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  });

  document.body.appendChild(element);
  button = element;
}

function registerListeners(): void {
  if (listenersRegistered) return;
  listenersRegistered = true;

  window.addEventListener("scroll", scheduleUpdate, { passive: true });
  window.addEventListener("resize", scheduleUpdate);
  window.addEventListener("turbo:load", scheduleUpdate);
  window.addEventListener("turbo:render", scheduleUpdate);
}

function scheduleUpdate(): void {
  if (frame) return;
  frame = window.requestAnimationFrame(() => {
    frame = 0;
    update();
  });
}

function update(): void {
  if (!enabled || !button) return;

  button.classList.toggle("visible", window.scrollY > threshold);
  updateDock();
}

function updateDock(): void {
  if (!button) return;

  const panelOpen = isPanelOpen();
  button.classList.toggle("is-suppressed", panelOpen);

  if (position === "left") {
    button.style.left = `${EDGE}px`;
    button.style.right = "auto";
    button.style.bottom = `${EDGE}px`;
    return;
  }

  button.style.left = "auto";
  button.style.right = `${EDGE}px`;
  button.style.bottom = `${computeRightBottom()}px`;
}

function computeRightBottom(): number {
  let bottom = EDGE;

  const toc = document.getElementById(TOC_HOST_ID);
  if (toc) {
    observeDockTarget(toc);
    const rect = toc.getBoundingClientRect();
    if (rect.height > 0) {
      bottom = Math.max(bottom, window.innerHeight - rect.top + GAP);
    }
  }

  const control = document.getElementById(GITZIP_CONTROL_ID);
  if (control && isControlVisible(control)) {
    observeDockTarget(control);
    const rect = control.getBoundingClientRect();
    bottom = Math.max(bottom, window.innerHeight - rect.top + GAP);
  }

  return bottom;
}

function isControlVisible(element: HTMLElement): boolean {
  if (element.classList.contains("gzp-download-control--hidden")) return false;
  const rect = element.getBoundingClientRect();
  return rect.height > 0 && rect.width > 0;
}

function isPanelOpen(): boolean {
  const panel = document.getElementById(GITZIP_PANEL_ID);
  if (!panel) return false;
  if (panel.classList.contains("gzp-download-panel--hidden")) return false;
  const rect = panel.getBoundingClientRect();
  return rect.height > 0 && rect.width > 0;
}

const observedTargets = new Set<Element>();

function observeDockTarget(element: Element): void {
  if (observedTargets.has(element)) return;
  observedTargets.add(element);
  dockObserver?.observe(element);
}

function startDockObserver(): void {
  if (dockObserver) return;
  dockObserver = new ResizeObserver(() => updateDock());
}

function stopDockObserver(): void {
  dockObserver?.disconnect();
  dockObserver = null;
  observedTargets.clear();
}