/**
 * GitHub Helper - README 翻译
 * 作者：Aurorp1g
 *
 * 在 README 框右上角注入「翻译」按钮，点击后调用浏览器内置的翻译模型
 * 将 README 正文翻译为简体中文，再次点击可恢复原文。
 */

const ROOT_CLASS = "github-helper-readme-translate";
const STYLE_ID = "github-helper-readme-translate-style";
const TARGET_LANGUAGES = ["zh-Hans", "zh"] as const;
const MAX_CHUNK_LENGTH = 800;
const SKIP_SELECTOR =
  "pre, code, script, style, textarea, .octicon, [translate='no'], [data-github-helper-no-translate]";
const REFRESH_DEBOUNCE = 200;
const STATUS_TIMEOUT = 4000;
const EDIT_ICON_SELECTOR = ".octicon-pencil";

type Availability = "unavailable" | "downloadable" | "downloading" | "available";
type Mode = "idle" | "loading" | "translating" | "translated";

interface TranslatorInstance {
  translate(text: string): Promise<string>;
  destroy(): void;
}

interface TranslatorApi {
  availability(options: {
    sourceLanguage: string;
    targetLanguage: string;
  }): Promise<Availability>;
  create(options: {
    sourceLanguage: string;
    targetLanguage: string;
    monitor?: (monitor: EventTarget) => void;
  }): Promise<TranslatorInstance>;
}

interface TranslationApi {
  Translator?: TranslatorApi;
}

interface LanguagePair {
  sourceLanguage: string;
  targetLanguage: string;
  availability: Availability;
}

interface TextEntry {
  node: Text;
  original: string;
  text: string;
}

const translationApi = globalThis as unknown as TranslationApi;

const STYLE = `
.${ROOT_CLASS} {
  display: flex;
  align-items: center;
  gap: 8px;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Sans SC", Helvetica, Arial, sans-serif;
  font-size: 12px;
  line-height: 20px;
}

.${ROOT_CLASS}--inline {
  margin-left: auto;
}

.${ROOT_CLASS}--header {
  position: absolute;
  top: 50%;
  right: 8px;
  z-index: 40;
  transform: translateY(-50%);
}

.${ROOT_CLASS}--overlay {
  position: absolute;
  top: 8px;
  right: 16px;
  z-index: 40;
}

.${ROOT_CLASS}__button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 28px;
  padding: 0 10px;
  border: 1px solid var(--borderColor-default, #d0d7de);
  border-radius: 6px;
  background-color: var(--bgColor-muted, #f6f8fa);
  color: var(--fgColor-default, #1f2328);
  font-family: inherit;
  font-size: 12px;
  font-weight: 500;
  white-space: nowrap;
  cursor: pointer;
  transition: background-color 0.15s ease, border-color 0.15s ease;
}

.${ROOT_CLASS}__button:hover:not(:disabled) {
  background-color: var(--bgColor-inset, #eff2f5);
  border-color: var(--borderColor-emphasis, #afb8c1);
}

.${ROOT_CLASS}__button:focus-visible {
  outline: 2px solid var(--fgColor-accent, #0969da);
  outline-offset: 2px;
}

.${ROOT_CLASS}__button:disabled {
  opacity: 0.65;
  cursor: progress;
}

.${ROOT_CLASS}__status {
  color: var(--fgColor-muted, #59636e);
  font-size: 12px;
}

@media (prefers-reduced-motion: reduce) {
  .${ROOT_CLASS}__button {
    transition: none;
  }
}
`;

let enabled = false;
let started = false;
let article: HTMLElement | null = null;
let box: HTMLElement | null = null;
let root: HTMLElement | null = null;
let button: HTMLButtonElement | null = null;
let status: HTMLElement | null = null;
let mode: Mode = "idle";
let entries: TextEntry[] = [];
let translator: TranslatorInstance | null = null;
let generation = 0;
let boxPositionModified = false;
let refreshTimer = 0;
let statusTimer = 0;
let articleObserver: MutationObserver | null = null;
let bodyObserver: MutationObserver | null = null;

function isRepoPage(): boolean {
  return window.location.pathname.split("/").filter(Boolean).length >= 2;
}

function shouldSkip(target: HTMLElement): boolean {
  if (isRepoPage()) return false;

  return findReadmeBox(target).querySelector(EDIT_ICON_SELECTOR) !== null;
}

function findArticle(): HTMLElement | null {
  const scoped = document.querySelector<HTMLElement>(
    "#readme article.markdown-body"
  );
  if (scoped) return scoped;

  return document.querySelector<HTMLElement>(
    "article.markdown-body.entry-content"
  );
}

