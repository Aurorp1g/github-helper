/**
 * GitHub Helper - 高速下载
 * 功能移植自 XIU2/UserScript 的 GithubEnhanced-High-Speed-Download（GPL-3.0）
 * 将 Tampermonkey 的菜单命令与 GM_* 存储替换为扩展设置与弹窗开关。
 */
import { AURORA_HIDDEN_ATTR, AURORA_ICON_CLASS } from "../file-icons";
import { safeSendMessage } from "../lib/messaging";
import type { Settings } from "../lib/settings";
import {
  buildCloneSources,
  buildDownloadSources,
  buildRawSources,
  CLONE_SSH_SOURCES,
  type AcceleratorSource,
} from "./sources";

const RAW_ACCEL_CLASS = "XIU2-RF";
const QUICK_LINK_CLASS = "fileDownLink";
const CARD_LINK_CLASS = "gh-image-layout-card-download";
const CARD_STYLE_ID = "XIU2-card-download-style";
const GIT_CLONE_CLASS = "XIU2-GC";
const GIT_SSH_CLASS = "XIU2-GCS";
const GIT_GROUP_CLASS = "XIU2-GCP";
const RELEASE_CLASS = "XIU2-RS";
const RELEASE_STYLE_CLASS = "XIU2-RS-style";
const ZIP_CLASS = "XIU2-ZIP";
const COLOR_STYLE_ID = "XIU2-Github";
const DOWNLOAD_MESSAGE_TYPE = "github-helper:download";

const QUICK_ICON_SELECTOR = `div.Box-row svg.octicon.octicon-file, .react-directory-filename-column>svg.color-fg-muted, div.Box-row img.${AURORA_ICON_CLASS}:not([data-gh-aurora-folder]), .react-directory-filename-column>img.${AURORA_ICON_CLASS}:not([data-gh-aurora-folder])`;
const ROW_ICON_SELECTOR = `svg.octicon.octicon-file, svg.color-fg-muted, img.${AURORA_ICON_CLASS}`;

const SVG_CLOUD =
  '<svg class="octicon octicon-cloud-download" aria-hidden="true" height="16" version="1.1" viewBox="0 0 16 16" width="16"><path d="M9 12h2l-3 3-3-3h2V7h2v5zm3-8c0-.44-.91-3-4.5-3C5.08 1 3 2.92 3 5 1.02 5 0 6.52 0 8c0 1.53 1 3 3 3h3V9.7H3C1.38 9.7 1.3 8.28 1.3 8c0-.17.05-1.7 1.7-1.7h1.3V5c0-1.39 1.56-2.7 3.2-2.7 2.55 0 3.13 1.55 3.2 1.8v1.2H12c.81 0 2.7.22 2.7 2.2 0 2.09-2.25 2.2-2.7 2.2h-2V11h2c2.08 0 4-1.16 4-3.5C16 5.06 14.08 4 12 4z"></path></svg>';

const BUTTON_STYLE =
  "padding:0 6px; margin-right: -1px; border-radius: 2px; background-color: var(--XIU2-background-color); border-color: var(--borderColor-default); font-size: 11px; color: var(--XIU2-font-color);";

const BUTTON_TIP =
  "提示：如果不想要点击链接在前台打开空白新标签页（一闪而过影响体验），\n可以 [鼠标中键] 或 [Ctrl+鼠标左键] 点击加速链接即可在后台打开新标签页！";

const QUICK_DOWNLOAD_TIP =
  "提示：可在 GitHub Helper 弹窗中切换加速源或关闭该功能。";

interface ModifiedInput {
  input: HTMLInputElement;
  value: string;
  sibling: HTMLElement | null;
  siblingHidden: boolean;
  note: HTMLElement | null;
  noteText: string;
}

interface CopyBinding {
  element: HTMLElement;
  handler: (event: Event) => void;
}

interface QuickBinding {
  row: HTMLElement;
  over: (event: Event) => void;
  out: (event: Event) => void;
}

interface QuickLinkBinding {
  link: HTMLAnchorElement;
  handler: (event: MouseEvent) => void;
}

let activeSettings: Settings | null = null;
let enabled = false;
let observer: MutationObserver | null = null;
let lastURL = "";
let listenersRegistered = false;
let cardQuickDownloadTimer = 0;

