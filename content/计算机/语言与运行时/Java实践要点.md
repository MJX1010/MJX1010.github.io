---
title: Java实践要点
tags:
  - 计算机
  - Java
description: JVM/JIT 与工具链选择摘要（Android/桌面脚本向）
status: reviewed
confidence: 0.8
visibility: public
last_curated: 2026-12-08
source_count: 4
---

## 结论

- 热路径最终多由 **JIT** 编译执行；解释执行与编译执行是两阶段，冷启动与峰值性能不同。
- `char` 与 `String` 语义不同；文本处理优先明确编码。
- 本机可并存多套 JDK；**项目钉版本**（IDE/ANDROID_JAVA_HOME/CI 一致）。具体机器路径与公司环境不进公开库。

## GeekTime R4（JDK 选型 / API 注意）

### JDK vs JRE / 发行版

- 开发需要 **JDK**（含编译器等）；JRE 偏运行。优先选有持续安全更新的 OpenJDK 发行版（Temurin/Corretto/等），版本与 Android/构建工具矩阵对齐。
- 环境变量只记原则：`JAVA_HOME` + `PATH` 含 `%JAVA_HOME%\bin`；**本机绝对路径不公开**。

### API 边角

- 反射：注意缓存与 `isAssignableFrom` vs `instanceof`；覆写 `equals` 时同时实现与之相容的 `hashCode`，相等对象应产生相同的哈希值。
- 泛型边界：多重 `extends` 时类约束须写在第一位。

## 区分 String 长度与 Unicode 码点个数

Java String 的 `length()` 统计 UTF-16 代码单元。补充平面的一个 Unicode 码点可由两个代码单元表示。需要统计码点时应使用码点 API，写文件或发协议数据时再明确字符编码和字节长度。

```java
String text = "\uD840\uDC00";
assert text.length() == 2;
assert text.codePointCount(0, text.length()) == 1;
```

用 Java 的 `-ea` 开启断言。测试普通 ASCII、单个常用汉字和补充平面字符。只有需要截断界面可见文字时，还要由支持字形边界的文本库处理组合字符。

[Java SE 21 的 String API](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/String.html)

## 校验 Java 运行环境、编译器和类型关系

安装后分别执行 `java -version` 和 `javac -version`，检查二者与项目要求的 JDK 一致。Windows 使用 `where.exe java` 和 `where.exe javac` 确认先命中哪个程序。运行环境能执行 class 文件时，仍需用 JDK 的 `javac` 编译源码。构建旧项目时再单独检查 Gradle 自身能在哪个 Java 版本上启动。

```java
public final class Types {
    public static void main(String[] args) throws ReflectiveOperationException {
        if (!Number.class.isAssignableFrom(Integer.class)) {
            throw new AssertionError("Integer can be assigned to Number");
        }
        Object value = StringBuilder.class.getDeclaredConstructor().newInstance();
        if (!(value instanceof CharSequence)) {
            throw new AssertionError("StringBuilder implements CharSequence");
        }
    }
}
```

保存为 `Types.java`，执行 `javac Types.java` 和 `java Types`。正常情况以退出码 0 结束。类型对象之间用 `isAssignableFrom` 检查赋值方向，已取得的实例用 `instanceof`。用 `getDeclaredConstructor().newInstance()` 表明构造意图，并按需要区分构造器缺失、访问限制和构造器执行异常。

## 参考链接

### 补充阅读

- [[编程语言]] · [[移动端接入与平台问题]] · [[DevOps常用工具链]]
- [Java SE 21 Class API](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/Class.html)
