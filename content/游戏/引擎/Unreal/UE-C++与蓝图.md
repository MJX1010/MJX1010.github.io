---
title: UE-C++与蓝图
tags:
  - 游戏
  - Unreal
  - C++
  - 蓝图
description: UE C++ 反射宏、委托、与蓝图协作边界的实践摘要（主要来自 UE4 学习稿提炼）
status: draft
confidence: 0.5
visibility: public
last_curated: 2026-10-30
source_count: 5
---

> [!note] 版本说明  
> 正文提炼自个人 UE4 C++ 学习稿，**未在最新 UE5 全量复核**，故 `status: draft`，`confidence: 0.5`。落地前请对照当前引擎文档中的 API 与宏行为。

## 结论

- 暴露给内容侧的字段/函数走反射宏；跨蓝图事件优先 **Multicast Delegate**，并想清楚生命周期解绑。
- C++ 与蓝图的边界：性能敏感与底层系统放 C++；调参、关卡逻辑、快速迭代可放蓝图，但要防止「蓝图意大利面」回灌到核心循环。

## 必懂概念

1. **`UCLASS` / `UPROPERTY` / `UFUNCTION`**：序列化、GC、编辑器可见性与 RPC 的基础。
2. **`FString` / `FName` / `FText`**：用途不同；热路径注意分配。
3. **GC**：UObject 树；非 UObject 指向 UObject 要用正确指针包装，避免野指针。
4. **与蓝图**：`BlueprintCallable` / `BlueprintImplementableEvent` 语义不同，别混用。
5. **编码规范**：模块 `API` 宏、头文件依赖方向，避免循环 include。

## 常见坑（摘要）

- 在 Actor 销毁后仍持有原生回调 → 崩溃；绑定成对解绑。
- 在构造函数里做依赖 World 的事 → 改用 `BeginPlay`/`OnConstruction` 合适时机。
- 蓝图改 C++ 父类布局后忘记重新编译蓝图资源。

## 蓝图 / UnLua / 编译补充

## 蓝图实践补充

- GameInstance 保的是引用，不是 Actor 拷贝；切关卡后原场景 Actor 引用会失效。需要跨关卡存活对象时明确生命周期方案。
- Open Level 可能卸掉非流送资源；固定常驻内容配合流送/正确加载方式。
- 材质参数设置前先判空；预制体更新不一定同步旧绑定。

## UnLua 注意

- 蓝图 TArray 在 Lua 侧遍历 API 从 0 开始；与 Lua 表 1 基混用时显式转换。
- UserWidget 常用「蓝图 + UnLua」；注意 Lua/C++ 数组下标不一致问题。
- UnLua 有版本更替与替代方案，上线前钉版本。

## 编译与模块问题（UE4.x 经验）

- inconsistent dll linkage / LNK2019：查模块依赖与 API 宏、头文件可见性。
- incomplete type：前向声明与头文件包含方向理清。
- 「游戏模块无法加载」：先查插件/模块配置与目标平台，再查系统权限。

> 以上条目主要来自 UE4.25–4.27 笔记，迁 UE5 需复核。

## GeekTime R4（源码修改方法论）

> **UE4** 经验；改引擎需自建分支与升级成本评估。

### 何时改引擎

- 例：Shipping 要可控日志、平台文件 API 缺陷等。优先 ini/`UE4CommandLine` 能解决的不要改源码。
- Shipping 日志：Target.cs 开关 + 注意 LogCmds 在 Shipping 可能被裁；可用 `[Core.Log]` ini 控级别。
- 本地符号调试：VS 符号路径指向引擎 PDB；**不记录公司工程绝对路径。**

## 参考链接

### 官方文档

- [Introduction to C++ Programming in UE](https://dev.epicgames.com/documentation/unreal-engine/introduction-to-cplusplus-programming-in-unreal-engine)

### 补充阅读

- [[Unreal-Engine]] · [[UE-内存性能与打包]]