const modifiedInputs: ModifiedInput[] = [];
const copyBindings: CopyBinding[] = [];
const quickBindings: QuickBinding[] = [];
const quickLinkBindings: QuickLinkBinding[] = [];

export function isDownloadAccelerationEnabled(settings: Settings): boolean {
  return (
    settings.enable_raw_accel ||
    settings.enable_quick_download ||
    settings.enable_git_clone ||
    settings.enable_download_accel
  );
}

function isSupportedHost(): boolean {
  return window.location.hostname === "github.com";
}

export function applyDownloadAcceleration(settings: Settings): void {
  activeSettings = settings;

  if (!isSupportedHost()) {
    enabled = false;
    cleanup();
    unregisterListeners();
    return;
  }

  enabled = true;
  cleanup();
  registerListeners();
  lastURL = window.location.href;
  colorMode();

  if (!observer) {
    observer = new MutationObserver(handleMutations);
    observer.observe(document, { childList: true, subtree: true });
  }

  window.setTimeout(addRawFile, 1000);
  window.setTimeout(addRelease, 1000);
  window.setTimeout(addRawDownLink, 2000);
  window.setTimeout(addCardQuickDownload, 2000);
}

export function removeDownloadAcceleration(): void {
  enabled = false;
  activeSettings = null;
  cleanup();
  unregisterListeners();
}

function handleMutations(mutations: MutationRecord[]): void {
  if (!enabled || !activeSettings) return;

  if (window.location.href !== lastURL) {
    lastURL = window.location.href;
    handlePageChange();
  }

  if (hasAddedCards(mutations)) scheduleCardQuickDownload();

  if (window.location.pathname.includes("/releases")) {
    for (const mutation of mutations) {
      for (const node of Array.from(mutation.addedNodes)) {
        if (node.nodeType !== Node.ELEMENT_NODE) continue;
        const element = node as HTMLElement;
        if (
          element.tagName === "DIV" &&
          element.dataset.viewComponent === "true" &&
          element.classList[0] === "Box"
        ) {
          addRelease();
        }
      }
    }
    return;
  }

  if (!document.querySelector("#repo-title-component")) return;

  for (const mutation of mutations) {
    for (const node of Array.from(mutation.addedNodes)) {
      if (node.nodeType !== Node.ELEMENT_NODE) continue;
      const element = node as HTMLElement;

      if (element.tagName === "DIV" && element.parentElement?.id === "__primerPortalRoot__") {
        addGitClone(element);
        addGitCloneSSH(element);
        addDownloadZIP(element);
      } else if (element.tagName === "DIV" && element.className.includes("LocalTab-module__")) {
        if (element.querySelector('input[value^="https:"]')) {
          addGitCloneClear(`.${GIT_SSH_CLASS}`);
          addGitClone(element);
        } else if (element.querySelector('input[value^="git@"]')) {
          addGitCloneClear(`.${GIT_CLONE_CLASS}`);
          addGitCloneSSH(element);
        } else if (element.querySelector('input[value^="gh "]')) {
          addGitCloneClear(`.${GIT_CLONE_CLASS}, .${GIT_SSH_CLASS}`);
        }
      }
    }
  }
}

const pageChangeHandler = (): void => {
  if (enabled) handlePageChange();
};

function handlePageChange(): void {
  colorMode();
  if (window.location.pathname.includes("/releases")) {
    window.setTimeout(addRelease, 1000);
  }
  window.setTimeout(addRawFile, 1000);
  window.setTimeout(addRawDownLink, 2000);
  window.setTimeout(rebindQuickDownload, 1000);
  window.setTimeout(addCardQuickDownload, 2000);
}

function registerListeners(): void {
  if (listenersRegistered) return;
  listenersRegistered = true;
  window.addEventListener("turbo:load", pageChangeHandler);
  window.addEventListener("turbo:render", pageChangeHandler);
  window.addEventListener("popstate", pageChangeHandler);
  document.addEventListener("DOMContentLoaded", pageChangeHandler, { once: true });
}

function unregisterListeners(): void {
  if (!listenersRegistered) return;
  listenersRegistered = false;
  window.removeEventListener("turbo:load", pageChangeHandler);
  window.removeEventListener("turbo:render", pageChangeHandler);
  window.removeEventListener("popstate", pageChangeHandler);
}

