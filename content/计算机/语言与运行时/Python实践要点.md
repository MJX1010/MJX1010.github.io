---
title: Python实践要点
tags:
  - 计算机
  - Python
description: Python 做工具脚本/导出时的实践摘要
status: reviewed
confidence: 0.8
visibility: public
last_curated: 2026-12-09
source_count: 3
---

## 结论

- 用 venv 隔离；`ModuleNotFoundError` 优先查解释器是否点错环境。
- 版本间小差异也可能改行为，CI 钉版本。
- 处理 Unity YAML/工程文件时，用明确依赖库并写幂等脚本；打包 exe 注意隐藏导入。

## 确定工具脚本读写的数据契约

文本文件的原始内容是字节。决定如何解码之后，Python 得到字符串。文件名后缀或者本机编辑器显示正常，无法证明它在另一台机器上用默认编码也能读对。

### 安全读入中文配置

对程序自己写出的 JSON 或 Markdown，约定 UTF-8，读取时显式传入编码。若兼容只来自明确的旧导出器，可以针对该入口使用 `utf-8-sig`；混杂的 GBK 或 UTF-16 需要按来源识别并在转换前保留原稿。使用 `errors="ignore"` 会吞掉字节，不适合需要核对字节完整性的构建或归档。

```python
from pathlib import Path
import json

source = Path("input.json")
payload = json.loads(source.read_text(encoding="utf-8"))
content = json.dumps(payload, ensure_ascii=False, indent=2) + "\n"
assert json.loads(content) == payload
```

真实写入前先确认目标格式、保存位置和覆盖策略。需要避免部分文件时，可写到同目录临时文件，检查内容后切换；多个实例竞争同一个目标时，还需要单独约束写入者。

当脚本调用外部工具，入口用参数数组传递路径，同时检查退出码与产物。测试至少包含中文、空格、无权限目录、损坏输入和工具返回失败。生成 EXE 后再次在新环境核对依赖、工作目录和配置读取行为。

## 用实际解释器核对依赖装到了哪里

同时安装多套 Python 时，命令查找与依赖安装要使用同一解释器。先在运行脚本的入口确认版本和 `sys.executable`。安装、列举包或排查导入失败时使用该解释器的 `-m pip`，以便与实际运行环境一致。

可在一个干净虚拟环境中分别验证正确依赖、缺失依赖和错误启动目录。工具的退出状态应能区分输入损坏、依赖缺少与处理失败。诊断信息保留版本和错误类别，发布给他人时用可复现的相对路径示例。

## 参考链接

### 官方文档

- [Python docs](https://docs.python.org/3/)

### 补充阅读

- [[编程语言]] · [[DevOps常用工具链]]
- [Python 文档：文本与二进制 I/O](https://docs.python.org/3/library/io.html#text-i-o)
