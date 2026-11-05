---
title: Unity-编辑器扩展与效率工具笔记
tags:
  - 游戏
  - Unity
  - Editor
  - 工具
description: Unity 编辑器扩展、多开联调与效率工具选型；强调可维护的 Editor 脚本而非插件堆砌
status: reviewed
confidence: 0.7
visibility: public
last_curated: 2026-10-29
source_count: 5
---

## 结论

- 编辑器能力优先顺序：**官方 Package Manager → 自研 Editor 脚本/窗口 → 少量经过验证的第三方（如 Odin）**。不要为每个小痛点装一个 Asset Store 包。
- 多人联调优先 **ParrelSync / 工程克隆 + 符号链接**，避免每人各打一份包。
- 命令行构建、脚本模板、自定义 Inspector 能显著降沟通成本；破解/灰产插件不进入本知识库。

## 编辑器扩展原则

1. **放对程序集**：Editor 代码进 `Editor` 文件夹或 Editor asmdef，绝不打进 Player。
2. **自定义 Inspector / PropertyDrawer**：只暴露策划/TA 真正要调的字段；复杂状态用独立 EditorWindow。
3. **菜单与快捷键**：高频操作用 `MenuItem`；危险操作（删资源、批量改 GUID）必须确认框。
4. **脚本模板**：统一公司/个人 Header、命名空间，减少空文件风格漂移。
5. **编译与域重载**：长任务用 `EditorApplication.update` 或 Job；注意 `InitializeOnLoad` 副作用。

## 多人联调：多开编辑器

| 方案 | 适用 | 注意 |
|------|------|------|
| [ParrelSync](https://github.com/VeriorPies/ParrelSync) | 本地开第二 Editor 测联机 | 镜像工程；注意 Library 体积与插件兼容 |
| `mklink` 克隆 Assets/ProjectSettings/Library | 脚本可控、不依赖包 | Windows 需管理员或开发者模式；删链接勿删源 |
| Unity 官方 Multiplayer Play Mode（新版本） | 官方路径优先跟进 | 以当前 LTS 文档为准 |

实践要点：第二实例改端口/PlayerId；不要两个实例同时写同一非库资源而不沟通。

## 效率工具分层

- **必会**：Console 过滤、Profiler、Frame Debugger、Search、Package Manager。
- **可选增强**：Odin（序列化与 Inspector）、图集/规范检查自研窗。
- **AI 辅助**：Unity MCP 类桥接（见 [[AI-Coding-与-Agent]]）可操场景/资源，但提交前必须人工 diff。

## 构建与命令行

- 用 `-batchmode -quit -projectPath ... -executeMethod ...` 做 CI 构建；日志重定向到文件。
- 构建脚本与环境相关路径（SDK、NDK、证书）放私有配置，不进公开笔记。

## 不收录

- 任何「破解」「汉化补丁商店」类来源。
- 带登录态的公司内网构建页（归 `private/`）。

## 参考链接

### 官方文档

- [Extending the Editor](https://docs.unity3d.com/Manual/ExtendingTheEditor.html)
- [Command line arguments](https://docs.unity3d.com/Manual/CommandLineArguments.html)

### 开源项目

- [ParrelSync](https://github.com/VeriorPies/ParrelSync)

### 补充阅读

- [[Unity-框架与工具]] · [[Unity-知识索引]] · [[AI-Coding-与-Agent]]