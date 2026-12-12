/**
 * GitHub Helper - 界面中文化引擎
 * 作者：Aurorp1g
 */
import I18N from "./locals.js";

interface PageConfig {
  currentPageType: string;
  currentPath: string;
  titleStaticDict: Record<string, string>;
  titleRegexpRules: Array<[string | RegExp, string]>;
  staticDict: Record<string, string>;
  regexpRules: Array<[string | RegExp, string]>;
  ignoreMutationSelectors: string;
  ignoreSelectors: string;
  characterData: boolean;
  transSelectors: Array<[string, string]>;
}

interface FeatureSet {
  enable_translation: boolean;
  enable_onurlchange: boolean;
}

interface StateType {
  featureSet: FeatureSet;
  pageConfig: PageConfig | null;
  currentURL: string;
  mutationObserver: MutationObserver | null;
  urlChangeHandler: ((event: Event) => void) | null;
}

interface ConfigType {
  LANG: string;
  DEV: boolean;
  PAGE_MAP: Record<string, string>;
  SPECIAL_SITES: string[];
  OBSERVER_CONFIG: MutationObserverInit;
}

interface UrlChangeEvent extends Event {
  // 浏览器地址变化事件
}

declare global {
  interface Window {
    onurlchange: ((event: UrlChangeEvent) => void) | null;
  }
}

/* =========================== 全局配置常量 =========================== */
const CONFIG: ConfigType = {
  LANG: 'zh-CN',
  DEV: false,
  PAGE_MAP: {
    'gist.github.com': 'gist',
    'www.githubstatus.com': 'status',
    'skills.github.com': 'skills',
    'education.github.com': 'education'
  },
  SPECIAL_SITES: ['gist', 'status', 'skills', 'education'],
  OBSERVER_CONFIG: {
    childList: true,
    subtree: true,
    characterData: true,
    attributeFilter: ['value', 'placeholder', 'aria-label', 'data-confirm']
  }
};

/* =========================== 状态管理器 =========================== */
const State: StateType = {
  featureSet: {
    enable_translation: true,
    enable_onurlchange: false,
  },

  pageConfig: null,
  currentURL: window.location.href,
  mutationObserver: null,
  urlChangeHandler: null,
};

/* =========================== 安全检查 =========================== */

function checkI18NLoaded(): void {
  if (typeof I18N === 'undefined') {
    alert('GitHub Helper：词库文件 locals.js 未加载，扩展无法运行！');
    throw new Error('[GitHub Helper] 词库文件 locals.js 未加载');
  }
}

function safe<T extends (...args: never[]) => unknown>(fn: T, label: string): (...args: Parameters<T>) => ReturnType<T> | undefined {
  return function (this: unknown, ...args: Parameters<T>): ReturnType<T> | undefined {
    try {
      return fn.apply(this, args) as ReturnType<T>;
    } catch (e) {
      console.error(`[GitHub Helper] ${label} 出错:`, e);
    }
    return undefined;
  };
}

/* =========================== 初始化入口 =========================== */
let langObserver: MutationObserver | null = null;

function init(enabled: boolean): void {
  State.featureSet.enable_translation = enabled;
  checkI18NLoaded();
  setupReactGlobalNavTranslation();
  if (enabled) initLangEnv();
  setupInitTrans();
  setupUrlChangeListener();
  setupTurboEvents();
}

function setTranslationEnabled(enabled: boolean): void {
  if (State.featureSet.enable_translation === enabled) return;
  State.featureSet.enable_translation = enabled;

  if (!enabled) {
    State.mutationObserver?.disconnect();
    return;
  }

  updatePageConfig('启用翻译');
  initLangEnv();
  if (State.pageConfig) {
    safe(traverseNode, '启用翻译遍历')(document.body);
  }
  transTitle();
  setupMutationObserver();
  document.dispatchEvent(new Event('turbo:load', { bubbles: true }));
}

function initLangEnv(): void {
  document.documentElement.lang = CONFIG.LANG;
  if (langObserver) return;

  langObserver = new MutationObserver(() => {
    if (!State.featureSet.enable_translation) return;
    if (document.documentElement.lang === "en") {
      document.documentElement.lang = CONFIG.LANG;
    }
  });
  langObserver.observe(document.documentElement, { attributeFilter: ['lang'] });
}

