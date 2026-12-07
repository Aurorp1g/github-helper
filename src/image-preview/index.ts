/**
 * GitHub Helper - 图片预览
 * 作者：Aurorp1g
 *
 * 单击 README / Issue / PR 中的图片打开全屏预览，支持滚轮缩放、
 * 拖拽平移、左右方向键切换、Esc 关闭与下载。双击图片仍按原有链接跳转。
 */
import style from "./style.css?raw";

const STYLE_ID = "github-helper-image-preview-style";
const MASK_ID = "github-helper-image-preview";
const STAGE_ID = "github-helper-image-preview-stage";
const IMAGE_ID = "github-helper-image-preview-image";
const TOOLBAR_ID = "github-helper-image-preview-toolbar";
const PREV_ID = "github-helper-image-preview-prev";
const NEXT_ID = "github-helper-image-preview-next";
const CLOSE_ID = "github-helper-image-preview-close";
const DOWNLOAD_ID = "github-helper-image-preview-download";
const BOUND_ATTR = "data-gh-preview-bound";
const IMAGE_SELECTOR =
  ".markdown-body img, .comment-body img, .blob-wrapper img, .readme img";
const MIN_SCALE = 0.3;
const MAX_SCALE = 8;

let enabled = false;
let mask: HTMLElement | null = null;
let stage: HTMLElement | null = null;
let image: HTMLImageElement | null = null;
let prevButton: HTMLButtonElement | null = null;
let nextButton: HTMLButtonElement | null = null;
let observer: MutationObserver | null = null;
let open = false;
let scale = 1;
let translateX = 0;
let translateY = 0;
let dragFrame = 0;
let bindFrame = 0;
let clickTimer = 0;
let currentIndex = 0;
let images: HTMLImageElement[] = [];
let previousOverflow = "";
let eventsBound = false;

export function applyImagePreview(): void {
  if (window.location.hostname !== "github.com") {
    removeImagePreview();
    return;
  }

  enabled = true;
  registerListeners();
  startObserver();
  bindImages();
}

export function removeImagePreview(): void {
  enabled = false;
  closePreview();
  unbindImages();
  observer?.disconnect();
  observer = null;

  if (bindFrame) {
    window.cancelAnimationFrame(bindFrame);
    bindFrame = 0;
  }

  document.getElementById(MASK_ID)?.remove();
  document.getElementById(STYLE_ID)?.remove();
  mask = null;
  stage = null;
  image = null;
}

function registerListeners(): void {
  if (eventsBound) return;
  eventsBound = true;

  document.addEventListener("DOMContentLoaded", bindImages, { once: true });
  window.addEventListener("turbo:load", handlePageChange);
  window.addEventListener("turbo:render", handlePageChange);
  window.addEventListener("popstate", handlePageChange);
  document.addEventListener("keydown", handleKeyDown);
}

function handlePageChange(): void {
  scheduleBind();
}

function scheduleBind(): void {
  if (bindFrame) return;
  bindFrame = window.requestAnimationFrame(() => {
    bindFrame = 0;
    bindImages();
  });
}

function startObserver(): void {
  if (observer || !document.body) return;
  observer = new MutationObserver(() => scheduleBind());
  observer.observe(document.body, { childList: true, subtree: true });
}

function bindImages(): void {
  if (!enabled) return;

  const nodes = document.querySelectorAll<HTMLImageElement>(IMAGE_SELECTOR);
  for (const element of nodes) {
    if (element.getAttribute(BOUND_ATTR) === "1") continue;
    if (!element.src || element.src.toLowerCase().endsWith(".svg")) continue;
    if (element.closest(`#${MASK_ID}`)) continue;

    element.setAttribute(BOUND_ATTR, "1");
    element.addEventListener("click", handleImageClick);
  }
}

function unbindImages(): void {
  const nodes = document.querySelectorAll<HTMLImageElement>(`img[${BOUND_ATTR}]`);
  for (const element of nodes) {
    element.removeEventListener("click", handleImageClick);
    element.removeAttribute(BOUND_ATTR);
  }
}

function handleImageClick(event: MouseEvent): void {
  const target = event.currentTarget as HTMLImageElement;

  if (clickTimer) {
    window.clearTimeout(clickTimer);
    clickTimer = 0;
    const link = target.closest<HTMLAnchorElement>("a");
    if (link) window.location.href = link.href;
    else window.open(target.src, "_blank", "noopener,noreferrer");
    return;
  }

  event.preventDefault();
  event.stopPropagation();

  clickTimer = window.setTimeout(() => {
    clickTimer = 0;
    openPreview(target);
  }, 260);
}

