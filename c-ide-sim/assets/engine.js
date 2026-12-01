/*!
 * engine.js — 迷你 C 语言「编译 + 运行」引擎（模拟器核心）
 * 支持教学常用子集：变量、算术、分支、循环、数组、函数、递归、printf/scanf 等。
 * 纯前端、零依赖，可在浏览器与 Node.js 中运行。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.CEngine = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  /* ================================================================
   * 0. 基础常量与错误类型
   * ================================================================ */

  const TYPE_WORDS = new Set([
    'int', 'char', 'float', 'double', 'void', 'long', 'short',
    'unsigned', 'signed', 'const', 'static', 'extern', 'register', 'volatile'
  ]);
  const UNSUPPORTED_TYPE_WORDS = new Set(['struct', 'union', 'enum', 'typedef']);
  const CONTROL_WORDS = new Set([
    'if', 'else', 'for', 'while', 'do', 'return', 'break', 'continue',
    'switch', 'case', 'default', 'goto', 'sizeof'
  ]);
  const KEYWORDS = new Set([...TYPE_WORDS, ...UNSUPPORTED_TYPE_WORDS, ...CONTROL_WORDS]);

  const KNOWN_HEADERS = new Set(['stdio.h', 'string.h', 'math.h', 'stdlib.h', 'ctype.h']);

  class CError extends Error {
    constructor(message, line, col, severity) {
      super(message);
      this.name = 'CError';
      this.line = line || 1;
      this.col = col || 1;
      this.severity = severity || 'error';
    }
  }

  function now() {
    return (typeof performance !== 'undefined' && performance.now)
      ? performance.now()
      : Date.now();
  }

  function diagOf(err) {
    return {
      line: err.line || 1,
      col: err.col || 1,
      message: err.message,
      severity: err.severity || 'error'
    };
  }

  /* ================================================================
   * 1. 词法分析（含简单预处理：#include / #define）
   * ================================================================ */

  const MULTI_OPS = [
    '<<=', '>>=', '...', '++', '--', '->', '+=', '-=', '*=', '/=', '%=',
    '==', '!=', '<=', '>=', '&&', '||', '<<', '>>', '&=', '|=', '^=', '##'
  ];
  const SINGLE_OPS = '+-*/%=<>!&|^~?:;,.()[]{}';

  function tokenize(source, options) {
    const opts = options || {};
    const diags = opts.diags || [];
    const depth = opts.depth || 0;
    const defines = opts.defines || Object.create(null);
    const tokens = [];
    const includes = [];
    const text = String(source);
    const n = text.length;

    let i = 0;
    let line = opts.baseLine || 1;
    let col = 1;
    let atLineStart = true;

    function advance(k) {
      for (let s = 0; s < k && i < n; s++) {
        if (text[i] === '\n') { line++; col = 1; } else { col++; }
        i++;
      }
    }

    function push(type, value, tline, tcol) {
      tokens.push({ type, value, line: tline, col: tcol });
      atLineStart = false;
    }

    function readEscape() {
      const esc = text[i + 1];
      advance(2);
      switch (esc) {
        case 'n': return '\n';
        case 't': return '\t';
        case 'r': return '\r';
        case '0': return '\0';
        case 'a': return '\x07';
        case 'b': return '\b';
        case 'f': return '\f';
        case 'v': return '\v';
        case '\\': return '\\';
        case '\'': return '\'';
        case '"': return '"';
        case '?': return '?';
        case 'x': {
          let hex = '';
          while (i < n && /[0-9a-fA-F]/.test(text[i]) && hex.length < 2) { hex += text[i]; advance(1); }
          return hex ? String.fromCharCode(parseInt(hex, 16)) : 'x';
        }
        default: return esc === undefined ? '\\' : esc;
      }
    }

    while (i < n) {
      const ch = text[i];

      if (ch === '\n') { advance(1); atLineStart = true; continue; }
      if (ch === ' ' || ch === '\t' || ch === '\r') { advance(1); continue; }

      if (ch === '/' && text[i + 1] === '/') {
        while (i < n && text[i] !== '\n') advance(1);
        continue;
      }
      if (ch === '/' && text[i + 1] === '*') {
        advance(2);
        while (i < n && !(text[i] === '*' && text[i + 1] === '/')) advance(1);
        if (i < n) advance(2);
        continue;
      }

      if (ch === '#' && atLineStart) {
        const startLine = line, startCol = col;
        let directiveText = '';
        while (i < n && text[i] !== '\n') { directiveText += text[i]; advance(1); }
        const m = /^#\s*([A-Za-z_]\w*)\s*([\s\S]*)$/.exec(directiveText.trim());
        if (!m) {
          diags.push({ line: startLine, col: startCol, severity: 'warning', message: '无法解析的预处理指令（已忽略）' });
          continue;
        }
        const directive = m[1];
        const rest = m[2].trim();
        if (directive === 'include') {
          const hm = /^[<"]([^>"]+)[>"]$/.exec(rest);
          if (hm) {
            includes.push(hm[1]);
            if (!KNOWN_HEADERS.has(hm[1])) {
              diags.push({
                line: startLine, col: startCol, severity: 'warning',
                message: '模拟器未内置头文件 <' + hm[1] + '>，其中声明的函数可能无法使用'
              });
            }
          } else {
            diags.push({ line: startLine, col: startCol, severity: 'warning', message: '无法识别的 #include 指令（已忽略）' });
          }
        } else if (directive === 'define') {
          const fm = /^([A-Za-z_]\w*)\s*\(/.exec(rest);
          if (fm) {
            diags.push({
              line: startLine, col: startCol, severity: 'warning',
              message: "暂不支持带参数的宏定义 '#define " + fm[1] + "(...)'（已忽略）"
            });
          } else {
            const dm = /^([A-Za-z_]\w*)([\s\S]*)$/.exec(rest);
            if (dm) defines[dm[1]] = dm[2].trim() || '1';
          }
        } else if (directive === 'pragma' || directive === 'line') {
          // 忽略
        } else {
          diags.push({
            line: startLine, col: startCol, severity: 'warning',
            message: "暂不支持的预处理指令 '#" + directive + "'（已忽略）"
          });
        }
        continue;
      }

      if (/[0-9]/.test(ch) || (ch === '.' && /[0-9]/.test(text[i + 1] || ''))) {
        const tline = line, tcol = col;
        const restText = text.slice(i);
        const nm = /^(?:0[xX][0-9a-fA-F]+|0[bB][01]+|\d+\.\d*(?:[eE][+-]?\d+)?|\.\d+(?:[eE][+-]?\d+)?|\d+(?:[eE][+-]?\d+)?)(?:[uUlLfF]*)/.exec(restText);
        const raw = nm[0];
        advance(raw.length);
        const core = raw.replace(/[uUlLfF]+$/, '');
        const isFloat = /[.eE]/.test(core);
        let value;
        if (/^0[xX]/.test(core)) value = parseInt(core, 16);
        else if (/^0[bB]/.test(core)) value = parseInt(core.slice(2), 2);
        else value = parseFloat(core);
        if (/^0[0-7]+$/.test(core) && core.length > 1) value = parseInt(core, 8);
        push('num', value, tline, tcol);
        if (isFloat) tokens[tokens.length - 1].isFloat = true;
        continue;
      }

      if (ch === '"') {
        const tline = line, tcol = col;
        advance(1);
        let s = '';
        let closed = false;
        while (i < n) {
          const c = text[i];
          if (c === '"') { advance(1); closed = true; break; }
          if (c === '\n') break;
          if (c === '\\') { s += readEscape(); continue; }
          s += c;
          advance(1);
        }
        if (!closed) {
          diags.push({ line: tline, col: tcol, severity: 'error', message: '字符串常量缺少右引号（字符串未闭合）' });
        }
        push('str', s, tline, tcol);
        continue;
      }

      if (ch === '\'') {
        const tline = line, tcol = col;
        advance(1);
        let code = 0;
        if (text[i] === '\\') {
          const s = readEscape();
          code = s === '' ? 0 : s.charCodeAt(0);
        } else if (i < n && text[i] !== '\'') {
          code = text.charCodeAt(i);
          advance(1);
        }
        if (text[i] === '\'') advance(1);
        else {
          diags.push({ line: tline, col: tcol, severity: 'error', message: '字符常量缺少右引号（字符未闭合）' });
        }
        push('num', code, tline, tcol);
        tokens[tokens.length - 1].isChar = true;
        continue;
      }

      if (/[A-Za-z_]/.test(ch)) {
        const tline = line, tcol = col;
        const restText = text.slice(i);
        const id = /^[A-Za-z_]\w*/.exec(restText)[0];
        advance(id.length);
        if (Object.prototype.hasOwnProperty.call(defines, id)) {
          if (depth > 6) {
            diags.push({ line: tline, col: tcol, severity: 'warning', message: "宏 '" + id + "' 展开层数过深（已忽略）" });
          } else {
            const sub = tokenize(defines[id], {
              diags, depth: depth + 1, defines, baseLine: tline
            });
            for (const st of sub.tokens) {
              if (st.type === 'eof') continue;
              st.line = tline;
              st.col = tcol;
              tokens.push(st);
            }
            atLineStart = false;
          }
          continue;
        }
        if (KEYWORDS.has(id)) push('kw', id, tline, tcol);
        else push('id', id, tline, tcol);
        continue;
      }

      const three = text.substr(i, 3);
      if (MULTI_OPS.indexOf(three) >= 0) { push('op', three, line, col); advance(3); continue; }
      const two = text.substr(i, 2);
      if (MULTI_OPS.indexOf(two) >= 0) { push('op', two, line, col); advance(2); continue; }
      if (SINGLE_OPS.indexOf(ch) >= 0) { push('op', ch, line, col); advance(1); continue; }

      diags.push({
        line, col, severity: 'error',
        message: "无法识别的字符 '" + ch + "'（请检查是否包含中文标点）"
      });
      advance(1);
    }

    tokens.push({ type: 'eof', value: '<eof>', line, col });
    return { tokens, includes, defines };
  }

  /* ================================================================
   * 2. 语法分析（递归下降），同时完成类型推导与符号检查
   * ================================================================ */

  const BIN_PREC = {
    '||': 1, '&&': 2, '|': 3, '^': 4, '&': 5,
    '==': 6, '!=': 6,
    '<': 7, '>': 7, '<=': 7, '>=': 7,
    '<<': 8, '>>': 8,
    '+': 9, '-': 9,
    '*': 10, '/': 10, '%': 10
  };

  const LOGICAL_OPS = new Set(['&&', '||']);
  const COMPARE_OPS = new Set(['==', '!=', '<', '>', '<=', '>=']);
  const BITWISE_OPS = new Set(['&', '|', '^', '<<', '>>']);

  const LIB_FUNCS = {
    printf: 'int', puts: 'int', putchar: 'int', getchar: 'int', scanf: 'int',
    strlen: 'int', strcmp: 'int', strcpy: 'int', strcat: 'int', atoi: 'int',
    abs: 'int', labs: 'int',
    fabs: 'double', sqrt: 'double', pow: 'double', floor: 'double',
    ceil: 'double', round: 'double', fmod: 'double',
    toupper: 'int', tolower: 'int', isdigit: 'int', isalpha: 'int', isspace: 'int',
    rand: 'int', srand: 'void', exit: 'void'
  };

  function promote(t) {
    return t === 'double' ? 'double' : 'int';
  }

  function commonType(a, b) {
    return (a === 'double' || b === 'double') ? 'double' : 'int';
  }

  function prescanFunctions(tokens) {
    const map = new Map();
    let depth = 0;
    let i = 0;
    while (i < tokens.length) {
      const t = tokens[i];
      if (t.type === 'op' && t.value === '{') { depth++; i++; continue; }
      if (t.type === 'op' && t.value === '}') { depth--; i++; continue; }
      if (depth !== 0 || t.type !== 'kw' ||
          (!TYPE_WORDS.has(t.value) && !UNSUPPORTED_TYPE_WORDS.has(t.value))) {
        i++;
        continue;
      }
      let j = i;
      let base = null;
      while (j < tokens.length && tokens[j].type === 'kw' &&
             (TYPE_WORDS.has(tokens[j].value) || UNSUPPORTED_TYPE_WORDS.has(tokens[j].value))) {
        const v = tokens[j].value;
        if (v === 'int' || v === 'char' || v === 'float' || v === 'double' || v === 'void') base = v;
        j++;
      }
      const nameTok = tokens[j];
      const parenTok = tokens[j + 1];
      if (!nameTok || nameTok.type !== 'id' || !parenTok ||
          parenTok.type !== 'op' || parenTok.value !== '(') {
        i = j;
        continue;
      }
      let k = j + 2;
      let parenDepth = 1;
      let commas = 0;
      let nonEmpty = false;
      for (; k < tokens.length; k++) {
        const tk = tokens[k];
        if (tk.type === 'op') {
          if (tk.value === '(') parenDepth++;
          else if (tk.value === ')') {
            parenDepth--;
            if (parenDepth === 0) break;
          } else if (tk.value === ',' && parenDepth === 1) commas++;
        } else if (parenDepth === 1 && tk.type !== 'eof') {
          if (!(tk.type === 'kw' && tk.value === 'void')) nonEmpty = true;
        }
      }
      map.set(nameTok.value, {
        retType: base === 'float' ? 'double' : (base || 'int'),
        paramCount: nonEmpty ? commas + 1 : 0,
        defined: false
      });
      i = k + 1;
    }
    return map;
  }

  class Parser {
    constructor(tokens, diags, includes) {
      this.tokens = tokens;
      this.i = 0;
      this.diags = diags;
      this.includes = includes || [];
      this.scopes = [new Map()];
      this.sigMap = prescanFunctions(tokens);
      this.loopDepth = 0;
    }

    /* ---------- 基础工具 ---------- */

    get t() { return this.tokens[this.i]; }
    at(k) { return this.tokens[Math.min(this.i + k, this.tokens.length - 1)]; }
    isOp(v, t) { const tk = t || this.t; return tk.type === 'op' && tk.value === v; }
    isKw(v, t) { const tk = t || this.t; return tk.type === 'kw' && tk.value === v; }
    next() {
      const tk = this.tokens[this.i];
      if (this.i < this.tokens.length - 1) this.i++;
      return tk;
    }
    error(message, tok) {
      const tk = tok || this.t;
      return new CError(message, tk.line, tk.col);
    }
    expectOp(v, message) {
      if (!this.isOp(v)) {
        throw this.error(message || ("此处应出现 '" + v + "'，但遇到了 '" + this.describe(this.t) + "'"));
      }
      return this.next();
    }
    expectSemi(context) {
      if (this.isOp(';')) { this.i++; return; }
      throw this.error((context || '语句') + "末尾缺少分号 ';'（当前是 '" + this.describe(this.t) + "'）");
    }
    describe(tok) {
      if (!tok) return '<结束>';
      if (tok.type === 'eof') return '文件结尾';
      if (tok.type === 'str') return '"' + tok.value + '"';
      return String(tok.value);
    }
    expectIdent(message) {
      if (this.t.type !== 'id') {
        throw this.error(message || ("期望一个标识符，但遇到了 '" + this.describe(this.t) + "'"));
      }
      return this.next();
    }
    scope() { return this.scopes[this.scopes.length - 1]; }
    lookup(name) {
      for (let s = this.scopes.length - 1; s >= 0; s--) {
        if (this.scopes[s].has(name)) return this.scopes[s].get(name);
      }
      return null;
    }
    declare(name, info, tok) {
      if (this.scope().has(name)) {
        throw this.error("变量 '" + name + "' 在同作用域内重复定义", tok);
      }
      this.scope().set(name, info);
    }
    countErrors() {
      let n = 0;
      for (const d of this.diags) if (d.severity === 'error') n++;
      return n;
    }

    /* ---------- 类型 ---------- */

    parseTypeSpec() {
      let base = null;
      let saw = false;
      while (this.t.type === 'kw' &&
             (TYPE_WORDS.has(this.t.value) || UNSUPPORTED_TYPE_WORDS.has(this.t.value))) {
        const v = this.t.value;
        if (UNSUPPORTED_TYPE_WORDS.has(v)) {
          throw this.error("本模拟编译器暂不支持 '" + v + "' 类型（可用 int / double / char）");
        }
        if (v === 'int' || v === 'char' || v === 'float' || v === 'double' || v === 'void') base = v;
        this.i++;
        saw = true;
      }
      if (!saw) throw this.error('此处应为数据类型（int / double / char / void）');
      if (this.isOp('*')) {
        throw this.error('本模拟编译器暂不支持指针类型（如 char *s），请改用字符数组，例如 char s[50]');
      }
      if (base === 'float') base = 'double';
      return base || 'int';
    }

    /* ---------- 程序结构 ---------- */

    parseProgram() {
      const functions = [];
      const globals = [];
      while (this.t.type !== 'eof') {
        const start = this.i;
        try {
          const retType = this.parseTypeSpec();
          const nameTok = this.expectIdent('期望函数名或全局变量名');
          if (this.isOp('(')) {
            const fn = this.parseFunctionRest(retType, nameTok);
            if (fn) functions.push(fn);
          } else {
            const items = this.parseDeclarators(retType, nameTok);
            globals.push({ kind: 'decl', items, line: nameTok.line });
          }
        } catch (e) {
          if (!(e instanceof CError)) throw e;
          this.diags.push(diagOf(e));
          if (this.countErrors() > 12) break;
          this.recover();
        }
        if (this.i === start) this.i++;
      }
      return { functions, globals, includes: this.includes };
    }

    parseFunctionRest(retType, nameTok) {
      const name = nameTok.value;
      this.expectOp('(');
      const params = [];
      if (this.isOp(')')) {
        this.i++;
      } else if (this.isKw('void') && this.at(1).type === 'op' && this.at(1).value === ')') {
        this.i += 2;
      } else {
        while (true) {
          const ptype = this.parseTypeSpec();
          let pTok;
          if (this.t.type === 'id') {
            pTok = this.next();
          } else if (this.isOp(')') || this.isOp(',') || this.isOp('[')) {
            // 函数原型允许省略参数名，例如 int square(int);
            pTok = { value: '__arg' + params.length, line: this.t.line };
          } else {
            throw this.error('期望参数名（或使用 void 表示无参数）');
          }
          let isArray = false;
          if (this.isOp('[')) {
            this.i++;
            if (!this.isOp(']')) this.i++;
            this.expectOp(']', "数组参数声明缺少 ']'");
            isArray = true;
          }
          params.push({ name: pTok.value, type: ptype, isArray, line: pTok.line });
          if (this.isOp(',')) { this.i++; continue; }
          break;
        }
        this.expectOp(')', "函数参数列表缺少 ')'");
      }

      if (this.isOp(';')) {
        this.i++;
        this.sigMap.set(name, { retType, params, paramCount: params.length, defined: true, prototype: true });
        return null;
      }

      const existing = this.sigMap.get(name);
      if (existing && existing.params && !existing.prototype) {
        throw this.error("函数 '" + name + "' 重复定义", nameTok);
      }
      this.sigMap.set(name, { retType, params, paramCount: params.length, defined: true });

      this.scopes.push(new Map());
      for (const p of params) {
        this.scope().set(p.name, { type: p.type, isArray: p.isArray, elemType: p.type });
      }
      const body = this.parseBlock(false);
      this.scopes.pop();

      return { kind: 'function', name, retType, params, body, line: nameTok.line };
    }

    parseBlock(pushScope) {
      const openTok = this.t;
      this.expectOp('{', "此处应为 '{'");
      if (pushScope !== false) this.scopes.push(new Map());
      const body = [];
      while (this.t.type !== 'eof' && !this.isOp('}')) {
        const start = this.i;
        try {
          body.push(this.parseStatement());
        } catch (e) {
          if (!(e instanceof CError)) throw e;
          this.diags.push(diagOf(e));
          if (this.countErrors() > 12) break;
          this.recover();
        }
        if (this.i === start) this.i++;
      }
      if (!this.isOp('}')) {
        throw this.error("缺少与第 " + openTok.line + " 行 '{' 匹配的右花括号 '}'");
      }
      this.i++;
      if (pushScope !== false) this.scopes.pop();
      return { kind: 'block', body, line: openTok.line };
    }

    recover() {
      let depth = 0;
      while (this.t.type !== 'eof') {
        const t = this.t;
        if (t.type === 'op') {
          if (t.value === '(' || t.value === '[' || t.value === '{') depth++;
          else if (t.value === ')' || t.value === ']' || t.value === '}') {
            if (depth === 0) return;
            depth--;
            if (depth === 0 && t.value === '}') { this.i++; return; }
          } else if (t.value === ';' && depth === 0) {
            this.i++;
            return;
          }
        }
        this.i++;
      }
    }

    /* ---------- 语句 ---------- */

    parseStatement() {
      const t = this.t;
      if (this.isOp('{')) return this.parseBlock(true);

      if (t.type === 'kw') {
        switch (t.value) {
          case 'if': {
            this.i++;
            this.expectOp('(', "if 之后应跟 '('");
            const cond = this.parseExpression();
            this.expectOp(')', "if 条件缺少 ')'");
            const then = this.parseStatement();
            let els = null;
            if (this.isKw('else')) { this.i++; els = this.parseStatement(); }
            return { kind: 'if', cond, then, else: els, line: t.line };
          }
          case 'for': {
            this.i++;
            this.expectOp('(', "for 之后应跟 '('");
            this.scopes.push(new Map());
            let init = null;
            if (this.isOp(';')) {
              this.i++;
            } else if (this.t.type === 'kw' &&
                       (TYPE_WORDS.has(this.t.value) || UNSUPPORTED_TYPE_WORDS.has(this.t.value))) {
              const type = this.parseTypeSpec();
              const nameTok = this.expectIdent('for 初始化中期望变量名');
              const items = this.parseDeclarators(type, nameTok);
              init = { kind: 'decl', items, line: t.line };
            } else {
              init = { kind: 'expr', expr: this.parseExpression(), line: this.t.line };
              this.expectSemi('for 初始化表达式');
            }
            let cond = null;
            if (!this.isOp(';')) cond = this.parseExpression();
            this.expectOp(';', "for 语句缺少 ';'");
            let step = null;
            if (!this.isOp(')')) step = this.parseExpression();
            this.expectOp(')', "for 语句缺少 ')'");
            this.loopDepth++;
            let body;
            try {
              body = this.parseStatement();
            } finally {
              this.loopDepth--;
            }
            this.scopes.pop();
            return { kind: 'for', init, cond, step, body, line: t.line };
          }
          case 'while': {
            this.i++;
            this.expectOp('(', "while 之后应跟 '('");
            const cond = this.parseExpression();
            this.expectOp(')', "while 条件缺少 ')'");
            this.loopDepth++;
            let body;
            try {
              body = this.parseStatement();
            } finally {
              this.loopDepth--;
            }
            return { kind: 'while', cond, body, line: t.line };
          }
          case 'do': {
            this.i++;
            this.loopDepth++;
            let body;
            try {
              body = this.parseStatement();
            } finally {
              this.loopDepth--;
            }
            if (!this.isKw('while')) throw this.error("do 语句之后应有 while");
            this.i++;
            this.expectOp('(', "while 之后应跟 '('");
            const cond = this.parseExpression();
            this.expectOp(')', "do-while 条件缺少 ')'");
            this.expectSemi('do-while 语句');
            return { kind: 'do', body, cond, line: t.line };
          }
          case 'return': {
            this.i++;
            let expr = null;
            if (!this.isOp(';')) expr = this.parseExpression();
            this.expectSemi('return 语句');
            return { kind: 'return', expr, line: t.line };
          }
          case 'break': {
            this.i++;
            this.expectSemi('break 语句');
            if (this.loopDepth === 0) {
              throw this.error('break 语句只能用在循环（for / while / do-while）内部', t);
            }
            return { kind: 'break', line: t.line };
          }
          case 'continue': {
            this.i++;
            this.expectSemi('continue 语句');
            if (this.loopDepth === 0) {
              throw this.error('continue 语句只能用在循环（for / while / do-while）内部', t);
            }
            return { kind: 'continue', line: t.line };
          }
          case 'switch': case 'case': case 'default':
            throw this.error("本模拟编译器暂不支持 '" + t.value + "' 语句，请改用 if / else 结构");
          case 'goto':
            throw this.error('本模拟编译器暂不支持 goto 语句');
          case 'sizeof':
            throw this.error('本模拟编译器暂不支持 sizeof 运算符');
          default:
            break;
        }
        if (TYPE_WORDS.has(t.value) || UNSUPPORTED_TYPE_WORDS.has(t.value)) {
          const type = this.parseTypeSpec();
          const nameTok = this.expectIdent('期望变量名');
          const items = this.parseDeclarators(type, nameTok);
          return { kind: 'decl', items, line: t.line };
        }
      }

      if (this.isOp(';')) { this.i++; return { kind: 'empty', line: t.line }; }
      if (this.isOp('}')) throw this.error("多余的右花括号 '}'");

      const expr = this.parseExpression();
      this.expectSemi('语句');
      return { kind: 'expr', expr, line: t.line };
    }

    parseDeclarators(type, firstTok) {
      const items = [];
      let nameTok = firstTok;
      while (true) {
        const item = {
          name: nameTok.value, type, isArray: false, size: null, init: null, line: nameTok.line
        };
        if (this.isOp('[')) {
          this.i++;
          item.isArray = true;
          if (!this.isOp(']')) {
            const sz = this.t;
            if (sz.type !== 'num' || sz.isFloat || !Number.isInteger(sz.value) || sz.value <= 0) {
              throw this.error('数组长度必须是正整数常量（例如 10）');
            }
            item.size = sz.value;
            this.i++;
          }
          this.expectOp(']', "数组声明缺少 ']'");
        }
        if (this.isOp('=')) {
          this.i++;
          item.init = this.parseInitializer();
        }
        if (item.isArray) {
          if (item.init && item.init.kind === 'list') {
            if (item.size == null) item.size = Math.max(1, item.init.items.length);
            if (item.init.items.length > item.size) {
              throw this.error("数组 '" + item.name + "' 的初始化元素过多（长度 " + item.size + "）", nameTok);
            }
          } else if (item.init && item.init.kind === 'str') {
            const need = item.init.value.length + 1;
            if (item.size == null) item.size = need;
            else if (item.size < need) {
              throw this.error("字符数组 '" + item.name + "' 长度不足：需要 " + need + "，实际 " + item.size, nameTok);
            }
          } else if (item.init) {
            throw this.error("数组 '" + item.name + "' 应使用 { ... } 列表或字符串初始化", nameTok);
          }
          if (item.size == null) {
            throw this.error("数组 '" + item.name + "' 未指定长度（例如 int a[10];）", nameTok);
          }
        } else if (item.init && item.init.kind === 'list') {
          throw this.error('普通变量不能用 { ... } 初始化（该语法仅用于数组）', nameTok);
        } else if (item.init && item.init.kind === 'str') {
          throw this.error('只有字符数组可以用字符串初始化（例如 char s[20] = "hi";）', nameTok);
        }
        this.declare(item.name, { type, isArray: item.isArray }, nameTok);
        items.push(item);
        if (this.isOp(',')) {
          this.i++;
          nameTok = this.expectIdent('逗号后期望变量名');
          continue;
        }
        break;
      }
      this.expectSemi('变量声明');
      return items;
    }

    parseInitializer() {
      if (this.isOp('{')) {
        this.i++;
        const items = [];
        while (!this.isOp('}')) {
          if (this.t.type === 'eof') throw this.error("初始化列表缺少 '}'");
          items.push(this.parseAssign());
          if (this.isOp(',')) { this.i++; continue; }
          break;
        }
        this.expectOp('}', "初始化列表缺少 '}'");
        return { kind: 'list', items };
      }
      if (this.t.type === 'str') {
        const tok = this.next();
        return { kind: 'str', value: tok.value };
      }
      return this.parseAssign();
    }

    /* ---------- 表达式 ---------- */

    parseExpression() {
      return this.parseAssign();
    }

    parseAssign() {
      const left = this.parseTernary();
      const opTok = this.t;
      if (opTok.type === 'op' && ['=', '+=', '-=', '*=', '/=', '%='].indexOf(opTok.value) >= 0) {
        if (left.kind !== 'var' && left.kind !== 'index') {
          throw this.error('赋值号左侧必须是变量或数组元素', opTok);
        }
        if (left.kind === 'var' && left.isArray) {
          throw this.error("不能给整个数组 '" + left.name + "' 赋值（请使用下标逐个赋值，或改用 strcpy）", opTok);
        }
        this.i++;
        const value = this.parseAssign();
        return {
          kind: 'assign', op: opTok.value, target: left, value,
          type: left.type, line: opTok.line
        };
      }
      return left;
    }

    parseTernary() {
      const cond = this.parseBinary(1);
      if (this.isOp('?')) {
        const qTok = this.t;
        this.i++;
        const a = this.parseAssign();
        this.expectOp(':', "三目运算符缺少 ':'");
        const b = this.parseAssign();
        return { kind: 'ternary', cond, a, b, type: commonType(a.type, b.type), line: qTok.line };
      }
      return cond;
    }

    parseBinary(minPrec) {
      let left = this.parseUnary();
      while (true) {
        const opTok = this.t;
        if (opTok.type !== 'op') break;
        const prec = BIN_PREC[opTok.value];
        if (prec === undefined || prec < minPrec) break;
        this.i++;
        const right = this.parseBinary(prec + 1);
        left = this.makeBinary(opTok.value, left, right, opTok.line);
      }
      return left;
    }

    makeBinary(op, left, right, line) {
      let type;
      if (LOGICAL_OPS.has(op) || COMPARE_OPS.has(op) || BITWISE_OPS.has(op)) type = 'int';
      else if (op === '%') type = 'int';
      else type = commonType(left.type, right.type);
      if (op === '%' && (left.type === 'double' || right.type === 'double')) {
        this.diags.push({
          line, col: 1, severity: 'warning',
          message: "取余运算符 '%' 的两个操作数应为整数（将按整数处理，可改用 fmod 函数）"
        });
      }
      return { kind: 'bin', op, l: left, r: right, type, line };
    }

    parseUnary() {
      const t = this.t;
      if (t.type === 'op') {
        if (t.value === '!') {
          this.i++;
          const arg = this.parseUnary();
          return { kind: 'un', op: '!', arg, type: 'int', line: t.line };
        }
        if (t.value === '-' || t.value === '+' || t.value === '~') {
          this.i++;
          const arg = this.parseUnary();
          return { kind: 'un', op: t.value, arg, type: promote(arg.type), line: t.line };
        }
        if (t.value === '&') {
          this.i++;
          const arg = this.parseUnary();
          if (arg.kind !== 'var' && arg.kind !== 'index') {
            throw this.error("'&' 之后应为变量或数组元素", t);
          }
          return { kind: 'addr', target: arg, type: 'int', line: t.line };
        }
        if (t.value === '*') {
          throw this.error('本模拟编译器暂不支持指针运算');
        }
        if (t.value === '++' || t.value === '--') {
          this.i++;
          const target = this.parseUnary();
          if (target.kind !== 'var' && target.kind !== 'index') {
            throw this.error("'" + t.value + "' 之后应为变量或数组元素", t);
          }
          return { kind: 'inc', op: t.value, target, prefix: true, type: target.type, line: t.line };
        }
      }
      if (t.type === 'kw' && t.value === 'sizeof') {
        throw this.error('本模拟编译器暂不支持 sizeof 运算符');
      }
      return this.parsePostfix();
    }

    parsePostfix() {
      let node = this.parsePrimary();
      while (true) {
        const t = this.t;
        if (this.isOp('[')) {
          this.i++;
          const index = this.parseExpression();
          this.expectOp(']', "数组下标缺少 ']'");
          if (!node.isArray) {
            throw this.error('只有数组可以使用下标访问', t);
          }
          node = {
            kind: 'index', arr: node, index,
            type: node.elemType || 'int', isArray: false, line: t.line
          };
          continue;
        }
        if (this.isOp('(')) {
          throw this.error('只能在函数名之后调用函数', t);
        }
        if (this.isOp('++') || this.isOp('--')) {
          if (node.kind !== 'var' && node.kind !== 'index') {
            throw this.error("'" + t.value + "' 只能作用于变量或数组元素", t);
          }
          this.i++;
          node = { kind: 'inc', op: t.value, target: node, prefix: false, type: node.type, line: t.line };
          continue;
        }
        break;
      }
      return node;
    }

    parsePrimary() {
      const t = this.t;

      if (t.type === 'num') {
        this.i++;
        return { kind: 'num', value: t.value, type: t.isFloat ? 'double' : 'int', line: t.line };
      }

      if (t.type === 'str') {
        this.i++;
        return { kind: 'str', value: t.value, type: 'string', line: t.line };
      }

      if (t.type === 'id') {
        this.i++;
        const name = t.value;
        if (this.isOp('(')) {
          this.i++;
          const args = [];
          if (!this.isOp(')')) {
            while (true) {
              args.push(this.parseAssign());
              if (this.isOp(',')) { this.i++; continue; }
              break;
            }
          }
          this.expectOp(')', "函数调用 '" + name + "(' 缺少 ')'");
          const userSig = this.sigMap.get(name);
          let type = 'int';
          if (userSig) type = userSig.retType;
          else if (Object.prototype.hasOwnProperty.call(LIB_FUNCS, name)) type = LIB_FUNCS[name];
          else throw this.error("未定义的函数 '" + name + "'（请检查拼写，或该函数不被模拟器支持）", t);
          if (userSig && userSig.params &&
              args.length !== userSig.params.length && !userSig.prototype) {
            throw this.error("函数 '" + name + "' 需要 " + userSig.params.length +
              " 个参数，但传入了 " + args.length + " 个", t);
          }
          return { kind: 'call', name, args, type: type === 'void' ? 'int' : type, line: t.line };
        }
        const sym = this.lookup(name);
        if (sym) {
          return {
            kind: 'var', name, type: sym.type, isArray: !!sym.isArray, elemType: sym.type, line: t.line
          };
        }
        if (this.isOp('[', this.at(1))) {
          throw this.error("未声明的数组 '" + name + "'", t);
        }
        throw this.error("未声明的标识符 '" + name + "'（请先定义再使用，或检查是否拼写错误）", t);
      }

      if (this.isOp('(')) {
        this.i++;
        const inner = this.parseExpression();
        this.expectOp(')', "括号缺少 ')'");
        return inner;
      }

      if (t.type === 'eof') throw this.error('表达式不完整：代码意外结束');
      throw this.error("此处不应出现 '" + this.describe(t) + "'");
    }
  }

  /* ================================================================
   * 3. 运行时：环境、表达式求值、语句执行
   * ================================================================ */

  class CRuntimeError extends CError { }

  class ReturnSignal { constructor(value) { this.value = value; } }
  class BreakSignal { }
  class ContinueSignal { }
  class ExitSignal { constructor(code) { this.code = code || 0; } }

  class Env {
    constructor(parent) {
      this.parent = parent || null;
      this.vars = new Map();
    }
    define(name, value, type, isArray) {
      this.vars.set(name, { value, type: type || 'int', isArray: !!isArray });
    }
    find(name) {
      let env = this;
      while (env) {
        if (env.vars.has(name)) return env.vars.get(name);
        env = env.parent;
      }
      return null;
    }
  }

  const BREAK = new BreakSignal();
  const CONTINUE = new ContinueSignal();

  function toNum(v) {
    if (typeof v === 'number') return v;
    if (v === undefined || v === null) return 0;
    const n = parseFloat(v);
    return Number.isNaN(n) ? 0 : n;
  }

  function toDisplayString(v) {
    if (typeof v === 'string') return v;
    if (Array.isArray(v)) {
      let s = '';
      for (const c of v) {
        const code = typeof c === 'number' ? c : 0;
        if (code === 0) break;
        s += String.fromCharCode(code & 0xffff);
      }
      return s;
    }
    if (v === undefined || v === null) return '';
    return String(v);
  }

  function charOf(v) {
    if (typeof v === 'number') return String.fromCharCode(Math.trunc(v) & 0xffff);
    const s = toDisplayString(v);
    return s.length ? s[0] : '';
  }

  function formatPrintf(fmt, args) {
    let out = '';
    let ai = 0;
    for (let i = 0; i < fmt.length; i++) {
      const ch = fmt[i];
      if (ch !== '%') { out += ch; continue; }
      if (fmt[i + 1] === '%') { out += '%'; i++; continue; }
      let j = i + 1;
      let flags = '';
      while (j < fmt.length && '-+ 0#'.indexOf(fmt[j]) >= 0) { flags += fmt[j]; j++; }
      let widthStr = '';
      while (j < fmt.length && fmt[j] >= '0' && fmt[j] <= '9') { widthStr += fmt[j]; j++; }
      let prec = null;
      if (fmt[j] === '.') {
        j++;
        let p = '';
        while (j < fmt.length && fmt[j] >= '0' && fmt[j] <= '9') { p += fmt[j]; j++; }
        prec = p === '' ? 0 : parseInt(p, 10);
      }
      while (j < fmt.length && 'hlLqjzt'.indexOf(fmt[j]) >= 0) j++;
      const conv = fmt[j];
      if (conv === undefined) { out += '%'; break; }
      i = j;
      const arg = args[ai++];
      out += formatOne(conv, arg, flags, widthStr ? parseInt(widthStr, 10) : 0, prec);
    }
    return out;
  }

  function formatOne(conv, arg, flags, width, prec) {
    let sign = '';
    let body = '';
    const leftAlign = flags.indexOf('-') >= 0;
    const zeroPad = flags.indexOf('0') >= 0 && !leftAlign;

    switch (conv) {
      case 'd':
      case 'i': {
        let n = toNum(arg);
        if (!Number.isFinite(n)) n = 0;
        n = Math.trunc(n);
        if (n < 0) { sign = '-'; n = -n; }
        else if (flags.indexOf('+') >= 0) sign = '+';
        else if (flags.indexOf(' ') >= 0) sign = ' ';
        body = String(n);
        break;
      }
      case 'u':
        body = String(Math.trunc(toNum(arg)) >>> 0);
        break;
      case 'x':
      case 'X': {
        body = (Math.trunc(toNum(arg)) >>> 0).toString(16);
        if (conv === 'X') body = body.toUpperCase();
        if (flags.indexOf('#') >= 0) body = (conv === 'X' ? '0X' : '0x') + body;
        break;
      }
      case 'o':
        body = (Math.trunc(toNum(arg)) >>> 0).toString(8);
        break;
      case 'c':
        body = charOf(arg);
        break;
      case 's': {
        body = toDisplayString(arg);
        if (prec !== null) body = body.slice(0, prec);
        break;
      }
      case 'f':
      case 'F':
        body = toNum(arg).toFixed(prec === null ? 6 : prec);
        break;
      case 'e':
      case 'E': {
        body = toNum(arg).toExponential(prec === null ? 6 : prec);
        if (conv === 'E') body = body.toUpperCase();
        break;
      }
      case 'g':
      case 'G': {
        const n = toNum(arg);
        body = String(Number(n.toPrecision(prec === null ? 6 : prec)));
        if (conv === 'G') body = body.toUpperCase();
        break;
      }
      case 'p':
        body = '0x' + (Math.trunc(toNum(arg)) >>> 0).toString(16);
        break;
      default:
        return '%' + conv;
    }

    let text = sign + body;
    if (width > text.length) {
      const pad = width - text.length;
      if (leftAlign) text = text + ' '.repeat(pad);
      else if (zeroPad && /^\d/.test(body)) text = sign + '0'.repeat(pad) + body;
      else text = ' '.repeat(pad) + text;
    }
    return text;
  }

  /* ---------- 标准库函数实现 ---------- */

  const LIB_IMPL = {
    printf(it, args) {
      const fmt = toDisplayString(args[0] === undefined ? '' : args[0]);
      const text = formatPrintf(fmt, args.slice(1));
      it.write(text);
      return text.length;
    },
    puts(it, args) {
      const s = toDisplayString(args[0] === undefined ? '' : args[0]);
      it.write(s + '\n');
      return 0;
    },
    putchar(it, args) {
      const ch = charOf(args[0]);
      it.write(ch);
      return ch.length ? ch.charCodeAt(0) : 0;
    },
    getchar(it) {
      return it.readChar();
    },
    strlen(it, args) {
      return toDisplayString(args[0]).length;
    },
    strcmp(it, args) {
      const a = toDisplayString(args[0]);
      const b = toDisplayString(args[1]);
      if (a < b) return -1;
      if (a > b) return 1;
      return 0;
    },
    strcpy(it, args) {
      const dest = args[0];
      const src = toDisplayString(args[1]);
      if (!Array.isArray(dest)) {
        throw new CRuntimeError('strcpy 的第一个参数必须是字符数组', it.currentLine);
      }
      for (let k = 0; k < dest.length; k++) {
        dest[k] = k < src.length ? src.charCodeAt(k) : 0;
      }
      return 0;
    },
    strcat(it, args) {
      const dest = args[0];
      const src = toDisplayString(args[1]);
      if (!Array.isArray(dest)) {
        throw new CRuntimeError('strcat 的第一个参数必须是字符数组', it.currentLine);
      }
      let len = 0;
      while (len < dest.length && dest[len]) len++;
      for (let k = 0; k <= src.length; k++) {
        if (len + k >= dest.length) {
          throw new CRuntimeError('strcat 的结果超出了目标数组的长度', it.currentLine);
        }
        dest[len + k] = k < src.length ? src.charCodeAt(k) : 0;
      }
      return 0;
    },
    atoi(it, args) {
      const m = /^\s*([+-]?\d+)/.exec(toDisplayString(args[0]));
      return m ? parseInt(m[1], 10) : 0;
    },
    abs(it, args) { return Math.abs(Math.trunc(toNum(args[0]))); },
    labs(it, args) { return Math.abs(Math.trunc(toNum(args[0]))); },
    fabs(it, args) { return Math.abs(toNum(args[0])); },
    sqrt(it, args, node) {
      const v = toNum(args[0]);
      if (v < 0) throw new CRuntimeError('sqrt 的参数不能为负数（当前为 ' + v + '）', node ? node.line : it.currentLine);
      return Math.sqrt(v);
    },
    pow(it, args) { return Math.pow(toNum(args[0]), toNum(args[1])); },
    floor(it, args) { return Math.floor(toNum(args[0])); },
    ceil(it, args) { return Math.ceil(toNum(args[0])); },
    round(it, args) { return Math.round(toNum(args[0])); },
    fmod(it, args) {
      const b = toNum(args[1]);
      if (b === 0) throw new CRuntimeError('fmod 的除数为 0', it.currentLine);
      return toNum(args[0]) % b;
    },
    toupper(it, args) { const c = Math.trunc(toNum(args[0])); return (c >= 97 && c <= 122) ? c - 32 : c; },
    tolower(it, args) { const c = Math.trunc(toNum(args[0])); return (c >= 65 && c <= 90) ? c + 32 : c; },
    isdigit(it, args) { const c = Math.trunc(toNum(args[0])); return (c >= 48 && c <= 57) ? 1 : 0; },
    isalpha(it, args) {
      const c = Math.trunc(toNum(args[0]));
      return ((c >= 65 && c <= 90) || (c >= 97 && c <= 122)) ? 1 : 0;
    },
    isspace(it, args) {
      const c = Math.trunc(toNum(args[0]));
      return (c === 32 || (c >= 9 && c <= 13)) ? 1 : 0;
    },
    rand(it) {
      it.rngState = (it.rngState * 1103515245 + 12345) % 2147483648;
      return it.rngState % 32768;
    },
    srand(it, args) {
      it.rngState = Math.trunc(toNum(args[0])) || 1;
      return 0;
    },
    exit(it, args) {
      throw new ExitSignal(Math.trunc(toNum(args[0])));
    }
  };

  class Interpreter {
    constructor(program, options) {
      const o = options || {};
      this.program = program;
      this.out = '';
      this.maxOutput = o.maxOutput || 300000;
      this.maxSteps = o.maxSteps || 3000000;
      this.timeLimit = o.timeLimit || 4000;
      this.steps = 0;
      this.startTime = now();
      this.currentLine = 1;
      this.stdin = String(o.stdin === undefined ? '' : o.stdin);
      this.stdinPos = 0;
      this.onOutput = typeof o.onOutput === 'function' ? o.onOutput : null;
      this.globalEnv = new Env(null);
      this.functionMap = new Map();
      for (const fn of program.functions) this.functionMap.set(fn.name, fn);
      this.callDepth = 0;
      this.rngState = 1;
    }

    write(text) {
      this.out += text;
      if (this.out.length > this.maxOutput) {
        throw new CRuntimeError(
          '程序输出超过 ' + this.maxOutput + ' 个字符，已强制终止（可能存在死循环）',
          this.currentLine
        );
      }
      if (this.onOutput) this.onOutput(text);
    }

    tick() {
      this.steps++;
      if ((this.steps & 2047) === 0) {
        if (this.steps > this.maxSteps) {
          throw new CRuntimeError('执行步数超过上限（' + this.maxSteps + ' 步），可能存在死循环', this.currentLine);
        }
        if (now() - this.startTime > this.timeLimit) {
          throw new CRuntimeError('程序运行超过 ' + (this.timeLimit / 1000).toFixed(1) + ' 秒，已强制终止（可能存在死循环）', this.currentLine);
        }
      }
    }

    /* ---------- 输入 ---------- */

    readChar() {
      if (this.stdinPos >= this.stdin.length) return -1;
      return this.stdin.charCodeAt(this.stdinPos++);
    }

    skipStdinSpace() {
      while (this.stdinPos < this.stdin.length && /\s/.test(this.stdin[this.stdinPos])) this.stdinPos++;
    }

    doScanf(node, env) {
      const args = node.args;
      if (!args.length) return 0;
      const fmt = toDisplayString(this.evalExpr(args[0], env));
      let ai = 1;
      let count = 0;
      let i = 0;
      while (i < fmt.length && ai < args.length) {
        const ch = fmt[i];
        if (ch !== '%') { i++; continue; }
        i++;
        if (fmt[i] === '%') { i++; continue; }
        let width = '';
        while (i < fmt.length && fmt[i] >= '0' && fmt[i] <= '9') { width += fmt[i]; i++; }
        while (i < fmt.length && 'lhL'.indexOf(fmt[i]) >= 0) i++;
        const conv = fmt[i];
        i++;
        if (conv === undefined) break;
        const argNode = args[ai++];
        const ref = argNode.kind === 'addr'
          ? this.evalLValue(argNode.target, env)
          : this.evalLValue(argNode, env);
        if (this.scanOne(conv, ref, width ? parseInt(width, 10) : 0)) count++;
      }
      return count;
    }

    scanOne(conv, ref, maxWidth) {
      const limit = maxWidth ? this.stdinPos + maxWidth : this.stdin.length;
      if (conv === 'c') {
        if (this.stdinPos >= this.stdin.length) return false;
        ref.set(this.stdin.charCodeAt(this.stdinPos++) & 0xff);
        return true;
      }
      if (conv === 'd' || conv === 'i' || conv === 'u') {
        this.skipStdinSpace();
        const m = /^[+-]?\d+/.exec(this.stdin.slice(this.stdinPos, limit));
        if (!m) return false;
        this.stdinPos += m[0].length;
        ref.set(parseInt(m[0], 10));
        return true;
      }
      if (conv === 'f' || conv === 'e' || conv === 'g') {
        this.skipStdinSpace();
        const m = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/.exec(this.stdin.slice(this.stdinPos, limit));
        if (!m) return false;
        this.stdinPos += m[0].length;
        ref.set(parseFloat(m[0]));
        return true;
      }
      if (conv === 's') {
        this.skipStdinSpace();
        const m = /^\S+/.exec(this.stdin.slice(this.stdinPos, limit));
        if (!m) return false;
        this.stdinPos += m[0].length;
        const target = ref.get();
        if (!Array.isArray(target)) {
          throw new CRuntimeError('scanf 的 %s 需要一个字符数组作为目标', this.currentLine);
        }
        if (m[0].length >= target.length) {
          throw new CRuntimeError('scanf 读入的字符串太长，超出了字符数组的容量', this.currentLine);
        }
        for (let k = 0; k < target.length; k++) {
          target[k] = k < m[0].length ? m[0].charCodeAt(k) : 0;
        }
        return true;
      }
      return false;
    }

    /* ---------- 表达式 ---------- */

    evalExpr(node, env) {
      switch (node.kind) {
        case 'num':
          return node.value;
        case 'str':
          return node.value;
        case 'var': {
          const b = env.find(node.name);
          if (!b) throw new CRuntimeError("使用了未定义的变量 '" + node.name + "'", node.line);
          return b.value;
        }
        case 'index': {
          const arr = this.evalExpr(node.arr, env);
          if (!Array.isArray(arr)) {
            throw new CRuntimeError('对非数组使用了下标访问 []', node.line);
          }
          const idx = this.indexValue(this.evalExpr(node.index, env), arr.length, node.line);
          return arr[idx];
        }
        case 'bin':
          return this.evalBinary(node, env);
        case 'un': {
          if (node.op === '!') return this.isTruthy(this.evalExpr(node.arg, env)) ? 0 : 1;
          const v = this.numberOf(this.evalExpr(node.arg, env), node.line);
          if (node.op === '-') return -v;
          if (node.op === '+') return v;
          if (node.op === '~') return ~Math.trunc(v);
          throw new CRuntimeError("不支持的运算符 '" + node.op + "'", node.line);
        }
        case 'assign':
          return this.evalAssign(node, env);
        case 'inc':
          return this.evalInc(node, env);
        case 'ternary':
          return this.isTruthy(this.evalExpr(node.cond, env))
            ? this.evalExpr(node.a, env)
            : this.evalExpr(node.b, env);
        case 'call':
          return this.evalCall(node, env);
        case 'addr':
          throw new CRuntimeError("'&' 取地址只能用于 scanf 的输入参数", node.line);
        default:
          throw new CRuntimeError('无法求值的表达式', node.line);
      }
    }

    isTruthy(v) {
      if (typeof v === 'number') return v !== 0;
      if (typeof v === 'string') return v.length > 0;
      return false;
    }

    numberOf(v, line) {
      if (typeof v !== 'number') {
        throw new CRuntimeError('此处需要一个数值，但得到的是字符串或数组', line);
      }
      return v;
    }

    indexValue(v, length, line) {
      const n = this.numberOf(v, line);
      const idx = Math.trunc(n);
      if (idx < 0 || idx >= length) {
        throw new CRuntimeError(
          '数组下标越界：访问 a[' + idx + ']，而数组长度为 ' + length + '（有效下标 0 ~ ' + (length - 1) + '）',
          line
        );
      }
      return idx;
    }

    evalBinary(node, env) {
      const op = node.op;
      if (op === '&&') {
        if (!this.isTruthy(this.evalExpr(node.l, env))) return 0;
        return this.isTruthy(this.evalExpr(node.r, env)) ? 1 : 0;
      }
      if (op === '||') {
        if (this.isTruthy(this.evalExpr(node.l, env))) return 1;
        return this.isTruthy(this.evalExpr(node.r, env)) ? 1 : 0;
      }
      const a = this.evalExpr(node.l, env);
      const b = this.evalExpr(node.r, env);

      if (op === '==') {
        if (typeof a === 'string' && typeof b === 'string') return a === b ? 1 : 0;
        return this.numberOf(a, node.line) === this.numberOf(b, node.line) ? 1 : 0;
      }
      if (op === '!=') {
        if (typeof a === 'string' && typeof b === 'string') return a !== b ? 1 : 0;
        return this.numberOf(a, node.line) !== this.numberOf(b, node.line) ? 1 : 0;
      }

      const x = this.numberOf(a, node.line);
      const y = this.numberOf(b, node.line);

      switch (op) {
        case '<': return x < y ? 1 : 0;
        case '>': return x > y ? 1 : 0;
        case '<=': return x <= y ? 1 : 0;
        case '>=': return x >= y ? 1 : 0;
        case '+': return x + y;
        case '-': return x - y;
        case '*': return x * y;
        case '/': {
          if (y === 0) throw new CRuntimeError('除数为 0（0 不能作为除数）', node.line);
          const r = x / y;
          return node.type === 'int' ? Math.trunc(r) : r;
        }
        case '%': {
          const yi = Math.trunc(y);
          if (yi === 0) throw new CRuntimeError('取余运算的除数为 0', node.line);
          return Math.trunc(x) % yi;
        }
        case '&': return (Math.trunc(x) & Math.trunc(y));
        case '|': return (Math.trunc(x) | Math.trunc(y));
        case '^': return (Math.trunc(x) ^ Math.trunc(y));
        case '<<': return (Math.trunc(x) << Math.trunc(y));
        case '>>': return (Math.trunc(x) >> Math.trunc(y));
        default:
          throw new CRuntimeError("不支持的运算符 '" + op + "'", node.line);
      }
    }

    evalLValue(node, env) {
      if (node.kind === 'var') {
        const b = env.find(node.name);
        if (!b) throw new CRuntimeError("使用了未定义的变量 '" + node.name + "'", node.line);
        return {
          get: () => b.value,
          set: (v) => { b.value = v; },
          type: b.type,
          isArray: b.isArray
        };
      }
      if (node.kind === 'index') {
        const arr = this.evalExpr(node.arr, env);
        if (!Array.isArray(arr)) {
          throw new CRuntimeError('对非数组使用了下标访问 []', node.line);
        }
        const idx = this.indexValue(this.evalExpr(node.index, env), arr.length, node.line);
        return {
          get: () => arr[idx],
          set: (v) => { arr[idx] = v; },
          type: node.type,
          isArray: false
        };
      }
      throw new CRuntimeError('此处应为可赋值的变量', node.line);
    }

    coerceValue(v, type, line) {
      if (type === 'int' || type === 'char') {
        if (typeof v === 'number') {
          if (!Number.isFinite(v)) return 0;
          return Math.trunc(v);
        }
      }
      return v;
    }

    evalAssign(node, env) {
      const ref = this.evalLValue(node.target, env);
      if (node.op === '=') {
        const value = this.coerceValue(this.evalExpr(node.value, env), ref.type, node.line);
        ref.set(value);
        return value;
      }
      const op = node.op.charAt(0);
      const cur = this.numberOf(ref.get(), node.line);
      const rhs = this.numberOf(this.evalExpr(node.value, env), node.line);
      let result;
      if (op === '+') result = cur + rhs;
      else if (op === '-') result = cur - rhs;
      else if (op === '*') result = cur * rhs;
      else if (op === '/') {
        if (rhs === 0) throw new CRuntimeError('除数为 0', node.line);
        result = ref.type === 'int' ? Math.trunc(cur / rhs) : cur / rhs;
      } else {
        if (Math.trunc(rhs) === 0) throw new CRuntimeError('取余运算的除数为 0', node.line);
        result = Math.trunc(cur) % Math.trunc(rhs);
      }
      const value = this.coerceValue(result, ref.type, node.line);
      ref.set(value);
      return value;
    }

    evalInc(node, env) {
      const ref = this.evalLValue(node.target, env);
      const old = this.numberOf(ref.get(), node.line);
      const next = this.coerceValue(old + (node.op === '++' ? 1 : -1), ref.type, node.line);
      ref.set(next);
      return node.prefix ? next : old;
    }

    evalCall(node, env) {
      const name = node.name;
      if (name === 'scanf') return this.doScanf(node, env);

      const userFn = this.functionMap.get(name);
      if (userFn) {
        const args = node.args.map((arg) => this.evalExpr(arg, env));
        return this.callUserFunction(userFn, args, node.line);
      }
      if (Object.prototype.hasOwnProperty.call(LIB_IMPL, name)) {
        const args = node.args.map((arg) => this.evalExpr(arg, env));
        try {
          return LIB_IMPL[name].call(this, this, args, node);
        } catch (e) {
          if (e instanceof CError && !(e instanceof CRuntimeError)) {
            throw new CRuntimeError(e.message, node.line);
          }
          throw e;
        }
      }
      throw new CRuntimeError("未实现的函数 '" + name + "'", node.line);
    }

    callUserFunction(fn, args, line) {
      if (this.callDepth >= 200) {
        throw new CRuntimeError('函数调用层级过深（超过 200 层），可能发生了无限递归', line || this.currentLine);
      }
      const local = new Env(this.globalEnv);
      for (let k = 0; k < fn.params.length; k++) {
        const p = fn.params[k];
        let value = args[k];
        if (value === undefined) value = p.isArray ? [] : 0;
        if (p.isArray && !Array.isArray(value)) {
          throw new CRuntimeError("参数 '" + p.name + "' 需要数组", line || this.currentLine);
        }
        local.define(p.name, value, p.type, p.isArray);
      }
      this.callDepth++;
      try {
        for (const st of fn.body.body) this.execStmt(st, local);
      } catch (e) {
        if (e instanceof ReturnSignal) {
          return this.coerceValue(e.value, fn.retType === 'void' ? 'int' : fn.retType, line);
        }
        throw e;
      } finally {
        this.callDepth--;
      }
      return 0;
    }

    /* ---------- 语句 ---------- */

    execDecl(node, env) {
      for (const item of node.items) {
        if (item.isArray) {
          let arr;
          if (item.init && item.init.kind === 'list') {
            const size = item.size || Math.max(1, item.init.items.length);
            arr = new Array(size).fill(0);
            for (let k = 0; k < item.init.items.length && k < size; k++) {
              arr[k] = this.coerceValue(this.evalExpr(item.init.items[k], env), item.type, item.line);
            }
          } else if (item.init && item.init.kind === 'str') {
            const s = item.init.value;
            const size = item.size || (s.length + 1);
            arr = new Array(size).fill(0);
            for (let k = 0; k < s.length && k < size; k++) arr[k] = s.charCodeAt(k);
          } else {
            arr = new Array(item.size || 8).fill(0);
          }
          env.define(item.name, arr, item.type, true);
        } else {
          const value = item.init
            ? this.coerceValue(this.evalExpr(item.init, env), item.type, item.line)
            : 0;
          env.define(item.name, value, item.type, false);
        }
      }
    }

    execStmt(node, env) {
      this.tick();
      if (node.line) this.currentLine = node.line;

      switch (node.kind) {
        case 'block': {
          const local = new Env(env);
          for (const st of node.body) this.execStmt(st, local);
          return;
        }
        case 'decl':
          this.execDecl(node, env);
          return;
        case 'expr':
          this.evalExpr(node.expr, env);
          return;
        case 'empty':
          return;
        case 'if':
          if (this.isTruthy(this.evalExpr(node.cond, env))) this.execStmt(node.then, env);
          else if (node.else) this.execStmt(node.else, env);
          return;
        case 'while': {
          while (this.isTruthy(this.evalExpr(node.cond, env))) {
            this.tick();
            try {
              this.execStmt(node.body, env);
            } catch (e) {
              if (e instanceof BreakSignal) break;
              if (!(e instanceof ContinueSignal)) throw e;
            }
          }
          return;
        }
        case 'for': {
          const local = new Env(env);
          if (node.init) {
            if (node.init.kind === 'decl') this.execDecl(node.init, local);
            else this.evalExpr(node.init.expr, local);
          }
          while (true) {
            if (node.cond && !this.isTruthy(this.evalExpr(node.cond, local))) break;
            this.tick();
            try {
              this.execStmt(node.body, local);
            } catch (e) {
              if (e instanceof BreakSignal) break;
              if (!(e instanceof ContinueSignal)) throw e;
            }
            if (node.step) this.evalExpr(node.step, local);
          }
          return;
        }
        case 'do': {
          while (true) {
            this.tick();
            try {
              this.execStmt(node.body, env);
            } catch (e) {
              if (e instanceof BreakSignal) break;
              if (!(e instanceof ContinueSignal)) throw e;
            }
            if (!this.isTruthy(this.evalExpr(node.cond, env))) break;
          }
          return;
        }
        case 'return':
          throw new ReturnSignal(node.expr ? this.evalExpr(node.expr, env) : 0);
        case 'break':
          throw BREAK;
        case 'continue':
          throw CONTINUE;
        default:
          throw new CRuntimeError("未知的语句类型 '" + node.kind + "'", node.line);
      }
    }
  }

  /* ================================================================
   * 4. 对外接口：编译 / 运行
   * ================================================================ */

  function compile(source) {
    const t0 = now();
    const text = String(source === undefined ? '' : source);
    const diags = [];
    const lex = tokenize(text, { diags });
    let program = null;

    if (!diags.some((d) => d.severity === 'error')) {
      try {
        const parser = new Parser(lex.tokens, diags, lex.includes);
        program = parser.parseProgram();
      } catch (e) {
        if (!(e instanceof CError)) throw e;
        diags.push(diagOf(e));
        program = null;
      }
    }

    if (program) {
      const main = program.functions.find((f) => f.name === 'main');
      if (!main) {
        diags.push({
          line: 1, col: 1, severity: 'error',
          message: '未找到 main 函数（程序入口）。请定义 int main(void) { ... }'
        });
      } else if (main.params.length > 0) {
        diags.push({
          line: main.line, col: 1, severity: 'error',
          message: '模拟器暂不支持带参数的 main 函数，请使用 int main(void)'
        });
      }
      if (!lex.includes.includes('stdio.h') &&
          /\b(printf|scanf|puts|putchar|getchar)\s*\(/.test(text)) {
        diags.push({
          line: 1, col: 1, severity: 'warning',
          message: '使用了输入输出函数，但未包含 #include <stdio.h>（模拟器仍会执行，建议补上）'
        });
      }
    }

    diags.sort((a, b) => a.line - b.line || a.col - b.col);

    const errors = diags.filter((d) => d.severity === 'error');
    const warnings = diags.filter((d) => d.severity === 'warning');
    return {
      ok: errors.length === 0 && !!program,
      diagnostics: diags,
      program,
      includes: lex.includes,
      stats: {
        lines: text.split('\n').length,
        chars: text.length,
        tokens: lex.tokens.length,
        includes: lex.includes.slice(),
        time: Math.max(0.01, now() - t0),
        errorCount: errors.length,
        warningCount: warnings.length
      }
    };
  }

  function run(program, options) {
    if (!program) {
      return {
        ok: false, output: '',
        error: { line: 1, message: '没有可执行的程序，请先编译' },
        exitCode: 1, steps: 0, time: 0
      };
    }
    const t0 = now();
    const it = new Interpreter(program, options);
    try {
      for (const g of program.globals) it.execDecl(g, it.globalEnv);
      const mainFn = it.functionMap.get('main');
      if (!mainFn) throw new CRuntimeError('未找到 main 函数（程序入口）', 1);
      it.currentLine = mainFn.line;
      it.callUserFunction(mainFn, []);
      return {
        ok: true, output: it.out, exitCode: 0,
        steps: it.steps, time: Math.max(0.01, now() - t0)
      };
    } catch (e) {
      if (e instanceof ExitSignal) {
        return {
          ok: true, output: it.out, exitCode: e.code,
          steps: it.steps, time: Math.max(0.01, now() - t0), exited: true
        };
      }
      if (e instanceof CError) {
        return {
          ok: false, output: it.out,
          error: { line: e.line, message: e.message },
          exitCode: 1, steps: it.steps, time: Math.max(0.01, now() - t0)
        };
      }
      throw e;
    }
  }

  return {
    compile,
    run,
    tokenize,
    formatPrintf,
    KEYWORDS: Array.from(KEYWORDS),
    LIB_FUNCS,
    version: '1.0.0'
  };
});