function setupInitTrans(): void {
  function doInitTrans(): void {
    updatePageConfig('首次载入');
    if (State.featureSet.enable_translation && State.pageConfig) {
      safe(traverseNode, '首次遍历')(document.body);
    }
    setupMutationObserver();
  }

  if (document.readyState === 'interactive' || document.readyState === 'complete') {
    doInitTrans();
  } else {
    window.addEventListener('DOMContentLoaded', doInitTrans, { once: true });
  }
}

/* =========================== URL 变化监听 =========================== */
function setupUrlChangeListener(): void {
  if (State.featureSet.enable_onurlchange && window.onurlchange === null) {
    State.urlChangeHandler = function (event: UrlChangeEvent) {
      console.log("URL变化检测 (Tampermonkey onurlchange)", event);
      handleUrlChange();
    };

    window.addEventListener('urlchange', State.urlChangeHandler as EventListener);
    console.log("🛠️ 开发者模式：已启用 onurlchange 事件监听");
  } else {
    // console.log("当前环境不支持 onurlchange 事件，使用传统URL检测方式");
  }
}

function handleUrlChange(): void {
  const currentURL = window.location.href;

  if (currentURL === State.currentURL) return;

  State.currentURL = currentURL;
  updatePageConfig("URL变化 (onurlchange)");

  if (State.mutationObserver) {
    State.mutationObserver.disconnect();
  }

  if (State.pageConfig) {
    safe(traverseNode, 'URL变化遍历')(document.body);
  }

  setupMutationObserver();
}

/* =========================== Turbo 事件 =========================== */
function setupTurboEvents(): void {
  document.addEventListener('turbo:load', handleTurboLoad);
}

function handleTurboLoad(): void {
  if (!State.pageConfig) return;

  transTitle();
  transBySelector();
}

/* =========================== 页面配置管理 =========================== */

function updatePageConfig(trigger: string): void {
  const newType = detectPageType();
  if (!newType) {
    State.pageConfig = null;
  } else if (newType !== State.pageConfig?.currentPageType) {
    State.pageConfig = buildPageConfig(newType);
  }
  // console.log(`【Debug】${trigger}触发, 页面类型为 ${State.pageConfig?.currentPageType}`);
}

function buildPageConfig(pageType: string): PageConfig {
  const locale = I18N[CONFIG.LANG] as Record<string, Record<string, unknown>> | undefined;
  const pageLocale = locale?.[pageType] as Record<string, unknown> | undefined;
  const publicLocale = locale?.public as Record<string, unknown> | undefined;

  return {
    currentPageType: pageType,
    currentPath: window.location.pathname,
    titleStaticDict: (pageLocale?.title as { static?: Record<string, string> })?.static || {},
    titleRegexpRules: (pageLocale?.title as { regexp?: Array<[string | RegExp, string]> })?.regexp || [],
    staticDict: {
      ...(publicLocale?.static as Record<string, string> || {}),
      ...(pageLocale?.static as Record<string, string> || {})
    },
    regexpRules: [
      ...(pageLocale?.regexp as Array<[string | RegExp, string]> || []),
      ...(publicLocale?.regexp as Array<[string | RegExp, string]> || [])
    ],
    ignoreMutationSelectors: [
      ...(I18N.conf.ignoreMutationSelectorPage['*'] || []),
      ...(I18N.conf.ignoreMutationSelectorPage[pageType] || [])
    ].join(', '),
    ignoreSelectors: [
      ...(I18N.conf.ignoreSelectorPage['*'] || []),
      ...(I18N.conf.ignoreSelectorPage[pageType] || [])
    ].join(', '),
    characterData: (I18N.conf.characterDataPage || []).includes(pageType),
    transSelectors: [
      ...(publicLocale?.selector as Array<[string, string]> || []),
      ...(pageLocale?.selector as Array<[string, string]> || [])
    ],
  };
}

/* =========================== 页面类型检测 =========================== */