function ensureDOM(): void {
  if (mask) return;

  const styleElement = document.createElement("style");
  styleElement.id = STYLE_ID;
  styleElement.textContent = style;
  (document.head ?? document.documentElement).appendChild(styleElement);

  mask = document.createElement("div");
  mask.id = MASK_ID;
  mask.innerHTML =
    `<div id="${STAGE_ID}"><img id="${IMAGE_ID}" alt="预览图片"></div>` +
    `<div id="${TOOLBAR_ID}">` +
    `<button type="button" id="${DOWNLOAD_ID}" title="下载图片" aria-label="下载图片"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v11"/><path d="M7.5 10.5 12 15l4.5-4.5"/><path d="M5 19h14"/></svg></button>` +
    `<button type="button" id="${CLOSE_ID}" title="关闭 (Esc)" aria-label="关闭"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12"/><path d="M18 6 6 18"/></svg></button>` +
    `</div>` +
    `<button type="button" id="${PREV_ID}" title="上一张 (←)" aria-label="上一张"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button>` +
    `<button type="button" id="${NEXT_ID}" title="下一张 (→)" aria-label="下一张"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></button>`;

  document.body.appendChild(mask);

  stage = document.getElementById(STAGE_ID);
  image = document.getElementById(IMAGE_ID) as HTMLImageElement | null;
  prevButton = document.getElementById(PREV_ID) as HTMLButtonElement | null;
  nextButton = document.getElementById(NEXT_ID) as HTMLButtonElement | null;

  mask.addEventListener("click", (event) => {
    if (event.target === mask) closePreview();
  });
  document.getElementById(CLOSE_ID)?.addEventListener("click", closePreview);
  document.getElementById(DOWNLOAD_ID)?.addEventListener("click", downloadImage);
  prevButton?.addEventListener("click", () => showImage(currentIndex - 1));
  nextButton?.addEventListener("click", () => showImage(currentIndex + 1));

  stage?.addEventListener("wheel", handleWheel, { passive: false });
  stage?.addEventListener("mousedown", handleDragStart);
  stage?.addEventListener("dblclick", resetTransform);
}

function collectImages(): HTMLImageElement[] {
  return Array.from(document.querySelectorAll<HTMLImageElement>(IMAGE_SELECTOR)).filter(
    (element) =>
      Boolean(element.src) &&
      !element.src.toLowerCase().endsWith(".svg") &&
      !element.closest(`#${MASK_ID}`)
  );
}

function openPreview(clicked: HTMLImageElement): void {
  if (!enabled) return;

  ensureDOM();
  if (!mask || !image) return;

  images = collectImages();
  const index = images.indexOf(clicked);
  currentIndex = index === -1 ? 0 : index;

  if (images.length === 0) {
    images = [clicked];
    currentIndex = 0;
  }

  showImage(currentIndex);
  open = true;
  mask.classList.add("is-open");

  previousOverflow = document.body.style.overflow;
  document.body.style.overflow = "hidden";
}

function closePreview(): void {
  if (!mask) return;

  open = false;
  mask.classList.remove("is-open");

  if (clickTimer) {
    window.clearTimeout(clickTimer);
    clickTimer = 0;
  }

  document.body.style.overflow = previousOverflow;
  previousOverflow = "";

  window.setTimeout(() => {
    if (!open) resetTransform();
  }, 200);
}

function showImage(index: number): void {
  if (!image || index < 0 || index >= images.length) return;

  currentIndex = index;
  image.src = images[index].src;
  image.classList.remove("is-loaded");
  resetTransform();

  image.onload = () => image?.classList.add("is-loaded");
  if (image.complete && image.naturalWidth > 0) {
    image.classList.add("is-loaded");
  }

  prevButton?.classList.toggle("is-disabled", currentIndex === 0);
  nextButton?.classList.toggle("is-disabled", currentIndex === images.length - 1);
}

function applyTransform(): void {
  if (!stage) return;
  stage.style.transform = `translate(${translateX}px, ${translateY}px) scale(${scale})`;
}

function resetTransform(): void {
  scale = 1;
  translateX = 0;
  translateY = 0;
  applyTransform();
}

function handleWheel(event: WheelEvent): void {
  if (!open || !stage) return;
  event.preventDefault();

  const rect = stage.getBoundingClientRect();
  const offsetX = event.clientX - rect.left - rect.width / 2;
  const offsetY = event.clientY - rect.top - rect.height / 2;
  const factor = event.deltaY < 0 ? 1.15 : 0.85;
  const nextScale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, scale * factor));

  translateX = event.clientX - rect.left - rect.width / 2 - (offsetX / scale) * nextScale;
  translateY = event.clientY - rect.top - rect.height / 2 - (offsetY / scale) * nextScale;
  scale = nextScale;
  applyTransform();
}

function handleDragStart(event: MouseEvent): void {
  if (!open || !stage || event.button !== 0) return;
  if (event.target === prevButton || event.target === nextButton) return;

  event.preventDefault();

  const startX = event.clientX - translateX;
  const startY = event.clientY - translateY;
  stage.style.cursor = "grabbing";

  const onMove = (moveEvent: MouseEvent): void => {
    translateX = moveEvent.clientX - startX;
    translateY = moveEvent.clientY - startY;

    if (dragFrame) return;
    dragFrame = window.requestAnimationFrame(() => {
      dragFrame = 0;
      applyTransform();
    });
  };

  const onUp = (): void => {
    if (stage) stage.style.cursor = "move";
    document.removeEventListener("mousemove", onMove);
    document.removeEventListener("mouseup", onUp);
  };

  document.addEventListener("mousemove", onMove);
  document.addEventListener("mouseup", onUp);
}

function handleKeyDown(event: KeyboardEvent): void {
  if (!open) return;

  if (event.key === "Escape") {
    event.preventDefault();
    closePreview();
    return;
  }

  if (event.key === "ArrowLeft") {
    event.preventDefault();
    showImage(currentIndex - 1);
    return;
  }

  if (event.key === "ArrowRight") {
    event.preventDefault();
    showImage(currentIndex + 1);
  }
}

function downloadImage(): void {
  if (!image) return;

  const url = image.src;
  const name = url.split("/").pop()?.split("?")[0] || "github-image.png";

  fetch(url)
    .then((response) => response.blob())
    .then((blob) => {
      const anchor = document.createElement("a");
      anchor.href = URL.createObjectURL(blob);
      anchor.download = name;
      anchor.click();
      URL.revokeObjectURL(anchor.href);
    })
    .catch(() => {
      window.open(url, "_blank", "noopener,noreferrer");
    });
}