---
title: Java实践要点
tags:
  - 计算机
  - Java
description: JVM/JIT 与工具链选择摘要（Android/桌面脚本向）
status: reviewed
confidence: 0.8
visibility: public
last_curated: 2026-12-09
source_count: 6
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

## 区分 Java 源码语义与 JVM 的运行实现

Java 的 boolean 表达 true 与 false。根据它做判断即可。字段、局部变量、数组和对象头占多少字节受到虚拟机、数据布局或编译方案影响。需要测内存时先说明 JDK、虚拟机和对象形状，避免把某个观察值写成语言规范。

Java 编译器通常先生成 class 字节码。解释执行和 JIT 编译属于虚拟机执行阶段。性能复查可把首次运行与预热后的固定循环分别测量，保持 JDK、运行参数和数据规模一致。避免把首次初始化、I/O 和后续计算吞吐混成同一种耗时。是否触发某个编译层级和具体阈值取决于虚拟机实现。

验收时先确认相同输入产生相同结果，再比较性能。小到只执行一次的片段容易被启动开销掩盖，过小的循环又可能被优化掉，不能单凭一次样本推断语言整体运行速度。

## 分开处理 Activity、后台线程和 JNI 引用

界面对象的生命周期通常短于进程。需要跟窗口、主题或交互状态绑定的操作使用适当的 Activity 或界面上下文。后台存储等长期操作采用符合 API 契约的应用上下文。回调执行前核对当前界面是否仍有效。对于旋转、前后台切换或进程重建，恢复业务状态后再更新正在展示的页面。

JNI 中把 JavaVM 与线程上下文分开。JNIEnv 属于当前线程，跨线程长持有时应使用按平台约定创建、释放的合法引用。只分配本次调用所需的局部引用。需要从自行创建的原生线程调用 Java 时，按实际附着关系处理资源，确保由本方附着的线程有对应释放路径。

以一个返回固定字符串的接口验收正常调用、界面退出后的迟到回调和后台线程完成三种情况。用日志记线程、调用阶段和退出状态，避免把工作账号、设备标识和真实接口输入写入公开例程。

## 识别 XML 解析、转换和字节码工具的边界

XML 解析阶段将输入流读成事件或文档结构，例如 JAXP SAX 或 DOM 入口。XSLT 转换阶段选择模板生成文档，配置与模板本身同样需要来源审核。BCEL 读取和处理 Java class 文件结构，适用于工具链的字节码检查。项目中同时出现 Xerces、Xalan、BCEL 及其许可证时，应从依赖树和实际入口确定它们的职责。

处理外部 XML 时，先明确允许的大小和资源来源。对于只读普通 XML 的入口，配置解析器拒绝外部 DTD 和实体访问。XSLT 入口另行检查样式表的外部文件引用和文档访问策略。初始化时用无外部资源的测试文档验收正常输入，再用单独的本地夹具确认外部引用被阻止。记录实际 JDK 和解析提供方，配置能力随实现变化。

## 参考链接

### 补充阅读

- [[编程语言]] · [[移动端接入与平台问题]] · [[DevOps常用工具链]]
- [Java SE 21 Class API](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/Class.html)
- [Java SE 21 虚拟机规范中的 boolean](https://docs.oracle.com/javase/specs/jvms/se21/html/jvms-2.html#jvms-2.3.4)
- [Android JNI 官方指南](https://developer.android.com/ndk/guides/jni-tips)