function findReadmeBox(element: HTMLElement): HTMLElement {
  return (
    element.closest<HTMLElement>("#readme") ??
    element.closest<HTMLElement>(".Box") ??
    element.parentElement ??
    element
  );
}

function injectStyle(): void {
  if (document.getElementById(STYLE_ID)) return;

  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = STYLE;
  (document.head ?? document.documentElement).appendChild(style);
}

function setMode(next: Mode, label: string): void {
  mode = next;
  if (!button) return;

  button.textContent = label;
  button.disabled = next === "loading" || next === "translating";
  button.setAttribute("aria-busy", String(button.disabled));
}

function showStatus(message: string): void {
  if (!status) return;

  status.textContent = message;
  window.clearTimeout(statusTimer);
  statusTimer = window.setTimeout(() => {
    if (status) status.textContent = "";
  }, STATUS_TIMEOUT);
}

function handleButtonClick(): void {
  if (mode === "translated") {
    restoreOriginal();
    return;
  }
  if (mode !== "idle") return;
  void translateReadme();
}

function createRoot(): void {
  injectStyle();

  root = document.createElement("div");
  root.className = ROOT_CLASS;
  root.setAttribute("data-github-helper-no-translate", "true");

  button = document.createElement("button");
  button.type = "button";
  button.className = `${ROOT_CLASS}__button`;
  button.title = "使用浏览器内置翻译模型将 README 翻译为中文";
  button.addEventListener("click", handleButtonClick);

  status = document.createElement("span");
  status.className = `${ROOT_CLASS}__status`;
  status.setAttribute("role", "status");

  root.append(button, status);
  setMode("idle", "翻译");
}

function resetPositionHost(): void {
  if (!box || !boxPositionModified) {
    box = null;
    boxPositionModified = false;
    return;
  }

  box.style.position = "";
  box = null;
  boxPositionModified = false;
}

function attach(target: HTMLElement): void {
  if (!root) return;

  const container = findReadmeBox(target);
  const header = container.querySelector<HTMLElement>(".Box-header");
  const inline =
    header !== null && window.getComputedStyle(header).display.includes("flex");

  root.classList.toggle(`${ROOT_CLASS}--inline`, inline);
  root.classList.toggle(`${ROOT_CLASS}--header`, header !== null && !inline);
  root.classList.toggle(`${ROOT_CLASS}--overlay`, header === null);

  if (header) {
    resetPositionHost();
    if (root.parentElement !== header) header.appendChild(root);

    if (!inline && window.getComputedStyle(header).position === "static") {
      header.style.position = "relative";
      box = header;
      boxPositionModified = true;
    }
    return;
  }

  if (window.getComputedStyle(container).position === "static") {
    container.style.position = "relative";
    box = container;
    boxPositionModified = true;
  }

  if (root.parentElement !== container) container.appendChild(root);
}

function mount(target: HTMLElement): void {
  if (!root) createRoot();
  attach(target);
}

function unmount(): void {
  generation++;
  articleObserver?.disconnect();
  articleObserver = null;

  entries.forEach((entry) => {
    if (entry.node.isConnected) entry.node.nodeValue = entry.original;
  });
  entries = [];
  destroyTranslator();
  window.clearTimeout(statusTimer);
  statusTimer = 0;

  root?.remove();
  root = null;
  button = null;
  status = null;

  if (box && boxPositionModified) box.style.position = "";
  box = null;
  boxPositionModified = false;

  article = null;
  mode = "idle";
}

function destroyTranslator(): void {
  if (!translator) return;

  try {
    translator.destroy();
  } catch (error) {
    console.warn("[GitHub Helper] 释放翻译模型失败", error);
  }
  translator = null;
}

function restoreOriginal(): void {
  entries.forEach((entry) => {
    if (entry.node.isConnected) entry.node.nodeValue = entry.original;
  });
  entries = [];
  setMode("idle", "翻译");
}

function guessLanguage(sample: string): string {
  const latin = (sample.match(/[A-Za-z]/g) ?? []).length;
  const cjk = (sample.match(/[\u4e00-\u9fff]/g) ?? []).length;
  const kana = (sample.match(/[\u3040-\u30ff]/g) ?? []).length;
  const hangul = (sample.match(/[\uac00-\ud7af]/g) ?? []).length;

  if (kana > 0 && kana >= cjk) return "ja";
  if (hangul > 0 && hangul >= cjk) return "ko";
  if (cjk > latin) return "zh";
  return "en";
}

