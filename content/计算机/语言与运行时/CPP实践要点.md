---
title: CPP实践要点
tags:
  - 计算机
  - CPP
description: C++ 实践摘要：生命周期、模板与常见踩坑（提炼自个人学习稿，非标准全文）
status: reviewed
confidence: 0.8
visibility: public
last_curated: 2026-12-09
source_count: 11
---

> [!note]  
> 示例按所标注的 C++ 标准阅读，跨版本功能以实际编译器为准。

## 结论

- 优先用 **RAII**（`unique_ptr`/`shared_ptr`/容器）管理资源；裸 `new/delete` 是审查重点。
- 野指针、重复释放、跨 DLL 堆不匹配，是崩溃三大来源。
- 模板错误信息可读性差：先缩小复现，再查概念约束（若可用）。

## 踩坑清单

1. 悬空引用/迭代器失效（容器 reallocation）。
2. 未定义行为：有符号溢出、严格别名、数据竞争。
3. 头文件依赖过重 → 编译慢；用前置声明与 Pimpl 控边界。
4. 与 C#/引擎互操作：调用约定、结构对齐、异常不能跨语言边界乱抛。

## 编译与工具

- 固定工具链版本；警告当错误（`/WX` 或 `-Werror`）在核心库值得做。
- Sanitizer（ASan/UBSan）优先于「上线后再猜」。

## GeekTime 精读补充（编译/模板）

## 编译工具链补充

- 分清编译与汇编阶段；Linux 常用 gcc/clang 工具链，Windows 常用 MSVC，macOS 随 Xcode CLI。
- 静态成员函数模板可放在类内定义。采用类外定义时使用限定名，类外定义处省去 `static`。
- 跨平台依赖先核对最低版本与系统包，再写业务。

## GeekTime R3（踩坑：野指针 / 泄漏 / 优先级）

### 生命周期

- 工厂 `Create*` 必须配对 `Destroy*`；容器/对象池里残留已 `delete` 的指针 = 野指针。
- 引擎「停止 Play 不跑原生析构」类场景（如部分 UE 非 UObject）要在明确的 Shutdown 钩子里统一释放。

### 内存泄漏检查清单

- 成员指针在析构释放；`vector<T*>` 清除前先释放所指；赋值前考虑旧块；异常/`return` 多路径都要释放。
- `new[]` 配 `delete[]`；基类删除派生对象时用**虚析构**；单例提供 `DestroyInstance` 或智能指针，便于泄漏工具收敛噪声。

### 运算符

- `&&` 优先于 `||`，但求值仍可能短路；不要靠「感觉」判断副作用表达式顺序。

## GeekTime R4（Boost / STL map）

### Boost 选型

- 需要跨平台工具库时可评估 Boost；安装后把 include 路径配进 IDE（VS 附加包含目录 / VS Code `includePath`）。
- 版本与编译器 ABI 要对齐；能用标准库（C++17/20）覆盖的能力优先标准库。

### `std::map` 查找注意

- 直接 `m[key]` 在 key 不存在时会**插入默认 value**；先用 `count`/`find`/`contains`（C++20）判断。
- 关联容器与序列容器选型按查找/有序需求，避免无脑 `map`。

## 根据报错所处阶段排查 C++ 构建

一个翻译单元由源文件及其展开后的头文件组成。编译器据此生成目标文件。链接器再把目标文件和库中的定义组合起来，最终解决跨翻译单元的符号引用。定位问题时先看第一条实质报错。

| 阶段 | 常见现象 | 核对方法 |
| --- | --- | --- |
| 预处理和编译 | 找不到头文件、不完整类型、宏展开错误 | 确认真正编译的源文件、包含目录顺序和宏值 |
| 链接 | LNK2019 或 unresolved external | 确认定义所在目标文件已参与链接，再对比签名、命名空间、可见性和目标架构 |
| 程序加载 | 构建成功，启动时找不到动态库 | 检查运行环境的搜索路径、依赖库及其架构 |
| 运行 | 跨模块调用崩溃或返回异常 | 核对 ABI、调用约定和对象由哪一侧创建及释放 |

### 最小复现

令 `main.cpp` 只使用 `int add(int, int);` 声明并调用该函数，`math.cpp` 单独给出 `int add(int a, int b) { return a + b; }`。在 MSVC 开发者命令行中可分两步验证。

```bat
cl /nologo /c main.cpp math.cpp
link /nologo main.obj math.obj /out:app.exe
```

编译成功后，去掉链接命令中的 `math.obj` 会得到未解析符号。此时补头文件无法补齐函数定义。恢复目标文件后若仍失败，再用 `dumpbin /symbols math.obj` 对照链接器寻找的符号。跨平台版本应分别确认平台架构、运行库和编译器约定。

## 查询映射时先确定能否插入元素

`std::map::find` 只查找，缺键时返回 `end()`。`operator[]` 缺键时会插入一个值初始化的元素。对于整数值，新增项看起来像读到了 0，但容器已发生修改。若查询结果用于统计、序列化或判断配置完整性，这个区别会影响后续行为。

```cpp
std::map<std::string, int> counts;
const auto missing = counts.find("widget");
assert(missing == counts.end());
assert(counts.empty());

const int value = counts["widget"];
assert(value == 0);
assert(counts.size() == 1);
```

需要读取值时，可用一次 `find` 并检查迭代器。明确要在缺键时建立默认项的计数场景才使用 `[]`。C++20 的 `contains` 适合只判断存在性，后续仍需取值时直接使用 `find`。

## 别把非空当作对象仍然存活

