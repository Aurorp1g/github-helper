# 发布工具

本目录存放维护版本号与发布流程的 PowerShell 脚本，供本仓库维护者本地使用，不参与扩展构建。

| 脚本 | 作用 |
| --- | --- |
| `bump-version.ps1` | 只改版本号，不动 git |
| `release.ps1` | 改版本号 + 提交 + 打标签 + 推送 |

## 环境要求

- Windows PowerShell 5.1 或更高版本
- 已安装 Git，且 `git push` 凭证已配置（HTTPS 或 SSH 均可）
- 脚本会自动定位仓库根目录（脚本所在目录的上一级），因此可在任意路径调用

## bump-version.ps1

交互式改写版本号。

```powershell
.\release-tools\bump-version.ps1
```

运行后提示输入版本号，`1.2.3` 与 `v1.2.3` 两种写法都可以（`v` 前缀会被自动去掉，写文件时不带 `v`）：

```
Enter version (e.g. 1.2.3 or v1.2.3): 1.2.3
Updated package.json
Updated package-lock.json
Updated manifest.json
Updated README.md
Updated README.md
Updated src\popup\popup.html
Version bumped to 1.2.3
```

也可以带参数调用，跳过交互输入（`release.ps1` 就是这样调用它的）：

```powershell
.\release-tools\bump-version.ps1 -Version 1.2.3
```

### 改写的 6 处

脚本把需要修改的位置写死成一张表，以当前版本号为基准做**纯字面量替换**：

| 文件 | 被替换的内容 | 次数 |
| --- | --- | --- |
| `package.json` | `"version": "1.2.2"` | 1 |
| `package-lock.json` | `"version": "1.2.2"` | 2 |
| `manifest.json` | `"version": "1.2.2"` | 1 |
| `README.md` | `version-1.2.2-blue.svg` | 1 |
| `README.md` | `git tag v1.2.2` | 1 |
| `src/popup/popup.html` | `>v1.2.2</span>` | 1 |

`package-lock.json` 只改前两处（顶层与 `packages[""]`），依赖项里的版本号（如 `"marky": "^1.2.2"`）不会被误改。

`src/popup/popup.ts` 运行时用 `chrome.runtime.getManifest().version` 读取版本，`manifest.json` 才是权威来源，`popup.html` 里的文本只是兜底显示，所以两处都要同步。

### 安全性

- **不使用正则**，只匹配完整且唯一的字面量，避免误伤相似内容
- **命中次数必须精确相等**，文件结构变动导致找不到或找到多处时直接中止
- **先检查后写入**：所有改动先在内存中完成，全部校验通过才落盘，任何一处失败都不会写入任何文件
- 版本号已等于目标时提示 `Version is already ..., nothing to do` 并退出，可重复执行

### 失败示例

```
Invalid version: abc (expected 1.2.3)
Cannot find 'version-1.2.2-blue.svg' in README.md, aborted, no file was written
```

## release.ps1

一条龙发布：改版本号 → 提交 → 打标签 → 推送。

```powershell
.\release-tools\release.ps1
```

交互流程：

```
Enter version (e.g. 1.2.3 or v1.2.3): 1.2.3

Branch : master
Commit : chore: 版本更新至 v1.2.3
Tag    : v1.2.3
Push   : origin master, origin v1.2.3

Proceed? (y/N): y
```

确认后依次执行：

1. 调用 `bump-version.ps1 -Version 1.2.3` 改写版本号
2. `git add -A`
3. `git commit -m "chore: 版本更新至 v1.2.3"`
4. `git tag -a v1.2.3 -m "chore: 发布 v1.2.3"`
5. `git push origin <当前分支>`
6. `git push origin v1.2.3`

推送标签后会触发 [build-release.yml](../.github/workflows/build-release.yml)：自动构建、打包 `extension.zip` 并创建 Release。

### 保护机制

- **确认发生在改文件之前**：输入 `N` 或直接回车，磁盘上不会发生任何改动
- 当前处于 detached HEAD、或本地已存在同名标签时，直接中止
- 每一步都检查退出码，`add` / `commit` / `tag` / 两次 `push` 任一失败立即停止，避免出现"提交成功但标签没推上去"的中间状态
- 版本号改写后若工作区没有变化，提示 `Nothing to commit` 并中止

### 失败示例

```
Tag v1.2.3 already exists locally, aborted
Aborted by user, nothing was changed
git push tag failed, aborted
```

## 编码注意事项

`release.ps1` 内含中文提交信息，文件保存为 **UTF-8 带 BOM**；`bump-version.ps1` 输出全为英文，保存为 UTF-8 无 BOM。

PowerShell 5.1 会把无 BOM 的 UTF-8 当作 ANSI/GBK 解码。如果编辑后把 `release.ps1` 另存为无 BOM 的 UTF-8，中文提交信息会变成乱码（脚本仍能运行，但乱码会被写进 git 历史），请保持带 BOM。