/**
 * 根据 pathname 兜底判断当前路径是否属于仓库页面。
 *
 * 正常情况下页面类型优先依赖 `analytics-location` meta 标签；但该标签
 * 在内容脚本以 `document_start` 注入时可能尚未解析（或个别页面缺失），
 * 此时 metaLocation 为空，仅靠 meta 无法识别仓库根路径 `/user/repo`。
 * 这里利用 URL 本身即可获取的 pathname 作为兜底信号。
 */
function isRepositoryPath(pathname: string): boolean {
  const segments = pathname.split('/').filter(Boolean);
  if (segments.length < 2) return false;

  // 已知的非仓库路径（登录、设置、组织、个人主页等）交由
  // rePagePath / rePagePathOrg 规则处理，避免误判为仓库。
  if (I18N.conf.rePagePath.test(pathname)) return false;
  if (I18N.conf.rePagePathOrg.test(pathname)) return false;

  // 两段路径（/user/repo）即仓库根路径；更深的路径交给仓库子页面规则判定。
  return segments.length === 2 || I18N.conf.rePagePathRepo.test(pathname);
}

function detectPageType(): string | false {
  const url = new URL(window.location.href);
  const { PAGE_MAP, SPECIAL_SITES } = CONFIG;
  const { hostname, pathname } = url;

  const site = PAGE_MAP[hostname] || 'github';
  const body = document.body;
  const head = document.head;
  const isLogin = !!body?.classList.contains("logged-in");
  const metaLocation = head?.querySelector('meta[name="analytics-location"]')?.getAttribute('content') || '';

  const isSession = !!body?.classList.contains("session-authentication");
  const isHomepage = pathname === '/' && site === 'github';
  const isProfile = !!body?.classList.contains("page-profile") || metaLocation === '/<user-name>';
  const isOrgPath = /^\/(?:orgs|organizations)/.test(pathname);
  const isRepository = /\/<user-name>\/<repo-name>/.test(metaLocation)
    || (!isOrgPath && isRepositoryPath(pathname));
  const isOrganization = /\/<org-login>/.test(metaLocation) || isOrgPath;

  let pageType: string | false;

  switch (true) {
    case isSession:
      pageType = 'session-authentication';
      break;
    case SPECIAL_SITES.includes(site):
      pageType = site;
      break;
    case isProfile: {
      const tabParam = new URLSearchParams(url.search).get('tab');
      pageType = pathname.includes('/stars') ? 'page-profile/stars'
        : tabParam ? `page-profile/${tabParam}`
          : 'page-profile';
      break;
    }
    case isHomepage:
      pageType = isLogin ? 'dashboard' : 'homepage';
      break;
    case isRepository: {
      const repoMatch = pathname.match(I18N.conf.rePagePathRepo);
      pageType = repoMatch ? `repository/${repoMatch[1]}` : 'repository';
      break;
    }
    case isOrganization: {
      const orgMatch = pathname.match(I18N.conf.rePagePathOrg);
      pageType = orgMatch ? `orgs/${orgMatch[1] || orgMatch.slice(-1)[0]}` : 'orgs';
      break;
    }
    default: {
      const pathMatch = pathname.match(I18N.conf.rePagePath);
      pageType = pathMatch ? (pathMatch[1] || pathMatch.slice(-1)[0]) : false;
    }
  }

  if (pageType === false || !(I18N[CONFIG.LANG] as Record<string, unknown>)?.[pageType]) {
    const reason = pageType === false
      ? '路径未匹配任何页面规则'
      : `词库中缺少 "${pageType}" 的翻译`;
    console.warn('[i18n] %s', reason, {
      url: window.location.href,
      hostname,
      pathname,
      site,
      pageType,
      isLogin,
      metaLocation
    });
    return false;
  }

  return pageType;
}

