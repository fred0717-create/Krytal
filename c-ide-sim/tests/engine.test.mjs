import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const C = require('../assets/engine.js');

const samples = {
hello: `#include <stdio.h>

int main(void) {
    printf("Hello, World!\\n");
    int year = 1972;
    printf("C 语言诞生于 %d 年。\\n", year);
    return 0;
}`,
jiu9: `#include <stdio.h>

int main(void) {
    for (int i = 1; i <= 9; i++) {
        for (int j = 1; j <= i; j++) {
            printf("%d*%d=%-2d  ", j, i, i * j);
        }
        printf("\\n");
    }
    return 0;
}`,
fib: `#include <stdio.h>

int fib(int n) {
    if (n <= 2) return 1;
    return fib(n - 1) + fib(n - 2);
}

int main(void) {
    for (int i = 1; i <= 12; i++) {
        printf("fib(%d) = %d\\n", i, fib(i));
    }
    return 0;
}`,
bubble: `#include <stdio.h>

void printArray(int a[], int n) {
    for (int i = 0; i < n; i++) {
        printf("%d", a[i]);
        if (i < n - 1) printf(", ");
    }
    printf("\\n");
}

void bubbleSort(int a[], int n) {
    for (int i = 0; i < n - 1; i++) {
        for (int j = 0; j < n - 1 - i; j++) {
            if (a[j] > a[j + 1]) {
                int t = a[j];
                a[j] = a[j + 1];
                a[j + 1] = t;
            }
        }
    }
}

int main(void) {
    int nums[8] = {5, 2, 9, 1, 7, 3, 8, 6};
    printf("排序前: ");
    printArray(nums, 8);
    bubbleSort(nums, 8);
    printf("排序后: ");
    printArray(nums, 8);
    return 0;
}`,
grade: `#include <stdio.h>

int main(void) {
    int score;
    printf("请输入成绩：");
    scanf("%d", &score);
    if (score >= 90) {
        printf("等级：A\\n");
    } else if (score >= 60) {
        printf("等级：C\\n");
    } else {
        printf("等级：D\\n");
    }
    return 0;
}`,
primes: `#include <stdio.h>
#include <math.h>

int isPrime(int n) {
    if (n < 2) return 0;
    for (int i = 2; i * i <= n; i++) {
        if (n % i == 0) return 0;
    }
    return 1;
}

int main(void) {
    int count = 0;
    printf("100 以内的素数：\\n");
    for (int i = 2; i <= 100; i++) {
        if (isPrime(i)) {
            printf("%4d", i);
            count++;
            if (count % 10 == 0) printf("\\n");
        }
    }
    printf("\\n共 %d 个。\\n", count);
    return 0;
}`
};

let failures = 0;
function check(name, src, stdin, expectIncludes) {
  const res = C.compile(src);
  if (!res.ok) {
    failures++;
    console.log(`FAIL [${name}] 编译失败:`);
    console.log(res.diagnostics.map(d => `  ${d.line}:${d.col} ${d.severity} ${d.message}`).join('\n'));
    return;
  }
  const r = C.run(res.program, { stdin: stdin || '' });
  if (!r.ok) {
    failures++;
    console.log(`FAIL [${name}] 运行错误: 第 ${r.error.line} 行 ${r.error.message}`);
    return;
  }
  for (const exp of expectIncludes || []) {
    if (!r.output.includes(exp)) {
      failures++;
      console.log(`FAIL [${name}] 输出缺少 ${JSON.stringify(exp)}，实际输出:\n${r.output}`);
      return;
    }
  }
  console.log(`ok   [${name}] ${r.steps} 步 / ${r.time.toFixed(2)}ms`);
}

check('hello', samples.hello, '', ['Hello, World!', '1972']);
check('jiu9', samples.jiu9, '', ['1*1=1 ', '9*9=81']);
check('fib', samples.fib, '', ['fib(1) = 1', 'fib(12) = 144']);
check('bubble', samples.bubble, '', ['排序前: 5, 2, 9, 1, 7, 3, 8, 6', '排序后: 1, 2, 3, 5, 6, 7, 8, 9']);
check('grade', samples.grade, '85\n', ['等级：C']);
check('primes', samples.primes, '', ['共 25 个。']);

