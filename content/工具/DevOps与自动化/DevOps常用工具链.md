---
title: DevOps常用工具链
tags:
  - 工具
  - DevOps
  - Git
  - Docker
  - Jenkins
description: 个人常用 DevOps 工具链的公开实践摘要（不含内网地址与账号）
status: reviewed
confidence: 0.7
visibility: public
last_curated: 2026-12-09
source_count: 14
---

## 结论

- 版本控制以 **Git** 为主；大二进制进 LFS/制品库；`CRLF/LF` 用 `.gitattributes` 钉死。
- CI（Jenkins 等）负责可重复构建；密钥用凭据插件，不进仓库。
- 容器（Docker）用于统一构建/运行环境；Windows 容器与 Linux 容器差异要心里有数。

## Git

1. 有意义的原子提交；秘密扫描进 pre-commit 或 CI。
2. 大文件误提交：及时从历史移除（需团队授权）或至少从后续提交剔除。
3. submodule 适合第三方引擎插件，不适合当「第二大脑笔记库」。

## Jenkins（概念层）

- 触发方式：轮询 VCS / Webhook / 客户端 hook；优先 Webhook。
- Python 步骤注意实时 flush 日志，避免「假死」观感。
- **具体 Job URL、账号属于 private**。

## Docker

- 开发机：Docker Desktop；注意文件共享与卷性能（Windows）。
- 镜像：固定 tag，不用失控的 `latest` 上生产。
- 本知识库本地预览亦用 Compose，见仓库根 `docker-compose.yml`。

## Shell / 脚本

- 常用：`rsync`、`awk`、批处理；复杂逻辑优先 Python/ pwsh 并版本化。
- Unity 命令行构建脚本与 CI 打通（`-batchmode`）。

## GeekTime 精读补充（构建/adb/Git）

## Unity 自动构建补充

- iOS：图标可用 Xcode Asset Catalog / 导出工程生成的 `.appiconset`；多图标方案在 Editor 脚本拷贝到 `Images.xcassets`。
- 解析 `.car` 可用专用工具做资源核对；正式流水线以可重复脚本为准。
- 命令行构建参数与证书配置走 CI 密钥库，不进公开笔记。

## adb 常见问题

- `unauthorized` / `offline`：重插授权、检查调试模式与 WLAN adb 端口。
- 连接超时/拒绝：确认设备监听 `5555`、同网段与防火墙。
- 与引擎联调时先固定一条「有线可用」基线，再启无线。

## 其他

- FASTBuild：分布式编译加速，需可发现的 worker 可执行文件；缺省会报 unable to find executable。
- Git：`revert` 保留历史，`reset` 改写未推送历史；大文件误提交尽早从后续提交剔除并加强 ignore。

## GeekTime R2（Docker/Shell/awk/bsdiff/Maven）

### Docker：save/export 区别

- `export/import` 来自容器快照，体积小但丢历史与元数据，适合做「固化基础环境」镜像。
- `save/load` 保留镜像层历史；多镜像打包能力不同，按场景选。
- Compose 用于多服务编排；标签钉死，避免漂 `latest`。

### Shell / awk 速查原则

- 多行写入用 heredoc（`<<EOF`）；用 `$?` 判断上一条命令。
- awk 适合日志/CSV 列抽取与连接数统计；复杂逻辑改 Python 更可测。

### 差分包 bsdiff

- 思路：旧文件建索引 → 与新文件比出 diff/extra → 压缩为 patch。索引阶段常是瓶颈（约 O(n log n)）。
- 游戏热更可用同类差分思路，但要做校验与失败回滚。

### Maven

- 私服（Nexus 等）统一二方包；Docker 可拉起私服，账号不进公开笔记。

## GeekTime R3（SVN / Linux / Bat 要点）

### SVN（仍在用集中式仓库时）

- 与 Git：集中式 vs 分布式；SVN 全局修订号；分支多为目录拷贝；日志/历史常需联网。
- 实用命令层：`checkout` / `update` / `commit` / `status` / `log` / `revert`；冲突先理解再 resolve。
- Hook：`pre-commit` 可强制非空日志；`pre-revprop-change` 控制是否允许改 `svn:log`；Windows 钩子需 bat，勿直接跑 Linux tmpl。
- `cleanup`、`relocate`、`externals`、`ignore`/`global-ignore` 是常见运维操作；**内网仓库 URL、账号不进公开区**。

### Linux 基础（超 shell 速查）