/* =========================== React 新版头部翻译补丁 =================== */
function isReactGlobalNavPortalNode(node: Node | null | undefined): boolean {
  if (!node) return false;
  const element = (node.nodeType === 1 ? node : node.parentElement) as HTMLElement | null;
  if (!element) return false;
  const portalRoot = element.closest?.('#__primerPortalRoot__');
  if (!portalRoot) return false;

  const portal = element.closest?.('[data-component="Portal"]')
    || element.querySelector?.('[data-component="Portal"]')
    || portalRoot;
  if (!portal) return false;
  if (portal.matches?.('#search-suggestions-dialog')
    || portal.querySelector?.('#search-suggestions-dialog')) return true;

  const referenceAttributes = ['aria-labelledby', 'aria-describedby', 'aria-controls', 'aria-owns'];
  const referenceElements = [
    portal,
    ...Array.from(portal.querySelectorAll?.(
      referenceAttributes.map(attr => `[${attr}]`).join(', ')
    ) || []),
  ];

  for (const referenceElement of referenceElements) {
    for (const attribute of referenceAttributes) {
      const ids = referenceElement.getAttribute?.(attribute)?.split(/\s+/) || [];
      if (ids.some(id => document.getElementById(id)?.closest?.('header.GlobalNav'))) {
        return true;
      }
    }
  }

  const portalIds = new Set<string>([
    portal.id,
    ...Array.from(portal.querySelectorAll?.('[id]') || [], (item: Element) => item.id),
  ].filter(Boolean));
  if (portalIds.size) {
    const headerReferences = document.querySelectorAll(
      'header.GlobalNav [aria-describedby], header.GlobalNav [aria-controls], header.GlobalNav [aria-owns]'
    );
    for (const headerReference of headerReferences) {
      for (const attribute of ['aria-describedby', 'aria-controls', 'aria-owns']) {
        const ids = headerReference.getAttribute(attribute)?.split(/\s+/) || [];
        if (ids.some(id => portalIds.has(id))) return true;
      }
    }
  }

  const hasControlledSurface = portal.matches?.('[role="menu"], [role="dialog"], [role="tooltip"]')
    || portal.querySelector?.('[role="menu"], [role="dialog"], [role="tooltip"]');
  return !!hasControlledSurface
    && !!(document.activeElement as HTMLElement | null)?.closest?.('header.GlobalNav, qbsearch-input');
}