async function pickLanguagePair(
  api: TranslatorApi,
  sourceLanguage: string
): Promise<LanguagePair | null> {
  for (const targetLanguage of TARGET_LANGUAGES) {
    if (targetLanguage === sourceLanguage) continue;

    const availability = await api.availability({
      sourceLanguage,
      targetLanguage,
    });
    if (availability !== "unavailable") {
      return { sourceLanguage, targetLanguage, availability };
    }
  }

  return null;
}

async function createTranslator(
  api: TranslatorApi,
  pair: LanguagePair,
  run: number
): Promise<TranslatorInstance> {
  if (pair.availability === "available") {
    return api.create({
      sourceLanguage: pair.sourceLanguage,
      targetLanguage: pair.targetLanguage,
    });
  }

  setMode("loading", "下载语言包…");

  return api.create({
    sourceLanguage: pair.sourceLanguage,
    targetLanguage: pair.targetLanguage,
    monitor(monitor) {
      monitor.addEventListener("downloadprogress", (event) => {
        if (run !== generation || !button) return;

        const loaded = (event as ProgressEvent).loaded;
        if (!Number.isFinite(loaded)) return;

        button.textContent = `下载语言包 ${Math.round(loaded * 100)}%`;
      });
    },
  });
}

function describeError(error: unknown): string {
  if (error instanceof Error) {
    if (error.name === "NotSupportedError") {
      return "当前浏览器不支持内置翻译，请升级到 Chrome 138 及以上版本";
    }
    if (error.name === "NotAllowedError") {
      return "翻译模型下载被浏览器拦截，请重试或在浏览器设置中允许";
    }
    return `翻译失败：${error.message}`;
  }
  return "翻译失败，请稍后重试";
}

function collectTextNodes(target: HTMLElement): TextEntry[] {
  const result: TextEntry[] = [];
  const walker = document.createTreeWalker(target, NodeFilter.SHOW_TEXT, {
    acceptNode(node: Node): number {
      const value = (node.nodeValue ?? "").trim();
      if (value.length < 2) return NodeFilter.FILTER_REJECT;
      if (!/\p{L}/u.test(value)) return NodeFilter.FILTER_REJECT;

      const hasCjk = /[\u4e00-\u9fff]/.test(value);
      const hasOtherScript =
        /[A-Za-z\u3040-\u30ff\uac00-\ud7af\u0400-\u04ff]/.test(value);
      if (hasCjk && !hasOtherScript) return NodeFilter.FILTER_REJECT;

      const parent = node.parentElement;
      if (!parent) return NodeFilter.FILTER_REJECT;
      if (parent.closest(SKIP_SELECTOR)) return NodeFilter.FILTER_REJECT;
      if (root && root.contains(node)) return NodeFilter.FILTER_REJECT;

      return NodeFilter.FILTER_ACCEPT;
    },
  });

  let current: Node | null;
  while ((current = walker.nextNode())) {
    const original = current.nodeValue ?? "";
    result.push({ node: current as Text, original, text: original.trim() });
  }

  return result;
}

function splitChunks(text: string, limit: number): string[] {
  if (text.length <= limit) return [text];

  const sentences = text.split(/(?<=[.!?。！？；;])\s+/);
  const chunks: string[] = [];
  let buffer = "";

  for (const sentence of sentences) {
    if (sentence.length > limit) {
      if (buffer) {
        chunks.push(buffer);
        buffer = "";
      }
      for (let index = 0; index < sentence.length; index += limit) {
        chunks.push(sentence.slice(index, index + limit));
      }
      continue;
    }

    if (buffer && buffer.length + sentence.length + 1 > limit) {
      chunks.push(buffer);
      buffer = sentence;
    } else {
      buffer = buffer ? `${buffer} ${sentence}` : sentence;
    }
  }

  if (buffer) chunks.push(buffer);
  return chunks;
}

async function translateText(
  text: string,
  cache: Map<string, string>
): Promise<string> {
  const cached = cache.get(text);
  if (cached !== undefined) return cached;
  if (!translator) return text;

  const parts: string[] = [];
  for (const chunk of splitChunks(text, MAX_CHUNK_LENGTH)) {
    parts.push((await translator.translate(chunk)).trim());
  }

  const translated = parts.join(" ");
  cache.set(text, translated);
  return translated;
}

