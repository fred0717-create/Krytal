[README.md](https://github.com/user-attachments/files/35654406/README.md)
# C Studio · 模拟 C 语言编译器 IDE

> 一个纯前端、零依赖的 C 语言 IDE 模拟器：在浏览器里写 C 代码，点击「编译并运行」，看到 GCC 风格的中文报错、逐行打印的程序输出，以及计数器、数组、函数与递归的真实运行结果。

![深色主题](assets/preview-dark.png)

## 为什么叫「模拟」

真实的 IDE 会把源码交给 GCC / Clang 生成机器码。这里没有安装任何编译器，而是在浏览器里实现了一条完整的迷你工具链：

- **编译阶段**：预处理（`#include`、`#define`）→ 词法分析 → 语法分析 → 类型检查 → 生成中间表示；
- **运行阶段**：内置解释器直接执行语法树，支持变量、表达式、分支、循环、数组、函数、递归与常用标准库函数；
- 报错格式模仿 GCC（`main.c:8:5: error: ...`），错误信息为中文，并附带可点击跳转的位置；
- 页面上的 `gcc 12.2 · C11` 与 `main.exe` 只是界面包装，实际不会调用系统编译器，所有计算都在浏览器本地完成。

## 功能一览

- **编辑器**：C 语法高亮、行号、错误行红色高亮、自动缩进、括号 / 引号自动配对、Tab / Shift+Tab 缩进、`Ctrl + /` 注释、撤销重做、自动保存。
- **编译**：分阶段「预处理 → 编译 → 链接」动画，错误 / 警告列表（问题面板），点击任意一条即可跳到对应代码行。
- **运行**：程序输出逐行打印，显示退出代码、执行步数与耗时；支持 `scanf` 读取「标准输入」面板中的数据；内置 3 秒运行时限与死循环 / 数组越界 / 除零等保护。
- **多文件**：标签页 + 资源管理器，可新建文件、关闭标签、下载当前 `.c` 文件，刷新页面后自动恢复。
- **示例**：内置 8 个可直接运行的示例，包括九九乘法表、冒泡排序、递归斐波那契、`scanf` 成绩等级、100 以内素数，以及一个故意写错的「常见编译错误」示例。
- **主题**：深色 / 浅色一键切换。

![浅色主题](assets/preview-light.png)

## 快速开始

1. 双击 `index.html`（推荐 Chrome / Edge，无需安装、无需服务器）。
2. 默认打开 `main.c`，按 **F5** 或点击「编译并运行」。
3. 点击左侧「示例程序」中的任意文件体验不同语法；修改代码后再次运行即可。
4. 运行使用 `scanf` 的示例前，点击工具栏「⌨ 标准输入」填入数据（默认示例为 `85`）。

> 如果浏览器对 `file://` 页面的 `localStorage` 有限制，自动保存会静默失效，其余功能不受影响。也可以在本目录执行 `python -m http.server 8000`，然后访问 `http://localhost:8000`。

## 键盘快捷键

| 快捷键 | 作用 |
| --- | --- |
| `F5` / `Ctrl + Enter` | 编译并运行 |
| `F6` | 直接运行（必要时自动编译） |
| `Ctrl + B` | 仅编译 |
| `Ctrl + S` | 立即保存（默认自动保存） |
| `Ctrl + /` | 注释 / 取消注释选中行 |
| `Tab` / `Shift + Tab` | 增加 / 减少缩进 |
| `Ctrl + Z` / `Ctrl + Y` | 撤销 / 重做 |
| `Ctrl + N` | 新建文件 |

## 支持的 C 语言子集

**类型**：`int`、`double`（含 `float`）、`char`、`void`；普通变量、全局变量、数组（含初始化列表与字符串初始化）。

**语句**：`if / else if / else`、`for`、`while`、`do-while`、`break`、`continue`、`return`、复合语句。

**表达式**：算术、取余、比较、逻辑、位运算、三目 `? :`、自增自减、复合赋值、强制优先级的括号；`int` 除法按 C 规则截断。

**函数**：自定义函数、函数原型、递归、数组参数按引用传递。

**标准库**：`printf`（支持 `%d %i %u %x %o %c %s %f %e %g`、宽度、精度、左右对齐、补零）、`scanf`、`puts`、`putchar`、`getchar`；`strlen`、`strcmp`、`strcpy`、`strcat`、`atoi`；`sqrt`、`pow`、`fabs`、`floor`、`ceil`、`round`、`fmod`、`abs`、`toupper`、`tolower`、`isdigit`、`isalpha`、`isspace`、`rand`、`srand`、`exit`。

**预处理**：`#include <stdio.h>` 等头文件、简单的 `#define 常量`。

**暂不支持**（会给出明确中文提示）：指针、`struct` / `union` / `enum`、`switch`、`goto`、`sizeof`、带参数的宏、动态内存、文件操作。

## 目录结构

```
c-ide-sim/
├── index.html              # 页面骨架（IDE 布局）
├── assets/
│   ├── style.css           # 深色 / 浅色主题与全部界面样式
│   ├── engine.js           # 迷你 C 引擎：词法、语法、类型检查、解释执行
│   ├── app.js              # 编辑器、编译流程、面板、文件管理与持久化
│   ├── preview-dark.png
│   └── preview-light.png
├── tests/
│   ├── engine.test.mjs     # 引擎单元测试（Node）
│   ├── ui-check.mjs        # 无头 Chrome 端到端 UI 测试（CDP）
│   └── shots/              # UI 测试自动生成的截图
└── README.md
```

## 测试

```powershell
# 引擎测试：约 40 项断言，覆盖示例程序、格式化输出、错误诊断与边界情况
node tests/engine.test.mjs

# UI 冒烟测试（需要本机安装 Chrome）：
# 自动检查编译运行、报错跳转、标准输入、主题、编辑器交互与刷新持久化
node tests/ui-check.mjs index.html tests/shots
```

## 实现说明

- `engine.js` 不依赖 DOM，可单独在 Node.js 中 `require`，因此语法与运行时逻辑可以被独立测试；
- `compile()` 返回诊断列表与程序 AST，`run()` 在受控环境中执行 AST，并通过回调流式输出；
- `app.js` 只负责界面：高亮由独立的小型词法器完成，以避免与编译期状态耦合；
- 所有数据保存在浏览器 `localStorage`，不会上传到任何服务器。
