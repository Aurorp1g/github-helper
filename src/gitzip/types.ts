/**
 * GitHub Helper - GitZip 打包下载类型定义
 * 作者：Aurorp1g
 */

export type ItemType = "file" | "dir";

export interface GitHubItemInfo {
  owner: string;
  repo: string;
  branch: string;
  path: string;
  type: ItemType;
}

export interface GitzipSettings {
  namingPreset: string;
  namingCustom: string;
  notifyShow: boolean;
  notifySound: boolean;
  notifyOpen: boolean;
  githubToken: string;
  tokenAccessMode: string;
}

export type DownloadPhase = "scan" | "download" | "compress" | "save";

export interface DownloadProgress {
  taskId?: string;
  phase: DownloadPhase;
  phaseProgress?: number | null;
  completedFiles?: number;
  totalFiles?: number | null;
  completedBytes?: number;
  totalBytes?: number | null;
  totalBytesKnown?: boolean;
  ignoredCount?: number;
  currentPath?: string;
  zipSizeBytes?: number | null;
}

export interface DownloadResult {
  taskId: string;
  downloadId: number | null;
  filename: string;
  fileCount: number;
  ignoredCount: number;
  sourceSizeBytes: number;
  zipSizeBytes: number;
}

export interface DownloadError extends Error {
  phase?: string;
  code?: string;
  path?: string;
  httpStatus?: number;
  requestPath?: string;
  retryable?: boolean;
}

export interface DownloadCallbacks {
  onProgress?: (progress: DownloadProgress) => void;
  onDone?: (result: DownloadResult) => void;
  onError?: (error: DownloadError) => void;
  onCancel?: () => void;
}

export interface DownloadTask {
  taskId: string;
  promise: Promise<void>;
  cancel: () => void;
  readonly downloadId: number | null;
}

export interface ScannedFile {
  path: string;
  type: "file";
  size: number;
  sizeKnown: boolean;
  sha: string;
}

export interface ScanResult {
  files: ScannedFile[];
  ignoredCount: number;
  totalBytes: number;
  totalBytesKnown: boolean;
}