- 发行版选型直觉：Ubuntu 偏开发桌面；CentOS/RHEL 偏稳定服务器（具体版本以当前 LTS 为准）。
- 虚拟机：NAT/桥接/Host-Only 差异要先弄清；局域网访问常靠端口映射；BIOS 需开 VT-x/SVM。
- 与 Android 联调：宿主机 adb + 设备授权；JDK 安装方式多种，版本与构建工具链对齐。

### Windows Bat（精选，非整本语法书）

- 脚本首行常用 `@echo off`；用 `%errorlevel%` 判成败。
- 目录：`cd /d` 换盘符；`dir /s`、`md`/`rd /s/q`、`del /q/a/f` 慎用强制删除。
- 排障：`netstat -ano` 查端口占用；环境变量变更后新开终端再验。
- 复杂逻辑优先 PowerShell/Python；Bat 适合薄封装与遗留流水线。

## GeekTime R4（STF / 自动化 / 工具入口 / 博客归档）

### OpenSTF / DeviceFarmer（概念）

- 开源手机农场：Web 远程真机；社区维护见 DeviceFarmer 镜像线。
- 常见坑：Node 大版本敏感可用 nvm；劣质数据线导致 disconnect；部分机型需开启 USB 安装权限。
- 部署直觉：主节点跑 STF + 子节点只暴露 ADB，或主从都跑 STF 以便自动发现设备。**内网地址/公司封装不公开。**

### 自动化测试（概念）

- 客户端自动化应可重复、可分层（冒烟/回归）；与 CI 触发挂钩；具体公司流水线留 private。

### Windows 包管理与个人站

- 包管理可考虑 Chocolatey / Scoop（正版工具安装）。
- 历史博客：Hexo/Hugo + GitHub Pages 即可；`hexo g/s/d` 流程；**勿在公开笔记写真实邮箱/SSH 私钥步骤细节**（用官方文档）。

### Bat 去重

- `scripts/Windows-Bat命令.md` 与 R3 Bat 精选重复，本轮不再扩写。

## 让一次构建可以回读和复现

把构建拆为取源、生成、编译、归档和发布。每个阶段记录能支撑下一阶段的输出。取源阶段保存精确提交或修订，生成阶段保存权威输入及摘要，编译阶段记录平台和工具版本。

| 阶段 | 最少证据 | 失败时的处理 |
| --- | --- | --- |
| 取源 | 项目、分支、实际修订和工作副本状态 | 先确认本地修改和依赖版本，避免用重新拉取掩盖问题 |
| 生成与编译 | 生成输入、构建参数、工具版本和失败步骤 | 用相同快照复现，保留首条失败证据 |
| 归档 | 产物路径、摘要、大小和构建标识 | 确认文件可读，发布前重新核对摘要 |
| 发布 | 独立的发布回执和目标环境 | 保留已归档产物，查明上传或目标端失败 |

举例，Android 打包成功但上传中断时，下载入口缺失属于发布阶段结果。复现时先拿已归档包对照指纹，不需要为了验证上传链路再重编译一份新包。

版本控制的工作副本操作也有独立范围。合并或更新前先查看状态和目标分支。SVN 的 `cleanup` 用于恢复工作副本内部状态，遇到文本冲突仍需读取差异并单独解决。修改环境配置后记录复现输入、防止把机器特有的绝对路径或账号参数固化到共享构建。

## 按版本控制模型判断分支和历史操作

SVN 以服务器仓库为中心，提交修订标识是仓库级的数字。目录分支通常可以通过仓库端的低成本复制创建。Git 在本地保存当前克隆包含的历史和对象，可在离线时查看这些数据及提交。浅克隆只包含选定深度的历史，离线搜索无法取得未下载的部分。

| 操作 | SVN 核对项 | Git 核对项 |
| --- | --- | --- |
| 判断当前内容来源 | 工作副本 URL、修订、是否混合修订、外部引用 | 当前分支、提交、工作树、暂存区和子模块 |
| 处理协作冲突 | 更新或合并产生的冲突，以及本地修改范围 | 合并或变基前的位置，冲突文件和暂存结果 |
| 排除临时文件 | 工作副本属性及本机全局忽略设置 | 项目忽略、全局忽略和文件是否已被跟踪 |

忽略规则主要影响尚未跟踪的文件，已纳入版本控制的文件需要单独处置。调试一个旧构建时先保住现有修改，再选择正确的源快照。SVN 和 Git 在项目大小、网络、历史深度和操作类型不同的情况下成本不同，实际耗时以同一场景测量为准。

