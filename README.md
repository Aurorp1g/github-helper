# GitHub Helper

[![version](https://img.shields.io/badge/version-1.3.2-blue.svg)](https://github.com/Aurorp1g/github-helper)
[![Manifest](https://img.shields.io/badge/Manifest-V3-green.svg)](https://developer.chrome.com/docs/extensions/mv3/intro/)
[![license](https://img.shields.io/badge/license-GPLv3-blue.svg)](LICENSE)

<p align="center">
  <img src="icons/icon128.png" width="128" height="128" alt="GitHub Helper Logo" />
</p>

> 一个扩展，同时解决 GitHub 的「颜值」「语言」「阅读」「下载」与「扩展」五件事。囊括：深色主题美化 + 全站界面中文化 + README 大纲与图片预览 + 高速下载加速 + GitZip 选中文件打包 + 第三方扩展屏蔽

## 功能特性

| 功能 | 描述 |
|:---|:---|
| **扩展总开关** | 标题栏右侧一键暂停 / 恢复全部功能，关闭时移除已注入的主题、图标、下载按钮等，设置与扩展屏蔽列表完整保留 |
| **深色美化** | 内置 GitHub Dark 主题，固定主色 `#4f8cc9`、背景 `#202020`，无需额外安装样式管理器 |
| **文件图标** | 迁移 Aurora 图标主题，按文件名 / 扩展名把仓库文件列表的图标替换为对应的彩色图标 |
| **智能翻译** | 本地词库驱动，自动检测并翻译 GitHub 页面上的英文文本 |
| **README 翻译** | README 框右上角一键把正文译为简体中文，调用浏览器内置翻译模型，离线运行、不消耗额度，再次点击恢复原文 |
| **实时更新** | MutationObserver 监听 DOM 变化，动态加载的内容即时翻译 |
| **精确识别** | 多页面类型智能检测，覆盖 Issue、PR、Code、Gist、Status 等全场景 |
| **README 大纲** | 在 README / Markdown 文档页右下角生成悬浮目录，滚动高亮当前章节，点击即可跳转 |
| **返回顶部** | 滚动超过阈值后视口角落出现悬浮按钮，点击平滑回到顶部，自动避让 README 大纲与 GitZip 按钮 |
| **时间格式化** | 把「3 天前」等相对时间直接显示为绝对时间，格式可自定义，悬浮查看完整时间 |
| **图片文件布局** | 仓库图片目录支持平铺 / 全宽 / 列表三种视图，工具条一键切换并记忆上次选择；展开子目录时仅在该子目录的虚拟行空间内平铺 |
| **图片预览** | 单击 README、Issue、PR 中的图片打开全屏预览，支持缩放、拖拽、翻页、下载 |
| **高速下载** | 为 Raw、Git Clone/SSH、Release、Download ZIP 添加公益加速节点，单文件列表悬停即可一键下载 |
| **加速源可选** | 内置数十个公益加速源，支持随机负载均衡，也可自定义填入私有加速地址 |
| **GitZip 打包下载** | 在文件列表勾选文件或文件夹，右下角悬浮胶囊一键打包为 ZIP，支持文件夹递归、命名模板、进度面板与 Token 提速 |
| **扩展屏蔽** | 自动检测会在 GitHub 页面运行的其他扩展，可勾选屏蔽，仅在访问 GitHub 时生效、离开后自动恢复 |
| **可自定义** | 弹出窗口按「界面增强 / 高速下载 / 打包下载 / 加速源 / 扩展管理」五组呈现全部开关，切换即时生效 |
| **优雅注入** | 无侵入式注入，不修改页面结构，保持原生交互与响应式布局 |

## 核心能力

### 1. 界面美化

主题基于 UserCSS 源文件**静态编译**为固定配置的 CSS，运行时按当前域名注入对应的 `<style>` 标签：

- 主色 `#4f8cc9`，背景 `#202020`
- Twilight 语法高亮主题
- Tab 宽度 2、圆角开启、crosshatch 背景
- **仅跟随 GitHub 自身深色模式生效**，不会影响浅色模式下的页面

| 域名 | 对应样式 |
|:---|:---|
| `github.com` | [github.css](src/theme/styles/github.css) |
| `gist.github.com` | [gist.css](src/theme/styles/gist.css) |
| `githubstatus.com` | [status.css](src/theme/styles/status.css) |

<p align="center">
  <img src="screenshots/aurorp1g-profile.png" style="width:75%; height:auto;" alt="GitHub Helper Profile" />
</p>

#### 文件图标

把 [Aurora Icon Theme](https://github.com/aurorp1g/aurora-icon-theme)（MIT）的图标替换能力移植到网页端，仅保留「按文件类型换图标」这一项，不引入该主题的其他设计：

- 仓库文件列表与代码视图左侧文件树（`#repos-file-tree-sidebar`）中的图标都会被替换为带语义的彩色图标
- 文件图标按「完整文件名 → 扩展名」的优先级匹配，`package.json`、`README.md`、`vite.config.ts` 等都有专属图标
- 未命中任何规则时回落到通用文件 / 文件夹图标，与原版图标主题行为一致
- 随 GitHub 深色 / 浅色主题切换自动换用 `light` 变体，页面切换与动态加载的行由 `MutationObserver` 即时补齐
- 图标以 `<img>` 加载扩展内资源（`web_accessible_resources`），原 SVG 仅隐藏不删除，关闭开关即完整还原

<p align="center">
  <img src="screenshots/github-helper.png" style="width:75%; height:auto;" alt="GitHub Helper Icon Theme" />
</p>

### 2. 界面中文化

完整的翻译引擎与本地词库，不发起任何网络请求：

- 页面类型识别 → 加载对应词库段落 → 遍历节点替换文本
- 支持静态词条、正则规则、标题、属性（`title` / `placeholder` / `aria-label` 等）
- 适配 GitHub 新版 React `GlobalNav` 与 Primer Portal 组件
- 支持 `turbo:load` 等页面切换事件，无需刷新即可翻译新页面

#### README 翻译

在 README 框右上角注入一个「翻译」按钮，点击后把 README 正文翻译为简体中文，翻译完成按钮变为「显示原文」，再次点击即可还原：

- 基于浏览器内置 `Translator` API（Chrome / Edge 138+ 稳定提供），推理完全在本地进行，不联网、不消耗额度
- 首次使用某个语言对时浏览器会按需下载语言包（`en-zh` 约 200 MB），之后可离线使用
- 用 `TreeWalker` 只收集文本节点并原地替换，保留原有前后空白，不破坏 Markdown 结构与锚点
- 跳过 `pre` / `code` 等代码块，自动识别源语言，已是中文的 README 不会重复翻译
- 长段落按句子边界切分后再翻译，按钮实时显示「下载语言包 x%」与「翻译中 x%」
- 按钮自适应 README 框布局：有 `.Box-header` 时排入工具条右侧，否则绝对定位到容器右上角
- 非仓库页且 README 框内存在编辑铅笔图标（如自己的个人主页）时不注入，避免遮挡编辑入口

<p align="center">
  <img src="screenshots/README-tran.png" style="width:75%; height:auto;" alt="GitHub Helper README Translation" />
</p>

### 3. README 大纲

在 README / Markdown 文档页右下角注入一个悬浮目录面板：

- 自动收集文档内的标题（`h1`–`h6`），按层级缩进展示
- 点击目录项平滑滚动到对应章节，并考虑顶部导航的偏移
- 滚动时自动高亮当前所在章节，目录过长时面板内部独立滚动
- 基于 Shadow DOM 隔离样式，不污染 GitHub 页面，支持 `turbo` 页面切换后自动重建
- 标题少于两个时自动隐藏，非 README 页面不显示

<p align="center">
  <img src="screenshots/README-outline.png" style="width:75%; height:auto;" alt="GitHub Helper README Outline" />
</p>

### 4. 高速下载

移植自 [XIU2/UserScript](https://github.com/XIU2/UserScript) 的 [GithubEnhanced-High-Speed-Download](https://greasyfork.org/scripts/412245)（GPL-3.0），把油猴的菜单命令与 `GM_*` API 完整替换为扩展设置与弹窗开关：

| 子功能 | 说明 |
|:---|:---|
| **Raw 加速** | 文件页 Raw 按钮右侧追加一排加速节点，点击即通过加速源打开原始文件 |
| **单文件快捷下载** | 文件列表悬停时把文件图标替换为 ☁ 下载图标，左键点击即可通过加速源直接下载（`chrome.downloads` 跨域下载），中键或 `Ctrl + 左键` 可打开原始链接 |
| **Git Clone 加速** | 为 HTTPS 与 SSH 克隆地址追加多条加速命令，点击文字即可复制 |
| **Release 加速** | 在 Release 附件行尾追加多个加速下载按钮 |
| **Download ZIP 加速** | 为仓库首页的 Download ZIP 入口追加加速副本 |

- 内置数十个公益加速源，每次随机挑选若干美国节点，避免流量集中到亚洲节点
- 图片平铺 / 全宽视图下，悬停图片卡片时右下角浮现 ☁ 图标，点击行为与列表视图完全一致
- 弹窗可切换 Raw 加速源、分别填写 Raw / Git Clone / Release 三处自定义加速源（留空则用内置源）
- 下载模块仅作用于 `github.com`，不会在 Gist、Status 等子域上注入错误链接
- 跟随 GitHub 深色 / 浅色 / 自动主题计算按钮配色，与页面融为一体
- 关闭开关时完整还原：清除注入元素、回填被改写的输入框、解绑全部事件监听

<p align="center">
  <img src="screenshots/download.png" style="width:75%; height:auto;" alt="GitHub Helper Download" />
</p>

### 5. GitZip 打包下载

移植自 [GitZipPro](https://github.com/fthux/GitZipPro)，把网页版 GitZip 的「勾选文件 → 打包 ZIP」流程做成扩展内的常驻功能：

| 子功能 | 说明 |
|:---|:---|
| **勾选打包** | 文件列表悬停时出现复选框，勾选文件或文件夹后右下角悬浮胶囊显示已选数量，点击即打包为 ZIP |
| **文件夹递归** | 通过 Git Tree API 递归展开文件夹，正确处理子目录、符号链接与 Git LFS 指针 |
| **命名模板** | 内置多套命名预设（`{repo}`、`{repo}-{branch}`、`{owner}-{repo}`、`{repo}_{path}_{ts}` 等），也可自定义模板 |
| **进度面板** | 扫描 / 下载 / 压缩 / 保存四阶段实时进度，可随时取消；展开后查看文件数量、源大小、ZIP 大小与失败详情 |
| **右键菜单** | 在文件或文件夹上右键可直接下载当前项，或一次性下载全部已勾选项 |
| **Token 提速** | 匿名访问 GitHub API 每小时仅 60 次，可在设置中填入 Personal Access Token 提高限额 |
| **完成提示** | 可弹出系统通知、播放提示音，并选择在完成后自动打开 ZIP |

- 单次打包上限 500 个文件、单文件上限 100 MB（GitHub API 限制），并发下载 5 个文件
- 下载全程在浏览器本地完成：逐文件拉取内容后在前端组装 ZIP，不上传任何数据
- 图片平铺 / 全宽视图下，悬停图片卡片时左下角浮现复选框，已勾选的卡片常驻显示并高亮边框，与列表视图的勾选状态双向同步
- 悬浮胶囊固定于右下角，与 README 大纲按钮并排，配色与圆角跟随主题统一
- 仅作用于 `github.com` 仓库页，Gist / Status 等子域不注入

<p align="center">
  <img src="screenshots/gitzip.png" style="width:75%; height:auto;" alt="GitHub Helper GitZip" />
</p>

### 6. 扩展屏蔽

基于 `chrome.management` 检测其他扩展是否会注入 GitHub 页面，并允许用户勾选屏蔽：

- 通过扩展的 `hostPermissions` 匹配 `github.com` / `githubstatus.com` / `github.io` 及其子域，判断其是否会在 GitHub 页面运行
- 弹窗列出检测到的扩展（图标、名称、描述），勾选后写入 `github_blocked_extensions` 并即时生效
- 后台监听标签页激活、URL 变化与窗口焦点切换，仅在当前标签页属于 GitHub 时屏蔽所选扩展，离开后自动恢复
- 只恢复「由本扩展禁用」的扩展（记录在 `github_blocked_runtime`），不会误开启用户手动禁用的扩展
- Chrome 未提供按站点禁用扩展的公开 API，因此屏蔽为全局禁用，靠「仅在 GitHub 页面生效」把影响范围压到最小

### 7. 界面增强工具

四个轻量的阅读辅助功能，与主题、图标、中文化共用同一套开关与设置层，均仅在 `github.com` 生效：

#### 返回顶部

- 页面滚动超过阈值（默认 300px）后，在视口角落出现悬浮按钮，点击平滑回到顶部
- 位置可选右下角 / 左下角，触发距离可在弹窗中调整
- 用 `ResizeObserver` 监听 README 大纲面板与 GitZip 胶囊的尺寸变化，动态计算 `bottom` 避免遮挡；GitZip 进度面板展开时按钮自动隐藏
- 关闭开关即移除按钮、样式与全部监听，不影响页面滚动位置

#### 时间格式化

- 把页面上的 `<relative-time>`（「3 天前」）**直接改写**为固定格式的绝对时间，默认 `YY-MM-DD HH:mm`
- 支持 `YYYY / YY / MM / DD / HH / mm / ss` 任意组合，悬浮显示完整时间（`YYYY-MM-DD HH:mm:ss`）
- 兼容 Shadow DOM：直接改写 `shadowRoot` 文本；GitHub 内部重渲染把文本退回相对时间后，由 `MutationObserver` 立即补写
- 跳过 `duration` / `elapsed` 等非日期语义的 `<relative-time>`，关闭开关时还原原始文本与属性

<p align="center">
  <img src="screenshots/time.png" style="width:75%; height:auto;" alt="GitHub Helper Time" />
</p>

#### 图片文件布局

- 仓库文件列表出现图片时，在工具条「More options」左侧注入「平铺 / 全宽」两个切换按钮
- 平铺视图按卡片网格展示缩略图，全宽视图单列大图，列表视图保留 GitHub 原生表格
- 非图片文件与文件夹不参与平铺：混合目录里只有图片变成卡片，其余条目保留 GitHub 原生行与图标，文件夹照常展开
- 平铺只作用于展开目录产生的虚拟行空间：展开含图片的子目录时，仅该子目录的子项被平铺，根目录始终保持原生列表
- 仓库根目录下的图片一律不参与平铺，根目录视图始终为 GitHub 原生列表；子目录页与展开的子目录仍可正常平铺
- 点击按钮切换的布局会写回设置，下次进入图片目录沿用上次选择

<p align="center">
  <img src="screenshots/preview-layout.png" style="width:75%; height:auto;" alt="GitHub Helper Layout" />
</p>

#### 图片预览

- 单击 README / Issue / PR / 评论正文中的图片打开全屏预览，双击仍按原有链接跳转
- 支持滚轮缩放（0.3x–8x）、拖拽平移、双击复位、左右方向键切换同页图片、Esc 关闭、一键下载
- 预览层由 `body` 下的遮罩与工具条组成，打开时锁定页面滚动，关闭后恢复原状
- 仅绑定 `.markdown-body` / `.comment-body` 等正文图片，不会影响头像、徽章等页面元素

<p align="center">
  <img src="screenshots/gitzip.png" style="width:75%; height:auto;" alt="GitHub Helper GitZip" />
</p>

## 安装使用

### 前置要求

- Microsoft Edge (Chromium) 或 Google Chrome (版本 ≥ 88)
- 或其他基于 Chromium 的浏览器
- README 翻译依赖浏览器内置 `Translator` API，需要 Chrome / Edge 138 及以上版本；低版本仅该功能不可用，其余功能不受影响

### 安装步骤

```bash
# 1. 克隆项目
git clone https://github.com/Aurorp1g/github-helper.git

# 2. 进入项目目录
cd github-helper

# 3. 安装依赖
pnpm install

# 4. 构建扩展
pnpm build
```

然后在浏览器中加载扩展：

1. 打开 `edge://extensions/` 或 `chrome://extensions/`
2. 开启 **开发人员模式**
3. 点击 **加载解压缩的扩展**
4. 选择项目中的 `dist` 目录

> 也可以直接从 [Releases](https://github.com/Aurorp1g/github-helper/releases) 下载打包好的 `extension.zip`，解压后加载。

## 开发指南

### 项目命令

```
# 安装依赖
pnpm install

# 开发模式 (文件监听)
pnpm dev

# 构建生产版本（先生成 Aurora 图标，再打包并处理产物）
pnpm build

# 仅重新生成 Aurora 图标（先清理旧产物，再生成基础图标 / 展开态 / 克隆 / theme.json）
pnpm icons

# 仅清理 Aurora 图标生成产物（保留 assets/aurora-icons 下的静态图标）
pnpm icons:clean

# 编译任意 UserCSS 源文件（详见「UserCSS 编译工具」）
pnpm userstyle -- <input.user.css> --out <output.css>

# 类型检查
pnpm typecheck
```

### 目录结构

```
.
├── manifest.json                # 扩展清单文件 (Manifest V3)
├── tsconfig.json                # TypeScript 配置
├── vite.config.ts               # Vite 构建配置
├── package.json                 # 项目配置
├── scripts/
│   ├── clean-icons.ts           # 清理 Aurora 图标生成产物（保留静态图标）
│   ├── generate-icons.ts        # 图标生成入口（基础图标 / 展开态 / 克隆 / theme.json）
│   ├── aurora-icons/            # Aurora 图标主题生成逻辑（移植自原插件，MIT）
│   ├── post-build.ts            # 构建后处理（图标复制、清单规范化）
│   └── userstyle.ts             # UserCSS 通用编译器
├── src/
│   ├── background/              # 后台服务
│   │   └── index.ts             # 按当前标签页动态屏蔽 / 恢复所选扩展
│   ├── content/                 # 内容脚本
│   │   └── index.ts             # 入口：读取设置、装配各功能模块
│   ├── i18n/                    # 界面中文化
│   │   ├── engine.ts            # 翻译引擎
│   │   ├── locals.js            # I18N 词库（纯数据）
│   │   └── locals.d.ts          # I18N 类型声明
│   ├── theme/                   # 界面美化
│   │   ├── index.ts             # 主题注入与移除
│   │   └── styles/              # 编译好的静态主题 CSS
│   │       ├── github.css       # github.com
│   │       ├── gist.css         # gist.github.com
│   │       └── status.css       # githubstatus.com
│   ├── toc/                     # README 大纲
│   │   └── index.ts             # 悬浮目录的挂载、渲染与滚动高亮
│   ├── back-to-top/             # 返回顶部
│   │   ├── index.ts             # 悬浮按钮、滚动阈值与悬浮元素避让
│   │   └── style.css            # 按钮样式（?raw 内联注入）
│   ├── time-format/             # 时间格式化
│   │   └── index.ts             # relative-time 改写、缓存与还原
│   ├── image-file-layout/       # 图片文件布局
│   │   ├── index.ts             # 视图切换、图库构建与工具条按钮
│   │   └── style.css            # 切换按钮与图库样式
│   ├── image-preview/           # 图片预览
│   │   ├── index.ts             # 全屏预览、缩放拖拽与键盘操作
│   │   └── style.css            # 遮罩、工具条与缩放样式
│   ├── file-icons/              # 文件图标
│   │   └── index.ts             # 图标匹配、替换与明暗主题切换
│   ├── readme-translate/        # README 翻译
│   │   └── index.ts             # 翻译按钮注入、文本收集与译文还原
│   ├── download/                # 高速下载
│   │   ├── index.ts             # Raw / Clone / Release / ZIP 注入与生命周期
│   │   └── sources.ts           # 公益加速源数据与随机负载均衡
│   ├── gitzip/                  # GitZip 打包下载（移植自 GitZipPro）
│   │   ├── index.ts             # 文件勾选、悬浮胶囊与进度面板
│   │   ├── downloader.ts        # Git Tree 递归扫描、并发下载与 ZIP 组装
│   │   ├── background.ts        # 右键菜单、系统通知与消息转发
│   │   ├── content.css         # 胶囊与进度面板样式
│   │   ├── constants.ts        # API 地址、文件上限与命名预设
│   │   ├── messages.ts          # 界面文案
│   │   └── types.ts             # 下载流程类型定义
│   ├── popup/                   # 弹出窗口
│   │   ├── popup.html           # 分组式 HTML 结构
│   │   ├── popup.css           # 深色样式表（设计令牌驱动）
│   │   └── popup.ts             # 声明式开关绑定与加速源列表
│   └── lib/                     # 工具库
│       ├── extensions.ts        # 扩展检测与 GitHub 域名匹配
│       └── settings.ts          # 设置读写与默认值
├── icons/                       # 扩展图标
├── assets/                      # 静态资源
│   └── aurora-icons/            # Aurora 图标主题（静态 SVG + 构建时生成的克隆 / 展开态 / theme.json，MIT）
└── dist/                        # 构建输出目录
```

## 核心模块

### src/i18n/engine.ts - 翻译引擎

- `initI18n()` - 初始化引擎，按开关状态决定是否立即翻译
- `setTranslationEnabled()` - 运行时开关翻译，即时生效
- `detectPageType()` - 页面类型检测
- `buildPageConfig()` - 按页面类型装载词库配置
- `traverseNode()` - DOM 节点遍历与文本替换
- `setupMutationObserver()` - 监听 DOM 变化增量翻译
- `setupReactGlobalNavTranslation()` - React 组件与 Portal 翻译
- `fetchTransResult()` - 本地词库查找

### src/theme/index.ts - 主题注入

- `applyTheme()` - 按当前域名注入对应主题样式
- `removeTheme()` - 移除主题样式
- `mountStyle()` - 将 `<style>` 挂载到 `<head>` 末尾并随页面切换重挂载

### src/toc/index.ts - README 大纲

- `applyReadmeToc()` - 启动大纲功能，注册页面切换与滚动监听
- `removeReadmeToc()` - 关闭大纲并移除悬浮面板
- `refresh()` - 定位 README、收集标题并渲染目录
- `updateActive()` - 按滚动位置高亮当前章节
- `mount()` / `unmount()` - Shadow DOM 面板的挂载与销毁

### src/back-to-top/index.ts - 返回顶部

- `applyBackToTop(options)` - 按位置与阈值创建悬浮按钮，注册滚动监听与尺寸观察
- `removeBackToTop()` - 移除按钮、样式与全部监听，断开 `ResizeObserver`
- `update()` / `updateDock()` - 按 `scrollY` 控制显隐，并在左右两种停靠方式下计算坐标
- `computeRightBottom()` - 依次累加 README 大纲面板与 GitZip 胶囊的高度，得出按钮的 `bottom`
- `isPanelOpen()` - GitZip 进度面板展开时返回 `true`，按钮进入 `is-suppressed` 隐藏态

### src/time-format/index.ts - 时间格式化

- `applyTimeFormat({ pattern })` - 记录格式并改写全页 `relative-time`，注册页面切换与 DOM 监听
- `removeTimeFormat()` - 断开监听并还原文本、`title`、`format`、`prefix` 属性
- `formatElement()` - 校验 `datetime` / `format`，写入绝对时间与完整时间 `title`
- `formatAll()` - 遍历当前页面全部 `<relative-time>`，逐项修正
- `formatTime()` - 按 `YYYY / YY / MM / DD / HH / mm / ss` 模板格式化，带 LRU 式缓存
- `writeText()` / `readText()` - 直接读写 `shadowRoot`，兼容 GitHub 的 Shadow DOM 组件

### src/image-file-layout/index.ts - 图片文件布局

- `applyImageLayout({ mode })` - 启动布局增强并立即同步一次视图
- `removeImageLayout()` - 断开观察、移除按钮与图库、还原被隐藏的原生行
- `syncView()` / `scheduleSync()` - 检测图片单元格，注入样式与按钮并应用当前模式
- `addButtons()` - 在「More options」左侧插入平铺 / 全宽切换按钮
- `describeLevel()` / `collectLevels()` - 按 `data-gh-aurora-virtual` / `data-gh-aurora-parent` 区分根目录行与展开目录的虚拟行，各自成层
- `pickImageLevels()` - 有展开目录时只平铺虚拟行，否则平铺当前目录层；仓库根目录直接返回空，根目录图片永不参与
- `imageCellsOf()` / `imageRowsOf()` - 从层级中筛出真正的图片单元格与图片行，非图片文件与文件夹不参与平铺
- `buildGallery()` - 为含图片的层级生成图库行，插入到第一张图片行之前并只隐藏这些图片行
- `hideRows()` / `isExpansionParent()` / `showRow()` / `exitGalleries()` - 图片行的隐藏与还原，展开中的父行始终保留
- `switchMode()` - 切换视图并写回 `image_layout_mode` 设置

### src/image-preview/index.ts - 图片预览

- `applyImagePreview()` - 绑定正文图片、注册键盘与页面切换监听
- `removeImagePreview()` - 关闭预览、解绑图片、移除遮罩与样式
- `bindImages()` / `unbindImages()` - 为正文图片挂载 / 移除单击事件
- `handleImageClick()` - 260ms 延迟区分单击（预览）与双击（原链接跳转）
- `ensureDOM()` - 懒创建遮罩、舞台、工具条与前后切换按钮
- `showImage()` / `applyTransform()` - 切换图片与缩放下限 / 平移量的应用
- `handleWheel()` / `handleDragStart()` / `handleKeyDown()` - 缩放、拖拽与键盘操作
- `downloadImage()` - 通过 `chrome.downloads` 保存当前图片

### src/file-icons/index.ts - 文件图标

- `applyFileIcons(value)` - 开启 / 关闭图标替换，加载主题并按开关状态扫描页面
- `removeFileIcons()` - 移除注入的 `<img>` 并把原生 SVG 恢复显示
- `ensureTheme()` / `loadTheme()` - 通过 `chrome.runtime.getURL` 读取 `theme.json`
- `buildResolver()` - 把主题的 `fileNames` / `fileExtensions` / `folderNames` 编译为查询表
- `resolveFileIcon()` / `resolveFolderIcon()` - 按文件名 → 扩展名 → 默认图标的优先级匹配
- `scan()` - 遍历文件列表，替换图标并按明暗模式挑选 `light` 变体
- `handleMutations()` - 监听动态行、页面切换与主题属性变化

### src/readme-translate/index.ts - README 翻译

- `apply()` / `remove()` - 启动 / 关闭翻译按钮，注册页面切换与 DOM 监听
- `attach()` - 按 README 框结构把按钮放到右上角（`.Box-header` 内联或绝对定位）
- `translateReadme()` - 收集文本、检测源语言、创建翻译实例并逐段翻译
- `collectTextNodes()` - 用 `TreeWalker` 收集文本节点，跳过代码块与纯中文内容
- `splitChunks()` - 按句子边界切分长段落，避免单次翻译超长
- `restoreOriginal()` - 还原全部原文，支持按钮二次点击
- `shouldSkip()` - 非仓库页且存在编辑铅笔图标时跳过注入

### src/download/index.ts - 高速下载

- `applyDownloadAcceleration()` - 启动下载加速，注册页面切换与 DOM 监听
- `removeDownloadAcceleration()` - 关闭并完整还原页面
- `isDownloadAccelerationEnabled()` - 判断任一子功能是否开启
- `addRawFile()` / `addRawDownLink()` - Raw 加速按钮与单文件快捷下载图标
- `addGitClone()` / `addGitCloneSSH()` - HTTPS 与 SSH 克隆加速命令
- `addRelease()` / `addDownloadZIP()` - Release 附件与 Download ZIP 加速
- `colorMode()` - 按 GitHub 主题模式计算按钮配色
- `cleanup()` - 移除注入元素、回填输入框、解绑事件监听

### src/download/sources.ts - 加速源数据

- `RAW_SOURCES` / `CLONE_SOURCES` / `CLONE_SSH_SOURCES` / `DOWNLOAD_SOURCES` - 各场景的公益加速源
- `buildRawSources()` / `buildCloneSources()` - 按自定义源插入对应位置
- `buildDownloadSources()` - 随机洗牌后挑选若干美国节点，自定义源置于首位

### src/gitzip/index.ts - GitZip 打包下载

- `applyGitzip()` / `removeGitzip()` - 启动 / 关闭打包下载，注入复选框、悬浮胶囊与进度面板
- `ensureDownloadButton()` - 创建胶囊按钮并按已勾选数量刷新文案与状态
- `updateButtonPosition()` / `setupDockObserver()` - 胶囊定位，检测到 README 大纲按钮时自动横向并排
- `attachAllRows()` - 为文件列表行挂载复选框、文件大小与双击选择
- `startDownload()` - 汇总勾选项交给下载器，驱动进度面板各阶段状态

### src/gitzip/downloader.ts - 打包下载核心

- `resolveGitHubUrl()` - 解析 blob / tree 链接，识别文件、文件夹与分支
- `collectGroup*()` - 通过 Contents API 与 Git Tree API 递归收集文件，支持符号链接与忽略规则
- `fetchFile()` / `fetchBlob()` - 按 blob 或 raw 拉取内容并校验大小
- `start()` - 并发下载（上限 5）后在前端组装 ZIP，按命名模板输出文件名

### src/gitzip/background.ts - 打包下载后台

- 注册右键菜单（已勾选项 / 当前文件 / 当前文件夹），转发下载与取消消息
- 处理下载完成通知、提示音与 `chrome.downloads` 保存状态

### src/background/index.ts - 后台服务

- `syncBlockedExtensions()` - 读取设置与当前标签页 URL，按需屏蔽或恢复所选扩展
- `isGitHubUrl()` - 判断标签页是否属于 `github.com` / `githubstatus.com` / `github.io` 及其子域
- `disableExtension()` / `enableExtension()` - 校验 `type`、`mayDisable` 与当前状态后安全开关扩展
- `getRuntimeDisabled()` / `setRuntimeDisabled()` - 记录由本扩展禁用的 ID，离开 GitHub 时精确恢复
- `scheduleSync()` - 串行化同步任务，避免标签切换时的竞态

### src/lib/extensions.ts - 扩展检测

- `listGitHubExtensions()` - 获取扩展列表并筛选会在 GitHub 页面运行的项，已屏蔽项始终保留
- `extensionTargetsGitHub()` - 按 `hostPermissions` 判断扩展是否覆盖 GitHub 域名
- `patternTargetsGitHub()` - 解析 match pattern，支持 `<all_urls>`、通配符与子域匹配

### src/content/index.ts - 内容脚本入口

- `bootstrap()` - 读取设置并装配各功能模块
- `applyUiEnhancements(settings)` - 按开关统一装配返回顶部 / 时间格式化 / 图片布局 / 图片预览
- `UI_ENHANCE_KEYS` - 界面增强相关设置键集合，任一变更即整体重算
- `watchSettings()` - 监听 `chrome.storage` 变更，实现开关即时生效

### src/popup/popup.ts - 设置面板

- `init()` - 加载并回显当前设置
- `TOGGLE_BINDINGS` / `INPUT_BINDINGS` - 声明式绑定表，新增设置只需加一行
- `NUMBER_INPUT_BINDINGS` / `bindNumberInput()` - 数字输入框绑定，带范围校验与总开关联动禁用
- `populateRawSources()` - 按当前自定义源重建加速源下拉列表
- `renderExtensions()` - 拉取 GitHub 相关扩展并渲染屏蔽列表
- `toggleBlockedExtension()` - 勾选 / 取消屏蔽并写入设置
- `refreshActiveTab()` - 刷新当前页面

### src/lib/settings.ts - 设置层

| 导出 | 说明 |
|:---|:---|
| `Settings` | 设置项类型定义 |
| `DEFAULT_SETTINGS` | 默认值（全部功能默认开启，Raw 加速源默认第 1 个） |
| `loadSettings()` | 读取设置并补齐默认值 |
| `saveSetting()` | 写入单项设置 |

| 设置项 | 类型 | 说明 |
|:---|:---|:---|
| `enable_extension` | boolean | 扩展总开关，关闭后暂停全部功能 |
| `enable_theme` | boolean | 界面美化 |
| `enable_file_icons` | boolean | 文件图标 |
| `enable_translation` | boolean | 界面中文化 |
| `enable_readme_toc` | boolean | README 大纲 |
| `enable_back_to_top` | boolean | 返回顶部 |
| `back_to_top_position` | string | 返回顶部按钮停靠位置（`right` / `left`） |
| `back_to_top_threshold` | number | 返回顶部按钮的触发滚动距离（px） |
| `enable_time_format` | boolean | 时间格式化 |
| `time_format_pattern` | string | 时间格式模板，如 `YY-MM-DD HH:mm` |
| `enable_image_layout` | boolean | 图片文件布局 |
| `image_layout_mode` | string | 图片布局模式（`list` / `tiled` / `fullw`） |
| `enable_image_preview` | boolean | 图片预览 |
| `enable_raw_accel` | boolean | Raw 加速 |
| `enable_quick_download` | boolean | 单文件快捷下载 |
| `enable_git_clone` | boolean | Git Clone 加速 |
| `enable_git_clone_command` | boolean | 克隆地址是否加 `git clone` 前缀 |
| `enable_download_accel` | boolean | Release / ZIP 加速 |
| `raw_source_index` | number | 单文件快捷下载使用的 Raw 加速源序号 |
| `custom_raw_url` | string | 自定义 Raw 加速源 |
| `custom_clone_url` | string | 自定义 Git Clone 加速源 |
| `custom_download_url` | string | 自定义 Release / ZIP 加速源 |
| `enable_gitzip` | boolean | GitZip 打包下载 |
| `gitzip_show_file_sizes` | boolean | 文件列表显示文件大小 |
| `gitzip_double_click_select` | boolean | 双击文件行勾选 / 取消勾选 |
| `gitzip_naming_preset` | string | ZIP 命名预设 |
| `gitzip_naming_custom` | string | 自定义 ZIP 命名模板（留空则用预设） |
| `gitzip_notify_show` | boolean | 下载完成系统通知 |
| `gitzip_notify_sound` | boolean | 下载完成提示音 |
| `gitzip_notify_open` | boolean | 完成后自动打开 ZIP |
| `gitzip_github_token` | string | GitHub Personal Access Token，提高 API 限额 |
| `github_blocked_extensions` | string[] | 在 GitHub 页面屏蔽的扩展 ID 列表 |

## 自动化发布

仓库内置 GitHub Actions 工作流 [build-release.yml](.github/workflows/build-release.yml)：

- **推送 `v*` 标签** → 自动构建、打包 `extension.zip` 并创建 Release
- **手动触发** → 在 Actions 页面填写版本号与构建 ref，效果相同

```bash
git tag v1.3.2
git push origin master --tags
```

## UserCSS 编译工具

[scripts/userstyle.ts](scripts/userstyle.ts) 是一个通用的 UserCSS（uso 预处理器）编译器，把带变量的样式源文件按你选定的配置编译成纯 CSS，可用于任意来自 userstyles 生态的 `*.user.css` 文件。

### 用法

```bash
# 列出源文件里的全部变量与可选项
pnpm userstyle -- theme.user.css --list

# 用默认选项编译成单文件
pnpm userstyle -- theme.user.css --out theme.css

# 输出到标准输出（便于管道处理）
pnpm userstyle -- theme.user.css

# 保留 @-moz-document 包裹（供 Stylus 等样式管理器直接使用）
pnpm userstyle -- theme.user.css --out theme.css --keep-scopes

# 按配置文件取值，并按域名拆分输出
pnpm userstyle -- theme.user.css --config theme.config.json --out-dir styles/
```

### 支持的能力

| 能力 | 说明 |
|:---|:---|
| `@advanced color` / `text` | 颜色与纯文本变量 |
| `@advanced dropdown` / `checkbox` | 选项块，按 `<<<EOT … EOT;` 读取整段内容 |
| `@var color` / `text` / `select` / `checkbox` | 旧版 `@var` 语法同样识别 |
| `/*[[name]]*/` | 变量占位符，独立成行时按内容整体展开并保持缩进 |
| `/*[[name-rgb]]*/` / `/*[[name-hsl]]*/` | 由颜色自动派生的 RGB / HSL 分量 |
| `@-moz-document` | 默认剥离包裹；`--keep-scopes` 时保留 |

### 配置文件

```json
{
  "author": "Aurorp1g",
  "options": {
    "base-color": "#4f8cc9",
    "unrounded": "disabled"
  },
  "outputs": [
    {
      "file": "github.css",
      "title": "GitHub 界面深色主题",
      "include": ["github.com"],
      "exclude": ["gist.github.com", "githubstatus.com"]
    }
  ]
}
```

- `options` 为变量取值：颜色/文本直接给值，下拉/复选框给选项键；未指定的变量使用源文件中的默认值
- `outputs` 按 `include` / `exclude` 的域名子串匹配拆分，同一块可进入多个输出；未指定 `outputs` 时输出单文件
- `title` / `author` 用于生成文件头注释；配置中不存在的变量名会给出提示

## 注意事项

1. **词库文件** - `src/i18n/locals.js` 包含静态翻译词典与正则规则，`src/i18n/locals.d.ts` 提供类型声明
2. **构建产物** - `dist/` 目录可直接加载为浏览器扩展
3. **主题样式** - `src/theme/styles/` 下为已编译好的成品 CSS，运行时按域名直接注入，构建阶段无需再编译
4. **权限说明** - 申请 `storage`（设置持久化）、`management`（读取与屏蔽其他扩展）、`tabs`（读取当前标签页 URL）、`downloads`（单文件快捷下载与 ZIP 保存）、`contextMenus`（打包下载右键菜单）、`notifications`（下载完成通知）六项权限，并声明 `api.github.com` / `raw.githubusercontent.com` 主机权限，供 GitZip 按需拉取文件内容
5. **兼容性** - 仅支持 Manifest V3 (Chromium 88+)
6. **第三方来源** - 高速下载模块移植自 [XIU2/UserScript](https://github.com/XIU2/UserScript) 的 GithubEnhanced-High-Speed-Download，遵循 GPL-3.0；GitZip 打包下载模块迁移自 [GitZipPro](https://github.com/fthux/GitZipPro)，相关文件头部均已保留来源声明；公益加速源可用性由各提供方决定，失效节点会持续调整
7. **作用域限制** - 高速下载、GitZip 打包下载、返回顶部、时间格式化、图片文件布局、图片预览均仅在 `github.com` 生效；Gist / Status / Skills / Education 等子域只启用主题、翻译与大纲
8. **扩展屏蔽的局限** - Chrome 未提供按站点禁用扩展的公开 API，屏蔽为全局禁用，仅在当前标签页属于 `github.com` / `githubstatus.com` / `github.io` 时生效，切换到其他站点后自动恢复；已被注入的脚本需刷新页面才会完全移除

## 开源协议

本项目基于 [GNU GPL v3](LICENSE) 开源协议发布。

---

<p align="center">
  <strong>如果这个项目对您有帮助，请点个 ⭐ Star 支持一下！</strong>
</p>