function setupReactGlobalNavTranslation(): void {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;

  const labels: Record<string, string> = I18N.conf.reactGlobalNavLabels || {};

  const dataContentLabelSelector = 'header.GlobalNav [data-component="text"][data-content]';
  const controlledSurfaceSelector = [
    'header.GlobalNav',
    '#__primerPortalRoot__ [role="menu"]',
    '#__primerPortalRoot__ [role="dialog"]',
    '#__primerPortalRoot__ [role="tooltip"]',
  ].join(', ');
  const portalSurfaceSelector = '#__primerPortalRoot__ [role="menu"], #__primerPortalRoot__ [role="dialog"], #__primerPortalRoot__ [role="tooltip"]';
  const searchSurfaceSelector = 'qbsearch-input';
  const searchModuleSelector = 'header.GlobalNav [class*="Search-module__"]';
  const unsafeTextSelector = [
    'textarea',
    '[contenteditable="true"]',
    'code',
    'pre',
    'kbd',
    'svg',
    'img',
    'canvas',
    'video',
  ].join(', ');
  const searchSelector = `${searchModuleSelector}, ${searchSurfaceSelector}, #__primerPortalRoot__ [role="dialog"]`;
  const translatableAttributeNames = ['title', 'aria-label', 'data-visible-text', 'placeholder'];

  const reactGlobalNavIdleMs = 700;
  const reactGlobalNavRetryMs = 400;

  let timer: number | undefined;
  let headerObserver: MutationObserver | null = null;
  let lastReactGlobalNavMutationAt = Date.now();
  let lastReactGlobalNavPortalMutationAt = Date.now();
  const observedSurfaces = new WeakSet<Node>();

  function isReactGlobalNavSearchActive(): boolean {
    const active = document.activeElement;
    return !!(active as HTMLElement | null)?.closest?.(searchSelector)
      || !!document.querySelector('#__primerPortalRoot__ [role="dialog"]');
  }

  function isReactGlobalNavSurfaceIdle(surfaceType: string = 'header'): boolean {
    const lastMutationAt = surfaceType === 'portal'
      ? lastReactGlobalNavPortalMutationAt
      : lastReactGlobalNavMutationAt;
    return Date.now() - lastMutationAt >= reactGlobalNavIdleMs;
  }

  function canTranslateReactGlobalNavHeader(): boolean {
    return document.readyState === 'complete'
      && isReactGlobalNavSurfaceIdle('header')
      && !isReactGlobalNavSearchActive();
  }

  function findStaticGlobalNavLabel(source: string): string | null {
    if (!State.featureSet.enable_translation) return null;
    const locale = I18N["zh-CN"] as Record<string, Record<string, unknown>> | undefined;
    if (!locale) return null;

    for (const section of Object.values(locale)) {
      const label = (section?.static as Record<string, string>)?.[source];
      if (typeof label === 'string' && label && label !== source) {
        return label;
      }
    }

    return null;
  }

  function findRegexpGlobalNavLabel(source: string): string | null {
    if (!State.featureSet.enable_translation) return null;
    const locale = I18N["zh-CN"] as Record<string, Record<string, unknown>> | undefined;
    if (!locale) return null;

    for (const section of Object.values(locale)) {
      for (const rule of (section?.regexp as Array<[string | RegExp, string]>) || []) {
        const [pattern, replacement] = rule;
        const match = source.match(pattern);
        if (!match || match.index !== 0 || match[0] !== source) continue;

        const label = source.replace(pattern, replacement);
        if (label !== source) return label;
      }
    }

    return null;
  }

  function resolveReactGlobalNavLabel(source: string): string | undefined {
    return labels[source] || findStaticGlobalNavLabel(source) || findRegexpGlobalNavLabel(source) || undefined;
  }

  function normalizeReactGlobalNavText(text: string | undefined | null): string {
    return text?.replace(/\s+/g, ' ').trim() || '';
  }

  function translateReactGlobalNavText(text: string | undefined | null): string | null {
    const source = normalizeReactGlobalNavText(text);
    return source ? resolveReactGlobalNavLabel(source) || null : null;
  }

  function translateReactGlobalNavElement(element: HTMLElement, source?: string | null): void {
    const label = translateReactGlobalNavText(source ?? element.textContent);
    if (label && element.textContent !== label) {
      element.textContent = label;
    }
  }

  function shouldSkipReactGlobalNavNode(node: Node): boolean {
    const element = (node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement) as HTMLElement | null;
    if (!element) return true;
    if (element.closest?.(unsafeTextSelector)) return true;
    if (element.closest?.(searchSurfaceSelector)) return true;
    return false;
  }

  function translateReactGlobalNavAttributes(element: Element): void {
    translatableAttributeNames.forEach(attributeName => {
      const value = element.getAttribute?.(attributeName);
      const label = translateReactGlobalNavText(value);
      if (label && value !== label) {
        element.setAttribute(attributeName, label);
      }
    });
  }

  function translateReactGlobalNavTextNode(node: Text): void {
    const label = translateReactGlobalNavText(node.data);
    if (label) {
      node.data = node.data.replace(node.data.trim(), label);
    }
  }

  function translateReactGlobalNavSurface(surface: Node): void {
    if (!surface || shouldSkipReactGlobalNavNode(surface)) return;

    if (surface.nodeType === Node.ELEMENT_NODE) {
      translateReactGlobalNavAttributes(surface as Element);
    }

    const walker = document.createTreeWalker(
      surface,
      NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT,
      {
        acceptNode(node: Node): number {
          return shouldSkipReactGlobalNavNode(node)
            ? NodeFilter.FILTER_REJECT
            : NodeFilter.FILTER_ACCEPT;
        }
      }
    );

    let node: Node | null;
    while ((node = walker.nextNode())) {
      if (node.nodeType === Node.ELEMENT_NODE) {
        translateReactGlobalNavAttributes(node as Element);
      } else if (node.nodeType === Node.TEXT_NODE) {
        translateReactGlobalNavTextNode(node as Text);
      }
    }
  }

  function translateReactGlobalNavHeader(): boolean {
    const header = document.querySelector('header.GlobalNav');
    if (!header) return true;
    if (!canTranslateReactGlobalNavHeader()) return false;

    document.querySelectorAll(dataContentLabelSelector).forEach(element => {
      if (!shouldSkipReactGlobalNavNode(element)) {
        translateReactGlobalNavElement(element as HTMLElement, element.getAttribute('data-content'));
      }
    });
    translateReactGlobalNavSearchButton();
    translateReactGlobalNavSurface(header);

    return true;
  }

  function isReactGlobalNavSearchPortal(surface: Element): boolean {
    return surface.matches?.('[role="dialog"]') || false
      || !!surface.querySelector?.('#search-suggestions-dialog, qbsearch-input, [role="dialog"]');
  }

  function translateReactGlobalNavPortals(): boolean {
    const surfaces = Array.from(document.querySelectorAll(portalSurfaceSelector))
      .filter(el => isReactGlobalNavPortalNode(el));
    if (!surfaces.length) return true;

    let searchPortalPending = false;
    surfaces.forEach(surface => {
      if (isReactGlobalNavSearchPortal(surface) && !isReactGlobalNavSurfaceIdle('portal')) {
        searchPortalPending = true;
        return;
      }
      translateReactGlobalNavSurface(surface);
    });

    return !searchPortalPending;
  }

  function translateReactGlobalNavSearchButton(): void {
    const placeholder = document.querySelector('header.GlobalNav [class*="Search-module__placeholder__"]');
    if (!placeholder) return;
    const text = placeholder.textContent;
    const label = translateReactGlobalNavText(text);
    if (label && placeholder.textContent !== label) {
      placeholder.textContent = label;
    }
  }

  function translateReactGlobalNavSearchDialog(): void {
    const dialog = document.querySelector('#search-suggestions-dialog');
    if (!dialog) return;
    const header = document.getElementById('search-suggestions-dialog-header');
    if (header) {
      const label = translateReactGlobalNavText(header.textContent);
      if (label) header.textContent = label;
    }
    dialog.querySelectorAll('.ActionList-sectionDivider-title').forEach(el => {
      const label = translateReactGlobalNavText(el.textContent);
      if (label) el.textContent = label;
    });
    dialog.querySelectorAll('.search-feedback-prompt a, .search-feedback-prompt button').forEach(el => {
      const label = translateReactGlobalNavText(el.textContent);
      if (label) el.textContent = label;
    });
  }

  function translateReactGlobalNavLabels(options: { requireSettledHeader?: boolean } = { requireSettledHeader: true }): void {
    if (!State.featureSet.enable_translation) return;
    observeReactGlobalNav();
    translateReactGlobalNavSearchDialog();

    const headerTranslated = translateReactGlobalNavHeader();
    const portalsTranslated = translateReactGlobalNavPortals();

    if ((options.requireSettledHeader && !headerTranslated) || !portalsTranslated) {
      scheduleReactGlobalNavTranslation(reactGlobalNavRetryMs, options);
    }
  }

  function scheduleReactGlobalNavTranslation(delay: number = 800, options: { requireSettledHeader?: boolean } = {}): void {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => translateReactGlobalNavLabels(options), delay);
  }

  function scheduleReactGlobalNavSeries(): void {
    [800, 1600, 3000].forEach(delay => {
      window.setTimeout(translateReactGlobalNavLabels, delay);
    });
  }

  function recordReactGlobalNavMutation(surface: Node | null): void {
    if (!surface) return;
    const el = surface as Element;
    if (el.id === '__primerPortalRoot__' || el.closest?.('#__primerPortalRoot__')) {
      lastReactGlobalNavPortalMutationAt = Date.now();
      return;
    }

    lastReactGlobalNavMutationAt = Date.now();
  }

  function observeReactGlobalNav(): void {
    if (!headerObserver) {
      headerObserver = new MutationObserver(mutations => {
        if (!State.featureSet.enable_translation) return;
        mutations.forEach(mutation => recordReactGlobalNavMutation(mutation.target));
        translateReactGlobalNavPortals();
        scheduleReactGlobalNavTranslation(reactGlobalNavRetryMs, { requireSettledHeader: true });
      });
    }

    [
      document.querySelector('header.GlobalNav'),
      document.querySelector('#__primerPortalRoot__'),
    ].forEach(surface => {
      if (!surface || observedSurfaces.has(surface)) return;

      observedSurfaces.add(surface);
      recordReactGlobalNavMutation(surface);
      headerObserver!.observe(surface, {
        childList: true,
        subtree: true,
        characterData: true,
      });
    });
  }

  function startReactGlobalNavTranslation(): void {
    observeReactGlobalNav();
    scheduleReactGlobalNavSeries();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', startReactGlobalNavTranslation, { once: true });
  } else {
    startReactGlobalNavTranslation();
  }

  window.addEventListener('turbo:load', scheduleReactGlobalNavSeries);
  window.addEventListener('urlchange', scheduleReactGlobalNavSeries);

  ['click', 'focusin', 'focusout', 'pointerover'].forEach(evt => {
    document.addEventListener(evt, () => scheduleReactGlobalNavTranslation(reactGlobalNavRetryMs, { requireSettledHeader: true }), true);
  });
}

