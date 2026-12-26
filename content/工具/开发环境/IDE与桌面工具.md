---
title: IDE与桌面工具
tags:
  - 工具
  - IDE
  - 开发环境
description: IDE 与桌面开发工具选型；强调官方通道与可迁移配置
status: reviewed
confidence: 0.7
visibility: public
last_curated: 2026-12-09
source_count: 9
---

## 结论

- 按语言生态选 IDE：**Rider / VS**（C#/Unity）、**VS / CLion**（C++）、**VS Code**（脚本与轻量编辑）。
- 插件只留「每周都用」的；配置用 Settings Sync 或点文件进点仓库。
- CI/CD 概念与容器见 [[DevOps常用工具链]]，本页不堆下载站镜像链接。

## 推荐分工

| 工作 | 工具 |
|------|------|
| Unity 主开发 | Rider 或 Visual Studio + Unity 支持 |
| 通用编辑 / Markdown | VS Code / Cursor 等 |
| Diff | 系统 Diff 或 Beyond Compare（正版） |
| 终端 | Windows Terminal + pwsh；远程用 ssh |

## 注意

- 激活工具、破解版不收录。
- 公司统一安装包与许可证服务器地址 → `private/`。

## GeekTime R3（Visual Studio / Bat 入口）

### Visual Studio（C++ 工程常见）

- 附加包含目录 / 附加库目录 / 附加依赖项：分别服务编译头文件、链接 `.lib`、运行时 `.dll`。
- 可用 `#pragma comment(lib, "xxx.lib")` 辅助链接；运行时 DLL 需在输出目录、系统目录或 `PATH` 可达（可用生成后事件 `xcopy`）。
- 改属性时先确认「配置 × 平台」作用域（Debug/Release、Win32/x64 等）。
- 导航：`Ctrl+-` / `Ctrl+Shift+-` 前后跳编辑位置；大小写转换等见官方编辑器文档。
- **本机绝对路径、公司内部库名不写入公开笔记。**

### 批处理与终端

- 日常自动化见 [DevOps常用工具链](/工具/DevOps与自动化/DevOps常用工具链) R3 节；IDE 内终端注意编码与管理员权限场景。

## GeekTime R4（VS Code / Vim / Beyond Compare / Windows Tips）

### VS Code

- 常用：Remote-SSH、ESLint、Prettier（可 `formatOnSave`）、C/C++ 扩展与 `c_cpp_properties.json` includePath。
- Snippet 可做文件头模板；勿把个人隐私写进默认 snippet 再提交仓库。

### Vim 速查

- `:set nu`、`:set ff`（dos/unix）；`:g/^$/d` 删空行；`:sort u` 去重行。

### Beyond Compare

- 正版对比工具；可作 SVN/Git 外部 diff；JSON 可用格式化脚本再比。路径用本机配置，不写进公开笔记。

### Visual Studio 安装

- 通过官方安装器按工作负载勾选（.NET / C++ / 游戏等）；版本与引擎文档矩阵对齐即可。

### Windows 效率（禁破解）

- 窗口跑出屏幕：`Alt+Tab` 选中 → `Alt+Space` → `M` → 方向键移回。
- 文件占用：任务管理器/资源管理器查句柄；桌面无响应可「运行新任务」`explorer`。
- 显存查看：`dxdiag` → 显示。**破解/激活类内容一律不收录。**

## 从工程生成需求反推 Visual Studio 组件

先打开项目文件判断目标框架或 C++ 工具集，再检查 Visual Studio Installer 的对应工作负载与组件。仅装 IDE 能浏览代码，也可能在实际构建时缺少框架目标包、旧工具链或 Windows SDK。VS 版本和编译器工具集版本应分别记录。已有安装用安装器修改组件，避免把旧下载器或扩展安装包当成长期入口。

### 用小工程验证工具链

1. 记录项目原本指定的 `PlatformToolset` 和 `WindowsTargetPlatformVersion`。
2. 在开发者命令行核对编译器版本，并用原工程的解决方案构建指定配置和架构。
3. 如果团队使用 FASTBuild，从项目固定的配置文件读取工具链信息，先跑一个目标，记录实际选用的编译器、SDK 和产物路径。
4. 新工具链的适配先用独立配置验证，再决定是否更新权威配置。旧版本教程的 SDK 路径和版本值只对原环境有效。

## 从不同工作目录运行同一个 Batch 入口

批处理的 `%~dp0` 是脚本文件所在的盘符和目录，`%CD%` 是启动时的工作目录。将下面内容保存为 check.cmd，在它旁边放一个空 fixture.dat，从另一个目录执行。文件存在时得到 fixture ready 和退出码 0，文件缺失时返回 3。

```bat
@echo off
setlocal
if not exist "%~dp0fixture.dat" exit /b 3
echo fixture ready
exit /b 0
```

排查 PATH 时，先用 Windows 的 `where.exe` 或 PowerShell 的 `Get-Command` 核对当前实际执行的文件。工具版本、命令入口和工作目录应一同记录。遇到文件占用时先确认持有句柄的程序，核对是否还有未保存内容，再通过该程序的正常关闭流程释放。

## 区分头文件、链接库与运行模块

C++ 编译阶段需要可读的声明。链接阶段需要所选架构的定义，例如静态库或 DLL 导入库。运行阶段还要能加载实际 DLL 及其传递依赖。用最小程序从自己的工作目录运行，再从不同启动目录运行，验证找到的是随应用部署的版本。避免通过全局路径遮掩依赖漏装。

核对崩溃时，先用调试器确认所加载模块的路径和版本，再确认符号与模块匹配。平台架构、构建配置和符号身份都吻合之后，再回到代码。源码导航还应区分编辑器集成和构建入口。LSP 负责提供语言特性，扩展能显示补全并不能证明目标项目可以构建或运行。

## 参考链接

### 官方入口

- [Visual Studio](https://visualstudio.microsoft.com/)
- [JetBrains Rider](https://www.jetbrains.com/rider/)
- [Visual Studio Code](https://code.visualstudio.com/)

### 补充阅读

- [[DevOps常用工具链]] · [[Obsidian与知识库]] · [[AI-Coding-与-Agent]]
- [Visual Studio Community 工作负载与组件 ID](https://learn.microsoft.com/en-us/visualstudio/install/workload-component-id-vs-community)
- [Microsoft Windows 批处理参数](https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/call)
- [Microsoft C/C++ DLL 构建文档](https://learn.microsoft.com/en-us/cpp/build/dlls-in-visual-cpp)