编辑器退出并重新进入运行状态时，某个工厂缓存仍可能指向已销毁的实例。地址保留为非空，判空便无法拦住悬空使用。明确对象由谁拥有，关闭时让依赖方先解绑或清除缓存，再让拥有者释放资源。对外提供标识或在生命周期内可验证的引用。只有多个组件确实共享所有权时才考虑共享指针，不能用延长持有期掩盖归属错误。

可用「创建、缓存、退出、重进、首次访问」复现。对照释放前后缓存状态，检查重新创建时旧引用已失效。若 IDE 仍能跳转到类型却无法编译同一用例，应对照实际构建的语言标准、包含路径与宏配置。

## 复核标准与目标工具链的边界

阅读示例前先确认目标 C++ 标准。例如正文的 `std::map::contains` 需要 C++20，已有 C++17 示例可以用一次 `find` 同时处理存在性和取值。验证时按照示例的语言标准编译，记录实际编译器与构建配置。

静态成员函数模板可以在类内定义，也可以在类外写限定名定义。类外的定义无需再写 `static`。资源释放则要追踪所有权：对于装有借用指针的容器，清空容器时不能由它销毁所指对象。若容器拥有实例，优先用有明确所有权的类型表示。

## Windows 上核对生成器、工具集和平台 SDK

在 Visual Studio Developer PowerShell 中先检查 `cl`、`cmake --version`，再确认项目指定的工具集、架构和 Windows SDK。只看到一个 `cl.exe` 文件不能证明 MSBuild 注册并能使用该工具集。

```powershell
cmake -S . -B build-msvc -G "Visual Studio 17 2022" -A x64
cmake --build build-msvc --config Debug
```

从已有 `CMakeLists.txt` 的目录执行。第一条生成工程文件，第二条才编译和链接。转换到 MinGW 时，用对应终端和新的构建目录，避免读取 MSVC 留下的工具链配置。

遇到旧 Visual C++ 工程无法构建时，先区分几个阶段。MSBuild 提示 `MSB8020` 时先核对工具集注册与安装，提示 `MSB8036` 时核对 SDK。编译器报告 `C1853` 时检查预编译头的来源及语言模式，尤其是一个项目同时包含 `.c` 和 `.cpp` 的情况。要么分别生成各语言的预编译头，要么仅为该翻译单元禁用预编译头。

## 分开验证模板实例化与两阶段构建

成员函数模板可以定义在类内或类外。静态成员的 static 写在类内声明上，类外定义保留模板参数列表。成员函数模板不能声明为 virtual。需要运行时多态时，使用普通虚函数作为入口，再由其实现调用模板。模板声明可见而定义在实例化位置不可用时，先判断定义是否应放入头文件，或是否明确提供了所需的实例化。

```cpp
#include <cassert>
#include <type_traits>

struct Twice {
    template<class T>
    static T apply(T value) {
        return value + value;
    }
};

template<class T>
T maximum(T a, T b) {
    return a < b ? b : a;
}

int main() {
    static_assert(std::is_same_v<decltype(Twice::apply(3)), int>);
    assert(Twice::apply(3) == 6);
    assert(maximum(2, 5) == 5);
    assert(maximum(4.5, 4.5) == 4.5);
}
```

用 C++17 编译运行，核对模板推导、两个不同实参类型和相等值三个分支。分文件出现未定义引用时，先单独生成对象文件，再检查它是否参与链接以及工具是否链接了 C++ 标准库。GCC 可以按 .cpp 后缀把源文件当 C++ 编译，但 gcc 驱动不会默认添加 C++ 标准库链接参数。通常用 g++ 构建 C++ 可执行程序，并显式选择语言标准。

volatile 适用于实现所约定的特殊访问，例如平台文档定义的某些设备寄存器场景。线程间计数与通知应使用标准原子操作、互斥或其他同步机制。用相同工作负载反复运行并不能证明有数据竞争的程序是正确的。

## 用作用域和动态类型验证对象释放

指针能否访问某个对象取决于对象生命周期。对实现继承的接口做所有权设计时，先确定对象是否会通过基类指针销毁。示例用 unique_ptr 表达独占所有权，让基类的虚析构调用派生析构。临时取得的裸指针仅用于访问，调用方必须保证所有者活到最后一次访问。

```cpp
#include <cassert>
#include <memory>

class Resource {
public:
    virtual ~Resource() = default;
    virtual int read() const = 0;
};

class Counter : public Resource {
public:
    explicit Counter(bool& released) : released_(released) {}
    ~Counter() override { released_ = true; }
    int read() const override { return 4; }
private:
    bool& released_;
};

int main() {
    bool released = false;
    {
        std::unique_ptr<Resource> handle = std::make_unique<Counter>(released);
        assert(handle->read() == 4);
    }
    assert(released);
}
```

成员初始化按类中声明次序执行，不能依靠初始化列表改写先后。虚函数的语义由语言定义，具体对象布局、虚表和指针大小取决于实现与平台。检查遗留代码时，分别验证生命周期、别名和容器迭代器失效。需要跨二进制边界时，另行约定 ABI 和数据格式。

## 参考链接

### 官方文档

- [cppreference](https://en.cppreference.com/)
- [C++ Core Guidelines](https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines)

### 补充阅读

- [[C-CSharp-CPP参考]] · [[UE-C++与蓝图]]
- [Microsoft Learn：LNK2019 的原因和检查方式](https://learn.microsoft.com/en-us/cpp/error-messages/tool-errors/linker-tools-error-lnk2019)
- [C++ 标准草案：map 元素访问](https://eel.is/c++draft/map.access)
- [CMake 官方教程](https://cmake.org/cmake/help/latest/guide/tutorial/index.html)
- [GNU GCC 的 C++ 编译驱动说明](https://gcc.gnu.org/onlinedocs/gcc/Invoking-G_002b_002b.html)
