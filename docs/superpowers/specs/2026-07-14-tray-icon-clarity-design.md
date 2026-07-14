# Doit 托盘图标清晰度优化设计

## 背景

本轮优化的起点是 `electron/main.ts` 在运行时创建一个 32×32 内联 SVG，再调用 Electron `nativeImage.resize()` 缩放到 16×16。该流程会在小尺寸和 Windows 高 DPI 缩放环境中引入额外重采样，使图标边缘发虚、图形难以快速辨认。

多尺寸托盘架构现已完成：项目具有独立的 `resources/tray-icon.svg`，资源脚本生成 16/20/24/32/40/48px 表示，Electron 直接加载 `tray-icon.ico` 并提供安全回退。当前托盘 SVG 使用白色对号；用户本次只要求把对号替换为白色 `Do` 字标。

## 目标

- 托盘使用蓝底白色 `Do` 字标，直接表达 Doit 品牌。
- 在 Windows 100%–300% 常见显示缩放下，为系统提供接近目标物理尺寸的静态图像，避免运行时缩小 32px SVG。
- 16px 预览中，大写 `D` 和小写 `o` 可以分辨，白色字标与蓝色底形边缘清楚。
- 保持现有托盘菜单、双击打开和应用生命周期行为不变。

## 非目标

- 不修改应用主图标、安装包图标或窗口图标。
- 不增加托盘状态动画、任务数量角标或主题切换功能。
- 不调整托盘菜单内容或交互。

## 已选视觉方案

采用用户确认的「蓝底白色 Do」方案：

- 蓝色圆角方形，颜色与主图标保持一致（`#3974F6`）。
- 图形在 16×16 设计网格四周保留约 1px 安全边距。
- 中央放置白色 `Do`：`D` 大写、`o` 小写，使用粗笔画并针对 16px 做视觉居中与字间距调整。
- 字标直接使用 SVG 矢量路径，不使用 `<text>` 或系统字体，确保不同生成环境得到一致轮廓。
- 不保留对号或主图标左上方的浅色横线，避免 16px 下形成噪点。

## 已实现且保持不变的基线

### 1. 托盘源图标边界

`resources/tray-icon.svg` 的唯一职责是描述托盘专用图形。源图使用 16×16 `viewBox` 和小尺寸优先的矢量路径，使各输出尺寸从同一套确定性几何结构生成。

它不替代 `resources/icon.svg`；主图标继续保留原有横线和造型。

### 2. 静态资源生成

现有 `scripts/generate-icon.mjs` 已完成以下行为，本次不修改：

- 保留现有主图标 PNG/ICO 生成行为。
- 从 `resources/tray-icon.svg` 生成 16、20、24、32、40、48px PNG 表示。
- 将这些表示写入 `resources/tray-icon.ico`。
- 托盘中间 PNG 输出放在 `resources/generated/tray/`，避免与主图标输出混淆。

这些尺寸覆盖 16 DIP 托盘图标在 100%、125%、150%、200%、250% 和 300% 缩放下的常见物理像素需求。Electron/Windows 从 ICO 中选择合适表示，主进程不再主动缩放图像。

### 3. 主进程加载

现有 `electron/main.ts` 已通过辅助函数统一处理以下路径，本次不修改：

- 打包环境：`process.resourcesPath/resources/<file>`。
- 开发环境：当前输出目录到项目 `resources/<file>` 的相对路径。

窗口图标继续加载 `icon.ico`。`createTray()` 已通过 `nativeImage.createFromPath()` 加载 `tray-icon.ico`，并把得到的原始多表示图像交给 `Tray`；主进程不再创建或缩放运行时 SVG。

### 4. 错误处理

若 `tray-icon.ico` 不存在或 Electron 返回空图像，则回退到现有 `icon.ico`。若两个图标都无效，则记录启动错误并退出，避免托盘生命周期下出现不可见后台进程。该行为已实现，本次不修改。

## 本次增量修改

- 只修改 `resources/tray-icon.svg`。
- 保留蓝色圆角矩形及其尺寸、颜色和安全边距。
- 删除当前白色对号路径。
- 增加白色 `Do` 自定义矢量路径；不得使用 `<text>`、系统字体、Web 字体或外部字体文件。
- 不修改 `scripts/generate-icon.mjs`、`electron/main.ts`、`electron-builder.yml` 或应用主图标资源。
- 用户运行现有 `pnpm assets` 后，由既有流程重新生成托盘 PNG 和 ICO。

## 数据流

```text
tray-icon.svg
  → generate-icon.mjs
  → 16/20/24/32/40/48px PNG representations
  → tray-icon.ico
  → Electron nativeImage.createFromPath()
  → Windows Tray（系统选择 DPI 对应表示）
```

该改动不涉及数据库、IPC 或渲染进程数据。

## 验证

Codex 不运行编译、打包、安装或启动命令。实现后执行以下静态检查：

- `resources/tray-icon.svg` 不含 TODO、TBD 或占位内容。
- SVG 不含 `<text>`、`font-family`、字体文件引用或外部资源。
- SVG 不再包含旧对号路径 `M4 8.2 6.6 11 12.3 5`。
- 蓝底矩形仍为 `x="1" y="1" width="14" height="14" rx="3" fill="#3974F6"`。
- `scripts/generate-icon.mjs` 的托盘尺寸仍为 16/20/24/32/40/48px，且本次没有修改该文件。

用户手动执行项目现有资源生成/构建流程并完成视觉验证。

视觉验收应覆盖：

- Windows 10 22H2 或 Windows 11。
- 浅色任务栏，至少检查 100% 和一个高 DPI 缩放档位。
- 16px 下能读出 `Do`；`D` 与 `o` 不粘连、不断笔，也不糊成无法辨认的白色块。
- 图标没有被裁切，蓝色底形与相邻系统托盘图标视觉重量接近。
- 鼠标悬停仍显示 `Doit`，双击、右键菜单与退出行为保持正常。

## 验收标准

- 托盘代码不再创建或缩放运行时 SVG。
- 托盘加载专用的多尺寸静态 ICO，并在资源无效时安全回退。
- `Do` 必须由自定义 SVG 矢量路径构成；不得使用 `<text>`、系统字体或任何字体依赖。
- 主应用图标与托盘菜单功能无变化。
- 用户确认托盘实际显示能辨认出 `Do`，并且比原图更清晰。
