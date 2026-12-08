# 参考仓库清单

本文件记录本项目（GitHub Helper）参考、移植或借鉴过的 GitHub 仓库，便于日后需要同步上游更新时快速定位来源。

## 仓库总览

| 项目 | 仓库地址 | 类型 | 在本项目中的用途 |
|:---|:---|:---|:---|
| Stylus | https://github.com/openstyles/stylus | 样式管理器 | UserCSS 编译工具的语法与配置参考（`@advanced` / `@var` / `/*[[name]]*/` 等） |
| GitHub-Dark | https://github.com/StylishThemes/GitHub-Dark | UserCSS 主题 | 深色主题的来源样式（`github-dark.user.css`） |
| UserScript | https://github.com/XIU2/UserScript | 油猴脚本合集 | 高速下载模块 `GithubEnhanced-High-Speed-Download` 的移植来源 |
| GitZipPro | https://github.com/fthux/GitZipPro | GitZip 打包下载扩展 | 打包下载模块（文件勾选、Git Tree 递归、ZIP 组装、命名模板）的迁移来源 |
| GitHub Enhancer Extension | https://github.com/oopsunix/github-enhancer-extension | GitHub 界面增强扩展 | 返回顶部、时间格式化、图片文件布局、图片预览四个界面增强功能的参考来源 |
| Github Plus | https://github.com/Sarp-Archive/Github-Plus | GitHub 功能增强扩展 | 语言栏渐变配色的移植来源 |

## 详细信息

### 1. Stylus

- **仓库**：https://github.com/openstyles/stylus
- **参考内容**：UserCSS 源文件的变量声明、选项块与占位符语法
- **对应实现**：[scripts/userstyle.ts](scripts/userstyle.ts)
- **检查更新**：https://github.com/openstyles/stylus/releases

### 2. GitHub-Dark

- **仓库**：https://github.com/StylishThemes/GitHub-Dark
- **源文件**：https://github.com/StylishThemes/GitHub-Dark/blob/master/github-dark.user.css
- **参考内容**：深色主题的配色与样式规则，静态编译后作为本项目内置主题
- **对应产物**：[src/theme/styles/github.css](src/theme/styles/github.css)、[gist.css](src/theme/styles/gist.css)、[status.css](src/theme/styles/status.css)
- **检查更新**：https://github.com/StylishThemes/GitHub-Dark/commits/master/github-dark.user.css

### 3. UserScript

- **仓库**：https://github.com/XIU2/UserScript
- **参考内容**：`GithubEnhanced-High-Speed-Download` 的加速节点、注入逻辑与页面适配（GPL-3.0）
- **对应实现**：[src/download/index.ts](src/download/index.ts)、[src/download/sources.ts](src/download/sources.ts)
- **检查更新**：https://github.com/XIU2/UserScript/commits/master

### 4. GitZipPro

- **仓库**：https://github.com/fthux/GitZipPro
- **参考内容**：GitZip 式的「勾选文件 → 打包 ZIP」流程、文件夹递归收集、ZIP 命名模板与进度反馈
- **对应实现**：[src/gitzip/index.ts](src/gitzip/index.ts)、[src/gitzip/downloader.ts](src/gitzip/downloader.ts)、[src/gitzip/background.ts](src/gitzip/background.ts)、[src/gitzip/content.css](src/gitzip/content.css)
- **检查更新**：https://github.com/fthux/GitZipPro/commits

### 5. GitHub Enhancer Extension

- **仓库**：https://github.com/oopsunix/github-enhancer-extension
- **参考内容**：
  - 返回顶部：滚动超过阈值后显示悬浮按钮，点击平滑回到顶部，并自动避让页面右下角已有的悬浮元素
  - 时间格式化：把 `<relative-time>` 的「3 天前」改写为可配置格式的绝对时间，悬浮显示完整时间
  - 图片文件布局：仓库图片目录支持平铺 / 全宽 / 列表视图切换，按目录层级平铺并记忆上次选择
  - 图片预览：单击 README、Issue、PR 中的图片打开全屏预览，支持缩放、拖拽、翻页与下载
- **对应实现**：[src/back-to-top/index.ts](src/back-to-top/index.ts)、[src/time-format/index.ts](src/time-format/index.ts)、[src/image-file-layout/index.ts](src/image-file-layout/index.ts)、[src/image-preview/index.ts](src/image-preview/index.ts)
- **检查更新**：https://github.com/oopsunix/github-enhancer-extension/commits

### 6. Github Plus

- **仓库**：https://github.com/Sarp-Archive/Github-Plus
- **参考内容**：
  - 语言栏渐变：读取仓库侧边栏 Languages 占比条各分段的占比与颜色，计算色标中点后拼接 `linear-gradient` 覆盖容器背景，并隐藏原有分段，让分段纯色变为平滑过渡
- **对应实现**：[src/lang-gradient/index.ts](src/lang-gradient/index.ts)
- **移植差异**：
  - 兼容新旧两套 DOM：新版 `[data-component="ProgressBar"]` 与旧版 `span.Progress`；占比读取支持 `aria-label` 百分比、`--progress-width`、`style.width`、`aria-valuenow` 多级回退
  - 通过 `MutationObserver` + `turbo:load` / `turbo:render` / `popstate` 适配动态渲染与 SPA 导航
  - 用 `visibility: hidden` 替代 `display: none` 隐藏原分段，并记录原始状态以便关闭功能时精确还原
- **检查更新**：https://github.com/Sarp-Archive/Github-Plus/commits