/* =========================== MutationObserver =========================== */

function setupMutationObserver(): void {
  let previousURL = window.location.href;

  if (State.mutationObserver) {
    State.mutationObserver.disconnect();
  }

  State.mutationObserver = new MutationObserver(
    safe((mutations: MutationRecord[]) => {
      const currentURL = window.location.href;
      if (!State.urlChangeHandler && currentURL !== previousURL) {
        previousURL = currentURL;
        State.currentURL = currentURL;
        updatePageConfig("URL变化 (MutationObserver)");
      }

      if (State.pageConfig) {
        processMutations(mutations);
      }
    }, 'MutationObserver')
  );

  State.mutationObserver.observe(document.body, CONFIG.OBSERVER_CONFIG);
}

function shouldIgnoreMutationNode(node: Node): boolean {
  const element = (node?.nodeType === Node.ELEMENT_NODE ? node : node?.parentElement) as HTMLElement | null;
  if (!element) return true;

  const ignoredSelectors = State.pageConfig?.ignoreMutationSelectors;
  if (ignoredSelectors && element.closest?.(ignoredSelectors)) return true;

  return isReactGlobalNavPortalNode(element);
}

function processMutations(mutations: MutationRecord[]): void {
  if (!State.featureSet.enable_translation) return;
  const nodesToProcess = new Set<Node>();

  mutations.forEach(({ target, addedNodes, type }) => {
    if (type === 'childList' && addedNodes.length > 0) {
      addedNodes.forEach(node => {
        if (!shouldIgnoreMutationNode(node)) {
          nodesToProcess.add(node);
        }
      });
    } else if (type === 'attributes') {
      if (!shouldIgnoreMutationNode(target)) {
        nodesToProcess.add(target);
      }
    } else if (type === 'characterData' && State.pageConfig?.characterData) {
      if (!shouldIgnoreMutationNode(target)) {
        nodesToProcess.add(target);
      }
    }
  });

  const topNodes = new Set<Node>();
  nodesToProcess.forEach(node => {
    let ancestor: Node | null = node.parentElement;
    let hasAncestor = false;
    while (ancestor) {
      if (nodesToProcess.has(ancestor)) {
        hasAncestor = true;
        return;
      }
      ancestor = ancestor.parentElement;
    }
    if (!hasAncestor) {
      topNodes.add(node);
    }
  });

  if (CONFIG.DEV) console.log("DOM变化(已过滤)", topNodes);

  topNodes.forEach(node => {
    traverseNode(node);
  });
}

