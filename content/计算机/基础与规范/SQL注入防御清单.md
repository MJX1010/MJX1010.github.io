---
title: SQL注入防御清单
tags:
  - 计算机
  - 安全
  - 数据库
description: SQL 注入的防御与检测原则（不含攻击步骤与利用载荷）
status: reviewed
confidence: 0.8
visibility: public
last_curated: 2026-12-09
source_count: 2
---

> [!warning] 范围  
> 本页只写**如何防御与自查**。不收录注入 Payload、攻击教程或绕过手法。源手稿中的攻击向内容留在私有学习库，不进入公开站点。

## 结论

1. **永远使用参数化查询 / 预编译语句**（或等价 ORM 绑定参数），禁止把用户输入拼进 SQL 字符串。
2. 数据库账户**最小权限**；应用账户禁止 DDL/文件读写等高危权限。
3. 对输入做类型与长度约束；错误信息对用户侧脱敏，避免回显堆栈/SQL。
4. WAF 只能作补充，不能代替正确的数据访问层。

## 开发检查清单

| 项 | 做法 |
|----|------|
| 拼接 SQL | 改为参数绑定 |
| ORM | 避免原生 SQL 字符串拼接 API |
| 存储过程 | 参数同样不可信任 |
| 日志 | 不记录完整敏感查询与凭证 |
| 代码评审 | 新增查询必查参数化 |

## 上线与运维

- 定期依赖与驱动升级；关闭演示账号。
- 监控异常查询速率与错误峰值。
- 发现疑似注入：先切只读/封输入点，再取证，不在生产试「手工验证攻击」。

## GeekTime R4（TLS 概念补强）

### 传输层（防御向）

- SSL 为历史名称；现代用 **TLS**。承载 HTTP/邮件等明文协议之上的加密与认证。
- TLS 1.2 vs 1.3：握手轮次与套件现代化；服务端应关闭过时协议与弱套件。
- **本页仍不收录攻击步骤或破解内容。**

## 分开审查输入值与查询结构

用参数传递名字、编号、时间和分页边界等数据值。排序方向或列名属于查询结构，通常需要由程序在少量预定义选项中选择。把客户端字段映射到固定的列名和排序方式，遇到未知选择时按接口约定返回参数错误。

可以用含撇号的姓名做功能样本。正确的参数绑定应完整保留姓名文本，并保持查询的结构与预期一致。再用不存在的排序选项验证拒绝分支，以及数据库收到的账户权限和日志是否符合约定。日志只记录需要的诊断元数据。

[OWASP SQL 注入防御清单中的参数绑定与允许列表](https://cheatsheetseries.owasp.org/cheatsheets/SQL_Injection_Prevention_Cheat_Sheet.html)

## 参考链接

### 权威资料

- [OWASP SQL Injection](https://owasp.org/www-community/attacks/SQL_Injection)
- [OWASP Query Parameterization Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Query_Parameterization_Cheat_Sheet.html)

### 补充阅读

- [[平台与规范]] · [[算法与计算机基础]]
