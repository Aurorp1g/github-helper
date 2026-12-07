const LIST_SELECTOR =
  '[data-testid="directory-content"], table[aria-labelledby="folders-and-files"]';
const TRUNCATE_SELECTOR = ".react-directory-truncate";
const SEGMENT_SELECTOR = '[data-testid="path-name-segment"]';
const MUTATION_SELECTOR = `${TRUNCATE_SELECTOR}, ${SEGMENT_SELECTOR}`;
const COLLAPSED_ATTR = "data-gh-dir-collapsed";
const LABEL_CLASS = "gh-dir-collapsed-name";
const ICONS_REFRESH_EVENT = "gh-helper:dir-collapse-changed";

interface AnchorState {
  href: string;
  title: string | null;
  ariaLabel: string | null;
  html?: string;
}

const anchorStates = new WeakMap<HTMLAnchorElement, AnchorState>();

let enabled = false;
let observer: MutationObserver | null = null;
let listenersRegistered = false;
let scanScheduled = false;
let lastURL = "";

export function applyDirCollapse(value: boolean): void {
  if (!value || window.location.hostname !== "github.com") {
    removeDirCollapse();
    return;
  }

  enabled = true;
  lastURL = window.location.href;
  registerListeners();
  observe();
  scheduleScan();
}

export function removeDirCollapse(): void {
  enabled = false;

  if (observer) {
    observer.disconnect();
    observer = null;
  }

  document.querySelectorAll<HTMLAnchorElement>(`a[${COLLAPSED_ATTR}]`).forEach(restoreAnchor);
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

function scheduleScan(): void {
  if (!enabled || scanScheduled) return;
  scanScheduled = true;

  window.requestAnimationFrame(() => {
    scanScheduled = false;
    scan();
  });
}

function scan(): void {
  if (!enabled) return;

  let changed = false;

  document.querySelectorAll<HTMLElement>(TRUNCATE_SELECTOR).forEach(container => {
    if (!container.closest(LIST_SELECTOR)) return;

    const anchor = container.querySelector<HTMLAnchorElement>("a[href]");
    if (!anchor) return;

    if (collapseAnchor(anchor)) changed = true;
  });

  if (changed) {
    document.dispatchEvent(new Event(ICONS_REFRESH_EVENT));
  }
}

function collapseAnchor(anchor: HTMLAnchorElement): boolean {
  const segments = Array.from(anchor.querySelectorAll<HTMLElement>(SEGMENT_SELECTOR));

  if (segments.length >= 2) {
    return collapseSegments(anchor, segments);
  }

  if (segments.length === 0) {
    return collapseText(anchor);
  }

  return false;
}

function collapseSegments(anchor: HTMLAnchorElement, segments: HTMLElement[]): boolean {
  const names = segments.map(segment => normalizeName(segment.textContent ?? ""));
  if (names.some(name => !name)) return false;

  const firstName = names[0];
  const anchorChanged = applyAnchor(anchor, firstName, names.length);

  let label = anchor.querySelector<HTMLElement>(`.${LABEL_CLASS}`);
  let labelChanged = false;
  if (!label) {
    label = document.createElement("span");
    label.className = LABEL_CLASS;
    label.textContent = firstName;
    anchor.insertBefore(label, segments[0]);
    labelChanged = true;
  } else if (label.textContent !== firstName) {
    label.textContent = firstName;
    labelChanged = true;
  }

  let segmentsChanged = false;
  for (const segment of segments) {
    if (segment.style.display !== "none") {
      segment.style.display = "none";
      segmentsChanged = true;
    }
  }

  return anchorChanged || labelChanged || segmentsChanged;
}

function collapseText(anchor: HTMLAnchorElement): boolean {
  const text = normalizeText(anchor.textContent ?? "");
  if (!text.includes("/")) return false;

  const names = text.split("/").map(part => part.trim()).filter(Boolean);
  if (names.length < 2) return false;

  const state = ensureState(anchor);
  if (state.html === undefined) {
    state.html = anchor.innerHTML;
  }

  const firstName = names[0];
  const anchorChanged = applyAnchor(anchor, firstName, names.length);

  let textChanged = false;
  if (normalizeText(anchor.textContent ?? "") !== firstName) {
    anchor.textContent = firstName;
    textChanged = true;
  }

  return anchorChanged || textChanged;
}

function applyAnchor(
  anchor: HTMLAnchorElement,
  name: string,
  depth: number
): boolean {
  const state = ensureState(anchor);
  let changed = false;

  const href = shortenHref(state.href, depth);
  if (href && anchor.getAttribute("href") !== href) {
    anchor.setAttribute("href", href);
    changed = true;
  }

  /**
   * title/aria-label 与普通单层目录行保持一致，
   * 否则文件图标会拿合并链的完整路径当作文件名、内联展开也会据此推断错误路径。
   */
  if (anchor.getAttribute("title") !== name) {
    anchor.setAttribute("title", name);
    changed = true;
  }

  const ariaLabel = `${name}, (Directory)`;
  if (anchor.getAttribute("aria-label") !== ariaLabel) {
    anchor.setAttribute("aria-label", ariaLabel);
    changed = true;
  }

  if (!anchor.hasAttribute(COLLAPSED_ATTR)) {
    anchor.setAttribute(COLLAPSED_ATTR, "1");
    changed = true;
  }

  return changed;
}

function shortenHref(href: string, depth: number): string | null {
  if (!href || href.startsWith("http")) return null;

  const suffixIndex = href.search(/[?#]/);
  const path = suffixIndex === -1 ? href : href.slice(0, suffixIndex);
  const suffix = suffixIndex === -1 ? "" : href.slice(suffixIndex);
  const prefix = path.startsWith("/") ? "/" : "";
  const parts = path.split("/").filter(Boolean);

  if (parts.length < depth) return null;

  return `${prefix}${parts.slice(0, parts.length - depth + 1).join("/")}${suffix}`;
}

function ensureState(anchor: HTMLAnchorElement): AnchorState {
  let state = anchorStates.get(anchor);
  if (!state) {
    state = {
      href: anchor.getAttribute("href") ?? "",
      title: anchor.getAttribute("title"),
      ariaLabel: anchor.getAttribute("aria-label"),
    };
    anchorStates.set(anchor, state);
  }
  return state;
}

function restoreAnchor(anchor: HTMLAnchorElement): void {
  anchor.querySelectorAll<HTMLElement>(`.${LABEL_CLASS}`).forEach(label => label.remove());
  anchor.querySelectorAll<HTMLElement>(SEGMENT_SELECTOR).forEach(segment => {
    if (segment.style.display !== "") {
      segment.style.display = "";
    }
  });

  const state = anchorStates.get(anchor);
  if (state) {
    if (state.html !== undefined) {
      anchor.innerHTML = state.html;
    }

    if (state.href) {
      anchor.setAttribute("href", state.href);
    }

    if (state.title === null) {
      anchor.removeAttribute("title");
    } else {
      anchor.setAttribute("title", state.title);
    }

    if (state.ariaLabel === null) {
      anchor.removeAttribute("aria-label");
    } else {
      anchor.setAttribute("aria-label", state.ariaLabel);
    }

    anchorStates.delete(anchor);
  }

  anchor.removeAttribute(COLLAPSED_ATTR);
}

function normalizeText(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

function normalizeName(value: string): string {
  return normalizeText(value).replace(/\/+$/, "");
}