/* =========================== DOM 遍历与节点处理 =========================== */
function traverseNode(rootNode: Node): void {
  const start = performance.now();

  if (rootNode.nodeType === Node.TEXT_NODE) {
    handleTextNode(rootNode as Text);
    return;
  }

  const treeWalker = document.createTreeWalker(
    rootNode,
    NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT,
    {
      acceptNode(node: Node): number {
        if (node.nodeType === Node.ELEMENT_NODE
          && State.pageConfig?.ignoreSelectors
          && (node as Element).matches(State.pageConfig.ignoreSelectors)) {
          return NodeFilter.FILTER_REJECT;
        }
        return NodeFilter.FILTER_ACCEPT;
      }
    }
  );

  let currentNode: Node | null;
  while ((currentNode = treeWalker.nextNode())) {
    if (currentNode.nodeType === Node.ELEMENT_NODE) {
      handleElementNode(currentNode as Element);
    } else if (currentNode.nodeType === Node.TEXT_NODE) {
      handleTextNode(currentNode as Text);
    }
  }

  const duration = performance.now() - start;
  if (duration > 10) {
    console.log(`[GitHub Helper] 界面中文化已启用`);
    console.log(`节点遍历耗时: ${duration.toFixed(2)}ms`);
  }
}

function handleTextNode(node: Text): void {
  if (!State.featureSet.enable_translation) return;
  if (node.length > 500) return;
  transElementAttrs(node, 'data');
}

