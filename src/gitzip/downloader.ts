/**
 * GitHub Helper - GitZip 打包下载核心逻辑
 * 作者：Aurorp1g
 */
import JSZip from "jszip";
import {
  addRuntimeMessageListener,
  isExtensionContextAlive,
  removeRuntimeMessageListener,
  safeSendMessage,
} from "../lib/messaging";
import {
  CONCURRENCY_LIMIT,
  GITHUB_API_BASE,
  GITHUB_RAW_BASE,
  GZP_CANCEL_DOWNLOAD,
  GZP_DOWNLOAD_FILE,
  GZP_DOWNLOAD_STATUS,
  MAX_FILE_COUNT,
  MAX_GITHUB_FILE_SIZE,
} from "./constants";
import { t } from "./messages";
import type {
  DownloadCallbacks,
  DownloadError,
  DownloadProgress,
  DownloadResult,
  DownloadTask,
  GitHubItemInfo,
  GitzipSettings,
  ItemType,
  ScanResult,
  ScannedFile,
} from "./types";

const DEFAULT_TOKEN_ACCESS_MODE = "anonymous";

function sendMessageToBackground<T = any>(message: Record<string, unknown>): Promise<T> {
  return new Promise((resolve, reject) => {
    const sent = safeSendMessage<T>(message, (response, error) => {
      if (error) {
        reject(new Error(error));
        return;
      }
      resolve(response);
    });
    if (!sent) {
      reject(new Error("Extension context invalidated"));
    }
  });
}

function decodeUrlPart(part: string): string {
  try {
    return decodeURIComponent(part);
  } catch {
    return part;
  }
}

interface ParsedUrlParts {
  owner: string;
  repo: string;
  refParts: string[];
  type: ItemType;
}

function parseGitHubUrlParts(href: string): ParsedUrlParts | null {
  let url: URL;
  try {
    url = new URL(href, "https://github.com");
  } catch {
    return null;
  }

  if (url.hostname !== "github.com") return null;

  const parts = url.pathname
    .replace(/^\//, "")
    .split("/")
    .filter(Boolean)
    .map(decodeUrlPart);
  if (parts.length < 2) return null;

  const owner = parts[0];
  const repo = parts[1];
  const seg3 = parts[2];

  if (!seg3) return { owner, repo, refParts: [], type: "dir" };
  if (seg3 !== "tree" && seg3 !== "blob") return null;

  const refParts = parts
    .slice(3)
    .flatMap((part) => part.split("/"))
    .filter(Boolean);
  return { owner, repo, refParts, type: seg3 === "blob" ? "file" : "dir" };
}

export function parseGitHubUrl(href: string): GitHubItemInfo | null {
  const parsed = parseGitHubUrlParts(href);
  if (!parsed) return null;

  const branch = parsed.refParts[0] || "HEAD";
  const path = parsed.refParts.slice(1).join("/");
  return { owner: parsed.owner, repo: parsed.repo, branch, path, type: parsed.type };
}

function selectLongestMatchingRef(
  refNames: string[],
  refParts: string[],
  type: ItemType
): string | null {
  const fullPath = refParts.join("/");
  return (
    refNames
      .filter((refName) => fullPath === refName || fullPath.startsWith(`${refName}/`))
      .filter((refName) => type !== "file" || fullPath.length > refName.length)
      .sort((a, b) => b.length - a.length)[0] || null
  );
}

async function getMatchingRefNames(
  owner: string,
  repo: string,
  namespace: "heads" | "tags",
  firstPart: string,
  signal: AbortSignal,
  githubToken: string,
  tokenAccessMode: string,
  cache: Map<string, Promise<string[]>> | null
): Promise<string[]> {
  const cacheKey = `${owner}/${repo}:${namespace}:${firstPart}`;
  let pending = cache ? cache.get(cacheKey) : undefined;

  if (!pending) {
    const matchingPath = encodeURIFilePath(`${namespace}/${firstPart}`);
    pending = githubFetch<any[]>(
      `/repos/${owner}/${repo}/git/matching-refs/${matchingPath}`,
      signal,
      githubToken,
      tokenAccessMode
    ).then((data) => {
      if (!Array.isArray(data)) {
        throw new Error(`Expected matching Git refs for: ${firstPart}`);
      }
      const prefix = `refs/${namespace}/`;
      return data
        .map((item) => (item && typeof item.ref === "string" ? item.ref : ""))
        .filter((ref) => ref.startsWith(prefix))
        .map((ref) => ref.slice(prefix.length));
    });

    if (cache) cache.set(cacheKey, pending);
  }

  try {
    return await pending;
  } catch (error) {
    if (cache && cache.get(cacheKey) === pending) cache.delete(cacheKey);
    throw error;
  }
}

export async function resolveGitHubUrl(
  href: string,
  signal: AbortSignal,
  githubToken = "",
  tokenAccessMode = DEFAULT_TOKEN_ACCESS_MODE,
  cache: Map<string, Promise<string[]>> | null = null
): Promise<GitHubItemInfo | null> {
  const parsed = parseGitHubUrlParts(href);
  if (!parsed) return null;

  const { owner, repo, refParts, type } = parsed;
  const fallback: GitHubItemInfo = {
    owner,
    repo,
    branch: refParts[0] || "HEAD",
    path: refParts.slice(1).join("/"),
    type,
  };

  if (
    refParts.length === 0 ||
    fallback.branch === "HEAD" ||
    /^[0-9a-f]{7,40}$/i.test(fallback.branch)
  ) {
    return fallback;
  }

  const branchRefs = await getMatchingRefNames(
    owner,
    repo,
    "heads",
    refParts[0],
    signal,
    githubToken,
    tokenAccessMode,
    cache
  );
  let matchedRef = selectLongestMatchingRef(branchRefs, refParts, type);

  if (!matchedRef) {
    const tagRefs = await getMatchingRefNames(
      owner,
      repo,
      "tags",
      refParts[0],
      signal,
      githubToken,
      tokenAccessMode,
      cache
    );
    matchedRef = selectLongestMatchingRef(tagRefs, refParts, type);
  }

  if (!matchedRef) return fallback;

  const fullPath = refParts.join("/");
  return {
    owner,
    repo,
    branch: matchedRef,
    path: fullPath.slice(matchedRef.length).replace(/^\//, ""),
    type,
  };
}

function sanitizeRefForPath(ref: string): string {
  return String(ref || "HEAD").replace(/[\\/]+/g, "-");
}

async function withConcurrency<T>(
  limit: number,
  tasks: Array<() => Promise<T>>
): Promise<T[]> {
  const results: T[] = [];
  let index = 0;

  async function worker(): Promise<void> {
    while (index < tasks.length) {
      const current = index++;
      results[current] = await tasks[current]();
    }
  }

  const workers = Array.from({ length: Math.min(limit, tasks.length) }, () => worker());
  await Promise.all(workers);
  return results;
}

function buildHeaders(
  githubToken = "",
  tokenAccessMode = DEFAULT_TOKEN_ACCESS_MODE,
  accept = "application/vnd.github.v3+json"
): Record<string, string> {
  const headers: Record<string, string> = { Accept: accept };
  if (githubToken && tokenAccessMode === "custom") {
    headers.Authorization = `token ${githubToken}`;
  }
  return headers;
}

const RATE_LIMIT_MAX_WAIT_MS = 10 * 1000;

function delay(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(createAbortError());
      return;
    }
    const onAbort = () => {
      clearTimeout(timer);
      reject(createAbortError());
    };
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    signal.addEventListener("abort", onAbort, { once: true });
  });
}