async function translateReadme(): Promise<void> {
  if (!article || mode !== "idle") return;

  const api = translationApi.Translator;
  if (!api?.create || !api.availability) {
    showStatus("当前浏览器不支持内置翻译，请升级到 Chrome 138 及以上版本");
    return;
  }

  const run = generation;
  const texts = collectTextNodes(article);
  if (!texts.length) {
    showStatus("没有找到可翻译的文本");
    return;
  }

  const sample = texts
    .map((entry) => entry.text)
    .join("\n")
    .slice(0, 4000);
  const sourceLanguage = guessLanguage(sample);
  if (sourceLanguage.startsWith("zh")) {
    showStatus("README 已是中文，无需翻译");
    return;
  }

  setMode("loading", "准备中…");

  try {
    if (!translator) {
      const pair = await pickLanguagePair(api, sourceLanguage);
      if (run !== generation) return;
      if (!pair) {
        showStatus("浏览器暂不支持该语言翻译为中文");
        setMode("idle", "翻译");
        return;
      }
      translator = await createTranslator(api, pair, run);
      if (run !== generation) return;
    }

    entries = texts;
    const cache = new Map<string, string>();
    setMode("translating", "翻译中 0%");

    for (let index = 0; index < texts.length; index++) {
      if (run !== generation) return;

      const entry = texts[index];
      const translated = await translateText(entry.text, cache);
      if (entry.node.isConnected) {
        const leading = entry.original.match(/^\s*/)?.[0] ?? "";
        const trailing = entry.original.match(/\s*$/)?.[0] ?? "";
        entry.node.nodeValue = `${leading}${translated}${trailing}`;
      }

      if (button) {
        const percent = Math.round(((index + 1) / texts.length) * 100);
        button.textContent = `翻译中 ${percent}%`;
      }
    }

    if (run !== generation) return;
    setMode("translated", "显示原文");
    showStatus(`已翻译 ${texts.length} 段文本，点击按钮恢复原文`);
  } catch (error) {
    if (run !== generation) return;
    console.warn("[GitHub Helper] README 翻译失败", error);
    destroyTranslator();
    showStatus(describeError(error));
    const translated = entries.length > 0;
    setMode(translated ? "translated" : "idle", translated ? "显示原文" : "翻译");
  }
}

function scheduleRefresh(): void {
  if (!enabled) return;
  window.clearTimeout(refreshTimer);
  refreshTimer = window.setTimeout(refresh, REFRESH_DEBOUNCE);
}

function refresh(): void {
  refreshTimer = 0;
  if (!enabled) return;

  const next = findArticle();
  if (!next) {
    if (article) unmount();
    return;
  }

  if (shouldSkip(next)) {
    if (article) unmount();
    return;
  }

  if (next !== article) {
    unmount();
    generation++;
    article = next;
    mount(next);
    observeArticle(next);
    return;
  }

  if (!root || !root.isConnected) attach(next);
}

function observeArticle(target: HTMLElement): void {
  articleObserver?.disconnect();
  articleObserver = new MutationObserver(() => {
    if (!enabled) return;
    if (!root || !root.isConnected) scheduleRefresh();
  });

  articleObserver.observe(target, { childList: true });
  const container = findReadmeBox(target);
  if (container !== target) articleObserver.observe(container, { childList: true });
}

function startBodyObserver(): void {
  if (bodyObserver || !document.body) return;

  bodyObserver = new MutationObserver(() => {
    if (!enabled) return;
    if (!article || !article.isConnected) scheduleRefresh();
  });
  bodyObserver.observe(document.body, { childList: true });
}

function registerGlobalListeners(): void {
  document.addEventListener("turbo:load", scheduleRefresh);
  document.addEventListener("turbo:render", scheduleRefresh);
  window.addEventListener("popstate", scheduleRefresh);

  if (document.body) {
    startBodyObserver();
  } else {
    document.addEventListener("DOMContentLoaded", startBodyObserver, { once: true });
  }
}

function unregisterGlobalListeners(): void {
  document.removeEventListener("turbo:load", scheduleRefresh);
  document.removeEventListener("turbo:render", scheduleRefresh);
  window.removeEventListener("popstate", scheduleRefresh);
  document.removeEventListener("DOMContentLoaded", startBodyObserver);

  bodyObserver?.disconnect();
  bodyObserver = null;

  window.clearTimeout(refreshTimer);
  refreshTimer = 0;
}

export function apply(): void {
  if (started) return;

  started = true;
  enabled = true;
  registerGlobalListeners();
  scheduleRefresh();
}

export function remove(): void {
  if (!started) return;

  enabled = false;
  started = false;
  unregisterGlobalListeners();
  unmount();
  document.getElementById(STYLE_ID)?.remove();
}