function addRawFile(): void {
  if (!activeSettings?.enable_raw_accel) return;

  const rawButton = document.querySelector<HTMLAnchorElement>('a[data-testid="raw-button"]');
  if (!rawButton) return;

  const href = window.location.href.replace(`https://${window.location.host}`, "");
  const sources = buildRawSources(activeSettings.custom_raw_url);
  let html = "";

  for (let i = 1; i < sources.length; i += 1) {
    const url = buildRawUrl(sources[i], href);
    html += `<a href="${attr(url)}" title="${attr(
      `${sources[i][2]}\n\n提示：如果想要直接下载，可使用 [Alt + 左键] 点击加速按钮或 [右键 - 另存为...]`
    )}" target="_blank" role="button" rel="noreferrer noopener nofollow" data-size="small" data-variant="default" class="${attr(
      `${rawButton.className} ${RAW_ACCEL_CLASS}`
    )}" style="border-radius: 0;margin-left: -1px;">${sources[i][1].replace(/ \d/, "")}</a>`;
  }

  document.querySelectorAll(`.${RAW_ACCEL_CLASS}`).forEach(element => element.remove());
  rawButton.insertAdjacentHTML("afterend", html);
}

function addRelease(): void {
  const settings = activeSettings;
  if (!settings?.enable_download_accel) return;

  const footers = document.querySelectorAll<HTMLElement>(".Box-footer");
  if (!footers.length || !window.location.pathname.includes("/releases")) return;

  let margin = "margin-left: -90px;";
  if (document.documentElement.clientWidth > 755) {
    margin = "margin-top: -3px;margin-left: 8px;display: inherit;";
  }

  if (!footers[0].querySelector(`.${RELEASE_STYLE_CLASS}`)) {
    const style = document.createElement("style");
    style.className = RELEASE_STYLE_CLASS;
    style.textContent =
      "@media (min-width: 768px) {.Box-footer li.Box-row>div>span.color-fg-muted {min-width: 27px !important;}}";
    footers[0].appendChild(style);
  }

  const sources = buildDownloadSources(settings.custom_download_url);

  for (const footer of Array.from(footers)) {
    if (footer.querySelector(`.${RELEASE_CLASS}`)) continue;

    footer.querySelectorAll<HTMLAnchorElement>("li.Box-row a").forEach(anchor => {
      const hrefParts = anchor.href.split(window.location.host);
      const path = hrefParts[1];
      if (!path) return;

      let html = `<div class="${RELEASE_CLASS}" style="${margin}">`;
      for (const source of sources) {
        const url =
          source[3] !== undefined && path.includes("/archive/")
            ? source[3] + path
            : source[0] + path;
        html += `<a style="${BUTTON_STYLE}" class="btn" href="${attr(url)}" target="_blank" title="${attr(
          `${source[2]}\n\n${BUTTON_TIP}`
        )}" rel="noreferrer noopener nofollow">${source[1]}</a>`;
      }

      const target = anchor.parentElement?.parentElement?.nextElementSibling;
      if (target) target.insertAdjacentHTML("beforeend", `${html}</div>`);
    });
  }
}

function addDownloadZIP(target: HTMLElement): void {
  const settings = activeSettings;
  if (!settings?.enable_download_accel) return;

  const item = target.querySelector<HTMLElement>(
    "ul[class^='prc-ActionList-ActionList-']>li:last-child"
  );
  if (!item) return;

  const zipAnchor = item.querySelector<HTMLAnchorElement>('a[href^="/"][href$=".zip"]');
  const href = zipAnchor?.getAttribute("href");
  if (!zipAnchor || !href) return;

  const clone = item.cloneNode(true) as HTMLElement;
  clone.classList.add(ZIP_CLASS);

  const cloneAnchor = clone.querySelector<HTMLAnchorElement>('a[href$=".zip"]');
  const cloneSpan = clone.querySelector<HTMLElement>("span[id]");
  if (!cloneAnchor) return;

  const sources = buildDownloadSources(settings.custom_download_url);
  let html = "";

  for (const source of sources) {
    if (source[3] === "") continue;

    const url = source[3] !== undefined ? source[3] + href : source[0] + href;
    cloneAnchor.href = url;
    cloneAnchor.setAttribute("title", `${source[2]}\n\n${BUTTON_TIP}`);
    cloneAnchor.setAttribute("target", "_blank");
    cloneAnchor.setAttribute("rel", "noreferrer noopener nofollow");
    if (cloneSpan) cloneSpan.textContent = `Download ZIP ${source[1]}`;
    html += clone.outerHTML;
  }

  item.insertAdjacentHTML("afterend", html);
}

