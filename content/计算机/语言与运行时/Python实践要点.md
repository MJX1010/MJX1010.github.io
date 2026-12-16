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
source_count: 6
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

## 在旧环境之外重建项目依赖

Python 路径变化后，旧的 `pip.exe` 启动器可能还指向原解释器。先验证解释器，再由它调用 `pip`。Windows 下可在项目目录执行下面的命令。

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -c "import sys; print(sys.executable); print(sys.prefix != sys.base_prefix)"
.\.venv\Scripts\python.exe -m pip --version
```

核对第二条命令的首行指向新环境，末行是 `True`。第三条命令输出中的路径也应位于新环境。随后按项目已确认的依赖声明安装。搬迁工程目录后，从依赖文件重建环境。Linux 用户在同样的位置使用 `.venv/bin/python`。

系统工具经常依赖发行版自带的 Python。安装业务依赖时使用项目环境，避免改动系统解释器和全局软件包。

## 正则校验要明确整串、字符集与工作量边界

例如编号契约为两个大写 ASCII 字母、一个短横线、四个 ASCII 数字。对整个输入匹配，末尾换行、前缀和全角数字都应失败。这里把允许字符范围直接写进模式，所需名称与业务规则一致。

```python
import re

record_id = re.compile(r"[A-Z]{2}-[0-9]{4}")
assert record_id.fullmatch("AB-0042") is not None
assert record_id.fullmatch("AB-0042\n") is None
assert record_id.fullmatch("xAB-0042") is None
assert record_id.fullmatch("AB-０１２３") is None
```

处理多行文本时，先确认是要找某行、整个块还是多个块。用样例补齐最后一个换行、找不到边界及空输入。对会来自网络或批处理的大文本，先用长度、行数或结构限制缩小工作量。尽量简单地表达边界，避免嵌套模糊量词。有执行超时功能的引擎可再规定时间预算，遇到超时按明确错误或降级处理。异步调度会改变等待所在的线程，无法消除解析成本。

## 分开处理启动目录、资源目录与程序产物

同一脚本可能被用户从其他目录启动。读取随脚本分发的小型测试配置时，先按脚本位置定位资源，再按配置约定解码。将以下示例保存为 main.py，旁边准备内容为 `{"label":"示例"}` 的 UTF-8 settings.json。从另一个工作目录运行，结果应一致。

```python
from pathlib import Path
import json

settings_path = Path(__file__).resolve().with_name("settings.json")
with settings_path.open(encoding="utf-8") as stream:
    settings = json.load(stream)
assert settings["label"] == "示例"
```

配置包化后，可以用 importlib.resources 访问包资源。可由用户编辑的配置应放在用户选定路径或约定的外部配置目录。打包工具可能把内置资源解压到临时目录，不宜将其当作长期写入目录。验收时分别从工程路径、其他当前目录和构建产物启动，记录从哪读取和写入，避免只在开发环境成功。

## 参考链接

### 官方文档

- [Python docs](https://docs.python.org/3/)

### 补充阅读

- [[编程语言]] · [[DevOps常用工具链]]
- [Python 文档：文本与二进制 I/O](https://docs.python.org/3/library/io.html#text-i-o)
- [Python venv 官方文档](https://docs.python.org/3/library/venv.html)
- [Python 正则整串匹配](https://docs.python.org/3/library/re.html#re.fullmatch)
- [Python pathlib](https://docs.python.org/3/library/pathlib.html)
