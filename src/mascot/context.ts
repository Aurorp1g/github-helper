/**
 * GitHub Helper - 看板娘页面上下文识别
 * 作者：Aurorp1g
 *
 * 全部读取本地 DOM 与系统时间，不发起任何网络请求。
 */

export type PageKind =
  | "dashboard"
  | "repo"
  | "issues"
  | "issue"
  | "pulls"
  | "pull"
  | "commits"
  | "commit"
  | "code"
  | "releases"
  | "profile"
  | "search"
  | "notifications"
  | "settings"
  | "notfound"
  | "other";

export interface RepoStats {
  owner: string;
  name: string;
  stars: string | null;
  forks: string | null;
  language: string | null;
  openIssues: string | null;
  openPulls: string | null;
}

export interface PageContext {
  kind: PageKind;
  repo: RepoStats | null;
  hour: number;
  weekday: number;
  isWeekend: boolean;
  isLateNight: boolean;
  isWorkHours: boolean;
}

const RESERVED_ROOTS = new Set([
  "settings",
  "notifications",
  "search",
  "explore",
  "topics",
  "trending",
  "collections",
  "sponsors",
  "marketplace",
  "pricing",
  "features",
  "about",
  "login",
  "logout",
  "join",
  "signup",
  "new",
  "organizations",
  "orgs",
  "users",
  "codespaces",
  "copilot",
  "issues",
  "pulls",
  "dashboard",
  "stars",
  "watching",
  "account",
  "apps",
  "enterprise",
  "team",
  "site",
  "contact",
  "security",
  "readme",
  "events",
  "gist",
]);

const NON_REPO_ROOTS = new Set([
  "orgs",
  "users",
  "settings",
  "search",
  "notifications",
  "sponsors",
  "topics",
  "collections",
  "explore",
  "trending",
  "apps",
  "marketplace",
  "pricing",
  "login",
  "join",
  "signup",
  "new",
  "account",
  "dashboard",
  "codespaces",
  "copilot",
  "security",
  "enterprise",
  "team",
]);

const LANGUAGE_SELECTORS = [
  '.repository-lang-stats .language .percent',
  '[itemprop="programmingLanguage"]',
  '.languages-list .language-name',
];

function detectKind(segments: string[]): PageKind {
  if (segments.length === 0) return "dashboard";

  const root = segments[0];
  if (root === "search") return "search";
  if (root === "notifications") return "notifications";
  if (root === "settings") return "settings";

  if (segments.length === 1) {
    return RESERVED_ROOTS.has(root) ? "other" : "profile";
  }

  if (NON_REPO_ROOTS.has(root)) return "other";

  const rest = segments.slice(2);
  const head = rest[0];
  if (!head) return "repo";

  switch (head) {
    case "issues":
      return rest.length >= 2 && /^\d+$/.test(rest[1]) ? "issue" : "issues";
    case "pull":
      return rest.length >= 2 && /^\d+$/.test(rest[1]) ? "pull" : "other";
    case "pulls":
      return "pulls";
    case "commit":
      return "commit";
    case "commits":
      return "commits";
    case "blob":
    case "tree":
      return "code";
    case "releases":
    case "tags":
      return "releases";
    default:
      return "other";
  }
}

function isNotFoundPage(): boolean {
  if (document.querySelector(".error-404")) return true;
  return /404|page not found/i.test(document.title);
}

function pickCounter(selectors: string[]): string | null {
  for (const selector of selectors) {
    const element = document.querySelector(selector);
    if (!element) continue;
    const title = element.getAttribute("title");
    const text = element.textContent;
    const value = (title ?? text ?? "").trim().replace(/\s+/g, " ");
    if (value) return value;
  }
  return null;
}

function pickText(selectors: string[]): string | null {
  for (const selector of selectors) {
    const element = document.querySelector(selector);
    const text = element?.textContent?.trim().replace(/\s+/g, " ");
    if (text) return text;
  }
  return null;
}

function readRepoNwo(segments: string[]): [string, string] | null {
  const meta = document.querySelector('meta[name="octolytics-dimension-repository_nwo"]');
  const content = meta?.getAttribute("content");
  if (content && content.includes("/")) {
    const parts = content.split("/");
    if (parts[0] && parts[1]) return [parts[0], parts[1]];
  }
  if (segments.length >= 2 && !NON_REPO_ROOTS.has(segments[0])) {
    return [segments[0], segments[1]];
  }
  return null;
}

function readRepoStats(segments: string[]): RepoStats | null {
  const nwo = readRepoNwo(segments);
  if (!nwo) return null;

  return {
    owner: nwo[0],
    name: nwo[1],
    stars: pickCounter(["#repo-stars-counter-star", "a[href$='/stargazers'] .Counter"]),
    forks: pickCounter(["#repo-network-counter", "a[href$='/forks'] .Counter"]),
    language: pickText(LANGUAGE_SELECTORS),
    openIssues: pickCounter(["#issues-repo-tab-count"]),
    openPulls: pickCounter(["#pull-requests-repo-tab-count"]),
  };
}

export function detectPageContext(): PageContext {
  const segments = window.location.pathname.split("/").filter(Boolean);
  let kind = detectKind(segments);
  if (kind === "other" && isNotFoundPage()) kind = "notfound";

  const now = new Date();
  const hour = now.getHours();
  const weekday = now.getDay();
  const isWeekend = weekday === 0 || weekday === 6;

  const repo =
    segments.length >= 2 && !NON_REPO_ROOTS.has(segments[0])
      ? readRepoStats(segments)
      : null;

  return {
    kind,
    repo,
    hour,
    weekday,
    isWeekend,
    isLateNight: hour >= 0 && hour < 5,
    isWorkHours: hour >= 9 && hour < 18 && !isWeekend,
  };
}