function addGitCloneClear(selector: string): void {
  document.querySelectorAll(selector).forEach(element => element.remove());
}

function addGitClone(target: HTMLElement): void {
  const settings = activeSettings;
  if (!settings?.enable_git_clone) return;

  const input = target.querySelector<HTMLInputElement>('input[value^="https:"]:not([title])');
  if (!input || isInputModified(input)) return;

  const hrefSplit = input.value.split(window.location.host)[1];
  if (!hrefSplit) return;

  const parent = input.parentElement;
  if (!parent) return;

  const prefix = settings.enable_git_clone_command ? "git clone " : "";

  prepareOriginalInput(input, " (↑点击文字自动复制)", prefix);

  const cloneSources = buildCloneSources(settings.custom_clone_url);
  let html = "";

  for (const source of cloneSources) {
    const url =
      source[0] === "https://gitclone.com"
        ? `${source[0]}/github.com${hrefSplit}`
        : `${source[0]}${hrefSplit}`;
    const clone = input.cloneNode(true) as HTMLInputElement;
    clone.title = `${url}\n\n${source[2]}\n\n提示：点击文字可直接复制`;
    clone.setAttribute("value", `${prefix}${url}`);
    html += `<div style="margin-top: 4px;" class="${attr(`${GIT_CLONE_CLASS} ${parent.className}`)}">${clone.outerHTML}</div>`;
  }

  parent.insertAdjacentHTML("afterend", html);
  bindCopyContainer(parent.parentElement);
}

function addGitCloneSSH(target: HTMLElement): void {
  const settings = activeSettings;
  if (!settings?.enable_git_clone) return;

  const input = target.querySelector<HTMLInputElement>('input[value^="git@"]:not([title])');
  if (!input || isInputModified(input)) return;

  const hrefSplit = input.value.split(":")[1];
  if (!hrefSplit) return;

  const parent = input.parentElement;
  if (!parent) return;

  const prefix = settings.enable_git_clone_command ? "git clone " : "";

  prepareOriginalInput(input, " (↑点击自动复制)", prefix);

  let html = "";
  for (const source of CLONE_SSH_SOURCES) {
    const url = source[0] + hrefSplit;
    const clone = input.cloneNode(true) as HTMLInputElement;
    clone.title = `${url}\n\n${source[2]}\n\n提示：点击文字可直接复制`;
    clone.setAttribute("value", `${prefix}${url}`);
    html += `<div style="margin-top: 4px;" class="${attr(`${GIT_SSH_CLASS} ${parent.className}`)}">${clone.outerHTML}</div>`;
  }

  parent.insertAdjacentHTML("afterend", html);
  bindCopyContainer(parent.parentElement);
}

function isInputModified(input: HTMLInputElement): boolean {
  return modifiedInputs.some(record => record.input === input);
}

function prepareOriginalInput(
  input: HTMLInputElement,
  noteSuffix: string,
  prefix: string
): void {
  const sibling = input.nextElementSibling as HTMLElement | null;
  const note = input.parentElement?.nextElementSibling as HTMLElement | null;
  const record: ModifiedInput = {
    input,
    value: input.value,
    sibling,
    siblingHidden: Boolean(sibling?.hidden),
    note: note && note.tagName === "P" ? note : null,
    noteText: note?.textContent ?? "",
  };

  modifiedInputs.push(record);

  if (sibling) sibling.hidden = true;
  if (record.note) record.note.textContent = `${record.noteText}${noteSuffix}`;

  if (prefix) {
    input.value = `${prefix}${input.value}`;
    input.setAttribute("value", input.value);
  }
}

function bindCopyContainer(container: HTMLElement | null): void {
  if (!container || container.classList.contains(GIT_GROUP_CLASS)) return;

  container.classList.add(GIT_GROUP_CLASS);
  const handler = (event: Event): void => {
    const target = event.target as HTMLElement | null;
    if (target?.tagName === "INPUT") {
      copyText((target as HTMLInputElement).value);
    }
  };
  container.addEventListener("click", handler);
  copyBindings.push({ element: container, handler });
}