// 错误检测
const errCases = [
  ['缺少分号', 'int main(void) {\n  int a = 1\n  return 0;\n}', /分号/],
  ['未声明变量', 'int main(void) {\n  a = 1;\n  return 0;\n}', /未声明/],
  ['未定义函数', 'int main(void) {\n  foo();\n  return 0;\n}', /未定义的函数/],
  ['下标越界', 'int main(void) {\n  int a[3] = {1,2,3};\n  printf("%d", a[5]);\n  return 0;\n}', /下标越界/],
  ['除数为0', 'int main(void) {\n  int a = 0;\n  return 10 / a;\n}', /除数/],
  ['死循环', 'int main(void) {\n  while (1) { }\n  return 0;\n}', /死循环|超时|步数/],
  ['数组太大', 'int main(void) {\n  int a[2] = {1,2,3};\n  return 0;\n}', /初始化元素过多/]
];
for (const [name, src, re] of errCases) {
  const res = C.compile(src);
  if (res.ok) {
    const r = C.run(res.program, { maxSteps: 500000 });
    if (r.ok || !re.test(r.error.message)) {
      failures++;
      console.log(`FAIL [错误:${name}] 未检测到错误: ${r.error ? r.error.message : '正常运行'}`);
    } else {
      console.log(`ok   [错误:${name}] ${r.error.message}`);
    }
  } else {
    const msg = res.diagnostics.map(d => d.message).join(' | ');
    if (!re.test(msg)) {
      failures++;
      console.log(`FAIL [错误:${name}] 提示不符: ${msg}`);
    } else {
      console.log(`ok   [错误:${name}] ${msg}`);
    }
  }
}

// 其他特性
check('char/string', `#include <stdio.h>
int main(void) {
    char s[20] = "hello";
    printf("%s %c %d\\n", s, 'A', 'A');
    printf("%.2f %5.1f %05.1f\\n", 3.14159, 2.5, 2.5);
    printf("%x %o %u\\n", 255, 8, 7);
    return 0;
}`, '', ['hello A 65', '3.14   2.5 002.5', 'ff 10 7']);
check('宏与三目', `#include <stdio.h>
#define N 5
int main(void) {
    int sum = 0;
    for (int i = 1; i <= N; i++) sum += i;
    printf("%d %d\\n", sum, N > 3 ? 100 : 200);
    return 0;
}`, '', ['15 100']);
check('getchar/putchar', `#include <stdio.h>
int main(void) {
    int c = getchar();
    putchar(c);
    putchar('\\n');
    return 0;
}`, 'Z', ['Z']);
check('do-while/continue', `#include <stdio.h>
int main(void) {
    int i = 0;
    do {
        i++;
        if (i % 2 == 0) continue;
        printf("%d ", i);
    } while (i < 5);
    printf("\\n");
    return 0;
}`, '', ['1 3 5']);
check('递归与数组参数', `#include <stdio.h>
int sum(int a[], int n) {
    if (n <= 0) return 0;
    return a[n-1] + sum(a, n-1);
}
int main(void) {
    int a[5] = {1,2,3,4,5};
    printf("%d\\n", sum(a, 5));
    return 0;
}`, '', ['15']);
check('全局变量', `#include <stdio.h>
int g = 10;
int bump(void) { g++; return g; }
int main(void) {
    bump();
    printf("%d\\n", g);
    return 0;
}`, '', ['11']);
check('字符串函数', `#include <stdio.h>
#include <string.h>
int main(void) {
    char s[30] = "C";
    strcat(s, " 语言");
    printf("%s %d %d\\n", s, strlen(s), strcmp("a", "b"));
    return 0;
}`, '', ['C 语言 4 -1']);
check('退出码', `int main(void) { return 3; }`, '', []);

/* ---------- 更多语义测试 ---------- */

check('整数除法与取余', `#include <stdio.h>
int main(void) {
    int a = 7, b = 2;
    double x = 7.0, y = 2.0;
    printf("%d %d %.2f %.2f\\n", a / b, a % b, x / y, a / 2.0);
    printf("%d %d\\n", -7 / 2, -7 % 2);
    return 0;
}`, '', ['3 1 3.50 3.50', '-3 -1']);