## Docker Desktop 在 Windows 上无法启动时先核对后端

先确认当前要运行 Linux 容器还是 Windows 容器，以及 Docker Desktop 选用的后端。不同后端依赖的 Windows 版本、虚拟化组件和权限条件可能不同。旧安装截图中出现某项可选功能时，先查对应版本与后端的系统要求。

可在 PowerShell 中使用以下只读检查采集线索：

```powershell
wsl --status
docker version
```

若当前后端依赖 WSL，第一条命令可核对 WSL 状态。第二条命令要区分客户端部分和服务端部分，客户端能运行只说明命令可用。如果服务端不可访问，优先检查 Desktop 启动日志与后端状态，再核对网络代理、镜像地址或应用容器配置。

记录 Windows 版本、Desktop 版本、后端、服务端检测结果和首个启动错误。调整一项环境条件之后重新核对服务端连通和一个最小容器运行，用预期结果确认问题在哪一层。

[Docker Desktop 的 Windows 系统要求和后端说明](https://docs.docker.com/desktop/setup/install/windows-install/)

## 审查 SVN 修订时从日志走到实际行为

版本日志解释改动意图。审查时再读取修订的路径和差异，从变更位置找到调用入口、生成来源和失败处理。一个可追溯的记录至少有修订、文件、关键符号、实际影响和验证证据。

本地示例中的 123 为虚构修订号。两条命令用于读取已知修订的记录和差异：

```sh
svn log -v -r 123
svn diff -c 123
```

如果差异只出现在派生产物中，先核对源数据和生成流程，确认下次生成是否会复现同样结果。如果差异改了数据格式，沿读写双方追踪版本与缺省字段的实际行为。只有源码证据和定向验证都已取得，才写下风险是否成立。

## 区分找不到命令、脚本受限和文本乱码

PowerShell 报告找不到 `npm` 时，先确认对应安装目录和命令解析结果。使用 `Get-Command npm -All` 观察同名命令的类型与优先级。若 PowerShell 已解析到启动脚本但提示不允许运行，再查当前组织策略和受支持的启动入口，避免用全局降低执行策略绕过问题。

编码排障也按层记录。系统区域设置影响一些使用旧系统编码的程序，终端代码页影响部分命令输入输出，程序还可能自己指定字符串编码。文件的原始字节并不会因为终端切换就改变。复现时选自造中文文本，先确认源文件字节及读取方解码，再单独校验终端输出。

批量文本修改用工作副本验收。Vim 中先用全局匹配打印命中行，再根据输出决定清理范围。像 `:sort u` 这样的命令兼有排序与去重，会改变行序。对于日志、配置和有顺序语义的数据，应先明确是否允许重排，再选实现。

## 为构建日志校验编码和退出状态

在同一构建节点用一个临时任务分别输出两次，第一次打印中文后成功结束，第二次打印中文后返回约定的非零退出码。区分三个位置。子进程写出的字节、Jenkins 采集输出时的解码、浏览器打开构建附件时的字符集各自有自己的配置。

Python 输出进度可用 `print("构建开始", flush=True)`，也可用 `python -u` 调整缓冲。如果节点上的脚本以 UTF-8 输出，流水线步骤也应按 UTF-8 解码。例如调用 Jenkins 的 `bat` 或 `sh` 时指定对应的 `encoding`。如果步骤用 `returnStatus` 接收退出码，必须让流水线按该值处理失败。把输出作为附件时，检查实际内容和响应字符集。向任意旧日志插入 UTF-8 BOM 并不会把旧编码转换成 UTF-8。

Shell 中用固定格式 `printf '%s\n' "$message"` 输出内容。用 `if [ -n "$value" ]; then` 检查非空。引号保留空值、空格和通配符的原义。Windows Batch 中 `%~dp0` 是脚本所在路径，`%CD%` 是调用时的工作目录。用包含空格的测试目录分别从脚本目录和外部目录调用，确认相对资源位置一致。

## 按输出来源核对字节和解码

旧工具与现代 Python 可能在不同的边界采用不同编码。排障先保存子进程产生的原始 stdout 和 stderr 字节，各自按生产方约定解码，再决定如何显示或写入 UTF-8 文件。避免只改变 Python 自身的终端编码就推断所有子进程都改了输出。

这个例子故意让一个子进程的两路数据使用不同编码。先用二进制方式分别接收，验证实际字节能按指定编码严格解码。

```python
import subprocess
import sys

producer = (
    "import sys\n"
    "sys.stdout.buffer.write('示例'.encode('gb18030'))\n"
    "sys.stderr.buffer.write('完成'.encode('utf-8'))\n"
)
result = subprocess.run([sys.executable, "-c", producer], capture_output=True, check=True)
assert result.stdout.decode("gb18030", errors="strict") == "示例"
assert result.stderr.decode("utf-8", errors="strict") == "完成"
```

生产排障时写下工具版本、生成端约定、实际原始样例和读取端解码。编码未知时，把失败位置和少量原始字节记入受控日志，再查实际生产端。静默替换未知字节会掩盖不兼容，改变系统区域设置也不能修复每一个既有文件。

## 用固定输入验证文本筛选和仓库状态

按字段分析文本前，先把输入格式、分隔符、字符编码和缺失值定下来。awk 的 NR 是从开始读取以来的记录数，FNR 在换文件时重新开始。数组的 for-in 遍历不保证指定顺序，稳定输出应显式排序或按已知索引。输入可能有带引号或跨行字段时，用完整的格式解析器。

以下程序读三列以竖线分隔的记录。第二列需要非负整数，最后输出构建记录数量、分钟数和非法记录数。用 `build|4|first`、`build|6|second`、`build|?|invalid` 和 `test|8|later` 四行测试，应得到 2、10 和 1。

```awk
BEGIN { FS = "|" }
NF != 3 || $2 !~ /^[0-9]+$/ { invalid++; next }
$1 == "build" { count++; minutes += $2 }
END {
    printf "count=%d\nminutes=%d\ninvalid=%d\n", count, minutes, invalid
}
```

批量处理文件名时，让工具保留原参数边界。避免用空白切割文件列表，再将结果拼成命令。PATH、脚本工作目录和定时任务启动的环境可能互不相同。先拿带空格的本机样本测试，把退出码和真实路径记录下来。

### Git 和 SVN 分别核对提交视图

Git 把工作区和索引分开。准备提交时分别查看 `git diff` 和 `git diff --cached`。在自动化中可用 `git status --porcelain=v1 -z` 保留复杂文件名并使用稳定输出。忽略规则主要影响未跟踪路径。路径已经被跟踪时，应先确定需要保留的工作区文件，再选择明确的版本控制操作。

SVN 核对工作副本 URL、修订与提交白名单。检查 externals 时记录定义所在目录、拉取来源及所用修订。外部内容缺失可能来自权限、网络或版本，先从可复查的实际目录与输出判断。批量处理未跟踪项前，应先生成完整清单并确认每项归属。

## 分开保存可重建环境与运行数据

容器镜像是应用及其运行环境的输入。容器运行时还有可写层、卷、挂载、环境和外部依赖。用一个测试库做迁移时，分别记录镜像的标识、Compose 配置和实际挂载。若数据写在卷或主机挂载上，要按数据格式使用自己的导出与恢复流程，并在隔离实例比对条数和应用读取结果。保存镜像不能覆盖运行数据，导出容器文件系统也不会带走挂载卷的内容。

跨 Linux、macOS 与 Windows 执行时，先确认 Docker CLI 连接的上下文和实际宿主。再核对 CPU 架构、挂载权限与宿主文件共享配置。遇到应用故障先观测容器及数据，再决定是重建容器、调整配置还是恢复卷。已有运行数据不能用删除容器和全局清理代替验收。

### 用发布坐标复现依赖

Maven 制品由 groupId、artifactId 和 version 识别。发布前让小型消费者在隔离的本地依赖缓存按指定坐标解析，并检查真正加载的版本和制品类型。需要比较 SNAPSHOT 与正式版本时，各自记录产物摘要。构建、安装到本地和上传到远端是不同阶段，分别记录结果。

## 参考链接

### 官方文档

- [Git Documentation](https://git-scm.com/doc)
- [Docker Docs](https://docs.docker.com/)
- [Jenkins User Handbook](https://www.jenkins.io/doc/)

### 补充阅读

- [[IDE与桌面工具]] · [[Unity-编辑器扩展与效率工具笔记]]
- [Git 官方命令参考：浅克隆和历史深度](https://git-scm.com/docs/git-clone)
- [Jenkins Pipeline 的节点与进程步骤](https://www.jenkins.io/doc/pipeline/steps/workflow-durable-task-step/)
- [Python subprocess 字节流与文本模式](https://docs.python.org/3/library/subprocess.html)
- [Git 状态与机器可读输出](https://git-scm.com/docs/git-status)