function isRateLimitedResponse(resp: Response): boolean {
  if (resp.status === 429) return true;
  if (resp.status !== 403) return false;
  const remaining = resp.headers.get("x-ratelimit-remaining");
  return remaining === "0" || resp.headers.get("retry-after") !== null;
}

function parseRateLimitReset(resp: Response): number | null {
  const reset = resp.headers.get("x-ratelimit-reset");
  if (!reset) return null;
  const seconds = Number.parseInt(reset, 10);
  return Number.isFinite(seconds) ? seconds * 1000 : null;
}

function formatResetTime(resetAt: number | null): string {
  if (resetAt === null) return t("downloader.rate_limit_unknown_reset");
  const date = new Date(resetAt);
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

async function githubFetchResponse(
  apiPath: string,
  signal: AbortSignal,
  githubToken = "",
  tokenAccessMode = DEFAULT_TOKEN_ACCESS_MODE,
  accept = "application/vnd.github.v3+json",
  attempt = 0
): Promise<Response> {
  const fullUrl = `${GITHUB_API_BASE}${apiPath}`;
  const headers = buildHeaders(githubToken, tokenAccessMode, accept);

  let resp: Response;
  try {
    resp = await fetch(fullUrl, { headers, signal });
  } catch (e) {
    const err = e as Error;
    if (err.name === "AbortError") throw err;
    throw new Error(`Network error: ${err.message}`);
  }

  if ((resp.status === 429 || resp.status === 403) && isRateLimitedResponse(resp)) {
    const retryAfterHeader = resp.headers.get("retry-after");
    const retryAfterMs = retryAfterHeader ? Number.parseInt(retryAfterHeader, 10) * 1000 : null;
    const resetAt = parseRateLimitReset(resp);
    const waitMs = retryAfterMs ?? (resetAt !== null ? resetAt - Date.now() : null);

    if (waitMs !== null && Number.isFinite(waitMs) && waitMs > 0 && waitMs <= RATE_LIMIT_MAX_WAIT_MS && attempt < 2) {
      await delay(waitMs + 500, signal);
      return githubFetchResponse(apiPath, signal, githubToken, tokenAccessMode, accept, attempt + 1);
    }

    const error: any = new Error(
      githubToken
        ? t("downloader.rate_limited_token", { reset: formatResetTime(resetAt) })
        : t("downloader.rate_limited_anonymous", { reset: formatResetTime(resetAt) })
    );
    error.code = "RATE_LIMITED";
    error.httpStatus = resp.status;
    error.requestPath = apiPath;
    error.retryable = true;
    throw error;
  }

  if (!resp.ok) {
    const text = await resp.text().catch(() => "");
    const error: any = new Error(`GitHub API ${resp.status}: ${text.slice(0, 120)}`);
    error.code =
      resp.status === 429 ? "RATE_LIMITED" : resp.status === 403 ? "ACCESS_DENIED" : "GITHUB_API_ERROR";
    error.httpStatus = resp.status;
    error.requestPath = apiPath;
    error.retryable = resp.status === 429 || resp.status >= 500;
    throw error;
  }

  return resp;
}

async function githubFetch<T = any>(
  apiPath: string,
  signal: AbortSignal,
  githubToken = "",
  tokenAccessMode = DEFAULT_TOKEN_ACCESS_MODE,
  accept = "application/vnd.github.v3+json"
): Promise<T> {
  const resp = await githubFetchResponse(apiPath, signal, githubToken, tokenAccessMode, accept);
  return resp.json() as Promise<T>;
}

async function githubFetchBinary(
  apiPath: string,
  signal: AbortSignal,
  githubToken = "",
  tokenAccessMode = DEFAULT_TOKEN_ACCESS_MODE
): Promise<Uint8Array> {
  const resp = await githubFetchResponse(
    apiPath,
    signal,
    githubToken,
    tokenAccessMode,
    "application/vnd.github.raw+json"
  );
  return new Uint8Array(await resp.arrayBuffer());
}

function validateFileSize(path: string, bytes: Uint8Array, expectedSize: number | null): Uint8Array {
  if (expectedSize !== null && Number.isFinite(expectedSize) && bytes.length !== expectedSize) {
    const error: any = new Error(
      t("downloader.file_size_mismatch", {
        path,
        expected: expectedSize,
        actual: bytes.length,
      })
    );
    error.code = "SIZE_MISMATCH";
    error.path = path;
    error.retryable = true;
    throw error;
  }
  return bytes;
}

async function fetchBlob(
  owner: string,
  repo: string,
  sha: string,
  path: string,
  expectedSize: number | null,
  signal: AbortSignal,
  githubToken = "",
  tokenAccessMode = DEFAULT_TOKEN_ACCESS_MODE
): Promise<Uint8Array> {
  if (Number.isFinite(expectedSize) && (expectedSize as number) > MAX_GITHUB_FILE_SIZE) {
    const error: any = new Error(t("downloader.file_too_large", { path }));
    error.code = "FILE_TOO_LARGE";
    error.path = path;
    error.retryable = false;
    throw error;
  }

  const blobPath = `/repos/${owner}/${repo}/git/blobs/${encodeURIComponent(sha)}`;
  const bytes = await githubFetchBinary(blobPath, signal, githubToken, tokenAccessMode);
  return validateFileSize(path, bytes, expectedSize);
}

async function fetchRawFile(
  owner: string,
  repo: string,
  branch: string,
  path: string,
  sha: string,
  expectedSize: number | null,
  signal: AbortSignal,
  githubToken = "",
  tokenAccessMode = DEFAULT_TOKEN_ACCESS_MODE
): Promise<Uint8Array> {
  if (Number.isFinite(expectedSize) && (expectedSize as number) > MAX_GITHUB_FILE_SIZE) {
    const error: any = new Error(t("downloader.file_too_large", { path }));
    error.code = "FILE_TOO_LARGE";
    error.path = path;
    error.retryable = false;
    throw error;
  }

  const rawUrl = `${GITHUB_RAW_BASE}/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/${encodeURIFilePath(
    branch
  )}/${encodeURIFilePath(path)}`;
  const headers: Record<string, string> = {};
  if (githubToken && tokenAccessMode === "custom") {
    headers.Authorization = `token ${githubToken}`;
  }

  let bytes: Uint8Array | null = null;
  try {
    const resp = await fetch(rawUrl, { headers, signal });
    if (resp.ok) {
      bytes = new Uint8Array(await resp.arrayBuffer());
    } else {
      console.warn(`[GitHub Helper] raw 下载失败（${resp.status}），回退到 Git Blobs API：${path}`);
    }
  } catch (error) {
    if ((error as Error).name === "AbortError") throw error;
    console.warn("[GitHub Helper] raw 下载网络异常，回退到 Git Blobs API：", error);
  }

  if (bytes) {
    return validateFileSize(path, bytes, expectedSize);
  }

  if (sha) {
    return fetchBlob(owner, repo, sha, path, expectedSize, signal, githubToken, tokenAccessMode);
  }
  return fetchFile(owner, repo, branch, path, signal, githubToken, tokenAccessMode);
}

async function fetchFile(
  owner: string,
  repo: string,
  branch: string,
  path: string,
  signal: AbortSignal,
  githubToken = "",
  tokenAccessMode = DEFAULT_TOKEN_ACCESS_MODE,
  symlinkDepth = 0
): Promise<Uint8Array> {
  if (symlinkDepth > 10) {
    throw new Error(`Symlink resolution exceeded max depth for: ${path}`);
  }

  const apiPath = `/repos/${owner}/${repo}/contents/${encodeURIFilePath(path)}?ref=${encodeURIComponent(branch)}`;
  const data = await githubFetch<any>(
    apiPath,
    signal,
    githubToken,
    tokenAccessMode,
    "application/vnd.github.object+json"
  );

  if (data.type === "symlink" && data.target) {
    let target = data.target as string;
    if (!target.startsWith("/")) {
      const dir = path.includes("/") ? path.substring(0, path.lastIndexOf("/")) : "";
      target = dir ? `${dir}/${target}` : target;
    } else {
      target = target.slice(1);
    }
    const normalizedTarget = normalizePath(target);
    return fetchFile(owner, repo, branch, normalizedTarget, signal, githubToken, tokenAccessMode, symlinkDepth + 1);
  }

  if (data.type !== "file") {
    throw new Error(`Unexpected response for file: ${path} (type: ${data.type})`);
  }

  const expectedSize = Number.isFinite(data.size) ? (data.size as number) : null;
  if (expectedSize !== null && expectedSize > MAX_GITHUB_FILE_SIZE) {
    const error: any = new Error(t("downloader.file_too_large", { path }));
    error.code = "FILE_TOO_LARGE";
    error.path = path;
    error.retryable = false;
    throw error;
  }

  if (data.encoding === "base64" && typeof data.content === "string") {
    const b64 = (data.content as string).replace(/\s/g, "");
    return validateFileSize(path, base64ToUint8Array(b64), expectedSize);
  }

  if (expectedSize === 0) {
    return new Uint8Array(0);
  }

  if (!data.sha) {
    const error: any = new Error(t("downloader.file_content_unavailable", { path }));
    error.code = "FILE_CONTENT_UNAVAILABLE";
    error.path = path;
    error.retryable = true;
    throw error;
  }

  const blobPath = `/repos/${owner}/${repo}/git/blobs/${encodeURIComponent(data.sha)}`;
  const bytes = await githubFetchBinary(blobPath, signal, githubToken, tokenAccessMode);
  return validateFileSize(path, bytes, expectedSize);
}

async function listDir(
  owner: string,
  repo: string,
  branch: string,
  path: string,
  signal: AbortSignal,
  githubToken = "",
  tokenAccessMode = DEFAULT_TOKEN_ACCESS_MODE
): Promise<any[]> {
  const apiPath = `/repos/${owner}/${repo}/contents/${encodeURIFilePath(path)}?ref=${encodeURIComponent(branch)}`;
  const data = await githubFetch<any>(apiPath, signal, githubToken, tokenAccessMode);
  if (!Array.isArray(data)) {
    throw new Error(`Expected directory listing for: ${path}`);
  }
  return data;
}

interface ScanState {
  files: ScannedFile[];
  fileKeys: Set<string>;
  ignoredCount: number;
  ignoredFiles: string[];
  ignoredKeys: Set<string>;
  limitExceeded: boolean;
  onChange: ((state: ScanState) => void) | null;
}

interface ScanGroup {
  owner: string;
  repo: string;
  branch: string;
  items: GitHubItemInfo[];
}

interface FileCandidate {
  owner: string;
  repo: string;
  branch: string;
  path: string;
  sizeBytes: number | null;
  fetch: () => Promise<Uint8Array>;
}

function createScanState(onChange: ((state: ScanState) => void) | null = null): ScanState {
  return {
    files: [],
    fileKeys: new Set(),
    ignoredCount: 0,
    ignoredFiles: [],
    ignoredKeys: new Set(),
    limitExceeded: false,
    onChange,
  };
}

function notifyScanState(state: ScanState): void {
  if (typeof state.onChange === "function") state.onChange(state);
}

function scopedPathKey(owner: string, repo: string, branch: string, path: string): string {
  return `${owner}/${repo}@${branch}:${path}`;
}

function recordIgnored(
  state: ScanState,
  owner: string,
  repo: string,
  branch: string,
  path: string
): void {
  const key = scopedPathKey(owner, repo, branch, path);
  if (state.ignoredKeys.has(key)) return;
  state.ignoredKeys.add(key);
  state.ignoredCount++;
  state.ignoredFiles.push(path);
  notifyScanState(state);
}

function addFileCandidate(state: ScanState, candidate: FileCandidate): boolean {
  if (state.limitExceeded) return false;

  const normalizedPath = normalizePath(candidate.path);
  const key = scopedPathKey(candidate.owner, candidate.repo, candidate.branch, normalizedPath);
  if (state.fileKeys.has(key)) return true;

  if (state.files.length >= MAX_FILE_COUNT) {
    state.limitExceeded = true;
    notifyScanState(state);
    return false;
  }

  state.fileKeys.add(key);
  state.files.push({
    path: normalizedPath,
    type: "file",
    size: candidate.sizeBytes ?? -1,
    sizeKnown: candidate.sizeBytes !== null,
    sha: "",
    fetch: candidate.fetch,
  } as ScannedFile);
  notifyScanState(state);
  return true;
}

function createTreeFileCandidate(
  group: ScanGroup,
  entry: any,
  path: string,
  signal: AbortSignal,
  githubToken: string,
  tokenAccessMode: string
): FileCandidate {
  const isSymlink = entry.mode === "120000";
  const sizeBytes = !isSymlink && Number.isFinite(entry.size) ? entry.size : null;

  return {
    owner: group.owner,
    repo: group.repo,
    branch: group.branch,
    path,
    sizeBytes,
    fetch: isSymlink
      ? () => fetchFile(group.owner, group.repo, group.branch, path, signal, githubToken, tokenAccessMode)
      : () =>
          fetchRawFile(
            group.owner,
            group.repo,
            group.branch,
            path,
            entry.sha,
            sizeBytes,
            signal,
            githubToken,
            tokenAccessMode
          ),
  };
}

function createContentsFileCandidate(
  group: ScanGroup,
  path: string,
  sizeBytes: number | null,
  signal: AbortSignal,
  githubToken: string,
  tokenAccessMode: string
): FileCandidate {
  return {
    owner: group.owner,
    repo: group.repo,
    branch: group.branch,
    path,
    sizeBytes: Number.isFinite(sizeBytes) ? sizeBytes : null,
    fetch: () => fetchFile(group.owner, group.repo, group.branch, path, signal, githubToken, tokenAccessMode),
  };
}

function isPathSelected(path: string, entryType: string, selectedItems: GitHubItemInfo[]): boolean {
  return selectedItems.some((item) => {
    if (item.type === "file") return entryType === "blob" && path === item.path;
    if (!item.path) return true;
    return path === item.path || path.startsWith(`${item.path}/`);
  });
}

async function getGitTree(
  group: ScanGroup,
  treeish: string,
  recursive: boolean,
  signal: AbortSignal,
  githubToken: string,
  tokenAccessMode: string,
  cache: Map<string, any> | null = null
): Promise<any> {
  const cacheKey = recursive ? null : treeish;
  if (cacheKey && cache && cache.has(cacheKey)) return cache.get(cacheKey);

  const query = recursive ? "?recursive=1" : "";
  const apiPath = `/repos/${group.owner}/${group.repo}/git/trees/${encodeURIComponent(treeish)}${query}`;
  const data = await githubFetch<any>(apiPath, signal, githubToken, tokenAccessMode);
  if (!data || !Array.isArray(data.tree)) {
    throw new Error(`Expected Git tree for: ${treeish}`);
  }

  if (cacheKey && cache) cache.set(cacheKey, data);
  return data;
}

function collectFromRecursiveTree(
  group: ScanGroup,
  tree: any[],
  state: ScanState,
  ignoreRules: string[],
  signal: AbortSignal,
  githubToken: string,
  tokenAccessMode: string
): void {
  const relevantEntries = tree.filter(
    (entry) => entry && typeof entry.path === "string" && isPathSelected(entry.path, entry.type, group.items)
  );

  const ignoredDirPrefixes: string[] = [];
  const relevantDirs = relevantEntries
    .filter((entry) => entry.type === "tree")
    .sort((a, b) => a.path.split("/").length - b.path.split("/").length);

  for (const entry of relevantDirs) {
    if (ignoredDirPrefixes.some((prefix) => entry.path.startsWith(prefix))) continue;
    if (isIgnored(entry.path, "dir", ignoreRules)) {
      recordIgnored(state, group.owner, group.repo, group.branch, entry.path);
      ignoredDirPrefixes.push(`${entry.path}/`);
    }
  }

  const matchedSelectedFiles = new Set<string>();
  for (const entry of relevantEntries) {
    if (state.limitExceeded) break;
    if (entry.type !== "blob") continue;

    const path = entry.path as string;
    if (ignoredDirPrefixes.some((prefix) => path.startsWith(prefix))) continue;
    if (isIgnored(path, "file", ignoreRules)) {
      recordIgnored(state, group.owner, group.repo, group.branch, path);
      continue;
    }

    if (group.items.some((item) => item.type === "file" && item.path === path)) {
      matchedSelectedFiles.add(path);
    }
    addFileCandidate(state, createTreeFileCandidate(group, entry, path, signal, githubToken, tokenAccessMode));
  }

  for (const item of group.items) {
    if (state.limitExceeded) break;
    if (item.type !== "file" || matchedSelectedFiles.has(item.path)) continue;
    addFileCandidate(
      state,
      createContentsFileCandidate(group, item.path, null, signal, githubToken, tokenAccessMode)
    );
  }
}

async function resolveDirectoryTreeish(
  group: ScanGroup,
  dirPath: string,
  treeCache: Map<string, any>,
  signal: AbortSignal,
  githubToken: string,
  tokenAccessMode: string
): Promise<string | null> {
  let treeish = group.branch;
  if (!dirPath) return treeish;

  for (const segment of dirPath.split("/").filter(Boolean)) {
    const data = await getGitTree(group, treeish, false, signal, githubToken, tokenAccessMode, treeCache);
    if (data.truncated === true) throw new Error(`Non-recursive Git tree was truncated: ${dirPath}`);
    const next = data.tree.find((entry: any) => entry.type === "tree" && entry.path === segment);
    if (!next || !next.sha) return null;
    treeish = next.sha;
  }

  return treeish;
}

async function collectTreeWalk(
  group: ScanGroup,
  treeish: string,
  basePath: string,
  state: ScanState,
  ignoreRules: string[],
  treeCache: Map<string, any>,
  signal: AbortSignal,
  githubToken: string,
  tokenAccessMode: string,
  depth = 0
): Promise<void> {
  if (depth > 20) throw new Error(`Max depth exceeded at: ${basePath}`);
  if (state.limitExceeded) return;

  const data = await getGitTree(group, treeish, false, signal, githubToken, tokenAccessMode, treeCache);
  if (data.truncated === true) throw new Error(`Non-recursive Git tree was truncated: ${basePath || group.branch}`);

  for (const entry of data.tree) {
    if (state.limitExceeded) break;
    if (!entry || typeof entry.path !== "string") continue;

    const path = basePath ? `${basePath}/${entry.path}` : entry.path;
    if (entry.type === "tree") {
      if (isIgnored(path, "dir", ignoreRules)) {
        recordIgnored(state, group.owner, group.repo, group.branch, path);
        continue;
      }
      await collectTreeWalk(group, entry.sha, path, state, ignoreRules, treeCache, signal, githubToken, tokenAccessMode, depth + 1);
    } else if (entry.type === "blob") {
      if (isIgnored(path, "file", ignoreRules)) {
        recordIgnored(state, group.owner, group.repo, group.branch, path);
        continue;
      }
      addFileCandidate(state, createTreeFileCandidate(group, entry, path, signal, githubToken, tokenAccessMode));
    }
  }
}

async function collectFileFromTreeWalk(
  group: ScanGroup,
  item: GitHubItemInfo,
  state: ScanState,
  ignoreRules: string[],
  treeCache: Map<string, any>,
  signal: AbortSignal,
  githubToken: string,
  tokenAccessMode: string
): Promise<boolean> {
  const parts = item.path.split("/").filter(Boolean);
  const filename = parts.pop() as string;
  const parentPath = parts.join("/");
  const treeish = await resolveDirectoryTreeish(group, parentPath, treeCache, signal, githubToken, tokenAccessMode);
  if (!treeish) return false;

  const data = await getGitTree(group, treeish, false, signal, githubToken, tokenAccessMode, treeCache);
  if (data.truncated === true) throw new Error(`Non-recursive Git tree was truncated: ${parentPath}`);
  const entry = data.tree.find((candidate: any) => candidate.type === "blob" && candidate.path === filename);
  if (!entry) return false;

  if (isIgnored(item.path, "file", ignoreRules)) {
    recordIgnored(state, group.owner, group.repo, group.branch, item.path);
    return true;
  }

  addFileCandidate(state, createTreeFileCandidate(group, entry, item.path, signal, githubToken, tokenAccessMode));
  return true;
}

async function collectGroupWithTreeWalk(
  group: ScanGroup,
  state: ScanState,
  ignoreRules: string[],
  signal: AbortSignal,
  githubToken: string,
  tokenAccessMode: string
): Promise<void> {
  const treeCache = new Map<string, any>();

  for (const item of group.items) {
    if (state.limitExceeded) break;
    if (item.type === "file") {
      const found = await collectFileFromTreeWalk(group, item, state, ignoreRules, treeCache, signal, githubToken, tokenAccessMode);
      if (!found) throw new Error(`Git tree path not found: ${item.path}`);
      continue;
    }

    const treeish = await resolveDirectoryTreeish(group, item.path, treeCache, signal, githubToken, tokenAccessMode);
    if (!treeish) throw new Error(`Git tree path not found: ${item.path}`);
    await collectTreeWalk(group, treeish, item.path, state, ignoreRules, treeCache, signal, githubToken, tokenAccessMode);
  }
}

async function collectContentsDirectory(
  group: ScanGroup,
  dirPath: string,
  state: ScanState,
  ignoreRules: string[],
  signal: AbortSignal,
  githubToken: string,
  tokenAccessMode: string,
  depth = 0
): Promise<void> {
  if (depth > 20) throw new Error(`Max depth exceeded at: ${dirPath}`);
  if (state.limitExceeded) return;

  const entries = await listDir(group.owner, group.repo, group.branch, dirPath, signal, githubToken, tokenAccessMode);
  for (const entry of entries) {
    if (state.limitExceeded) break;

    const ignoreType = entry.type === "dir" ? "dir" : "file";
    if (isIgnored(entry.path, ignoreType, ignoreRules)) {
      recordIgnored(state, group.owner, group.repo, group.branch, entry.path);
      continue;
    }

    if (entry.type === "file" || entry.type === "symlink") {
      addFileCandidate(
        state,
        createContentsFileCandidate(group, entry.path, entry.size, signal, githubToken, tokenAccessMode)
      );
    } else if (entry.type === "dir") {
      await collectContentsDirectory(group, entry.path, state, ignoreRules, signal, githubToken, tokenAccessMode, depth + 1);
    }
  }
}

async function collectGroupWithContents(
  group: ScanGroup,
  state: ScanState,
  ignoreRules: string[],
  signal: AbortSignal,
  githubToken: string,
  tokenAccessMode: string
): Promise<void> {
  for (const item of group.items) {
    if (state.limitExceeded) break;
    if (item.type === "file") {
      addFileCandidate(
        state,
        createContentsFileCandidate(group, item.path, null, signal, githubToken, tokenAccessMode)
      );
    } else {
      await collectContentsDirectory(group, item.path, state, ignoreRules, signal, githubToken, tokenAccessMode);
    }
  }
}

async function scanGroup(
  group: ScanGroup,
  state: ScanState,
  ignoreRules: string[],
  signal: AbortSignal,
  githubToken: string,
  tokenAccessMode: string
): Promise<void> {
  try {
    const recursiveTree = await getGitTree(group, group.branch, true, signal, githubToken, tokenAccessMode);
    if (recursiveTree.truncated === true) {
      await collectGroupWithTreeWalk(group, state, ignoreRules, signal, githubToken, tokenAccessMode);
    } else {
      collectFromRecursiveTree(group, recursiveTree.tree, state, ignoreRules, signal, githubToken, tokenAccessMode);
    }
  } catch (err) {
    const error = err as Error;
    if (error.name === "AbortError") throw error;
    if (state.limitExceeded) return;
    console.warn("[GitHub Helper] Git Trees API 扫描失败，回退到 Contents API：", error);
    await collectGroupWithContents(group, state, ignoreRules, signal, githubToken, tokenAccessMode);
  }
}

function createAbortError(): DownloadError {
  const error: any = new Error(t("downloader.cancelled"));
  error.name = "AbortError";
  error.code = "CANCELLED";
  error.retryable = true;
  return error as DownloadError;
}

function toZipInput(bytes: Uint8Array | number[]): any {
  if (Array.isArray(bytes)) return bytes;
  if (bytes && typeof bytes.length === "number") return Array.prototype.slice.call(bytes);
  return bytes;
}

function getBase64ByteLength(base64: string): number {
  const padding = base64.endsWith("==") ? 2 : base64.endsWith("=") ? 1 : 0;
  return Math.max(0, Math.floor((base64.length * 3) / 4) - padding);
}

function enrichDownloadError(error: any, phase: string): DownloadError {
  const normalized: any =
    error instanceof Error ? error : new Error(error && error.message ? error.message : String(error));
  if (error && error !== normalized) {
    ["name", "code", "path", "requestPath", "httpStatus", "retryable"].forEach((key) => {
      if (error[key] !== undefined) normalized[key] = error[key];
    });
  }
  if (!normalized.phase) normalized.phase = phase;
  if (!normalized.code) {
    if (normalized.name === "AbortError") normalized.code = "CANCELLED";
    else if (/rate limit/i.test(normalized.message)) normalized.code = "RATE_LIMITED";
    else if (/100 MB|too large/i.test(normalized.message)) normalized.code = "FILE_TOO_LARGE";
    else if (/size mismatch/i.test(normalized.message)) normalized.code = "SIZE_MISMATCH";
    else if (phase === "scan") normalized.code = "SCAN_FAILED";
    else if (phase === "download") normalized.code = "DOWNLOAD_FAILED";
    else if (phase === "compress") normalized.code = "ZIP_FAILED";
    else if (phase === "save") normalized.code = "SAVE_FAILED";
    else normalized.code = "DOWNLOAD_FAILED";
  }
  if (typeof normalized.retryable !== "boolean") {
    normalized.retryable = !["FILE_TOO_LARGE", "SIZE_MISMATCH"].includes(normalized.code);
  }
  return normalized as DownloadError;
}

function waitForSaveCompletion(
  taskId: string,
  signal: AbortSignal,
  emitProgress: (progress: DownloadProgress) => void,
  getDownloadId: () => number | null
): Promise<any> {
  if (!isExtensionContextAlive()) {
    return Promise.resolve({ status: "complete" });
  }

  let cancelWaiter: ((error?: DownloadError) => void) | null = null;
  const promise: any = new Promise((resolve, reject) => {
    let settled = false;

    const cleanup = () => {
      removeRuntimeMessageListener(listener);
      signal.removeEventListener("abort", onAbort);
    };

    const finish = (action: (value: any) => void, value: any) => {
      if (settled) return;
      settled = true;
      cleanup();
      action(value);
    };

    const listener = (message: any) => {
      if (!message || message.type !== GZP_DOWNLOAD_STATUS || message.taskId !== taskId) return;

      if (message.status === "progress" || message.status === "started") {
        emitProgress({
          phase: "save",
          phaseProgress: Number.isFinite(message.progress) ? message.progress : null,
          completedBytes: Number.isFinite(message.bytesReceived) ? message.bytesReceived : 0,
          totalBytes: Number.isFinite(message.totalBytes) ? message.totalBytes : null,
          zipSizeBytes: Number.isFinite(message.zipSizeBytes) ? message.zipSizeBytes : null,
        });
        return;
      }

      if (message.status === "complete") {
        finish(resolve, message);
        return;
      }

      if (message.status === "cancelled") {
        finish(reject, createAbortError());
        return;
      }

      if (message.status === "interrupted") {
        const error: any = new Error(message.message || t("downloader.save_interrupted"));
        error.code = message.code || "SAVE_INTERRUPTED";
        error.phase = "save";
        error.retryable = true;
        finish(reject, error);
      }
    };

    const onAbort = () => {
      const downloadId = getDownloadId();
      if (downloadId != null) {
        safeSendMessage({ type: GZP_CANCEL_DOWNLOAD, taskId, downloadId });
      }
      finish(reject, createAbortError());
    };

    if (!addRuntimeMessageListener(listener)) {
      finish(resolve, { status: "complete" });
      return;
    }
    signal.addEventListener("abort", onAbort, { once: true });
    cancelWaiter = (error?: DownloadError) => finish(reject, error || createAbortError());
  });
  promise.cancel = cancelWaiter;
  return promise;
}

export function start(
  selectedItems: Map<Element, string>,
  settings: GitzipSettings,
  callbacks: DownloadCallbacks = {}
): DownloadTask {
  const { onProgress, onDone, onError, onCancel } = callbacks;
  const abortCtrl = new AbortController();
  const { signal } = abortCtrl;
  const taskId = `gzp_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  let currentPhase = "scan";
  let currentPath = "";
  let downloadId: number | null = null;
  let progressState: DownloadProgress = {
    taskId,
    phase: "scan",
    phaseProgress: null,
    completedFiles: 0,
    totalFiles: null,
    completedBytes: 0,
    totalBytes: null,
    totalBytesKnown: false,
    ignoredCount: 0,
    currentPath: "",
    zipSizeBytes: null,
  };

  const emitProgress = (progress: Partial<DownloadProgress>) => {
    currentPhase = progress.phase || currentPhase;
    if (progress.currentPath) currentPath = progress.currentPath;
    progressState = { ...progressState, phase: currentPhase as any, ...progress };
    onProgress && onProgress({ ...progressState });
  };

  const run = async (): Promise<void> => {
    const { namingPreset, namingCustom, notifyShow, notifySound, notifyOpen, githubToken, tokenAccessMode } =
      settings;
    const compiledIgnoreRules: string[] = [];

    let saveCompletion: any = null;

    try {
      const parsed: GitHubItemInfo[] = [];
      const refCache = new Map<string, Promise<string[]>>();
      for (const [, href] of selectedItems) {
        const info = await resolveGitHubUrl(href, signal, githubToken, tokenAccessMode, refCache);
        if (info) parsed.push(info);
      }

      if (parsed.length === 0) {
        throw new Error(t("downloader.no_valid_items"));
      }

      const { owner, repo, branch } = parsed[0];
      const safeBranchPath = sanitizeRefForPath(branch);
      const zipRoot = `${repo}-${safeBranchPath}`;

      emitProgress({ phase: "scan" });

      const scanState = createScanState((state) => {
        const knownTotalBytes = state.files.reduce(
          (sum, item) => sum + (Number.isFinite(item.size) && item.size >= 0 ? item.size : 0),
          0
        );
        emitProgress({
          phase: "scan",
          totalFiles: state.files.length,
          totalBytes: knownTotalBytes,
          totalBytesKnown: state.files.every((item) => item.sizeKnown),
          ignoredCount: state.ignoredCount,
        });
      });

      const groups = new Map<string, ScanGroup>();
      for (const item of parsed) {
        const normalizedItem = { ...item, path: normalizePath(item.path) };
        if (isIgnored(normalizedItem.path, normalizedItem.type, compiledIgnoreRules)) {
          recordIgnored(scanState, normalizedItem.owner, normalizedItem.repo, normalizedItem.branch, normalizedItem.path);
          continue;
        }

        const groupKey = `${normalizedItem.owner}/${normalizedItem.repo}@${normalizedItem.branch}`;
        if (!groups.has(groupKey)) {
          groups.set(groupKey, {
            owner: normalizedItem.owner,
            repo: normalizedItem.repo,
            branch: normalizedItem.branch,
            items: [],
          });
        }
        groups.get(groupKey)!.items.push(normalizedItem);
      }

      for (const group of groups.values()) {
        if (scanState.limitExceeded) break;
        await scanGroup(group, scanState, compiledIgnoreRules, signal, githubToken, tokenAccessMode);
      }

      if (scanState.limitExceeded) {
        throw new Error(t("downloader.too_many_files", { limit: MAX_FILE_COUNT }));
      }

      const fileList = scanState.files;
      const totalIgnored = scanState.ignoredCount;

      if (fileList.length === 0) {
        if (totalIgnored > 0) {
          throw new Error(t("downloader.all_skipped", { count: totalIgnored }));
        } else {
          throw new Error(t("downloader.no_files_found"));
        }
      }

      const total = fileList.length;
      let totalBytes = fileList.reduce(
        (sum, item) => sum + (Number.isFinite(item.size) && item.size >= 0 ? item.size : 0),
        0
      );
      let unknownSizeCount = fileList.filter((item) => !item.sizeKnown).length;
      emitProgress({
        phase: "download",
        totalFiles: total,
        totalBytes,
        totalBytesKnown: unknownSizeCount === 0,
        ignoredCount: totalIgnored,
      });

      const zip = new JSZip();
      let completed = 0;
      let completedBytes = 0;

      const tasks = fileList.map((item) => async () => {
        if (signal.aborted) throw createAbortError();
        if (item.sizeKnown && item.size > MAX_GITHUB_FILE_SIZE) {
          const error: any = new Error(t("downloader.file_too_large", { path: item.path }));
          error.code = "FILE_TOO_LARGE";
          error.path = item.path;
          error.retryable = false;
          throw error;
        }
        emitProgress({
          phase: "download",
          completedFiles: completed,
          totalFiles: total,
          completedBytes,
          totalBytes,
          totalBytesKnown: unknownSizeCount === 0,
          ignoredCount: totalIgnored,
          currentPath: item.path,
        });
        const bytes = await (item as any).fetch();
        if (signal.aborted) throw createAbortError();
        if (!item.sizeKnown) {
          totalBytes += bytes.length;
          unknownSizeCount--;
        }
        item.size = bytes.length;
        item.sizeKnown = true;
        zip.file(`${zipRoot}/${item.path}`, toZipInput(bytes));
        completed++;
        completedBytes += bytes.length;
        emitProgress({
          phase: "download",
          phaseProgress: totalBytes > 0 && unknownSizeCount === 0 ? completedBytes / totalBytes : completed / total,
          completedFiles: completed,
          totalFiles: total,
          completedBytes,
          totalBytes,
          totalBytesKnown: unknownSizeCount === 0,
          ignoredCount: totalIgnored,
          currentPath: item.path,
        });
      });

      await withConcurrency(CONCURRENCY_LIMIT, tasks);

      emitProgress({
        phase: "compress",
        phaseProgress: 0,
        completedFiles: total,
        totalFiles: total,
        completedBytes,
        totalBytes: completedBytes,
        totalBytesKnown: true,
        ignoredCount: totalIgnored,
      });

      const base64 = await zip.generateAsync(
        {
          type: "base64",
          compression: "DEFLATE",
          compressionOptions: { level: 6 },
        },
        (metadata) => {
          if (signal.aborted) throw createAbortError();
          emitProgress({
            phase: "compress",
            phaseProgress: Number.isFinite(metadata.percent) ? metadata.percent / 100 : null,
            completedFiles: total,
            totalFiles: total,
            completedBytes,
            totalBytes: completedBytes,
            totalBytesKnown: true,
            ignoredCount: totalIgnored,
            currentPath: metadata.currentFile || "",
          });
        }
      );
      if (signal.aborted) throw createAbortError();
      const zipSizeBytes = getBase64ByteLength(base64);

      const template = namingCustom && namingCustom.trim() !== "" ? namingCustom.trim() : namingPreset;
      const now = new Date();
      const ts = now.toISOString().slice(0, 10).replace(/-/g, "");
      const date = now.toISOString().slice(0, 10);
      const datetime = `${ts}-${now.getHours().toString().padStart(2, "0")}${now
        .getMinutes()
        .toString()
        .padStart(2, "0")}${now.getSeconds().toString().padStart(2, "0")}`;

      const pathName = parsed[0].path ? parsed[0].path.split("/").pop() : "";

      let zipName = template
        .replace(/{owner}/g, owner)
        .replace(/{repo}/g, repo)
        .replace(/{branch}/g, safeBranchPath)
        .replace(/{path}/g, pathName || "")
        .replace(/{date}/g, date)
        .replace(/{datetime}/g, datetime)
        .replace(/{ts}/g, ts);

      if (!zipName.toLowerCase().endsWith(".zip")) {
        zipName += ".zip";
      }

      saveCompletion = waitForSaveCompletion(taskId, signal, emitProgress, () => downloadId);
      saveCompletion.catch(() => {});
      emitProgress({
        phase: "save",
        phaseProgress: null,
        completedFiles: total,
        totalFiles: total,
        completedBytes: 0,
        totalBytes: zipSizeBytes,
        totalBytesKnown: true,
        ignoredCount: totalIgnored,
        zipSizeBytes,
      });

      await new Promise<void>((resolve, reject) => {
        const sent = safeSendMessage<{ ok?: boolean; downloadId?: number; error?: string }>(
          {
            type: GZP_DOWNLOAD_FILE,
            taskId,
            filename: zipName,
            base64,
            mimeType: "application/zip",
            zipSizeBytes,
            notifyShow,
            notifyOpen,
          },
          (resp, error) => {
            if (error) {
              return reject(new Error(error));
            }
            if (!resp || !resp.ok) {
              return reject(new Error((resp && resp.error) || "Download failed in background"));
            }
            downloadId = resp.downloadId ?? null;
            if (signal.aborted) {
              safeSendMessage({ type: GZP_CANCEL_DOWNLOAD, taskId, downloadId });
              return reject(createAbortError());
            }
            resolve();
          }
        );
        if (!sent) {
          reject(new Error("Extension context invalidated"));
        }
      });

      await saveCompletion;

      if (notifySound) playDing();

      const result: DownloadResult = {
        taskId,
        downloadId,
        filename: zipName,
        fileCount: total,
        ignoredCount: totalIgnored,
        sourceSizeBytes: completedBytes,
        zipSizeBytes,
      };
      onDone && onDone(result);
    } catch (err) {
      const error = enrichDownloadError(err, currentPhase);
      if (saveCompletion && typeof saveCompletion.cancel === "function") {
        saveCompletion.cancel(error);
      }
      if (!error.path && currentPath) error.path = currentPath;
      if (error.name === "AbortError") {
        onCancel && onCancel();
        return;
      }
      console.error("[GitHub Helper] GitZip 下载出错：", error);
      onError && onError(error);
    }
  };

  const promise = run();
  return {
    taskId,
    promise,
    cancel() {
      if (!signal.aborted) abortCtrl.abort();
    },
    get downloadId() {
      return downloadId;
    },
  };
}

function playDing(): void {
  try {
    const AudioContextCtor: typeof AudioContext =
      window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioContextCtor) return;
    const ctx = new AudioContextCtor();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.type = "sine";
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    gain.gain.setValueAtTime(1, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.5);
    osc.start();
    osc.stop(ctx.currentTime + 0.5);
  } catch (err) {
    console.warn("Audio play failed", err);
  }
}

function encodeURIFilePath(path: string): string {
  return path
    .split("/")
    .map(encodeURIComponent)
    .join("/");
}

function base64ToUint8Array(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function normalizePath(path: string): string {
  const parts = path.split("/");
  const result: string[] = [];
  for (const part of parts) {
    if (part === "." || part === "") continue;
    if (part === "..") {
      if (result.length > 0) result.pop();
      continue;
    }
    result.push(part);
  }
  return result.join("/");
}

function matchWildcard(str: string, pattern: string): boolean {
  const regexPattern = pattern
    .replace(/[.+^${}()|[\]\\]/g, "\\$&")
    .replace(/\*/g, ".*");
  const regex = new RegExp(`^${regexPattern}$`, "i");
  return regex.test(str);
}

function isIgnored(path: string, type: ItemType, rules: string[]): boolean {
  if (!rules || rules.length === 0) return false;
  const filename = path.split("/").pop() || "";

  for (const rule of rules) {
    let pattern = rule.trim();
    if (!pattern) continue;

    const isDirRule = pattern.endsWith("/");
    if (isDirRule) {
      pattern = pattern.slice(0, -1);
      const parts = path.split("/");
      if (parts.slice(0, -1).some((p) => matchWildcard(p, pattern))) return true;
      if (type === "dir" && matchWildcard(filename, pattern)) return true;
    } else {
      if (type === "file" && matchWildcard(filename, pattern)) return true;
    }
  }
  return false;
}

export type { ScanResult };