function addRawDownLink(): void {
  const settings = activeSettings;
  if (!settings?.enable_quick_download) return;

  const files = document.querySelectorAll<HTMLElement>(QUICK_ICON_SELECTOR);
  if (!files.length || window.location.pathname.includes("/tags")) return;
  if (document.querySelector(`.${QUICK_LINK_CLASS}`)) return;

  const sources = buildRawSources(settings.custom_raw_url);
  const index = Math.min(Math.max(settings.raw_source_index, 0), sources.length - 1);
  const source = sources[index];

  files.forEach(file => {
    const row = file.parentElement?.parentElement;
    if (!row) return;
    if (row.querySelector(`.${QUICK_LINK_CLASS}`)) return;

    const nameAnchor = row.querySelector<HTMLAnchorElement>(
      '[role="rowheader"] > .css-truncate.css-truncate-target.d-block.width-fit > a, .react-directory-truncate>a'
    );
    if (!nameAnchor) return;

    const name = nameAnchor.textContent ?? "";
    const href = nameAnchor.getAttribute("href");
    if (!href) return;

    const url = buildRawUrl(source, href);
    file.insertAdjacentHTML(
      "afterend",
      `<a href="${attr(url)}" download="${attr(name)}" target="_blank" rel="noreferrer noopener nofollow" class="${QUICK_LINK_CLASS}" style="display: none;" title="${attr(
        `「${source[1]}」\n\n左键点击 [☁] 图标即可直接下载文件；[中键] 或 [Ctrl + 左键] 会在新标签页打开原始链接。\n注意：鼠标点击 [☁] 图标，而不是左侧的文件名！\n\n${source[2]}\n\n${QUICK_DOWNLOAD_TIP}`
      )}">${SVG_CLOUD}</a>`
    );

    const link = file.nextElementSibling;
    if (link instanceof HTMLAnchorElement && link.classList.contains(QUICK_LINK_CLASS)) {
      bindQuickDownloadLink(link, name, url);
    }

    bindQuickDownloadRow(row);
  });
}