function handleElementNode(node: Element): void {
  if (!State.featureSet.enable_translation) return;
  const tag = node.tagName;

  if (tag === "RELATIVE-TIME") {
    if ((node as unknown as { shadowRoot?: ShadowRoot }).shadowRoot) {
      transTimeElement((node as unknown as { shadowRoot: ShadowRoot }).shadowRoot);
    }
    return;
  }

  if (tag === "INPUT" || tag === "TEXTAREA") {
    const inputEl = node as HTMLInputElement;
    if (['button', 'submit', 'reset'].includes(inputEl.type)) {
      transElementAttrs(inputEl.dataset, 'confirm');
      transElementAttrs(inputEl, 'value');
    } else {
      transElementAttrs(inputEl, 'placeholder');
    }
    return;
  }

  if (tag === "OPTGROUP") {
    transElementAttrs(node, 'label');
    return;
  }

  if (tag === "BUTTON") {
    transElementAttrs(node, [
      'title',
      'cancelConfirmText'
    ]);
    transElementAttrs((node as HTMLElement).dataset, [
      'confirm',
      'confirmText',
      'confirmCancelText',
      'disableWith',
      'visibleText'
    ]);
  }

  if (tag === "A" || tag === "SPAN") {
    transElementAttrs(node, 'title');
    transElementAttrs((node as HTMLElement).dataset, 'visibleText');
  }

  if (/tooltipped/.test(node.className || '')) {
    transElementAttrs(node, 'ariaLabel');
  }
}

/* =========================== 翻译功能 =========================== */

function transTitle(): void {
  if (!State.pageConfig) return;
  if (!State.featureSet.enable_translation) return;
  const text = document.title;
  let result = State.pageConfig.titleStaticDict[text] || '';

  if (!result) {
    for (const [pattern, replacement] of State.pageConfig.titleRegexpRules) {
      result = text.replace(pattern, replacement);
      if (result !== text) break;
    }
  }

  if (result) {
    document.title = result;
  }
}

function transTimeElement(element: Element | ShadowRoot): void {
  const text = element.textContent;
  if (!text) return;
  const result = text.replace(/^on/, "");
  if (result !== text) {
    element.textContent = result;
  }
}

type TranslatableTarget = Element | Text | DOMStringMap;

function transElementAttr(target: TranslatableTarget, attrName: string): void {
  const record = target as unknown as Record<string, unknown>;
  const text = record[attrName];
  if (typeof text !== 'string' || !text) return;

  const result = transText(text);
  if (result) {
    record[attrName] = result;
  }
}

function transElementAttrs(target: TranslatableTarget, attrs: string | string[]): void {
  const attrList = Array.isArray(attrs) ? attrs : [attrs];
  attrList.forEach(attrName => transElementAttr(target, attrName));
}

function transBySelector(): void {
  if (!State.featureSet.enable_translation) return;
  State.pageConfig?.transSelectors?.forEach(([selector, result]) => {
    const element = document.querySelector(selector);
    if (element) {
      element.textContent = result;
    }
  });
}

function transText(text: string): string | false {
  if (/^[\s0-9]*$/.test(text) ||
    /^[\u4e00-\u9fa5]+$/.test(text) ||
    !/[a-zA-Z,.]/.test(text)) {
    return false;
  }

  const trimmedText = text.trim();
  const cleanedText = trimmedText.replace(/\xa0|[\s]+/g, ' ');

  const result = fetchTransResult(cleanedText);
  if (result && result !== cleanedText) {
    return text.replace(trimmedText, result);
  }

  return false;
}

function fetchTransResult(text: string): string | false {
  if (!State.pageConfig) return false;
  if (!State.featureSet.enable_translation) return false;

  const staticResult = State.pageConfig.staticDict[text];
  if (typeof staticResult === 'string') {
    return staticResult;
  }

  return false;
}

/* =========================== 对外接口 =========================== */
export { init as initI18n, setTranslationEnabled };