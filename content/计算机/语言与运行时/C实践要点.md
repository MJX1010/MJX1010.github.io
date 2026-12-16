---
title: C实践要点
tags:
  - 计算机
  - C
description: C 语言声明与指针基础摘要（服务原生互操作）
status: reviewed
confidence: 0.8
visibility: public
last_curated: 2026-12-09
source_count: 1
---

## 结论

- 读懂声明语法（指针/数组/函数指针）再写 JNI/原生插件。
- 函数参数里 `int a[]` 与 `int *a` 在多数场景等价传递首元素指针；数组边界仍由调用约定保证。
- 32/64 位数据模型差异会影响结构体对齐与 `long` 宽度。

## 在调用者计算数组长度

数组形参会调整为指针类型。被调用函数需要通过显式参数取得元素个数，或者使用另有定义的结束标记。下面的例子在调用者仍持有完整数组类型时计算个数。

```c
#include <assert.h>
#include <stddef.h>

static int sum(const int *values, size_t count)
{
    int total = 0;
    for (size_t i = 0; i < count; ++i)
        total += values[i];
    return total;
}

int main(void)
{
    int numbers[] = {3, 5, 8};
    assert(sum(numbers, sizeof numbers / sizeof numbers[0]) == 16);
    return 0;
}
```

用空输入、单项和实际最大长度分别验证。上例用于小整数样本，若允许更大的和，累加类型与溢出策略也需要显式定义。跨 C 接口传递结构体时，用实际目标编译器核对字段宽度和对齐。

## 让指针参数携带明确长度

在调用者仍持有实际数组时，可以从 sizeof 运算推得元素数。函数声明中的数组形参会按指针调整，因此函数内部的 sizeof 不会返回原数组的尺寸。对一段内存传入指针、元素数与可空约定。函数只读取有效范围，测试空段时选择允许 count 为零、指针为 NULL 的契约。

```c
#include <assert.h>
#include <stddef.h>

static int sum(const int *values, size_t count)
{
    int result = 0;
    for (size_t i = 0; i < count; ++i)
        result += values[i];
    return result;
}

int main(void)
{
    int values[] = {2, 3, 5};
    assert(sum(values, sizeof values / sizeof values[0]) == 10);
    assert(sum(NULL, 0) == 0);
    return 0;
}
```

按目标编译器支持的 C 标准构建。变长数组依赖语言版本和实现支持，也可能占用较多栈空间。先给输入设定范围，再按生命周期选择固定缓冲或受控的动态分配。面对数组的指针与数组内每个元素是指针两种声明时，先看括号约束，再写最小编译用例。

## 参考链接

### 补充阅读

- [[C-CSharp-CPP参考]] · [[CPP实践要点]] · [[日志RPC与UI中间件]]
