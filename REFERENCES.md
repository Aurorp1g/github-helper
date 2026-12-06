# 参考仓库清单

本文件记录本项目（GitHub Helper）参考、移植或借鉴过的 GitHub 仓库，便于日后需要同步上游更新时快速定位来源。

## 仓库总览

| 项目 | 仓库地址 | 类型 | 在本项目中的用途 |
|:---|:---|:---|:---|
| Stylus | https://github.com/openstyles/stylus | 样式管理器 | UserCSS 编译工具的语法与配置参考（`@advanced` / `@var` / `/*[[name]]*/` 等） |
| GitHub-Dark | https://github.com/StylishThemes/GitHub-Dark | UserCSS 主题 | 深色主题的来源样式（`github-dark.user.css`） |
| UserScript | https://github.com/XIU2/UserScript | 油猴脚本合集 | 高速下载模块 `GithubEnhanced-High-Speed-Download` 的移植来源 |
| GitZipPro | https://github.com/fthux/GitZipPro | GitZip 打包下载扩展 | 打包下载模块（文件勾选、Git Tree 递归、ZIP 组装、命名模板）的迁移来源 |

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