function bindQuickDownloadLink(
  link: HTMLAnchorElement,
  name: string,
  url: string
): void {
  const handler = (event: MouseEvent): void => {
    if (
      event.button !== 0 ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    requestDownload(url, name);
  };

  link.addEventListener("click", handler);
  quickLinkBindings.push({ link, handler });
}

function requestDownload(url: string, filename: string): void {
  const sent = safeSendMessage(
    { type: DOWNLOAD_MESSAGE_TYPE, url, filename },
    (response: { ok?: boolean } | undefined, error) => {
      if (error || !response?.ok) {
        window.open(url, "_blank", "noopener,noreferrer");
      }
    }
  );
  if (!sent) {
    window.open(url, "_blank", "noopener,noreferrer");
  }
}

function rebindQuickDownload(): void {
  const settings = activeSettings;
  if (!settings?.enable_quick_download) return;

  const files = document.querySelectorAll<HTMLElement>(QUICK_ICON_SELECTOR);
  if (!files.length || !document.querySelector(`.${QUICK_LINK_CLASS}`)) return;

  files.forEach(file => {
    const row = file.parentElement?.parentElement;
    if (row) bindQuickDownloadRow(row);
  });
}

function ensureCardStyles(): void {
  if (document.getElementById(CARD_STYLE_ID)) return;

  const style = document.createElement("style");
  style.id = CARD_STYLE_ID;
  style.textContent = `
.${CARD_LINK_CLASS} {
  display: inline-flex !important;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  border-radius: 6px;
  background: rgba(31, 35, 40, 0.72);
  color: #ffffff;
  text-decoration: none;
  box-shadow: 0 1px 3px rgba(1, 4, 9, 0.28);
  /* 默认隐藏，只在卡片悬停时出现；关掉 pointer-events 避免误点不可见图标。 */
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.15s ease, background-color 0.15s ease;
}
.gh-image-layout-card:hover .${CARD_LINK_CLASS} {
  opacity: 1;
  pointer-events: auto;
}
.${CARD_LINK_CLASS}:hover {
  background: #1a73e8;
  opacity: 1;
  pointer-events: auto;
}
@media (hover: none) {
  .${CARD_LINK_CLASS} {
    opacity: 1;
    pointer-events: auto;
  }
}
.${CARD_LINK_CLASS} svg {
  width: 16px;
  height: 16px;
  fill: currentColor;
}`;
  (document.head ?? document.documentElement).appendChild(style);
}

/**
 * 图片平铺后原文件行被隐藏，行内的悬浮云图标看不到。
 * 这里把云下载图标放进卡片的 end 插槽（图片右下角），点击行为与行内图标一致。
 */
function addCardQuickDownload(): void {
  const settings = activeSettings;
  if (!settings?.enable_quick_download) return;

  const cards = document.querySelectorAll<HTMLElement>(
    ".gh-image-layout-card[data-gh-image-layout-path]"
  );
  if (cards.length === 0) return;

  const sources = buildRawSources(settings.custom_raw_url);
  const index = Math.min(Math.max(settings.raw_source_index, 0), sources.length - 1);
  const source = sources[index];
  if (!source) return;

  ensureCardStyles();

  cards.forEach(card => {
    // 目录卡片没有单文件直链，不提供加速下载。
    if (card.dataset.ghImageLayoutKind === "directory") return;

    const slot = card.querySelector<HTMLElement>(
      '.gh-image-layout-card-slot[data-gh-image-layout-slot="end"]'
    );
    if (!slot || slot.querySelector(`.${CARD_LINK_CLASS}`)) return;

    const path = card.dataset.ghImageLayoutPath ?? "";
    const name = card.dataset.ghImageLayoutName ?? "";
    if (!path) return;

    const url = buildRawUrl(source, path);
    const link = document.createElement("a");
    link.href = url;
    link.target = "_blank";
    link.rel = "noreferrer noopener nofollow";
    link.className = CARD_LINK_CLASS;
    link.title = `「${source[1]}」\n\n点击 [☁] 图标即可通过加速源直接下载该文件；[中键] 或 [Ctrl + 左键] 会在新标签页打开原始链接。\n\n${source[2]}\n\n${QUICK_DOWNLOAD_TIP}`;
    link.innerHTML = SVG_CLOUD;

    bindQuickDownloadLink(link, name, url);
    slot.appendChild(link);
  });
}

function scheduleCardQuickDownload(): void {
  if (cardQuickDownloadTimer) window.clearTimeout(cardQuickDownloadTimer);
  cardQuickDownloadTimer = window.setTimeout(() => {
    cardQuickDownloadTimer = 0;
    // 图库重绘会丢弃旧卡片，顺手清理已失效的点击绑定，避免长期累积。
    for (let i = quickLinkBindings.length - 1; i >= 0; i -= 1) {
      const binding = quickLinkBindings[i];
      if (binding.link.isConnected) continue;
      binding.link.removeEventListener("click", binding.handler);
      quickLinkBindings.splice(i, 1);
    }
    addCardQuickDownload();
  }, 120);
}

function hasAddedCards(mutations: MutationRecord[]): boolean {
  for (const mutation of mutations) {
    for (const node of Array.from(mutation.addedNodes)) {
      if (node.nodeType !== Node.ELEMENT_NODE) continue;
      const element = node as HTMLElement;
      if (
        element.classList.contains("gh-image-layout-row") ||
        element.classList.contains("gh-image-layout-card") ||
        element.classList.contains("gh-image-layout-gallery") ||
        element.querySelector(".gh-image-layout-card")
      ) {
        return true;
      }
    }
  }
  return false;
}

function setRowIconsVisible(row: HTMLElement, visible: boolean): void {
  row.querySelectorAll<HTMLElement>(ROW_ICON_SELECTOR).forEach(element => {
    if (element.tagName === "IMG") {
      element.style.display = visible ? "inline-block" : "none";
      return;
    }

    if (element.hasAttribute(AURORA_HIDDEN_ATTR)) return;

    element.style.display = visible ? "inline" : "none";
  });
}

function bindQuickDownloadRow(row: HTMLElement): void {
  if (row.dataset.xiu2QuickBound === "true") return;

  const over = (event: Event): void => {
    const target = event.currentTarget as HTMLElement;
    target.querySelectorAll<HTMLElement>(`.${QUICK_LINK_CLASS}`).forEach(element => {
      element.style.display = "inline";
    });
    setRowIconsVisible(target, false);
  };

  const out = (event: Event): void => {
    const target = event.currentTarget as HTMLElement;
    target.querySelectorAll<HTMLElement>(`.${QUICK_LINK_CLASS}`).forEach(element => {
      element.style.display = "none";
    });
    setRowIconsVisible(target, true);
  };

  row.dataset.xiu2QuickBound = "true";
  row.addEventListener("mouseover", over);
  row.addEventListener("mouseout", out);
  quickBindings.push({ row, over, out });
}

function buildRawUrl(source: AcceleratorSource, href: string): string {
  if (source[0].endsWith("/gh") && !source[0].includes("cdn.staticaly.com")) {
    return source[0] + href.replace("/blob/", "@");
  }
  return source[0] + href.replace("/blob/", "/");
}

function colorMode(): void {
  let style = document.getElementById(COLOR_STYLE_ID) as HTMLStyleElement | null;
  if (!style) {
    style = document.createElement("style");
    style.id = COLOR_STYLE_ID;
    style.type = "text/css";
  }

  let backColor = "#ffffff";
  let fontColor = "#888888";

  const root = document.lastElementChild as HTMLElement | null;
  const data = root?.dataset;

  if (data?.colorMode === "dark") {
    if (data.darkTheme === "dark_dimmed") {
      backColor = "#272e37";
      fontColor = "#768390";
    } else {
      backColor = "#161a21";
      fontColor = "#97a0aa";
    }
  } else if (data?.colorMode === "auto") {
    if (
      window.matchMedia("(prefers-color-scheme: dark)").matches ||
      (data.lightTheme ?? "").includes("dark")
    ) {
      if (data.darkTheme === "dark_dimmed") {
        backColor = "#272e37";
        fontColor = "#768390";
      } else if (!(data.darkTheme ?? "").includes("light")) {
        backColor = "#161a21";
        fontColor = "#97a0aa";
      }
    }
  }

  if (!root) return;
  if (style.parentElement !== root) root.appendChild(style);
  style.textContent = `.${RELEASE_CLASS} a, .${RAW_ACCEL_CLASS} {--XIU2-background-color: ${backColor}; --XIU2-font-color: ${fontColor};}`;
}

function cleanup(): void {
  if (observer) {
    observer.disconnect();
    observer = null;
  }

  if (cardQuickDownloadTimer) {
    window.clearTimeout(cardQuickDownloadTimer);
    cardQuickDownloadTimer = 0;
  }

  document
    .querySelectorAll(
      `.${RAW_ACCEL_CLASS}, .${GIT_CLONE_CLASS}, .${GIT_SSH_CLASS}, .${RELEASE_CLASS}, .${ZIP_CLASS}, .${QUICK_LINK_CLASS}, .${CARD_LINK_CLASS}, .${RELEASE_STYLE_CLASS}`
    )
    .forEach(element => element.remove());

  for (const record of modifiedInputs) {
    record.input.value = record.value;
    record.input.setAttribute("value", record.value);
    if (record.sibling) record.sibling.hidden = record.siblingHidden;
    if (record.note) record.note.textContent = record.noteText;
  }
  modifiedInputs.length = 0;

  for (const binding of copyBindings) {
    binding.element.removeEventListener("click", binding.handler);
    binding.element.classList.remove(GIT_GROUP_CLASS);
  }
  copyBindings.length = 0;

  for (const binding of quickBindings) {
    binding.row.removeEventListener("mouseover", binding.over);
    binding.row.removeEventListener("mouseout", binding.out);
    delete binding.row.dataset.xiu2QuickBound;
    setRowIconsVisible(binding.row, true);
  }
  quickBindings.length = 0;

  for (const binding of quickLinkBindings) {
    binding.link.removeEventListener("click", binding.handler);
  }
  quickLinkBindings.length = 0;

  document.getElementById(COLOR_STYLE_ID)?.remove();
  document.getElementById(CARD_STYLE_ID)?.remove();
}

function copyText(text: string): void {
  if (navigator.clipboard?.writeText) {
    void navigator.clipboard.writeText(text).catch(() => fallbackCopy(text));
    return;
  }
  fallbackCopy(text);
}

function fallbackCopy(text: string): void {
  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.style.position = "fixed";
  textarea.style.opacity = "0";
  document.body.appendChild(textarea);
  textarea.select();
  try {
    document.execCommand("copy");
  } finally {
    textarea.remove();
  }
}

function attr(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\n/g, "&#10;");
}