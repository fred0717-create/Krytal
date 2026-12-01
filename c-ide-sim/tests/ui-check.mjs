/* UI 冒烟测试：用无头 Chrome + CDP 检查页面渲染与交互（仅用于开发验证） */
import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 9333;
const APP = process.argv[2] || 'index.html';
const OUT = process.argv[3] || 'tests/shots';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  mkdirSync(OUT, { recursive: true });
  const profile = mkdtempSync(join(tmpdir(), 'cstudio-'));
  const chrome = spawn(CHROME, [
    '--headless=new',
    '--disable-gpu',
    '--hide-scrollbars',
    '--no-first-run',
    '--no-default-browser-check',
    '--remote-debugging-port=' + PORT,
    '--user-data-dir=' + profile,
    '--window-size=1680,1040',
    'about:blank'
  ], { stdio: 'ignore' });

  let targets = null;
  for (let i = 0; i < 60; i++) {
    try {
      const res = await fetch('http://127.0.0.1:' + PORT + '/json/list');
      targets = await res.json();
      if (targets.length) break;
    } catch (e) { /* retry */ }
    await sleep(200);
  }
  if (!targets) throw new Error('Chrome 未能启动');

  const url = pathToFileURL(APP).href;
  const created = await (await fetch(
    'http://127.0.0.1:' + PORT + '/json/new?' + encodeURIComponent(url),
    { method: 'PUT' }
  )).json();

  const ws = new WebSocket(created.webSocketDebuggerUrl);
  const pending = new Map();
  let nextId = 1;
  const events = { errors: [] };

  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true });
    ws.addEventListener('error', reject, { once: true });
  });

  ws.addEventListener('message', (event) => {
    const msg = JSON.parse(event.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(msg.error.message));
      else resolve(msg.result);
      return;
    }
    if (msg.method === 'Runtime.exceptionThrown') {
      events.errors.push(msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text);
    }
    if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error') {
      events.errors.push(msg.params.entry.text);
    }
  });

  const send = (method, params) => new Promise((resolve, reject) => {
    const id = nextId++;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params: params || {} }));
  });

  const evaluate = async (expression) => {
    const result = await send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
      userGesture: true
    });
    if (result.exceptionDetails) {
      throw new Error('页面脚本异常: ' + (result.exceptionDetails.exception?.description || result.exceptionDetails.text));
    }
    return result.result.value;
  };

  const waitFor = async (expression, timeout = 20000) => {
    const t0 = Date.now();
    while (Date.now() - t0 < timeout) {
      if (await evaluate(expression)) return true;
      await sleep(100);
    }
    return false;
  };

  const shot = async (name) => {
    const data = await send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(join(OUT, name), Buffer.from(data.data, 'base64'));
    console.log('   [截图] ' + name);
  };

  const check = (label, ok, extra) => {
    console.log((ok ? 'ok   ' : 'FAIL ') + label + (extra ? ' — ' + extra : ''));
    if (!ok) process.exitCode = 1;
  };

  await send('Page.enable');
  await send('Runtime.enable');
  await send('Log.enable');
  await send('Emulation.setDeviceMetricsOverride', {
    width: 1680, height: 1040, deviceScaleFactor: 1, mobile: false
  });
  await sleep(1500);

  check('页面标题', (await evaluate('document.title')).includes('C Studio'));
  const treeCount = await evaluate('document.querySelectorAll(".tree-item").length');
  check('侧边栏文件数 = 8', treeCount === 8, String(treeCount));
  check('默认打开 main.c', (await evaluate('document.getElementById("code").value')).includes('C Studio'));
  check('引擎已加载', (await evaluate('typeof CEngine === "object"')));
  await shot('01-initial.png');

  // 1) 编译并运行欢迎程序
  await evaluate('document.querySelector("[data-action=build-run]").click()');
  check('欢迎程序输出', await waitFor('document.getElementById("runLog").textContent.includes("循环第 5 次")'));
  check('运行结束标记', await waitFor('document.getElementById("runLog").textContent.includes("退出代码")'));
  await shot('02-run.png');

  // 2) 打开冒泡排序示例并运行
  const idle = () => 'document.getElementById("stopBtn").disabled';
  await waitFor(idle());
  await evaluate('document.querySelectorAll(".tree-item")[3].click()');
  await sleep(200);
  await evaluate('document.querySelector("[data-action=build-run]").click()');
  check('冒泡排序输出', await waitFor('document.getElementById("runLog").textContent.includes("排序后：1, 2, 3, 5, 6, 7, 8, 9")'));
  await waitFor('document.getElementById("runLog").textContent.includes("退出代码")');
  await shot('03-bubble.png');

  // 3) 常见错误示例
  await waitFor(idle());
  await evaluate('document.querySelectorAll(".tree-item")[7].click()');
  await sleep(200);
  await evaluate('document.querySelector("[data-action=build]").click()');
  check('错误示例编译失败', await waitFor('document.getElementById("buildLog").textContent.includes("编译失败")'));
  check('问题标记显示', await evaluate('!document.getElementById("problemBadge").hidden'));
  const problemLoc = await evaluate('document.querySelector(".problem .p-loc").textContent');
  check('问题归属当前文件', problemLoc.startsWith('07-常见编译错误.c'), problemLoc);
  await evaluate('document.querySelector(".panel-tab[data-panel=problems]").click()');
  await sleep(300);
  await shot('04-errors.png');

  // 点击问题跳转
  await evaluate('document.querySelectorAll(".problem")[0].click()');
  await sleep(150);
  const caretLine = await evaluate('document.getElementById("code").value.slice(0, document.getElementById("code").selectionStart).split("\\n").length');
  check('点击问题跳转到对应行', caretLine === 8, '行 ' + caretLine);

  // 4) scanf 标准输入 + 成绩示例
  await waitFor(idle());
  await evaluate('document.querySelectorAll(".tree-item")[5].click()');
  await sleep(200);
  await evaluate('document.querySelector("[data-action=toggle-stdin]").click()');
  await evaluate('document.getElementById("stdinInput").value = "85"; document.getElementById("stdinInput").dispatchEvent(new Event("input", {bubbles:true}))');
  await evaluate('document.querySelector("[data-action=build-run]").click()');
  check('scanf 读取标准输入', await waitFor('document.getElementById("runLog").textContent.includes("等级：B（良好）")'));
  await waitFor('document.getElementById("runLog").textContent.includes("退出代码")');
  await shot('05-stdin.png');

  // 5) 浅色主题
  await waitFor(idle());
  await evaluate('document.getElementById("themeToggle").click()');
  await sleep(400);
  check('浅色主题已切换', (await evaluate('document.documentElement.getAttribute("data-theme")')) === 'light');
  await shot('06-light.png');

  // 6) 帮助弹窗
  await evaluate('document.querySelector("[data-menu=help] .menu-btn").click()');
  await sleep(200);
  await evaluate('document.querySelector("[data-action=help-syntax]").click()');
  await sleep(300);
  check('语法帮助弹窗打开', await evaluate('!document.getElementById("modalBackdrop").hidden'));
  await shot('07-help.png');
  await evaluate('document.getElementById("modalClose").click()');

  // 7) 新建文件
  const tabBefore = await evaluate('document.querySelectorAll(".tab").length');
  await evaluate('document.querySelector("[data-action=new-file]").click()');
  await sleep(300);
  const tabAfter = await evaluate('document.querySelectorAll(".tab").length');
  check('新建文件', tabAfter === tabBefore + 1 &&
    (await evaluate('document.getElementById("code").value')).includes('Hello, C!'));

  // 8) 编辑器交互：自动缩进 / Ctrl+/ / Tab / 自动配对
  const dispatchKey = (init) => evaluate(`(() => {
    const ta = document.getElementById('code');
    ta.focus();
    ta.dispatchEvent(new KeyboardEvent('keydown', ${JSON.stringify(init)}));
    return ta.value;
  })()`);

  await evaluate(`(() => {
    const ta = document.getElementById('code');
    ta.value = 'int main(void) {\\n    return 0;\\n}';
    ta.dispatchEvent(new Event('input', { bubbles: true }));
    ta.setSelectionRange(16, 16);
  })()`);
  const afterEnter = await dispatchKey({ key: 'Enter', bubbles: true, cancelable: true });
  check('回车自动缩进', afterEnter.indexOf('int main(void) {\n    \n    return') === 0, JSON.stringify(afterEnter));

  await evaluate(`(() => {
    const ta = document.getElementById('code');
    ta.value = 'printf("hi");\\nreturn 0;';
    ta.dispatchEvent(new Event('input', { bubbles: true }));
    ta.setSelectionRange(0, 0);
  })()`);
  const afterComment = await dispatchKey({ key: '/', ctrlKey: true, bubbles: true, cancelable: true });
  check('Ctrl+/ 注释', afterComment.indexOf('// printf("hi");') === 0, JSON.stringify(afterComment));

  await evaluate(`(() => {
    const ta = document.getElementById('code');
    ta.value = 'int x = 1;';
    ta.dispatchEvent(new Event('input', { bubbles: true }));
    ta.setSelectionRange(0, 0);
  })()`);
  const afterTab = await dispatchKey({ key: 'Tab', bubbles: true, cancelable: true });
  check('Tab 缩进', afterTab === '    int x = 1;', JSON.stringify(afterTab));

  await evaluate(`(() => {
    const ta = document.getElementById('code');
    ta.value = '';
    ta.dispatchEvent(new Event('input', { bubbles: true }));
    ta.setSelectionRange(0, 0);
  })()`);
  const afterPair = await dispatchKey({ key: '(', bubbles: true, cancelable: true });
  check('括号自动配对', afterPair === '()', JSON.stringify(afterPair));

  // 9) 自动保存 + 刷新持久化
  await evaluate(`(() => {
    const ta = document.getElementById('code');
    ta.value = '#include <stdio.h>\\n\\nint main(void) {\\n    printf("MARKER-42\\\\n");\\n    return 0;\\n}';
    ta.dispatchEvent(new Event('input', { bubbles: true }));
  })()`);
  await sleep(900);
  await send('Page.reload', { ignoreCache: false });
  await sleep(1800);
  const persisted = await evaluate('document.getElementById("code").value');
  check('刷新后代码已持久化', persisted.includes('MARKER-42'), JSON.stringify(persisted.slice(0, 60)));
  check('刷新后主题保持浅色', (await evaluate('document.documentElement.getAttribute("data-theme")')) === 'light');

  await shot('08-persisted.png');

  if (events.errors.length) {
    console.log('页面错误:');
    events.errors.forEach((e) => console.log('  ' + e));
    process.exitCode = 1;
  } else {
    console.log('ok   页面无 JS 异常');
  }

  ws.close();
  chrome.kill();
  await sleep(400);
  try { rmSync(profile, { recursive: true, force: true }); } catch (e) { /* ignore */ }
  console.log(process.exitCode ? '存在失败项' : 'UI 冒烟测试全部通过');
}

main().catch((err) => {
  console.error('测试失败:', err);
  process.exit(1);
});
