/**
 * GitHub Helper - 扩展检测
 * 作者：Aurorp1g
 * 基于 chrome.management 的 hostPermissions 判断扩展是否会在 GitHub 页面运行。
 */

const GITHUB_DOMAINS = ["github.com", "githubstatus.com", "github.io"];

export interface GitHubExtension {
  id: string;
  name: string;
  description: string;
  iconUrl: string | null;
  enabled: boolean;
  blocked: boolean;
}

export async function listGitHubExtensions(
  blockedIds: string[]
): Promise<GitHubExtension[]> {
  const items = await chrome.management.getAll();
  const result: GitHubExtension[] = [];

  for (const info of items) {
    if (info.type !== "extension") continue;
    if (info.id === chrome.runtime.id) continue;

    const blocked = blockedIds.includes(info.id);
    const runsOnGitHub = info.enabled && extensionTargetsGitHub(info);
    if (!blocked && !runsOnGitHub) continue;

    result.push({
      id: info.id,
      name: info.name || info.shortName || info.id,
      description: info.description ?? "",
      iconUrl: pickIcon(info),
      enabled: info.enabled,
      blocked,
    });
  }

  return result.sort((a, b) => a.name.localeCompare(b.name, "zh-Hans-CN"));
}

export function extensionTargetsGitHub(
  info: chrome.management.ExtensionInfo
): boolean {
  return info.hostPermissions.some(patternTargetsGitHub);
}

export function patternTargetsGitHub(pattern: string): boolean {
  if (pattern === "<all_urls>") return true;

  const separator = pattern.indexOf("://");
  if (separator === -1) return false;

  const scheme = pattern.slice(0, separator).toLowerCase();
  if (scheme !== "*" && scheme !== "https") return false;

  const rest = pattern.slice(separator + 3);
  const slash = rest.indexOf("/");
  const host = (slash === -1 ? rest : rest.slice(0, slash)).toLowerCase();
  if (!host) return false;

  return hostTargetsGitHub(host);
}

function hostTargetsGitHub(host: string): boolean {
  if (host === "*") return true;
  const base = host.startsWith("*.") ? host.slice(2) : host;
  return GITHUB_DOMAINS.some(
    domain => base === domain || base.endsWith(`.${domain}`)
  );
}

function pickIcon(info: chrome.management.ExtensionInfo): string | null {
  const icons = info.icons;
  if (!icons || icons.length === 0) return null;
  let best = icons[0];
  for (const icon of icons) {
    if (icon.size > best.size) best = icon;
  }
  return best.url || null;
}