check('printf 格式', `#include <stdio.h>
int main(void) {
    printf("[%5d][%-5d][%05d][%+d]\\n", 42, 42, 42, 42);
    printf("[%8.3f][%.0f][%e]\\n", 3.14159, 2.6, 1000.0);
    printf("[%x][%X][%o][%c][%s][%%]\\n", 255, 255, 8, 'Z', "str");
    return 0;
}`, '', ['[   42][42   ][ 0042][+42]'.replace(' 0042', '00042'), '3.142', 'ff', 'FF', '10', 'Z', 'str', '%']);

check('scanf 多个值与字符串', `#include <stdio.h>
int main(void) {
    int a, b;
    char name[20] = "";
    if (scanf("%d %d", &a, &b) != 2) return 1;
    scanf("%19s", name);
    printf("%d %s\\n", a + b, name);
    return 0;
}`, '3 4 abc', ['7 abc']);

check('嵌套循环 break/continue', `#include <stdio.h>
int main(void) {
    int sum = 0;
    for (int i = 1; i <= 5; i++) {
        if (i == 3) continue;
        for (int j = 1; j <= 5; j++) {
            if (j > i) break;
            sum += j;
        }
    }
    printf("%d\\n", sum);
    return 0;
}`, '', ['29']);

check('数组读写与全局数组', `#include <stdio.h>
int g[4] = {10, 20};
int main(void) {
    int a[5];
    for (int i = 0; i < 5; i++) a[i] = i * i;
    printf("%d %d %d %d\\n", a[0], a[2], a[4], g[1]);
    a[1] += 100;
    printf("%d\\n", a[1]);
    return 0;
}`, '', ['0 4 16 20', '101']);

check('while + break + 自增', `#include <stdio.h>
int main(void) {
    int n = 0;
    while (1) {
        n++;
        if (n * n > 50) break;
    }
    printf("%d\\n", n);
    return 0;
}`, '', ['8']);

check('三目与逻辑短路', `#include <stdio.h>
int main(void) {
    int a = 5;
    printf("%d %d\\n", a > 3 ? 1 : 2, a < 3 && 1 / 0);
    return 0;
}`, '', ['1 0']);

check('函数原型与后置定义', `#include <stdio.h>
int square(int);

int main(void) {
    printf("%d\\n", square(7));
    return 0;
}

int square(int x) {
    return x * x;
}`, '', ['49']);

// 警告：缺少 stdio.h
{
  const res = C.compile(`int main(void) { printf("hi\\n"); return 0; }`);
  if (!res.ok || res.stats.warningCount !== 1) {
    failures++;
    console.log('FAIL [缺少头文件警告] ok=' + res.ok + ' warnings=' + res.stats.warningCount);
  } else {
    console.log('ok   [缺少头文件警告] ' + res.diagnostics.find((d) => d.severity === 'warning').message);
  }
}

// 更多错误提示
const moreErrors = [
  ['switch', 'int main(void) {\n  switch (1) { case 1: break; }\n  return 0;\n}', /switch/],
  ['指针', 'int main(void) {\n  char *s = "hi";\n  return 0;\n}', /指针/],
  ['结构体', 'struct Point { int x; };\nint main(void) { return 0; }', /struct/],
  ['循环外 break', 'int main(void) {\n  break;\n  return 0;\n}', /break/],
  ['数组整体赋值', 'int main(void) {\n  int a[3];\n  int b[3];\n  a = b;\n  return 0;\n}', /数组/],
  ['重复定义', 'int main(void) {\n  int a = 1;\n  int a = 2;\n  return 0;\n}', /重复定义/],
  ['参数个数', 'int f(int a, int b) { return a + b; }\nint main(void) {\n  f(1);\n  return 0;\n}', /参数/],
  ['递归过深', 'int f(int n) { return f(n + 1); }\nint main(void) { return f(0); }', /递归|层级/]
];
for (const [name, src, re] of moreErrors) {
  const res = C.compile(src);
  let msg;
  if (!res.ok) {
    msg = res.diagnostics.map((d) => d.message).join(' | ');
  } else {
    const r = C.run(res.program, { maxSteps: 100000 });
    msg = r.ok ? '' : r.error.message;
  }
  if (!re.test(msg)) {
    failures++;
    console.log(`FAIL [错误:${name}] ${msg || '未报错'}`);
  } else {
    console.log(`ok   [错误:${name}] ${msg}`);
  }
}

console.log(failures === 0 ? '\n全部测试通过' : `\n${failures} 个测试失败`);
process.exit(failures === 0 ? 0 : 1);
