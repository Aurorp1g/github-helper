/**
 * GitHub Helper - GitZip 打包下载界面文案
 * 作者：Aurorp1g
 */

const MESSAGES: Record<string, string> = {
  "checkbox.select_for_download": "选择以下载",

  "download_btn.idle": "打包下载",
  "download_btn.loading": "下载中…",
  "download_btn.cancelling": "取消中…",
  "download_btn.done": "完成！",
  "download_btn.error": "出错",
  "download_btn.cancelled": "已取消",

  "download_progress.title": "GitZip 打包下载",
  "download_progress.phase_scan": "扫描",
  "download_progress.phase_download": "下载",
  "download_progress.phase_compress": "压缩",
  "download_progress.phase_save": "保存",
  "download_progress.files": "个文件",
  "download_progress.at_least": "至少 ",
  "download_progress.source_size": "源大小",
  "download_progress.zip_size": "ZIP 大小",
  "download_progress.unknown_size": "未知大小",
  "download_progress.cancel": "取消",
  "download_progress.retry": "重试",
  "download_progress.expand": "展开下载结果",
  "download_progress.collapse": "收起下载面板",
  "download_progress.clear_result": "清除结果",
  "download_progress.download_again": "再次下载",
  "download_progress.copy_details": "复制详情",
  "download_progress.last_download": "上次下载",
  "download_progress.completed": "已完成",
  "download_progress.failed": "下载失败",
  "download_progress.cancelled": "已取消",
  "download_progress.result_filename": "保存文件",
  "download_progress.result_file_count": "文件数量",
  "download_progress.error_phase": "阶段",
  "download_progress.error_code": "错误码",
  "download_progress.error_file": "文件",
  "download_progress.error_request": "请求",
  "download_progress.error_reason": "原因",

  "downloader.scanning": "扫描中…",
  "downloader.files_progress": "{completed} / {total} 个文件",
  "downloader.packing_zip": "正在打包 ZIP…",
  "downloader.cancelled": "下载已取消。",
  "downloader.save_interrupted": "浏览器中断了 ZIP 文件的保存。",
  "downloader.no_files_found": "所选内容中没有找到文件。",
  "downloader.all_skipped": "所选项目均被忽略规则排除（共 {count} 项）。如非本意，请检查忽略设置。",
  "downloader.no_valid_items": "未选择有效的 GitHub 项目。",
  "downloader.file_too_large": "{path} 超过 GitHub 100 MB 的 API 下载限制。",
  "downloader.file_content_unavailable": "GitHub 未提供可下载的内容：{path}",
  "downloader.file_size_mismatch": "{path} 下载大小不一致：预期 {expected} 字节，实际 {actual} 字节。",
  "downloader.too_many_files": "所选内容包含超过 {limit} 个文件，已取消下载。请选择更小的文件夹。",
  "downloader.rate_limited_anonymous": "GitHub API 匿名访问速率已用尽（每小时 60 次）。请在扩展设置「打包下载」中填写 GitHub Token 以提高限额，或等待 {reset} 后重试。",
  "downloader.rate_limited_token": "GitHub API 速率限制已用尽（Token 可能无效或额度不足），请等待 {reset} 后重试。",
  "downloader.rate_limit_unknown_reset": "额度重置后",

  "context_menu.root": "GitZip 打包下载",
  "context_menu.checked_items": "已勾选的项目",
  "context_menu.selected_file": "下载文件 - {name}",
  "context_menu.selected_folder": "下载文件夹 - {name}",
  "context_menu.selected_item": "下载项目 - {name}",

  "notifications.download_complete_title": "GitZip 打包下载",
  "notifications.download_complete_msg": "ZIP 文件已成功保存。",
  "notifications.download_failed_title": "GitZip 下载失败",
};

export function t(key: string, vars?: Record<string, string | number>): string {
  const value = MESSAGES[key];
  if (value === undefined) return key;
  if (!vars) return value;
  return value.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in vars ? String(vars[name]) : match
  );
}