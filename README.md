# Doit

Doit 是一个仅面向 Windows 10 22H2 / Windows 11 x64 的本地优先桌面效率应用。它包含任务清单、独立笔记、四象限、月/周/日日历、提醒、全文搜索、托盘驻留和完整备份恢复。

## 技术栈

- Electron + React + TypeScript + Vite
- SQLite (`better-sqlite3`) + FTS5
- Tiptap、FullCalendar、dnd-kit、TanStack Query/Virtual
- Electron Builder（NSIS 安装包与便携版）

## 手动运行与构建

按照项目约定，Codex 不会代为安装依赖、编译、打包或启动。你可以在 PowerShell 7 中手动执行：

```powershell
pnpm install
pnpm typecheck
pnpm test
pnpm dev
pnpm dist:win
```

`pnpm build` 会先把 [resources/icon.svg](./resources/icon.svg) 转换为 Windows ICO，再编译应用。最终产物位于 `release/`。

## 数据位置

- 安装版：Electron 的 `userData` 目录（通常位于 `%APPDATA%\Doit`）
- 便携版：可执行文件旁的 `DoitData` 目录
- 完整备份：`.doit-backup`，包含 SQLite 数据库和版本清单

安装版和便携版不会隐式共用数据；请使用设置中的导入/导出迁移。

## 快捷键

- `Ctrl+K`：搜索任务与笔记
- `N`：聚焦快速添加
- `Ctrl+Shift+A`：全局快速添加，可在设置中修改
- `Esc`：关闭搜索、设置或详情抽屉

## 安全与隐私

应用运行时完全离线，不包含遥测和网络请求。数据库不额外加密，依赖 Windows 账户和文件权限。错误日志不会记录任务或笔记正文。

