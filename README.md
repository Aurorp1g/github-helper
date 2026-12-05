# GitHub Helper

[![version](https://img.shields.io/badge/version-1.0.0-blue.svg)](https://github.com/Aurorp1g/github-helper)
[![Manifest](https://img.shields.io/badge/Manifest-V3-green.svg)](https://developer.chrome.com/docs/extensions/mv3/intro/)
[![license](https://img.shields.io/badge/license-MIT-orange.svg)](LICENSE)

<p align="center">
  <img src="icons/icon128.png" width="128" height="128" alt="GitHub Helper Logo" />
</p>

> 🚀 一个扩展，同时解决 GitHub 的「颜值」与「语言」两件事：深色主题美化 + 全站界面中文化

## ✨ 功能特性

| 功能 | 描述 |
|:---|:---|
| 🎨 **深色美化** | 内置 GitHub Dark 主题，固定主色 `#4f8cc9`、背景 `#202020`，无需额外安装样式管理器 |
| 🌐 **智能翻译** | 本地词库驱动，自动检测并翻译 GitHub 页面上的英文文本 |
| ⚡ **实时更新** | MutationObserver 监听 DOM 变化，动态加载的内容即时翻译 |
| 🎯 **精确识别** | 多页面类型智能检测，覆盖 Issue、PR、Code、Gist、Status 等全场景 |
| 🔧 **可自定义** | 弹出窗口提供「界面美化」「界面中文化」两个独立开关，切换即时生效 |
| 🌙 **优雅注入** | 无侵入式注入，不修改页面结构，保持原生交互与响应式布局 |

## 🧩 双核心能力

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

### 2. 界面中文化

完整的翻译引擎与本地词库，不发起任何网络请求：

- 页面类型识别 → 加载对应词库段落 → 遍历节点替换文本
- 支持静态词条、正则规则、标题、属性（`title` / `placeholder` / `aria-label` 等）
- 适配 GitHub 新版 React `GlobalNav` 与 Primer Portal 组件
- 支持 `turbo:load` 等页面切换事件，无需刷新即可翻译新页面

## 📦 安装使用

### 前置要求

- Microsoft Edge (Chromium) 或 Google Chrome (版本 ≥ 88)
- 或其他基于 Chromium 的浏览器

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

## 🛠️ 开发指南

### 项目命令

```bash
# 安装依赖
pnpm install

# 开发模式 (文件监听)
pnpm dev

# 构建生产版本（含产物处理）
pnpm build

# 类型检查
pnpm typecheck
```

### 目录结构

```
.
├── manifest.json                # 📋 扩展清单文件 (Manifest V3)
├── tsconfig.json                # 📝 TypeScript 配置
├── vite.config.ts               # ⚙️  Vite 构建配置
├── package.json                 # 📦 项目配置
├── scripts/
│   └── post-build.ts            # 🔧 构建后处理（图标复制、清单规范化）
├── src/
│   ├── content/                 # 📝 内容脚本
│   │   └── index.ts             #    入口：读取设置、装配两大功能
│   ├── i18n/                    # 🌐 界面中文化
│   │   ├── engine.ts            #    翻译引擎
│   │   ├── locals.js            #    I18N 词库（纯数据）
│   │   └── locals.d.ts          #    I18N 类型声明
│   ├── theme/                   # 🎨 界面美化
│   │   ├── index.ts             #    主题注入与移除
│   │   └── styles/              #    编译好的静态主题 CSS
│   │       ├── github.css       #      github.com
│   │       ├── gist.css         #      gist.github.com
│   │       └── status.css       #      githubstatus.com
│   ├── popup/                   # 🪟 弹出窗口
│   │   ├── popup.html           #    HTML 结构
│   │   ├── popup.css            #    深色样式表
│   │   └── popup.ts             #    开关交互逻辑
│   └── lib/                     # 📚 工具库
│       └── settings.ts          #    设置读写与默认值
├── icons/                       # 🖼️  扩展图标
└── dist/                        # 📤 构建输出目录
```

## 🔑 核心模块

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

### src/content/index.ts - 内容脚本入口

- `bootstrap()` - 读取设置并装配两大功能
- `watchSettings()` - 监听 `chrome.storage` 变更，实现开关即时生效

### src/popup/popup.ts - 设置面板

- `init()` - 加载并回显当前设置
- `bindToggle()` - 绑定开关与存储写入
- `refreshActiveTab()` - 刷新当前页面

### src/lib/settings.ts - 设置层

| 导出 | 说明 |
|:---|:---|
| `Settings` | 设置项类型定义 |
| `DEFAULT_SETTINGS` | 默认值（两项均开启） |
| `loadSettings()` | 读取设置并补齐默认值 |
| `saveSetting()` | 写入单项设置 |

## 🚀 自动化发布

仓库内置 GitHub Actions 工作流 [build-release.yml](.github/workflows/build-release.yml)：

- **推送 `v*` 标签** → 自动构建、打包 `extension.zip` 并创建 Release
- **手动触发** → 在 Actions 页面填写版本号与构建 ref，效果相同

```bash
git tag v1.0.0
git push origin master --tags
```

## ⚠️ 注意事项

1. **词库文件** - `src/i18n/locals.js` 包含静态翻译词典与正则规则，`src/i18n/locals.d.ts` 提供类型声明
2. **构建产物** - `dist/` 目录可直接加载为浏览器扩展
3. **权限极简** - 仅申请 `storage` 权限，不含后台 Service Worker，不发起任何网络请求
4. **兼容性** - 仅支持 Manifest V3 (Chromium 88+)

## 📄 开源协议

本项目基于 [MIT](LICENSE) 开源协议发布。

---

<p align="center">
  <strong>如果这个项目对您有帮助，请点个 ⭐ Star 支持一下！</strong>
</p>