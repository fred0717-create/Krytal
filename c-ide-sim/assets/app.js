/* ==========================================================================
 * app.js — C Studio · 模拟 C 语言编译器 IDE 的界面与交互
 * 依赖：assets/engine.js（window.CEngine）
 * ========================================================================== */
(function () {
  'use strict';

  /* ============================================================
   * 常量
   * ============================================================ */

  const STATE_KEY = 'cstudio.state.v1';
  const THEME_KEY = 'cstudio.theme.v1';
  const LINE_HEIGHT = 24;   // 与 CSS --code-lh 保持一致
  const PAD_TOP = 18;       // 与 CSS --code-pad-y 保持一致

  const ENGINE = window.CEngine;
  const KW = new Set(ENGINE ? ENGINE.KEYWORDS : []);
  const TYPE_WORDS = new Set([
    'int', 'char', 'float', 'double', 'void', 'long', 'short',
    'unsigned', 'signed', 'const', 'static', 'extern', 'register'
  ]);
  const LIB_FN = new Set(ENGINE ? Object.keys(ENGINE.LIB_FUNCS) : []);

  /* ============================================================
   * 示例与默认文件
   * ============================================================ */

  const WELCOME_CODE = [
    '#include <stdio.h>',
    '',
    '/* 欢迎使用 C Studio —— 一个可以真正运行的 C 语言模拟 IDE',
    ' * 改写代码后按 F5，即可编译并运行。',
    ' */',
    '',
    'int main(void) {',
    '    printf("=====================================\\n");',
    '    printf("   C Studio · C 语言模拟编译器\\n");',
    '    printf("=====================================\\n\\n");',
    '',
    '    int year = 1972;',
    '    printf("C 语言诞生于 %d 年，至今已 %d 岁。\\n\\n", year, 2026 - year);',
    '',
    '    for (int i = 1; i <= 5; i++) {',
    '        printf("循环第 %d 次：%d 的平方是 %d\\n", i, i, i * i);',
    '    }',
    '',
    '    printf("\\n提示：点击左侧「示例程序」，或按 F5 再运行一次。\\n");',
    '    return 0;',
    '}',
    ''
  ].join('\n');

  const SAMPLES = [
    {
      name: '01-你好世界.c',
      code: [
        '#include <stdio.h>',
        '',
        'int main(void) {',
        '    printf("Hello, World!\\n");',
        '    printf("你好，C 语言！\\n\\n");',
        '',
        '    int year = 1972;',
        '    double pi = 3.14159;',
        '    char grade = \'A\';',
        '',
        '    printf("C 语言诞生于 %d 年\\n", year);',
        '    printf("圆周率约等于 %.2f\\n", pi);',
        '    printf("字符变量 grade = %c\\n", grade);',
        '    return 0;',
        '}',
        ''
      ].join('\n')
    },
    {
      name: '02-九九乘法表.c',
      code: [
        '#include <stdio.h>',
        '',
        'int main(void) {',
        '    for (int i = 1; i <= 9; i++) {',
        '        for (int j = 1; j <= i; j++) {',
        '            printf("%d*%d=%-2d  ", j, i, i * j);',
        '        }',
        '        printf("\\n");',
        '    }',
        '    return 0;',
        '}',
        ''
      ].join('\n')
    },
    {
      name: '03-冒泡排序.c',
      code: [
        '#include <stdio.h>',
        '',
        'void printArray(int a[], int n) {',
        '    for (int i = 0; i < n; i++) {',
        '        printf("%d", a[i]);',
        '        if (i < n - 1) printf(", ");',
        '    }',
        '    printf("\\n");',
        '}',
        '',
        'void bubbleSort(int a[], int n) {',
        '    for (int i = 0; i < n - 1; i++) {',
        '        for (int j = 0; j < n - 1 - i; j++) {',
        '            if (a[j] > a[j + 1]) {',
        '                int t = a[j];',
        '                a[j] = a[j + 1];',
        '                a[j + 1] = t;',
        '            }',
        '        }',
        '    }',
        '}',
        '',
        'int main(void) {',
        '    int nums[8] = {5, 2, 9, 1, 7, 3, 8, 6};',
        '',
        '    printf("排序前：");',
        '    printArray(nums, 8);',
        '',
        '    bubbleSort(nums, 8);',
        '',
        '    printf("排序后：");',
        '    printArray(nums, 8);',
        '    return 0;',
        '}',
        ''
      ].join('\n')
    },
    {
      name: '04-递归斐波那契.c',
      code: [
        '#include <stdio.h>',
        '',
        '/* 递归求第 n 个斐波那契数 */',
        'int fib(int n) {',
        '    if (n <= 2) return 1;',
        '    return fib(n - 1) + fib(n - 2);',
        '}',
        '',
        '/* 迭代版本（效率更高） */',
        'int fibFast(int n) {',
        '    int a = 1, b = 1, c;',
        '    for (int i = 3; i <= n; i++) {',
        '        c = a + b;',
        '        a = b;',
        '        b = c;',
        '    }',
        '    return b;',
        '}',
        '',
        'int main(void) {',
        '    for (int i = 1; i <= 12; i++) {',
        '        printf("fib(%2d) = %4d    (迭代) %4d\\n", i, fib(i), fibFast(i));',
        '    }',
        '    return 0;',
        '}',
        ''
      ].join('\n')
    },
    {
      name: '05-成绩等级(scanf).c',
      code: [
        '#include <stdio.h>',
        '',
        '/* 运行前可在「标准输入」中填入成绩，例如：85',
        ' * 程序会用 scanf 读取这个整数。',
        ' */',
        'int main(void) {',
        '    int score;',
        '',
        '    printf("请输入成绩（0 ~ 100）：");',
        '    if (scanf("%d", &score) != 1) {',
        '        printf("\\n没有读到输入，请在「标准输入」面板里填写一个数字。\\n");',
        '        return 1;',
        '    }',
        '',
        '    printf("%d\\n", score);',
        '',
        '    if (score < 0 || score > 100) {',
        '        printf("成绩输入有误！\\n");',
        '    } else if (score >= 90) {',
        '        printf("等级：A（优秀）\\n");',
        '    } else if (score >= 80) {',
        '        printf("等级：B（良好）\\n");',
        '    } else if (score >= 60) {',
        '        printf("等级：C（及格）\\n");',
        '    } else {',
        '        printf("等级：D（不及格）\\n");',
        '    }',
        '    return 0;',
        '}',
        ''
      ].join('\n')
    },
    {
      name: '06-100以内素数.c',
      code: [
        '#include <stdio.h>',
        '#include <math.h>',
        '',
        'int isPrime(int n) {',
        '    if (n < 2) return 0;',
        '    for (int i = 2; i * i <= n; i++) {',
        '        if (n % i == 0) return 0;',
        '    }',
        '    return 1;',
        '}',
        '',
        'int main(void) {',
        '    int count = 0;',
        '    printf("100 以内的素数：\\n");',
        '',
        '    for (int i = 2; i <= 100; i++) {',
        '        if (isPrime(i)) {',
        '            printf("%4d", i);',
        '            count++;',
        '            if (count % 10 == 0) printf("\\n");',
        '        }',
        '    }',
        '',
        '    printf("\\n共 %d 个。\\n", count);',
        '    return 0;',
        '}',
        ''
      ].join('\n')
    },
    {
      name: '07-常见编译错误.c',
      code: [
        '#include <stdio.h>',
        '',
        '/* 这个示例故意留下了几处错误。',
        ' * 按 F5 编译，看看模拟编译器会怎样提示你。',
        ' */',
        'int main(void) {',
        '    int a = 10',
        '    printf("a = %d\\n", a);',
        '',
        '    b = 5;                  /* b 没有声明 */',
        '    printf("%d\\n", a + b);',
        '    return 0;',
        '}',
        ''
      ].join('\n')
    }
  ];

  function defaultFiles() {
    const files = [{ id: 'main', name: 'main.c', code: WELCOME_CODE }];
    SAMPLES.forEach((s, i) => {
      files.push({ id: 'sample-' + (i + 1), name: s.name, code: s.code, sample: true });
    });
    return files;
  }

  /* ============================================================
   * 状态
   * ============================================================ */

  const state = {
    files: [],
    open: [],
    activeId: null,
    theme: 'dark',
    stdin: '85\n',
    stdinVisible: false,
    panel: 'build',
    errorLine: 0,
    busy: false,
    buildToken: 0,
    runToken: 0
  };

  const el = {};

  /* ============================================================
   * 小工具
   * ============================================================ */

  function $(id) { return document.getElementById(id); }

  function escapeHtml(text) {
    return String(text)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function wait(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  function activeFile() {
    return state.files.find((f) => f.id === state.activeId) || null;
  }

  function fileById(id) {
    return state.files.find((f) => f.id === id) || null;
  }

  /* ============================================================
   * 语法高亮
   * ============================================================ */

  const HL_RE = /(\/\*[\s\S]*?\*\/|\/\/[^\n]*)|("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')|(^[ \t]*#[^\n]*)|(\b(?:0[xX][0-9a-fA-F]+|\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)\b)|([A-Za-z_]\w*)/gm;

  function highlight(code) {
    let out = '';
    let last = 0;
    let m;
    HL_RE.lastIndex = 0;
    while ((m = HL_RE.exec(code)) !== null) {
      out += escapeHtml(code.slice(last, m.index));
      if (m[1] !== undefined) {
        out += '<span class="tk-comment">' + escapeHtml(m[1]) + '</span>';
      } else if (m[2] !== undefined) {
        out += '<span class="tk-str">' + escapeHtml(m[2]) + '</span>';
      } else if (m[3] !== undefined) {
        out += '<span class="tk-pre">' + escapeHtml(m[3]) + '</span>';
      } else if (m[4] !== undefined) {
        out += '<span class="tk-num">' + escapeHtml(m[4]) + '</span>';
      } else if (m[5] !== undefined) {
        const word = m[5];
        if (TYPE_WORDS.has(word)) out += '<span class="tk-type">' + word + '</span>';
        else if (KW.has(word)) out += '<span class="tk-kw">' + word + '</span>';
        else if (LIB_FN.has(word)) out += '<span class="tk-fn">' + word + '</span>';
        else out += word;
      }
      last = m.index + m[0].length;
    }
    out += escapeHtml(code.slice(last));
    return out;
  }

  /* ============================================================
   * 编辑器渲染
   * ============================================================ */

  function refreshEditor() {
    const code = el.code.value;
    el.hlCode.innerHTML = highlight(code) + '\n';

    const lineCount = code.split('\n').length;
    let html = '';
    for (let i = 1; i <= lineCount; i++) {
      html += '<div class="ln' + (i === state.errorLine ? ' err' : '') + '">' + i + '</div>';
    }
    el.gutterInner.innerHTML = html;

    if (state.errorLine > lineCount) state.errorLine = 0;
    updateErrorBand();
    updateStatusBar();
  }

  function updateErrorBand() {
    if (!state.errorLine) {
      el.lineBand.style.opacity = '0';
      return;
    }
    const top = PAD_TOP + (state.errorLine - 1) * LINE_HEIGHT - el.code.scrollTop;
    el.lineBand.style.top = top + 'px';
    el.lineBand.style.opacity = top < -LINE_HEIGHT || top > el.code.clientHeight ? '0' : '1';
  }

  function syncScroll() {
    const x = el.code.scrollLeft;
    const y = el.code.scrollTop;
    el.codeContent.style.transform = 'translate(' + (-x) + 'px, ' + (-y) + 'px)';
    el.gutterInner.style.transform = 'translateY(' + (-y) + 'px)';
    updateErrorBand();
  }

  function updateStatusBar() {
    const code = el.code.value;
    const pos = el.code.selectionStart || 0;
    const before = code.slice(0, pos);
    const line = before.split('\n').length;
    const col = before.length - before.lastIndexOf('\n');
    el.cursorPos.textContent = '行 ' + line + '，列 ' + col;
    el.charCount.textContent = code.length + ' 字符';
  }

  /* ============================================================
   * 编辑操作
   * ============================================================ */

  function replaceRange(start, end, text, selStart, selEnd) {
    el.code.focus();
    el.code.setSelectionRange(start, end);
    let ok = false;
    try {
      ok = document.execCommand && document.execCommand('insertText', false, text);
    } catch (e) {
      ok = false;
    }
    if (!ok) {
      const value = el.code.value;
      el.code.value = value.slice(0, start) + text + value.slice(end);
      const caret = selStart != null ? selStart : start + text.length;
      el.code.setSelectionRange(caret, selEnd != null ? selEnd : caret);
    } else if (selStart != null) {
      el.code.setSelectionRange(selStart, selEnd != null ? selEnd : selStart);
    }
    syncActiveFile();
    refreshEditor();
    scheduleSave();
  }

  function syncActiveFile() {
    const file = activeFile();
    if (file) file.code = el.code.value;
  }

  function handleEnter() {
    const value = el.code.value;
    const start = el.code.selectionStart;
    const end = el.code.selectionEnd;
    const lineStart = value.lastIndexOf('\n', start - 1) + 1;
    const lineText = value.slice(lineStart, start);
    const indent = (/^[ \t]*/.exec(lineText) || [''])[0];
    const prevChar = value[start - 1];
    const nextChar = value[end];
    const inner = indent + (prevChar === '{' ? '    ' : '');

    if (prevChar === '{' && nextChar === '}') {
      const text = '\n' + inner + '\n' + indent;
      replaceRange(start, end, text, start + 1 + inner.length);
    } else {
      replaceRange(start, end, '\n' + inner);
    }
  }

  function handleTab(outdent) {
    const value = el.code.value;
    const start = el.code.selectionStart;
    const end = el.code.selectionEnd;

    if (start === end && !outdent) {
      replaceRange(start, end, '    ');
      return;
    }

    const lineStart = value.lastIndexOf('\n', start - 1) + 1;
    let lineEnd = value.indexOf('\n', end);
    if (lineEnd === -1) lineEnd = value.length;
    const block = value.slice(lineStart, lineEnd);
    const next = block.split('\n').map((line) => {
      return outdent ? line.replace(/^ {1,4}|^\t/, '') : '    ' + line;
    }).join('\n');

    if (next === block) return;
    replaceRange(lineStart, lineEnd, next, lineStart, lineStart + next.length);
  }

  function toggleComment() {
    const value = el.code.value;
    let start = el.code.selectionStart;
    let end = el.code.selectionEnd;
    const lineStart = value.lastIndexOf('\n', start - 1) + 1;
    let lineEnd = value.indexOf('\n', end);
    if (lineEnd === -1) lineEnd = value.length;
    if (lineEnd < lineStart) lineEnd = lineStart;

    const lines = value.slice(lineStart, lineEnd).split('\n');
    const allCommented = lines.every((line) => !line.trim() || /^\s*\/\//.test(line));
    const next = lines.map((line) => {
      if (!line.trim()) return line;
      if (allCommented) return line.replace(/^(\s*)\/\/ ?/, '$1');
      return line.replace(/^(\s*)/, '$1// ');
    }).join('\n');

    if (next === value.slice(lineStart, lineEnd)) return;
    replaceRange(lineStart, lineEnd, next, lineStart, lineStart + next.length);
  }

  function selectLineRange(line) {
    const code = el.code.value;
    const lines = code.split('\n');
    let pos = 0;
    for (let i = 0; i < line - 1 && i < lines.length; i++) pos += lines[i].length + 1;
    return { start: pos, end: pos + (lines[line - 1] ? lines[line - 1].length : 0) };
  }

  function gotoLine(line) {
    if (!line || line < 1) return;
    const range = selectLineRange(line);
    el.code.focus();
    el.code.setSelectionRange(range.start, range.end);
    state.errorLine = line;
    refreshEditor();
    el.code.scrollTop = Math.max(0, PAD_TOP + (line - 1) * LINE_HEIGHT - el.code.clientHeight / 2);
    syncScroll();
  }

  /* ============================================================
   * 文件 / 标签 / 侧边栏
   * ============================================================ */

  function openFile(id) {
    const file = fileById(id);
    if (!file) return;
    state.activeId = id;
    if (state.open.indexOf(id) === -1) state.open.push(id);
    el.code.value = file.code;
    state.errorLine = 0;
    el.code.focus();
    el.code.setSelectionRange(0, 0);
    el.code.scrollTop = 0;
    el.code.scrollLeft = 0;
    refreshEditor();
    syncScroll();
    renderTabs();
    renderTree();
    updateFileChip();
    el.fileChip.textContent = file.name;
    scheduleSave();
    el.code.focus();
  }

  function renderTabs() {
    el.tabs.innerHTML = state.open.map((id) => {
      const file = fileById(id);
      if (!file) return '';
      const active = id === state.activeId ? ' active' : '';
      return '<div class="tab' + active + '" data-id="' + escapeHtml(id) + '" title="' + escapeHtml(file.name) + '">' +
        '<span class="tab-name">' + escapeHtml(file.name) + '</span>' +
        '<button class="tab-close" type="button" title="关闭">✕</button>' +
        '</div>';
    }).join('');
  }

  function renderTree() {
    const groups = [
      { title: '源文件', files: state.files.filter((f) => !f.sample) },
      { title: '示例程序', files: state.files.filter((f) => f.sample) }
    ];
    let html = '';
    for (const group of groups) {
      if (!group.files.length) continue;
      html += '<div class="tree-group-title">▾ ' + group.title + '</div>';
      for (const file of group.files) {
        const active = file.id === state.activeId ? ' active' : '';
        const sample = file.sample ? ' sample' : '';
        html += '<div class="tree-item' + active + sample + '" data-id="' + escapeHtml(file.id) + '" title="' + escapeHtml(file.name) + '">' +
          '<span class="fi">C</span><span class="fname">' + escapeHtml(file.name) + '</span>' +
          '</div>';
      }
    }
    el.tree.innerHTML = html || '<div class="tree-empty">还没有文件，点击右上角 ＋ 新建。</div>';
  }

  function updateFileChip() {
    const file = activeFile();
    el.fileChip.textContent = file ? file.name : '未打开文件';
  }

  function newFile() {
    let n = 1;
    while (fileById('untitled-' + n)) n++;
    const name = 'untitled' + n + '.c';
    const file = {
      id: 'untitled-' + n,
      name,
      code: [
        '#include <stdio.h>',
        '',
        'int main(void) {',
        '    printf("Hello, C!\\n");',
        '    return 0;',
        '}',
        ''
      ].join('\n')
    };
    state.files.push(file);
    openFile(file.id);
    toast('已新建 ' + name, 'ok');
  }

  function downloadCurrent() {
    const file = activeFile();
    if (!file) return;
    const blob = new Blob([el.code.value], { type: 'text/x-csrc;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = file.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    toast('已下载 ' + file.name, 'ok');
  }

  function resetAll() {
    showConfirm('恢复默认示例', '当前所有文件的修改都会被覆盖，此操作无法撤销。', () => {
      state.files = defaultFiles();
      state.open = ['main'];
      state.activeId = 'main';
      state.stdin = '85\n';
      el.stdinInput.value = state.stdin;
      renderTree();
      openFile('main');
      showPanel('build');
      el.buildLog.innerHTML = '';
      appendWelcomeLog();
      scheduleSave();
      toast('已恢复默认示例', 'ok');
    });
  }

  /* ============================================================
   * 存储
   * ============================================================ */

  let saveTimer = null;

  function scheduleSave() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(persistNow, 450);
  }

  function persistNow() {
    clearTimeout(saveTimer);
    try {
      localStorage.setItem(STATE_KEY, JSON.stringify({
        files: state.files,
        open: state.open,
        activeId: state.activeId,
        stdin: state.stdin,
        stdinVisible: state.stdinVisible,
        panel: state.panel
      }));
    } catch (e) {
      /* 存储不可用时忽略 */
    }
  }

  function loadState() {
    let saved = null;
    try {
      saved = JSON.parse(localStorage.getItem(STATE_KEY) || 'null');
    } catch (e) {
      saved = null;
    }

    if (saved && Array.isArray(saved.files) && saved.files.length) {
      state.files = saved.files.filter((f) =>
        f && typeof f.id === 'string' && typeof f.name === 'string' && typeof f.code === 'string');
      if (!state.files.length) state.files = defaultFiles();
      if (!state.files.some((f) => f.id === 'main')) {
        state.files.unshift({ id: 'main', name: 'main.c', code: WELCOME_CODE });
      }
    } else {
      state.files = defaultFiles();
    }

    state.open = saved && Array.isArray(saved.open)
      ? saved.open.filter((id) => state.files.some((f) => f.id === id))
      : [];
    state.activeId = saved &&
      state.files.some((f) => f.id === saved.activeId) ? saved.activeId : null;
    state.stdin = saved && typeof saved.stdin === 'string' ? saved.stdin : '85\n';
    state.stdinVisible = !!(saved && saved.stdinVisible);
    state.panel = saved && ['build', 'run', 'problems'].indexOf(saved.panel) >= 0
      ? saved.panel : 'build';

    let theme = 'dark';
    try { theme = localStorage.getItem(THEME_KEY) || 'dark'; } catch (e) { theme = 'dark'; }
    state.theme = theme === 'light' ? 'light' : 'dark';
  }

  function setTheme(theme, silent) {
    state.theme = theme;
    document.documentElement.setAttribute('data-theme', theme);
    el.themeIcon.textContent = theme === 'dark' ? '🌙' : '☀️';
    try { localStorage.setItem(THEME_KEY, theme); } catch (e) { /* ignore */ }
    if (!silent) toast(theme === 'dark' ? '已切换到深色主题' : '已切换到浅色主题');
  }

  /* ============================================================
   * 输出面板
   * ============================================================ */

  function appendLog(container, text, cls, clickLine) {
    const row = document.createElement('div');
    row.className = 'log-line' + (cls ? ' ' + cls : '') + (clickLine ? ' clickable' : '');
    row.textContent = text === '' ? '\u00A0' : text;
    if (clickLine) {
      row.title = '点击跳转到第 ' + clickLine + ' 行';
      row.addEventListener('click', () => gotoLine(clickLine));
    }
    container.appendChild(row);
    container.scrollTop = container.scrollHeight;
    return row;
  }

  function addDiagnosticLine(container, diag, file) {
    const line = document.createElement('div');
    line.className = 'log-line clickable ' + (diag.severity === 'error' ? 'error' : 'warn');
    line.textContent = file.name + ':' + diag.line + ':' + diag.col + ': ' +
      (diag.severity === 'error' ? 'error: ' : 'warning: ') + diag.message;
    line.title = '点击跳转到第 ' + diag.line + ' 行';
    line.addEventListener('click', () => gotoLine(diag.line));
    container.appendChild(line);
    container.scrollTop = container.scrollHeight;
  }

  function showPanel(name) {
    state.panel = name;
    document.querySelectorAll('.panel-tab').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.panel === name);
    });
    document.querySelectorAll('.panel-view').forEach((view) => {
      view.classList.toggle('active', view.dataset.panelView === name);
    });
    if (name === 'run') el.runLog.scrollTop = el.runLog.scrollHeight;
    scheduleSave();
  }

  function clearCurrentPanel() {
    if (state.panel === 'build') {
      el.buildLog.innerHTML = '';
    } else if (state.panel === 'run') {
      el.runLog.innerHTML = '';
    } else {
      el.problems.innerHTML = emptyStateHtml('✨', '还没有问题记录。编译后会在这里列出错误与警告。');
      el.problemBadge.hidden = true;
    }
    state.errorLine = 0;
    refreshEditor();
    el.panelHint.textContent = '已清空';
    setStatus('就绪', '', '输出已清空');
  }

  function emptyStateHtml(icon, text) {
    return '<div class="empty-state"><span class="empty-icon">' + icon + '</span><p>' + escapeHtml(text) + '</p></div>';
  }

  function applyProblems(diagnostics, file) {
    const all = diagnostics || [];
    el.problemBadge.hidden = all.length === 0;
    el.problemBadge.textContent = all.length;
    if (!all.length) {
      el.problems.innerHTML = emptyStateHtml('✅', '没有发现任何问题，代码很干净。');
      return;
    }
    el.problems.innerHTML = '';
    for (const diag of all) {
      const row = document.createElement('div');
      row.className = 'problem ' + diag.severity;
      row.innerHTML =
        '<span class="p-icon">' + (diag.severity === 'error' ? '✖' : '⚠') + '</span>' +
        '<div class="p-main">' +
        '<span class="p-loc">' + escapeHtml(file.name) + ':' + diag.line + ':' + diag.col + '</span>' +
        '<span class="p-msg">' + escapeHtml(diag.message) + '</span>' +
        '</div>';
      row.addEventListener('click', () => gotoLine(diag.line));
      el.problems.appendChild(row);
    }
  }

  function appendWelcomeLog() {
    appendLog(el.buildLog, 'C Studio · 模拟 C 语言编译器 IDE  v1.0', 'ok');
    appendLog(el.buildLog, '编译器：gcc 12.2.0（模拟）  标准：C11  引擎：内置解释器', 'muted');
    appendLog(el.buildLog, '提示：F5 编译并运行 · Ctrl+B 仅编译 · Ctrl+/ 注释选中行', 'muted');
    appendLog(el.buildLog, '');
  }

  /* ============================================================
   * 编译 / 运行
   * ============================================================ */

  function setBusyUI(busy) {
    state.busy = busy;
    el.stopBtn.disabled = !busy;
    el.progress.classList.toggle('on', busy);
  }

  function setStatus(text, kind, detail) {
    el.statusText.textContent = text;
    el.statusDot.className = 'status-dot' + (kind ? ' ' + kind : '');
    if (detail !== undefined) el.statusDetail.textContent = detail;
  }

  function ensureCompiled() {
    const file = activeFile();
    if (!file || !ENGINE) return null;
    file.code = el.code.value;
    return ENGINE.compile(file.code);
  }

  async function doBuild() {
    if (state.busy) {
      toast('正在处理中，请稍候…');
      return null;
    }
    const file = activeFile();
    if (!file) {
      toast('请先打开一个文件', 'error');
      return null;
    }
    if (!ENGINE) {
      toast('编译器引擎加载失败', 'error');
      return null;
    }

    // 冻结编译时的源码快照，编译期间切换文件也不会影响本次结果
    file.code = el.code.value;
    const sourceText = file.code;
    const sourceId = file.id;
    const sourceName = file.name;
    const sourceFile = { name: sourceName };

    const token = ++state.buildToken;
    setBusyUI(true);
    setStatus('编译中…', 'busy', '正在调用模拟编译器 gcc');
    showPanel('build');
    el.buildLog.innerHTML = '';
    el.problemBadge.hidden = true;
    el.problems.innerHTML = '';
    el.panelHint.textContent = '正在编译 ' + sourceName;
    el.buildSummary.textContent = '编译中…';
    state.errorLine = 0;
    refreshEditor();

    try {
      appendLog(el.buildLog, '$ gcc -std=c11 -Wall -O2 ' + sourceName + ' -o main.exe', 'cmd');
      await wait(160);
      if (token !== state.buildToken) return null;

      appendLog(el.buildLog, '[1/3] 预处理  展开 #include、替换宏定义 …', 'step');
      await wait(170);
      if (token !== state.buildToken) return null;

      appendLog(el.buildLog, '[2/3] 编译    词法分析 → 语法分析 → 类型检查 …', 'step');

      const result = ENGINE.compile(sourceText);
      await wait(210);
      if (token !== state.buildToken) return null;

      if (!result || !result.ok) {
        appendLog(el.buildLog, '[3/3] 链接    跳过（编译未通过）', 'step');
        appendLog(el.buildLog, '');
        if (result) {
          for (const diag of result.diagnostics) addDiagnosticLine(el.buildLog, diag, sourceFile);
        }
        const errCount = result ? result.stats.errorCount : 1;
        const warnCount = result ? result.stats.warningCount : 0;
        appendLog(el.buildLog, '✘ 编译失败：' + errCount + ' 个错误，' + warnCount + ' 个警告', 'error');
        appendLog(el.buildLog, '  提示：点击上方错误行即可跳转到对应代码位置。', 'muted');

        applyProblems(result ? result.diagnostics : [], sourceFile);
        const firstError = result && result.diagnostics.find((d) => d.severity === 'error');
        if (state.activeId === sourceId) {
          state.errorLine = firstError ? firstError.line : 0;
          refreshEditor();
        }

        el.panelHint.textContent = '编译失败';
        el.buildSummary.textContent = errCount + ' 错误';
        setStatus('编译失败', 'error', errCount + ' 个错误 · ' + warnCount + ' 个警告');
        toast('编译失败，请查看错误提示', 'error');
        return null;
      }

      appendLog(el.buildLog, '[3/3] 链接    生成可执行文件 main.exe …', 'step');
      await wait(140);
      if (token !== state.buildToken) return null;

      const warnCount = result.stats.warningCount;
      appendLog(el.buildLog, '✔ 编译成功：0 个错误，' + warnCount + ' 个警告（引擎耗时 ' + result.stats.time.toFixed(2) + ' ms）', 'ok');
      appendLog(el.buildLog,
        '   代码 ' + result.stats.lines + ' 行 · 令牌 ' + result.stats.tokens + ' 个 · 头文件 ' +
        (result.includes.length ? result.includes.join('、') : '无'), 'muted');

      if (warnCount) {
        appendLog(el.buildLog, '');
        for (const diag of result.diagnostics.filter((d) => d.severity === 'warning')) {
          addDiagnosticLine(el.buildLog, diag, sourceFile);
        }
      }

      if (state.activeId === sourceId) {
        state.errorLine = 0;
        refreshEditor();
      }
      applyProblems(result.diagnostics, sourceFile);

      el.panelHint.textContent = '编译成功';
      el.buildSummary.textContent = warnCount ? warnCount + ' 警告' : '0 错误';
      setStatus('编译成功', 'ok', '0 个错误 · ' + warnCount + ' 个警告');
      result.sourceId = sourceId;
      result.sourceName = sourceName;
      return result;
    } finally {
      if (token === state.buildToken) setBusyUI(false);
    }
  }

  async function typeOutput(text, token) {
    if (!text) return;
    if (text.length > 3200) {
      appendLog(el.runLog, text.replace(/\n$/, ''), 'out');
      return;
    }
    const chunks = text.match(/[^\n]*\n|[^\n]+$/g) || [];
    const step = chunks.length > 90 ? 3 : (chunks.length > 30 ? 1 : 1);
    const pause = chunks.length > 90 ? 3 : 14;
    for (let i = 0; i < chunks.length; i += step) {
      if (token !== state.runToken) return;
      const piece = chunks.slice(i, i + step).join('').replace(/\n$/, '');
      appendLog(el.runLog, piece === '' ? '\u00A0' : piece, 'out');
      if (chunks.length > 3) await wait(pause);
    }
  }

  async function doRun(precompiled) {
    if (state.busy) {
      toast('正在处理中，请稍候…');
      return;
    }
    const file = activeFile();
    if (!file) {
      toast('请先打开一个文件', 'error');
      return;
    }

    const result = precompiled || ensureCompiled();
    if (!result || !result.ok) {
      toast('当前代码有编译错误，请先修复', 'error');
      if (!precompiled) await doBuild();
      else showPanel('build');
      return;
    }

    const runSourceId = result.sourceId || state.activeId;
    const runFile = fileById(runSourceId) || activeFile();
    const runName = runFile ? runFile.name : 'main.c';
    const token = ++state.runToken;
    setBusyUI(true);
    showPanel('run');
    el.runLog.innerHTML = '';
    el.panelHint.textContent = '正在运行 ' + runName;
    setStatus('运行中…', 'busy', '正在执行 main()');
    if (state.activeId === runSourceId) {
      state.errorLine = 0;
      refreshEditor();
    }

    try {
      appendLog(el.runLog, '$ ./main.exe', 'cmd');
      if (state.stdinVisible) {
        appendLog(el.runLog, '标准输入：' + JSON.stringify(state.stdin), 'muted');
      }
      await wait(150);
      if (token !== state.runToken) return;

      let outcome;
      try {
        outcome = ENGINE.run(result.program, {
          stdin: state.stdin,
          timeLimit: 3000,
          maxSteps: 2000000
        });
      } catch (err) {
        outcome = {
          ok: false,
          output: '',
          error: { line: 0, message: '模拟器内部错误：' + (err && err.message ? err.message : String(err)) },
          exitCode: 1,
          steps: 0,
          time: 0
        };
      }

      await typeOutput(outcome.output, token);
      if (token !== state.runToken) return;

      appendLog(el.runLog, '', 'out');

      if (outcome.ok) {
        appendLog(el.runLog,
          '进程已结束，退出代码 ' + outcome.exitCode + '（模拟） · 用时 ' + outcome.time.toFixed(2) + ' ms · ' + outcome.steps + ' 步',
          'ok');
        setStatus('运行完成', 'ok', '退出代码 ' + outcome.exitCode);
        el.panelHint.textContent = '运行完成';
        el.buildSummary.textContent = '运行完成';
      } else {
        const errLine = outcome.error.line || 0;
        appendLog(el.runLog,
          (errLine ? '运行时错误：第 ' + errLine + ' 行：' : '运行时错误：') + outcome.error.message, 'error');
        if (outcome.output) {
          appendLog(el.runLog, '（程序在出错前已输出上方内容）', 'muted');
        }
        if (state.activeId === runSourceId) {
          state.errorLine = errLine;
          refreshEditor();
        }
        setStatus('运行出错', 'error', errLine ? '第 ' + errLine + ' 行：' + outcome.error.message : outcome.error.message);
        el.panelHint.textContent = '运行时错误';
        toast('程序运行时出错', 'error');
      }
    } finally {
      if (token === state.runToken) setBusyUI(false);
    }
  }

  async function buildOnly() {
    await doBuild();
  }

  async function buildAndRun() {
    const result = await doBuild();
    if (result) await doRun(result);
  }

  async function runOnly() {
    await doRun(null);
  }

  function stopAll() {
    state.buildToken++;
    state.runToken++;
    setBusyUI(false);
    setStatus('已停止', '', '用户中止了当前操作');
    appendLog(el.runLog, '■ 已停止运行。', 'warn');
    el.panelHint.textContent = '已停止';
  }

  /* ============================================================
   * 标准输入
   * ============================================================ */

  function applyStdinVisible() {
    el.stdinBox.hidden = !state.stdinVisible;
    el.stdinToggle.classList.toggle('active', state.stdinVisible);
  }

  function toggleStdin() {
    state.stdinVisible = !state.stdinVisible;
    applyStdinVisible();
    if (state.stdinVisible) {
      showPanel('run');
      el.stdinInput.focus();
    }
    scheduleSave();
    toast(state.stdinVisible ? '已显示标准输入面板' : '已隐藏标准输入面板');
  }

  /* ============================================================
   * 弹窗 / 提示
   * ============================================================ */

  let toastTimer = null;
  let pendingConfirm = null;

  function toast(message, kind) {
    el.toast.textContent = message;
    el.toast.className = 'toast show' + (kind ? ' ' + kind : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.toast.className = 'toast';
    }, 2600);
  }

  function showModal(title, html) {
    el.modalTitle.textContent = title;
    el.modalBody.innerHTML = html;
    el.modalBackdrop.hidden = false;
  }

  function closeModal() {
    el.modalBackdrop.hidden = true;
    pendingConfirm = null;
  }

  function showConfirm(title, message, onOk) {
    pendingConfirm = onOk;
    showModal(title,
      '<p>' + escapeHtml(message) + '</p>' +
      '<div class="modal-actions">' +
      '<button class="btn" type="button" data-modal-cancel>取消</button>' +
      '<button class="btn btn-primary" type="button" data-modal-ok>确认</button>' +
      '</div>');
  }

  function showSyntaxHelp() {
    showModal('支持的 C 语法',
      '<p>这是一个用于教学的 C 语言模拟器：代码不会交给真正的 GCC，而是由内置的解释器直接执行。支持常用语法子集：</p>' +
      '<h3>数据类型</h3><ul>' +
      '<li><code>int</code>、<code>double</code>（含 <code>float</code>）、<code>char</code>、<code>void</code></li>' +
      '<li>数组：<code>int a[10];</code>、<code>int a[3] = {1, 2, 3};</code>、<code>char s[] = "hi";</code></li>' +
      '<li>全局变量、局部变量、函数参数（数组按引用传递）</li>' +
      '</ul>' +
      '<h3>语句</h3><ul>' +
      '<li><code>if / else if / else</code>、<code>for</code>、<code>while</code>、<code>do-while</code></li>' +
      '<li><code>break</code>、<code>continue</code>、<code>return</code>、复合语句 <code>{ }</code></li>' +
      '<li>运算符：算术、取余、比较、逻辑、位运算、三目 <code>? :</code>、自增自减、复合赋值</li>' +
      '</ul>' +
      '<h3>函数</h3><ul>' +
      '<li>自定义函数、递归、函数原型声明</li>' +
      '<li>标准库：<code>printf</code>、<code>scanf</code>、<code>puts</code>、<code>putchar</code>、<code>getchar</code>；' +
      '<code>strlen</code>、<code>strcmp</code>、<code>strcpy</code>、<code>strcat</code>；' +
      '<code>sqrt</code>、<code>pow</code>、<code>fabs</code> 等</li>' +
      '</ul>' +
      '<h3>预处理</h3><ul>' +
      '<li><code>#include &lt;stdio.h&gt;</code> 等头文件、简单的 <code>#define 常量</code>（不支持带参数的宏）</li>' +
      '</ul>' +
      '<h3>暂不支持</h3><ul>' +
      '<li>指针、结构体 <code>struct</code>、<code>switch</code>、<code>goto</code>、<code>sizeof</code>、动态内存、文件操作</li>' +
      '<li>遇到时会给出明确的中文提示，而不是静默失败</li>' +
      '</ul>');
  }

  function showShortcuts() {
    showModal('键盘快捷键',
      '<div class="kbd-grid">' +
      '<span>F5</span><span>编译并运行当前文件</span>' +
      '<span>F6</span><span>直接运行（必要时自动编译）</span>' +
      '<span>Ctrl + Enter</span><span>编译并运行</span>' +
      '<span>Ctrl + B</span><span>仅编译</span>' +
      '<span>Ctrl + S</span><span>立即保存（默认自动保存）</span>' +
      '<span>Ctrl + /</span><span>注释 / 取消注释选中行</span>' +
      '<span>Tab</span><span>增加缩进</span>' +
      '<span>Shift + Tab</span><span>减少缩进</span>' +
      '<span>Ctrl + Z / Y</span><span>撤销 / 重做</span>' +
      '<span>Ctrl + N</span><span>新建文件</span>' +
      '</div>' +
      '<p>提示：在编辑器中直接输入 <code>{</code>、<code>(</code>、<code>"</code> 会自动补全配对符号。</p>');
  }

  function showAbout() {
    showModal('关于 C Studio',
      '<p><b>C Studio</b> 是一个运行在浏览器里的 C 语言「模拟编译器 IDE」，为学习和演示而设计。</p>' +
      '<h3>它是怎么工作的？</h3>' +
      '<ul>' +
      '<li>「编译」阶段会做预处理、词法分析、语法分析与类型检查，报错格式模仿 GCC；</li>' +
      '<li>「运行」阶段由内置的 C 解释器执行代码，支持变量、循环、数组、函数与递归；</li>' +
      '<li>所有内容都在本地浏览器中完成，不需要联网，也不会上传任何代码。</li>' +
      '</ul>' +
      '<h3>版本</h3><p>v1.0.0 · 标准 C11 子集 · 引擎 ' + (ENGINE ? ENGINE.version : '未加载') + '</p>' +
      '<p style="color:var(--text-faint)">注意：这是一个模拟器，用于教学演示，不能替代真正的 GCC / Clang 工具链。</p>');
  }

  /* ============================================================
   * 事件绑定
   * ============================================================ */

  function bindEditor() {
    el.code.addEventListener('input', () => {
      syncActiveFile();
      refreshEditor();
      scheduleSave();
    });

    el.code.addEventListener('scroll', syncScroll);

    el.code.addEventListener('click', updateStatusBar);
    el.code.addEventListener('keyup', updateStatusBar);
    el.code.addEventListener('select', updateStatusBar);

    el.code.addEventListener('keydown', (event) => {
      const mod = event.ctrlKey || event.metaKey;
      if (event.isComposing) return;

      if (event.key === 'Tab') {
        event.preventDefault();
        handleTab(event.shiftKey);
        return;
      }
      if (event.key === 'Enter' && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) {
        event.preventDefault();
        handleEnter();
        return;
      }
      if (event.key === 'F5') {
        event.preventDefault();
        buildAndRun();
        return;
      }
      if (event.key === 'F6') {
        event.preventDefault();
        runOnly();
        return;
      }
      if (mod && event.key === 'Enter') {
        event.preventDefault();
        buildAndRun();
        return;
      }
      if (mod && event.key.toLowerCase() === 's') {
        event.preventDefault();
        persistNow();
        toast('已保存（自动保存已开启）', 'ok');
        return;
      }
      if (mod && event.key.toLowerCase() === 'b') {
        event.preventDefault();
        buildOnly();
        return;
      }
      if (mod && event.key.toLowerCase() === 'n') {
        event.preventDefault();
        newFile();
        return;
      }
      if (mod && (event.key === '/' || event.key === '?')) {
        event.preventDefault();
        toggleComment();
        return;
      }

      const pairs = { '(': ')', '[': ']', '{': '}', '"': '"', "'": "'" };
      const closers = [')', ']', '}', '"', "'"];
      const start = el.code.selectionStart;
      const end = el.code.selectionEnd;

      if (!mod && !event.altKey && start === end && closers.indexOf(event.key) >= 0 &&
          el.code.value[start] === event.key) {
        event.preventDefault();
        el.code.setSelectionRange(start + 1, start + 1);
        updateStatusBar();
        return;
      }

      if (pairs[event.key] && !mod && !event.altKey) {
        event.preventDefault();
        if (start !== end) {
          const selected = el.code.value.slice(start, end);
          replaceRange(start, end, event.key + selected + pairs[event.key], start + 1, end + 1);
        } else {
          replaceRange(start, end, event.key + pairs[event.key], start + 1);
        }
      }
    });
  }

  function bindTabs() {
    el.tabs.addEventListener('click', (event) => {
      const tab = event.target.closest('.tab');
      if (!tab) return;
      const id = tab.dataset.id;
      if (event.target.closest('.tab-close')) {
        event.stopPropagation();
        if (state.open.length <= 1) {
          toast('请至少保留一个打开的文件');
          return;
        }
        state.open = state.open.filter((x) => x !== id);
        if (state.activeId === id) {
          openFile(state.open[state.open.length - 1]);
        } else {
          renderTabs();
          scheduleSave();
        }
        return;
      }
      if (id !== state.activeId) openFile(id);
    });
  }

  function bindTree() {
    el.tree.addEventListener('click', (event) => {
      const item = event.target.closest('.tree-item');
      if (!item) return;
      openFile(item.dataset.id);
    });
  }

  function bindMenus() {
    document.querySelectorAll('.menu').forEach((menu) => {
      const btn = menu.querySelector('.menu-btn');
      btn.addEventListener('click', (event) => {
        event.stopPropagation();
        const wasOpen = menu.classList.contains('open');
        closeMenus();
        if (!wasOpen) menu.classList.add('open');
      });
    });
    document.addEventListener('click', (event) => {
      if (!event.target.closest('.menu')) closeMenus();
    });
  }

  function closeMenus() {
    document.querySelectorAll('.menu.open').forEach((m) => m.classList.remove('open'));
  }

  function bindActions() {
    document.addEventListener('click', (event) => {
      const target = event.target.closest('[data-action]');
      if (!target) return;
      const action = target.dataset.action;
      const handler = ACTIONS[action];
      if (!handler) return;
      event.preventDefault();
      closeMenus();
      handler();
    });
  }

  const ACTIONS = {
    'new-file': newFile,
    'download-file': downloadCurrent,
    'reset-all': resetAll,
    'about': showAbout,
    'help-syntax': showSyntaxHelp,
    'help-shortcuts': showShortcuts,
    'undo': () => { el.code.focus(); document.execCommand('undo'); updateStatusBar(); },
    'redo': () => { el.code.focus(); document.execCommand('redo'); updateStatusBar(); },
    'comment': toggleComment,
    'indent': () => handleTab(false),
    'outdent': () => handleTab(true),
    'build': buildOnly,
    'build-run': buildAndRun,
    'run': runOnly,
    'stop': stopAll,
    'clear-output': clearCurrentPanel,
    'toggle-stdin': toggleStdin
  };

  function bindPanel() {
    el.panelTabs.addEventListener('click', (event) => {
      const btn = event.target.closest('.panel-tab');
      if (!btn) return;
      showPanel(btn.dataset.panel);
    });

    el.stdinInput.addEventListener('input', () => {
      state.stdin = el.stdinInput.value;
      scheduleSave();
    });

    el.collapseBtn.addEventListener('click', () => {
      const collapsed = el.panel.classList.toggle('collapsed');
      el.collapseBtn.textContent = collapsed ? '▸' : '▾';
      el.collapseBtn.title = collapsed ? '展开输出面板' : '折叠输出面板';
    });

    const resizer = el.panelResizer;
    let dragging = false;
    let startY = 0;
    let startHeight = 0;

    resizer.addEventListener('pointerdown', (event) => {
      if (el.panel.classList.contains('collapsed')) return;
      dragging = true;
      startY = event.clientY;
      startHeight = el.panel.getBoundingClientRect().height;
      resizer.setPointerCapture(event.pointerId);
      document.body.style.cursor = 'row-resize';
    });
    resizer.addEventListener('pointermove', (event) => {
      if (!dragging) return;
      const height = Math.max(140, Math.min(startHeight + (startY - event.clientY), window.innerHeight * 0.68));
      el.panel.style.height = Math.round(height) + 'px';
    });
    const endDrag = () => {
      dragging = false;
      document.body.style.cursor = '';
    };
    resizer.addEventListener('pointerup', endDrag);
    resizer.addEventListener('pointercancel', endDrag);
  }

  function bindModal() {
    el.modalClose.addEventListener('click', closeModal);
    el.modalBackdrop.addEventListener('click', (event) => {
      if (event.target === el.modalBackdrop) closeModal();
    });
    el.modalBody.addEventListener('click', (event) => {
      if (event.target.closest('[data-modal-ok]')) {
        const fn = pendingConfirm;
        closeModal();
        if (fn) fn();
      } else if (event.target.closest('[data-modal-cancel]')) {
        closeModal();
      }
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        closeModal();
        closeMenus();
      }
    });
  }

  function bindGlobal() {
    el.themeToggle.addEventListener('click', () => {
      setTheme(state.theme === 'dark' ? 'light' : 'dark');
    });

    // 全局快捷键：焦点不在编辑器里时也能编译运行（避免 F5 刷新页面）
    document.addEventListener('keydown', (event) => {
      if (event.defaultPrevented) return;
      if (!el.modalBackdrop.hidden) return;
      const mod = event.ctrlKey || event.metaKey;
      if (event.key === 'F5') {
        event.preventDefault();
        buildAndRun();
        return;
      }
      if (event.key === 'F6') {
        event.preventDefault();
        runOnly();
        return;
      }
      if (mod && event.key === 'Enter') {
        event.preventDefault();
        buildAndRun();
        return;
      }
      if (mod && event.key.toLowerCase() === 's') {
        event.preventDefault();
        persistNow();
        toast('已保存（自动保存已开启）', 'ok');
        return;
      }
      if (mod && event.key.toLowerCase() === 'b') {
        event.preventDefault();
        buildOnly();
      }
    });

    window.addEventListener('beforeunload', persistNow);

    window.addEventListener('resize', () => {
      syncScroll();
    });
  }

  /* ============================================================
   * 初始化
   * ============================================================ */

  function cacheElements() {
    const ids = [
      'tree', 'tabs', 'code', 'hlCode', 'gutterInner', 'codeContent', 'lineBand',
      'panel', 'panelTabs', 'panelResizer', 'collapseBtn', 'buildLog', 'runLog',
      'problems', 'problemBadge', 'panelHint', 'stdinBox', 'stdinInput', 'stdinToggle',
      'statusText', 'statusDetail', 'statusDot', 'cursorPos', 'charCount',
      'fileChip', 'themeToggle', 'themeIcon', 'toast', 'modalBackdrop', 'modalTitle',
      'modalBody', 'modalClose', 'stopBtn', 'progress', 'buildSummary'
    ];
    ids.forEach((id) => { el[id] = $(id); });
  }

  function init() {
    cacheElements();
    loadState();

    bindEditor();
    bindTabs();
    bindTree();
    bindMenus();
    bindActions();
    bindPanel();
    bindModal();
    bindGlobal();

    setTheme(state.theme, true);
    el.stdinInput.value = state.stdin;
    applyStdinVisible();

    if (!state.theme) setTheme('dark', true);

    renderTree();
    if (state.open.length === 0) {
      state.open = [state.files[0].id];
    }
    if (!state.activeId || !state.files.some((f) => f.id === state.activeId)) {
      state.activeId = state.open[0];
    }
    renderTabs();
    openFile(state.activeId);
    showPanel(state.panel || 'build');

    appendWelcomeLog();

    setStatus('就绪', '', '模拟编译器已加载 · 按 F5 编译并运行');
    el.panelHint.textContent = '就绪';

    setTimeout(() => { syncScroll(); updateStatusBar(); }, 0);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
