/* MiniJava: учебный интерпретатор подмножества Java для запуска и проверки кода в браузере.
   Не является JVM: нет проверки типов компилятором, потоков, файлов и ввода с клавиатуры.
   Части файла: лексер, парсер, значения, стандартная библиотека, выполнение, внешний API. */
(function (g) {
'use strict';

/* ---------- ошибки ---------- */
class JavaSyntax extends Error { constructor(m, line) { super(m); this.line = line; } }
class Unsupported extends Error {}
class LimitError extends Error {}
class JThrow { constructor(obj) { this.obj = obj; } }

/* ---------- лексер ---------- */
const OPS = ['>>>=', '<<=', '...', '->', '::', '++', '--', '&&', '||', '==', '!=', '<=', '>=', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '<<',
  '(', ')', '{', '}', '[', ']', ';', ',', '.', '@', '=', '>', '<', '!', '~', '?', ':', '+', '-', '*', '/', '&', '|', '^', '%'];
const ESC = { n: '\n', t: '\t', r: '\r', b: '\b', f: '\f', s: ' ', '0': '\0', "'": "'", '"': '"', '\\': '\\' };
function unescape(s) {
  return s.replace(/\\(u[0-9a-fA-F]{4}|.)/g, (_, c) => c[0] === 'u' && c.length > 1 ? String.fromCharCode(parseInt(c.slice(1), 16)) : (ESC[c] !== undefined ? ESC[c] : c));
}
function lex(src) {
  const out = []; let i = 0, line = 1; const n = src.length;
  const push = (t, v, start) => out.push({ t, v, p: start, e: i, ln: line });
  while (i < n) {
    const c = src[i];
    if (c === '\n') { line++; i++; continue; }
    if (/\s/.test(c)) { i++; continue; }
    if (src.startsWith('//', i)) { while (i < n && src[i] !== '\n') i++; continue; }
    if (src.startsWith('/*', i)) { const j = src.indexOf('*/', i + 2); if (j < 0) throw new JavaSyntax('незакрытый комментарий', line); line += src.slice(i, j).split('\n').length - 1; i = j + 2; continue; }
    const s = i;
    if (src.startsWith('"""', i)) {
      const j = src.indexOf('"""', i + 3); if (j < 0) throw new JavaSyntax('незакрытый текстовый блок', line);
      let body = src.slice(i + 3, j).replace(/^[ \t]*\r?\n/, '');
      const rows = body.split('\n'); const ind = Math.min(...rows.filter((r, k) => r.trim() || k === rows.length - 1).map(r => r.match(/^[ \t]*/)[0].length));
      body = rows.map(r => r.slice(ind).replace(/[ \t]+$/, '')).join('\n');
      line += src.slice(i, j).split('\n').length - 1; i = j + 3; push('str', unescape(body), s); continue;
    }
    if (c === '"' || c === "'") {
      let j = i + 1; while (j < n && src[j] !== c && src[j] !== '\n') { if (src[j] === '\\') j++; j++; }
      if (src[j] !== c) throw new JavaSyntax('незакрытая строка или символ', line);
      const v = unescape(src.slice(i + 1, j)); i = j + 1;
      if (c === "'") { if (v.length !== 1) throw new JavaSyntax("в '' должен быть ровно один символ", line); push('char', v, s); } else push('str', v, s);
      continue;
    }
    if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(src[i + 1] || ''))) {
      const m = /^(0[xX][0-9a-fA-F_]+[lL]?|0[bB][01_]+[lL]?|(\d[\d_]*)?\.?\d[\d_]*([eE][+-]?\d+)?[lLdDfF]?|\d[\d_]*\.[lLdDfF]?)/.exec(src.slice(i));
      let t = m[0]; i += t.length; t = t.replace(/_/g, '');
      if (/^0[xXbB]/.test(t)) { if (/[lL]$/.test(t)) push('long', BigInt(t.slice(0, -1)), s); else push('int', Number(t) | 0, s); }
      else if (/[lL]$/.test(t)) push('long', BigInt(t.slice(0, -1)), s);
      else if (/[.eEdDfF]/.test(t)) push('double', parseFloat(t), s);
      else { const v = Number(t); if (v > 2147483648) throw new JavaSyntax('слишком большое число для int: ' + t + ' (добавьте L)', line); push('int', v, s); }
      continue;
    }
    if (/[A-Za-z_$\u0400-\u04FF]/.test(c)) {
      let j = i + 1; while (j < n && /[A-Za-z0-9_$\u0400-\u04FF]/.test(src[j])) j++;
      const w = src.slice(i, j); i = j; push('id', w, s); continue;
    }
    const op = OPS.find(o => src.startsWith(o, i));
    if (!op) throw new JavaSyntax('непонятный символ «' + c + '»', line);
    i += op.length; push('op', op, s);
  }
  out.push({ t: 'eof', v: '<конец файла>', p: n, e: n, ln: line });
  return out;
}

/* ---------- парсер ---------- */
const PRIM = new Set(['int', 'long', 'double', 'float', 'boolean', 'char', 'byte', 'short', 'void']);
const KEYWORDS = new Set(['if', 'else', 'for', 'while', 'do', 'return', 'break', 'continue', 'new', 'class', 'interface', 'enum', 'throw', 'try', 'catch', 'finally', 'switch', 'case', 'default', 'this', 'super', 'true', 'false', 'null', 'instanceof', 'static', 'final', 'public', 'private', 'protected', 'abstract', 'extends', 'implements', 'throws']);
const MODS = new Set(['public', 'private', 'protected', 'static', 'final', 'abstract', 'sealed', 'synchronized', 'volatile', 'transient', 'strictfp', 'default', 'native']);

function parse(src) {
  const T = lex(src); let p = 0; let anon = 0;
  const peek = (k = 0) => T[p + k];
  const is = (v, k = 0) => { const t = T[p + k]; return (t.t === 'op' || t.t === 'id') && t.v === v; };
  const fail = m => { throw new JavaSyntax(m, T[p].ln); };
  const eat = v => { if (is(v)) { p++; return true; } return false; };
  const need = v => { if (!eat(v)) { const prev = T[p - 1]; if (v === ';' && prev) throw new JavaSyntax('ожидалась «;»', prev.ln); fail('ожидалось «' + v + '», а встретилось «' + T[p].v + '»'); } };
  const ident = () => { const t = T[p]; if (t.t !== 'id' || KEYWORDS.has(t.v)) fail('ожидалось имя, а встретилось «' + t.v + '»'); p++; return t.v; };

  function skipTypeArgs() {
    let d = 0;
    do {
      const t = T[p];
      if (t.v === '<') d++; else if (t.v === '>') d--;
      else if (!(t.t === 'id' || [',', '.', '?', '[', ']', '&'].includes(t.v))) return false;
      p++;
    } while (d > 0);
    return true;
  }
  function tryType() {
    const save = p, t = T[p];
    if (t.t !== 'id' || (KEYWORDS.has(t.v))) return null;
    let name = t.v; p++;
    while (is('.') && peek(1).t === 'id' && !PRIM.has(name)) { p++; name = T[p].v; p++; }
    if (is('<') && !skipTypeArgs()) { p = save; return null; }
    let dims = 0; while (is('[') && is(']', 1)) { p += 2; dims++; }
    return { n: name, dims };
  }
  const type = () => tryType() || fail('ожидался тип, а встретилось «' + T[p].v + '»');

  function annotations() {
    while (is('@') && !is('interface', 1)) { p++; ident(); while (eat('.')) ident(); if (is('(')) { let d = 0; do { if (is('(')) d++; if (is(')')) d--; p++; } while (d > 0); } }
  }
  function modifiers() {
    const m = new Set();
    for (;;) {
      annotations();
      const t = T[p];
      if (t.t === 'id' && MODS.has(t.v) && !(t.v === 'default' && (is(':', 1) || is('->', 1)))) { m.add(t.v); p++; continue; }
      if (t.v === 'non' && is('-', 1) && peek(2).v === 'sealed') { p += 3; continue; }
      return m;
    }
  }
  function typeDeclAhead() { return is('class') || is('interface') || is('enum') || (is('record') && peek(1).t === 'id' && (is('(', 2) || is('<', 2))); }

  function params() {
    need('('); const list = [];
    while (!eat(')')) {
      modifiers(); const t = type(); let va = false; if (eat('...')) { va = true; t.dims++; }
      const n = ident(); while (eat('[')) { need(']'); t.dims++; }
      list.push({ t, n, va });
      if (!is(')')) need(',');
    }
    return list;
  }
  function skipThrows() { if (eat('throws')) { type(); while (eat(',')) type(); } }

  function classDecl(mods) {
    const kind = T[p].v; p++;
    const name = ident();
    const c = { name, kind, mods, fields: [], methods: [], ctors: [], inits: [], inner: [], ifaces: [], sup: null, constants: [], comps: null, ln: T[p - 1].ln };
    if (is('<')) skipTypeArgs();
    if (kind === 'record') c.comps = params();
    if (eat('extends')) { if (kind === 'interface') { c.ifaces.push(type().n); while (eat(',')) c.ifaces.push(type().n); } else c.sup = type().n; }
    if (eat('implements')) { c.ifaces.push(type().n); while (eat(',')) c.ifaces.push(type().n); }
    if (eat('permits')) { type(); while (eat(',')) type(); }
    classBody(c);
    return c;
  }
  function classBody(c) {
    need('{');
    if (c.kind === 'enum') {
      while (T[p].t === 'id' && !is(';')) {
        annotations();
        const k = { n: ident(), args: [], body: null };
        if (is('(')) k.args = args();
        if (is('{')) { const sub = { name: c.name + '$' + k.n, kind: 'class', mods: new Set(), fields: [], methods: [], ctors: [], inits: [], inner: [], ifaces: [], sup: c.name, constants: [] }; classBody(sub); k.body = sub; c.inner.push(sub); }
        c.constants.push(k);
        if (!eat(',')) break;
      }
      if (!eat(';') && !is('}')) fail('ожидалась «;» после констант enum');
    }
    while (!eat('}')) {
      if (T[p].t === 'eof') fail('не хватает закрывающей «}»');
      if (eat(';')) continue;
      member(c);
    }
  }
  function member(c) {
    const ln = T[p].ln;
    const mods = modifiers();
    if (is('{')) { c.inits.push({ stat: mods.has('static'), body: block() }); return; }
    if (typeDeclAhead()) { c.inner.push(classDecl(mods)); return; }
    if (is('<')) skipTypeArgs();
    if (is(c.name) && is('(', 1)) { p++; const ps = params(); skipThrows(); c.ctors.push({ params: ps, body: block(), ln }); return; }
    if (c.kind === 'record' && is(c.name) && is('{', 1)) { p++; c.compact = block(); return; }
    const t = type();
    const nameTok = T[p].ln; const name = ident();
    if (is('(')) {
      const ps = params(); while (eat('[')) need(']'); skipThrows();
      let body = null;
      if (is('{')) body = block(); else need(';');
      const isIface = c.kind === 'interface';
      c.methods.push({ name, params: ps, ret: t, body, stat: mods.has('static'), abs: !body, def: isIface && !!body, ln: nameTok });
      return;
    }
    let n = name;
    for (;;) {
      const ft = { n: t.n, dims: t.dims }; while (eat('[')) { need(']'); ft.dims++; }
      let init = null; if (eat('=')) init = is('{') ? arrayInit(ft) : expr();
      c.fields.push({ name: n, t: ft, init, stat: mods.has('static') || c.kind === 'interface', fin: mods.has('final') || c.kind === 'interface', ln });
      if (!eat(',')) break; n = ident();
    }
    need(';');
  }

  function block() { need('{'); const body = []; while (!eat('}')) { if (T[p].t === 'eof') fail('не хватает закрывающей «}»'); body.push(statement()); } return { k: 'Block', body }; }

  function varDeclRest(t, fin, ln) {
    const decls = [];
    do {
      const n = ident(); const vt = { n: t.n, dims: t.dims }; while (eat('[')) { need(']'); vt.dims++; }
      let init = null; if (eat('=')) init = is('{') ? arrayInit(vt) : expr();
      decls.push({ n, t: vt, init });
    } while (eat(','));
    return { k: 'Var', decls, fin, ln };
  }
  function tryDecl() {
    const save = p, ln = T[p].ln; const t = tryType();
    if (t && t.n !== 'void' && T[p].t === 'id' && !KEYWORDS.has(T[p].v) && ['=', ';', ',', '[', ':'].includes(peek(1).v)) return { t, ln };
    p = save; return null;
  }

  function statement() {
    const ln = T[p].ln; const s = stmt(); s.ln = ln; return s;
  }
  function stmt() {
    const t = T[p];
    if (t.v === '{' && t.t === 'op') return block();
    if (eat(';')) return { k: 'Empty' };
    if (t.t === 'id') {
      switch (t.v) {
        case 'if': { p++; need('('); const c = expr(); need(')'); const a = statement(); let b = null; if (eat('else')) b = statement(); return { k: 'If', c, a, b }; }
        case 'while': { p++; need('('); const c = expr(); need(')'); return { k: 'While', c, body: statement() }; }
        case 'do': { p++; const body = statement(); need('while'); need('('); const c = expr(); need(')'); need(';'); return { k: 'Do', c, body }; }
        case 'for': return forStmt();
        case 'return': { p++; const e = is(';') ? null : expr(); need(';'); return { k: 'Return', e }; }
        case 'break': { p++; const label = T[p].t === 'id' ? ident() : null; need(';'); return { k: 'Break', label }; }
        case 'continue': { p++; const label = T[p].t === 'id' ? ident() : null; need(';'); return { k: 'Continue', label }; }
        case 'throw': { p++; const e = expr(); need(';'); return { k: 'Throw', e }; }
        case 'try': return tryStmt();
        case 'switch': { const sw = switchExpr(); eat(';'); sw.stmt = true; return sw; }
        case 'synchronized': if (is('(', 1)) { p++; need('('); expr(); need(')'); return block(); } break;
        case 'yield': if (!is('=', 1) && !is('.', 1) && !is('(', 1)) { p++; const e = expr(); need(';'); return { k: 'Yield', e }; } break;
      }
      if (!KEYWORDS.has(t.v) && is(':', 1)) { p += 2; return { k: 'Label', label: t.v, s: statement() }; }
    }
    const save = p; const mods = modifiers();
    if (typeDeclAhead()) return { k: 'LocalClass', decl: classDecl(mods) };
    const d = tryDecl();
    if (d) { const v = varDeclRest(d.t, mods.has('final'), d.ln); need(';'); return v; }
    p = save;
    const e = expr();
    if (!['Assign', 'PreInc', 'PostInc', 'Call', 'New', 'ThisCall', 'SuperCall'].includes(e.k)) fail('это выражение не может быть отдельной инструкцией');
    need(';');
    return { k: 'Expr', e };
  }
  function forStmt() {
    p++; need('(');
    const mods = modifiers(); const d = tryDecl();
    if (d && is(':', 1)) { const n = ident(); need(':'); const iter = expr(); need(')'); return { k: 'ForEach', t: d.t, n, iter, body: statement() }; }
    let init = [];
    if (d) init = [varDeclRest(d.t, mods.has('final'), d.ln)];
    else if (!is(';')) { do init.push({ k: 'Expr', e: expr() }); while (eat(',')); }
    need(';');
    const cond = is(';') ? null : expr(); need(';');
    const upd = []; if (!is(')')) { do upd.push(expr()); while (eat(',')); }
    need(')');
    return { k: 'For', init, cond, upd, body: statement() };
  }
  function tryStmt() {
    p++; const res = [];
    if (eat('(')) { while (!eat(')')) { modifiers(); const d = tryDecl() || fail('в try(...) нужно объявление ресурса'); const n = ident(); need('='); res.push({ n, t: d.t, init: expr() }); eat(';'); } }
    const body = block(); const catches = []; let fin = null;
    while (eat('catch')) { need('('); modifiers(); const types = [type().n]; while (eat('|')) types.push(type().n); const n = ident(); need(')'); catches.push({ types, n, body: block() }); }
    if (eat('finally')) fin = block();
    if (!catches.length && !fin && !res.length) fail('после try нужен catch или finally');
    return { k: 'Try', res, body, catches, fin };
  }
  function pattern() {
    const t = type();
    if (eat('(')) { const subs = []; while (!eat(')')) { modifiers(); subs.push(pattern()); if (!is(')')) need(','); } return { k: 'RecPat', type: t, subs }; }
    return { k: 'TypePat', type: t, name: ident() };
  }
  function patternAhead() {
    const save = p; modifiers(); const t = tryType(); const r = !!t && ((T[p].t === 'id' && !KEYWORDS.has(T[p].v)) || is('(')); p = save; return r;
  }
  function switchExpr() {
    need('switch'); need('('); const sel = expr(); need(')'); need('{');
    const cases = []; let arrow = null;
    while (!eat('}')) {
      const labels = []; let guard = null;
      if (eat('default')) labels.push({ k: 'Default' });
      else {
        need('case');
        do {
          if (eat('default')) labels.push({ k: 'Default' });
          else if (patternAhead()) { modifiers(); labels.push(pattern()); }
          else labels.push(ternary());
        } while (eat(','));
        if (eat('when')) guard = ternary();
      }
      const isArrow = is('->'); if (!isArrow) need(':'); else p++;
      if (arrow !== null && arrow !== isArrow) fail('нельзя смешивать «->» и «:» в одном switch'); arrow = isArrow;
      let body;
      if (isArrow) {
        if (is('{')) body = [statement()];
        else if (is('throw')) body = [statement()];
        else { const ln = T[p].ln; const e = expr(); need(';'); body = [{ k: 'ArrowValue', e, ln }]; }
      } else { body = []; while (!is('case') && !is('default') && !is('}')) body.push(statement()); }
      cases.push({ labels, guard, body });
    }
    return { k: 'Switch', sel, cases, arrow };
  }

  function arrayInit(t) {
    need('{'); const items = [];
    const sub = t ? { n: t.n, dims: t.dims - 1 } : null;
    while (!eat('}')) { items.push(is('{') ? arrayInit(sub) : expr()); if (!is('}')) need(','); }
    return { k: 'ArrInit', type: t, items };
  }
  function args() { need('('); const a = []; while (!eat(')')) { a.push(expr()); if (!is(')')) need(','); } return a; }

  function lambdaAhead() {
    if (is('(')) { let d = 0, k = p; for (; k < T.length; k++) { const v = T[k].v; if (T[k].t === 'op') { if (v === '(') d++; else if (v === ')') { d--; if (!d) break; } } if (T[k].t === 'eof') return false; } return T[k + 1] && T[k + 1].v === '->'; }
    return T[p].t === 'id' && !KEYWORDS.has(T[p].v) && is('->', 1);
  }
  function lambda() {
    const ps = [];
    if (eat('(')) {
      while (!eat(')')) { modifiers(); let t = null; if (!(is(',', 1) || is(')', 1))) t = type(); ps.push({ n: ident(), t }); if (!is(')')) need(','); }
    } else ps.push({ n: ident(), t: null });
    need('->');
    const body = is('{') ? block() : expr();
    return { k: 'Lambda', params: ps, body };
  }

  function expr() {
    if (lambdaAhead()) return lambda();
    const ln = T[p].ln;
    const l = ternary();
    const t = T[p];
    let op = null;
    if (t.t === 'op' && ['=', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '<<=', '>>>='].includes(t.v)) { op = t.v; p++; }
    else if (t.v === '>' && peek(1).v === '>=' && peek(1).p === t.e) { op = '>>='; p += 2; }
    else if (t.v === '>' && peek(1).v === '>' && peek(1).p === t.e && peek(2).v === '>=') { op = '>>>='; p += 3; }
    if (!op) return l;
    if (!['Name', 'Field', 'Index'].includes(l.k)) fail('слева от «' + op + '» должна быть переменная');
    return { k: 'Assign', op, l, r: is('{') ? arrayInit(null) : expr(), ln };
  }
  function ternary() {
    const c = binary(0);
    if (!eat('?')) return c;
    const a = lambdaAhead() ? lambda() : ternary(); need(':');
    const b = lambdaAhead() ? lambda() : ternary();
    return { k: 'Cond', c, a, b };
  }
  const LEVELS = [['||'], ['&&'], ['|'], ['^'], ['&'], ['==', '!='], ['<', '>', '<=', '>=', 'instanceof'], ['<<', '>>', '>>>'], ['+', '-'], ['*', '/', '%']];
  function binOp() {
    const t = T[p];
    if (t.t === 'id') return t.v === 'instanceof' ? ['instanceof', 1] : null;
    if (t.t !== 'op') return null;
    if (t.v === '>') {
      const a = peek(1), b = peek(2);
      if (a.v === '>' && a.p === t.e) { if (b.v === '>' && b.p === a.e) return ['>>>', 3]; if (b.v === '>=' && b.p === a.e) return null; return ['>>', 2]; }
      if (a.v === '>=' && a.p === t.e) return null;
    }
    return [t.v, 1];
  }
  function binary(level) {
    if (level === LEVELS.length) return unary();
    let l = binary(level + 1);
    for (;;) {
      const o = binOp(); if (!o || !LEVELS[level].includes(o[0])) return l;
      const ln = T[p].ln; p += o[1];
      if (o[0] === 'instanceof') {
        modifiers(); const save = p; const t = type();
        if (is('(')) { p = save; l = { k: 'InstOf', e: l, pat: pattern() }; }
        else if (T[p].t === 'id' && !KEYWORDS.has(T[p].v)) l = { k: 'InstOf', e: l, pat: { k: 'TypePat', type: t, name: ident() } };
        else l = { k: 'InstOf', e: l, pat: { k: 'TypePat', type: t, name: null } };
        continue;
      }
      const r = binary(level + 1);
      l = { k: 'Bin', op: o[0], l, r, ln };
    }
  }
  function castAhead() {
    const save = p; p++;
    const t = T[p];
    if (t.t !== 'id') { p = save; return null; }
    const ty = tryType();
    if (!ty || !is(')')) { p = save; return null; }
    p++;
    if (PRIM.has(ty.n)) return ty;
    const n = T[p];
    if (n.t === 'str' || n.t === 'int' || n.t === 'char' || n.t === 'double' || n.t === 'long' || (n.t === 'id' && n.v !== 'instanceof') || n.v === '(' || n.v === '!' || n.v === '~') return ty;
    p = save; return null;
  }
  function unary() {
    const t = T[p];
    if (t.t === 'op') {
      if (t.v === '++' || t.v === '--') { p++; return { k: 'PreInc', op: t.v, e: unary() }; }
      if (t.v === '-' || t.v === '+' || t.v === '!' || t.v === '~') {
        p++;
        if (t.v === '-' && T[p].t === 'int' && T[p].v === 2147483648) { p++; return { k: 'Lit', v: -2147483648, lt: 'int' }; }
        return { k: 'Un', op: t.v, e: unary() };
      }
      if (t.v === '(' && !lambdaAhead()) { const ty = castAhead(); if (ty) return { k: 'Cast', type: ty, e: lambdaAhead() ? lambda() : unary() }; }
    }
    return postfix();
  }
  function primary() {
    const t = T[p]; const ln = t.ln;
    if (t.t === 'int') { p++; return { k: 'Lit', v: t.v | 0, lt: 'int' }; }
    if (t.t === 'long') { p++; return { k: 'Lit', v: t.v, lt: 'long' }; }
    if (t.t === 'double') { p++; return { k: 'Lit', v: t.v, lt: 'double' }; }
    if (t.t === 'str') { p++; return { k: 'Lit', v: t.v, lt: 'str' }; }
    if (t.t === 'char') { p++; return { k: 'Lit', v: t.v.charCodeAt(0), lt: 'char' }; }
    if (t.t === 'op') {
      if (t.v === '(') { p++; const e = expr(); need(')'); return e; }
      fail('неожиданный символ «' + t.v + '»');
    }
    if (t.t === 'eof') fail('код неожиданно закончился');
    switch (t.v) {
      case 'true': p++; return { k: 'Lit', v: true, lt: 'bool' };
      case 'false': p++; return { k: 'Lit', v: false, lt: 'bool' };
      case 'null': p++; return { k: 'Lit', v: null, lt: 'null' };
      case 'this': p++; if (is('(')) return { k: 'ThisCall', args: args(), ln }; return { k: 'This' };
      case 'super': p++; if (is('(')) return { k: 'SuperCall', args: args(), ln }; if (eat('::')) return { k: 'MRef', o: { k: 'This' }, n: ident(), sup: true }; need('.'); { const n = ident(); if (is('(')) return { k: 'Call', o: null, n, args: args(), sup: true, ln }; return { k: 'Field', o: { k: 'This' }, n, ln }; }
      case 'new': return creator();
      case 'switch': return switchExpr();
    }
    if (PRIM.has(t.v)) { const ty = type(); need('::'); need('new'); return { k: 'MRef', type: ty, n: 'new' }; }
    if (is('[', 1) && is(']', 2)) { const ty = type(); need('::'); need('new'); return { k: 'MRef', type: ty, n: 'new' }; }
    if (is('<', 1)) { const save = p; const ty = tryType(); if (ty && is('::')) { p++; const n = is('new') ? (p++, 'new') : ident(); return { k: 'MRef', o: { k: 'Name', n: ty.n }, n }; } p = save; }
    const name = ident();
    if (is('(')) return { k: 'Call', o: null, n: name, args: args(), ln };
    return { k: 'Name', n: name, ln };
  }
  function creator() {
    const ln = T[p].ln; p++;
    let name = T[p].v; if (T[p].t !== 'id') fail('после new нужен тип'); p++;
    while (eat('.')) name = ident();
    if (is('<')) skipTypeArgs();
    if (is('[')) {
      const sizes = []; let dims = 0;
      while (eat('[')) { dims++; if (!is(']')) sizes.push(expr()); need(']'); }
      if (is('{')) return arrayInit({ n: name, dims });
      if (!sizes.length) fail('укажите размер массива');
      return { k: 'NewArr', type: { n: name, dims }, sizes, ln };
    }
    const a = args();
    let body = null;
    if (is('{')) { body = { name: name + '$anon' + (++anon), kind: 'class', mods: new Set(), fields: [], methods: [], ctors: [], inits: [], inner: [], ifaces: [], sup: name, constants: [], anon: true }; classBody(body); }
    return { k: 'New', type: name, args: a, body, ln };
  }
  function postfix() {
    let e = primary();
    for (;;) {
      const t = T[p];
      if (t.v === '.' && t.t === 'op') {
        p++;
        if (is('<')) skipTypeArgs();
        if (is('new')) fail('создание внутренних объектов через obj.new не поддерживается');
        if (is('class')) { p++; e = { k: 'ClassLit', o: e }; continue; }
        const n = ident();
        if (is('(')) e = { k: 'Call', o: e, n, args: args(), ln: t.ln };
        else e = { k: 'Field', o: e, n, ln: t.ln };
      } else if (t.v === '[' && t.t === 'op') { p++; const i = expr(); need(']'); e = { k: 'Index', a: e, i, ln: t.ln }; }
      else if (t.v === '::') { p++; const n = is('new') ? (p++, 'new') : ident(); e = { k: 'MRef', o: e, n }; }
      else if (t.v === '++' || t.v === '--') { p++; e = { k: 'PostInc', op: t.v, e }; }
      else return e;
    }
  }

  /* верхний уровень: классы, а также методы и инструкции без класса */
  const unit = { classes: [], top: { name: 'Main$top', kind: 'class', mods: new Set(), fields: [], methods: [], ctors: [], inits: [], inner: [], ifaces: [], sup: null, constants: [] }, stmts: [] };
  while (T[p].t !== 'eof') {
    if (eat(';')) continue;
    if (is('import') || is('package')) { while (!eat(';') && T[p].t !== 'eof') p++; continue; }
    const save = p; const mods = modifiers();
    if (typeDeclAhead()) { unit.classes.push(classDecl(mods)); continue; }
    const s2 = p; if (is('<')) skipTypeArgs();
    const t = tryType();
    if (t && T[p].t === 'id' && is('(', 1)) { p = save; member(unit.top); unit.top.methods[unit.top.methods.length - 1].stat = true; continue; }
    p = s2; if (mods.has('static')) { p = save; member(unit.top); continue; }
    p = save; unit.stmts.push(statement());
  }
  return unit;
}

/* ---------- значения ---------- */
class D { constructor(v) { this.v = v; } }
class C { constructor(v) { this.v = v & 0xFFFF; } }
let nextId = 1;
class Arr { constructor(t, a) { this.t = t; this.a = a; this.id = nextId++; } }
class Obj { constructor(c) { this.c = c; this.f = new Map(); this.id = nextId++; } }
class Fn { constructor(call, iface) { this.call = call; this.iface = iface || null; this.id = nextId++; } }
class JList { constructor(kind, a) { this.kind = kind || 'array'; this.a = a || []; this.mod = 0; this.ro = false; this.id = nextId++; } }
class JMap { constructor(kind, cmp) { this.kind = kind || 'hash'; this.e = new Map(); this.cmp = cmp || null; this.max = 0; this.ro = false; this.mod = 0; this.id = nextId++; } }
class JSet { constructor(kind, cmp) { this.m = new JMap(kind, cmp); this.id = nextId++; } }
class PQ { constructor(cmp) { this.a = []; this.cmp = cmp || null; this.id = nextId++; } }
class SB { constructor(s) { this.s = s || ''; this.id = nextId++; } }
class Opt { constructor(has, v) { this.has = has; this.v = v; } }
class Strm { constructor(gen, kind) { this.gen = gen; this.kind = kind || 'obj'; } }
class Iter { constructor(list) { this.list = list; this.i = 0; this.last = -1; this.mod = list.mod; } }
class Entry { constructor(k, v, h) { this.k = k; this.v = v; this.h = h || 0; } }
class ClassRef { constructor(n) { this.n = n; } }

/* ---------- встроенные исключения ---------- */
const EXC = {
  Throwable: null, Exception: 'Throwable', Error: 'Throwable', RuntimeException: 'Exception', StackOverflowError: 'Error', OutOfMemoryError: 'Error', AssertionError: 'Error',
  IllegalArgumentException: 'RuntimeException', NumberFormatException: 'IllegalArgumentException', IllegalStateException: 'RuntimeException', ArithmeticException: 'RuntimeException',
  NullPointerException: 'RuntimeException', ClassCastException: 'RuntimeException', IndexOutOfBoundsException: 'RuntimeException', ArrayIndexOutOfBoundsException: 'IndexOutOfBoundsException',
  StringIndexOutOfBoundsException: 'IndexOutOfBoundsException', NegativeArraySizeException: 'RuntimeException', UnsupportedOperationException: 'RuntimeException', ConcurrentModificationException: 'RuntimeException',
  NoSuchElementException: 'RuntimeException', IOException: 'Exception', FileNotFoundException: 'IOException', InterruptedException: 'Exception', CloneNotSupportedException: 'Exception',
  ExecutionException: 'Exception', CompletionException: 'RuntimeException', IllegalMonitorStateException: 'RuntimeException', RejectedExecutionException: 'RuntimeException', IllegalThreadStateException: 'IllegalArgumentException'
};
const PKG = n => ['ExecutionException', 'CompletionException', 'RejectedExecutionException'].includes(n) ? 'java.util.concurrent.' : ['IOException', 'FileNotFoundException'].includes(n) ? 'java.io.' : ['ConcurrentModificationException', 'NoSuchElementException'].includes(n) ? 'java.util.' : 'java.lang.';

/* ---------- числа и строки ---------- */
const num = v => typeof v === 'number' ? v : typeof v === 'bigint' ? Number(v) : v instanceof D ? v.v : v instanceof C ? v.v : NaN;
const isNum = v => typeof v === 'number' || typeof v === 'bigint' || v instanceof D || v instanceof C;
const big = v => typeof v === 'bigint' ? v : BigInt(Math.trunc(num(v)));
const wrap64 = v => BigInt.asIntN(64, v);
function fmtDouble(x) {
  if (Number.isNaN(x)) return 'NaN';
  if (!Number.isFinite(x)) return x > 0 ? 'Infinity' : '-Infinity';
  if (x === 0) return Object.is(x, -0) ? '-0.0' : '0.0';
  const a = Math.abs(x);
  if (a >= 1e7 || a < 1e-3) { let [m, e] = x.toExponential().split('e'); if (!m.includes('.')) m += '.0'; return m + 'E' + (+e); }
  const s = String(x); return s.includes('.') ? s : s + '.0';
}
/* округление HALF_UP по десятичной записи, как в String.format */
function fixed(x, d) {
  if (!Number.isFinite(x)) return fmtDouble(x);
  const neg = x < 0 || Object.is(x, -0); let s = String(Math.abs(x));
  if (s.includes('e')) s = Math.abs(x).toFixed(20);
  let [i, f = ''] = s.split('.');
  let digits = i + f.slice(0, d).padEnd(d, '0');
  if ((f[d] || '0') >= '5') digits = (BigInt(digits) + 1n).toString().padStart(digits.length, '0');
  const il = digits.length - d;
  const r = digits.slice(0, il) + (d ? '.' + digits.slice(il) : '');
  return (neg ? '-' : '') + r;
}
function strHash(s) { let h = 0; for (let i = 0; i < s.length; i++) h = (Math.imul(h, 31) + s.charCodeAt(i)) | 0; return h; }
function strCmp(a, b) { const n = Math.min(a.length, b.length); for (let i = 0; i < n; i++) if (a[i] !== b[i]) return a.charCodeAt(i) - b.charCodeAt(i); return a.length - b.length; }

/* ---------- выполнение ---------- */
class Scope {
  constructor(p) { this.m = new Map(); this.p = p; }
  find(n) { for (let s = this; s; s = s.p) { const v = s.m.get(n); if (v !== undefined) return v; } return null; }
}
const UNSET = Symbol('unset');
const BUILTIN_STATIC = new Set(['Math', 'Integer', 'Long', 'Double', 'Float', 'Boolean', 'Character', 'String', 'Arrays', 'Collections', 'List', 'Set', 'Map', 'Objects', 'System', 'Stream', 'IntStream', 'LongStream', 'Collectors', 'Comparator', 'Optional', 'Thread', 'Function', 'Entry', 'Object', 'ArrayList', 'LinkedList', 'HashSet', 'LinkedHashSet', 'TreeSet', 'HashMap', 'LinkedHashMap', 'TreeMap', 'ArrayDeque', 'PriorityQueue', 'StringBuilder', 'Stack', 'ConcurrentHashMap', 'Executors', 'CompletableFuture', 'TimeUnit']);
const COMPATIBLE = { Collection: ['JList', 'JSet', 'PQ'], Iterable: ['JList', 'JSet', 'PQ'], List: ['JList'], ArrayList: ['JList'], LinkedList: ['JList'], Deque: ['JList'], Queue: ['JList', 'PQ'], Set: ['JSet'], HashSet: ['JSet'], Map: ['JMap'], HashMap: ['JMap'] };

class Machine {
  constructor(unit, opts) {
    this.out = ''; this.steps = 0; this.depth = 0;
    this.limit = (opts && opts.limit) || 4e6;
    this.classes = new Map();
    for (const n in EXC) this.classes.set(n, { name: n, kind: 'class', builtin: true, sup: EXC[n], ifaces: [], fields: [], methods: [], ctors: [], inits: [], statics: new Map(), mods: new Set() });
    this.unit = unit;
    this.topCls = this.declare(unit.top, null);
    for (const c of unit.classes) this.declare(c, this.topCls);
    this.top = new Scope(null);
  }
  declare(c, outer, env) {
    const info = Object.assign({}, c, { outer, statics: new Map(), ready: false, env: env || null });
    this.classes.set(c.name, info);
    for (const i of c.inner) this.declare(i, info, env);
    return info;
  }
  cls(n) { return this.classes.get(n) || null; }
  supOf(c) { return c.sup ? this.cls(c.sup) : null; }
  isSub(c, name) {
    if (!c) return false;
    if (c.name === name) return true;
    if (c.ifaces.some(i => i === name || this.isSub(this.cls(i), name))) return true;
    if (c.anon && c.sup === name) return true;
    return this.isSub(this.supOf(c), name);
  }
  tick() { if (++this.steps > this.limit) throw new LimitError('Превышен лимит операций. Похоже на бесконечный цикл или слишком медленный алгоритм.'); }
  print(s) { this.out += s; if (this.out.length > 30000) throw new LimitError('Слишком много вывода (возможно, бесконечный цикл).'); }

  /* исключения */
  exc(name, msg, cause) { const o = new Obj(this.cls(name)); o.f.set('message', msg === undefined ? null : msg); o.f.set('cause', cause || null); return o; }
  throwJ(name, msg) { throw new JThrow(this.exc(name, msg)); }
  compileErr(msg) { const e = new JavaSyntax(msg, this.line); e.runtime = true; throw e; }
  npe(v, what) { if (v === null || v === undefined) this.throwJ('NullPointerException', what ? 'Cannot ' + what + ' because value is null' : null); return v; }

  /* инициализация статических полей */
  init(c) {
    if (c.ready || c.builtin) return;
    c.ready = true;
    const sup = this.supOf(c); if (sup) this.init(sup);
    for (const f of c.fields) if (f.stat) c.statics.set(f.name, { v: this.defaultOf(f.t), t: f.t });
    const ctx = { cls: c, self: null };
    if (c.kind === 'enum') {
      c.values = [];
      c.constants.forEach((k, i) => {
        const o = this.instantiate(k.body ? this.cls(c.name + '$' + k.n) : c, k.args.map(a => this.ev(a, new Scope(c.env), ctx)), k.body ? c : null, k.n, i);
        c.statics.set(k.n, { v: o, t: { n: c.name, dims: 0 }, fin: true }); c.values.push(o);
      });
    }
    for (const f of c.fields) if (f.stat && f.init) { const s = c.statics.get(f.name); s.v = this.coerce(this.ev(f.init, new Scope(c.env), ctx), f.t); s.fin = f.fin; }
    for (const b of c.inits) if (b.stat) this.exec(b.body, new Scope(c.env), ctx);
  }
  defaultOf(t) {
    if (t.dims) return null;
    switch (t.n) { case 'int': case 'short': case 'byte': return 0; case 'long': return 0n; case 'double': case 'float': return new D(0); case 'boolean': return false; case 'char': return new C(0); default: return null; }
  }
  /* приведение при присваивании: расширение чисел и простые проверки типов */
  coerce(v, t) {
    if (!t || v === undefined) return v;
    const n = t.n;
    if (t.dims) { if (v !== null && !(v instanceof Arr)) this.compileErr('несовместимые типы: ожидался массив ' + n + '[]'); return v; }
    const bad = () => this.compileErr('несовместимые типы: нельзя присвоить ' + this.typeName(v) + ' переменной типа ' + n);
    switch (n) {
      case 'int': case 'short': case 'byte': if (typeof v === 'number') return v; if (v instanceof C) return v.v; return bad();
      case 'long': if (typeof v === 'bigint') return v; if (typeof v === 'number' || v instanceof C) return big(v); return bad();
      case 'double': case 'float': if (v instanceof D) return v; if (isNum(v)) return new D(num(v)); return bad();
      case 'char': if (v instanceof C) return v; if (typeof v === 'number' && v >= 0 && v <= 65535) return new C(v); return bad();
      case 'boolean': if (typeof v === 'boolean') return v; return bad();
      case 'Boolean': if (v === null || typeof v === 'boolean') return v; return bad();
      case 'Integer': if (v === null || typeof v === 'number') return v; if (v instanceof C) return bad(); return bad();
      case 'String': if (v === null || typeof v === 'string') return v; return bad();
      case 'Long': if (v === null || typeof v === 'bigint') return v; return bad();
      case 'Double': if (v === null || v instanceof D) return v; return bad();
    }
    if (v instanceof Fn && !v.iface && this.cls(n)) v.iface = n;
    return v;
  }
  typeName(v) {
    if (v === null) return 'null';
    if (typeof v === 'number') return 'int'; if (typeof v === 'bigint') return 'long'; if (v instanceof D) return 'double'; if (v instanceof C) return 'char';
    if (typeof v === 'boolean') return 'boolean'; if (typeof v === 'string') return 'String';
    if (v instanceof Obj) return v.c.name; if (v instanceof Arr) return v.t.n + '[]'.repeat(v.t.dims + 1);
    if (v instanceof JList) return v.kind === 'array' ? 'ArrayList' : v.kind === 'linked' ? 'LinkedList' : 'ArrayDeque';
    if (v instanceof JMap) return 'HashMap'; if (v instanceof JSet) return 'HashSet'; if (v instanceof SB) return 'StringBuilder';
    return 'Object';
  }
  castTo(v, t) {
    if (t.dims) return v;
    switch (t.n) {
      case 'int': case 'short': case 'byte': {
        let r;
        if (typeof v === 'bigint') r = Number(BigInt.asIntN(32, v));
        else if (v instanceof D) r = Number.isNaN(v.v) ? 0 : Math.max(-2147483648, Math.min(2147483647, Math.trunc(v.v)));
        else r = num(v);
        return t.n === 'byte' ? (r << 24) >> 24 : t.n === 'short' ? (r << 16) >> 16 : r | 0;
      }
      case 'long': if (typeof v === 'bigint') return v; if (v instanceof D) return Number.isNaN(v.v) ? 0n : v.v >= 9.223372036854775807e18 ? 9223372036854775807n : v.v <= -9.223372036854775807e18 ? -9223372036854775808n : BigInt(Math.trunc(v.v)); return big(v);
      case 'double': case 'float': return new D(num(v));
      case 'char': return new C(typeof v === 'bigint' ? Number(BigInt.asIntN(16, v)) : Math.trunc(num(v)));
      case 'boolean': return v;
    }
    if (v !== null && !this.isInstance(v, t.n)) this.throwJ('ClassCastException', 'class ' + this.typeName(v) + ' cannot be cast to class ' + t.n);
    return v;
  }
  isInstance(v, n) {
    if (v === null) return false;
    switch (n) {
      case 'Object': return true;
      case 'String': return typeof v === 'string';
      case 'CharSequence': return typeof v === 'string' || v instanceof SB;
      case 'Integer': return typeof v === 'number';
      case 'Long': return typeof v === 'bigint';
      case 'Double': return v instanceof D;
      case 'Character': return v instanceof C;
      case 'Boolean': return typeof v === 'boolean';
      case 'Number': return isNum(v) && !(v instanceof C);
      case 'Comparable': return typeof v === 'string' || isNum(v) || (v instanceof Obj && (this.isSub(v.c, 'Comparable') || v.c.kind === 'enum'));
    }
    if (v instanceof Obj) return this.isSub(v.c, n);
    if (COMPATIBLE[n]) return COMPATIBLE[n].includes(v.constructor.name);
    if (v instanceof Fn) return true;
    if (!this.cls(n) && n.length <= 2) return true; /* параметр типа T */
    return false;
  }

  /* строковое представление */
  str(v, seen) {
    if (v === null || v === undefined) return 'null';
    switch (typeof v) { case 'string': return v; case 'number': return String(v); case 'bigint': return v.toString(); case 'boolean': return v ? 'true' : 'false'; }
    if (v instanceof D) return fmtDouble(v.v);
    if (v instanceof C) return String.fromCharCode(v.v);
    if (v instanceof SB) return v.s;
    if (v instanceof Arr) { const code = { int: 'I', long: 'J', double: 'D', char: 'C', boolean: 'Z' }[v.t.n]; return '['.repeat(v.t.dims + 1) + (code || 'L' + (v.t.n === 'String' ? 'java.lang.String' : v.t.n) + ';') + '@' + this.fakeHash(v.id); }
    if (v instanceof JList || v instanceof PQ) return '[' + v.a.map(x => x === v ? '(this Collection)' : this.str(x)).join(', ') + ']';
    if (v instanceof JSet) return '[' + this.entries(v.m).map(e => this.str(e.k)).join(', ') + ']';
    if (v instanceof JMap) return '{' + this.entries(v).map(e => this.str(e.k) + '=' + this.str(e.v)).join(', ') + '}';
    if (v instanceof Entry) return this.str(v.k) + '=' + this.str(v.v);
    if (typeof Conc !== 'undefined' && v instanceof Conc && /^(Atomic|LongAdder)/.test(v.type)) return this.str(v.v);
    if (v instanceof Opt) return v.has ? 'Optional[' + this.str(v.v) + ']' : 'Optional.empty';
    if (v instanceof Fn) return 'Main$$Lambda@' + this.fakeHash(v.id);
    if (v instanceof Obj) {
      const m = this.findMethod(v.c, 'toString', []);
      if (m) return this.invoke(m.m, v, [], m.c);
      if (v.c.kind === 'enum' || v.enumName) return v.enumName;
      if (v.c.kind === 'record') return v.c.name + '[' + v.c.comps.map(p => p.n + '=' + this.str(v.f.get(p.n))).join(', ') + ']';
      if (this.isSub(v.c, 'Throwable')) { const msg = v.f.get('message'); const nm = v.c.builtin ? PKG(v.c.name) + v.c.name : v.c.name; return msg === null || msg === undefined ? nm : nm + ': ' + msg; }
      return v.c.name.replace(/\$anon/, '$') + '@' + this.fakeHash(v.id);
    }
    if (v instanceof ClassRef) return 'class ' + v.n;
    return String(v);
  }
  fakeHash(id) { return (Math.imul(id, 0x5bd1e995) >>> 4).toString(16); }
  hash(v) {
    if (v === null) return 0;
    switch (typeof v) { case 'string': return strHash(v); case 'number': return v; case 'bigint': return Number(BigInt.asIntN(32, v ^ (v >> 32n))); case 'boolean': return v ? 1231 : 1237; }
    if (v instanceof D) { const b = new DataView(new ArrayBuffer(8)); b.setFloat64(0, v.v); return b.getInt32(0) ^ b.getInt32(4); }
    if (v instanceof C) return v.v;
    if (v instanceof JList) return v.a.reduce((h, x) => (Math.imul(h, 31) + this.hash(x)) | 0, 1);
    if (v instanceof JSet) return this.entries(v.m).reduce((h, e) => (h + this.hash(e.k)) | 0, 0);
    if (v instanceof Obj) {
      const m = this.findMethod(v.c, 'hashCode', []); if (m) return this.invoke(m.m, v, [], m.c) | 0;
      if (v.c.kind === 'record') return v.c.comps.reduce((h, p) => (Math.imul(h, 31) + this.hash(v.f.get(p.n))) | 0, 0);
    }
    return Math.imul(v.id || 1, 0x5bd1e995) >>> 1;
  }
  equals(a, b) {
    if (a === null) return b === null;
    if (a === b) return true;
    if (b === null) return false;
    if (a instanceof D) return b instanceof D && Object.is(a.v, b.v);
    if (a instanceof C) return b instanceof C && a.v === b.v;
    if (a instanceof JList) return b instanceof JList && a.a.length === b.a.length && a.a.every((x, i) => this.equals(x, b.a[i]));
    if (a instanceof JSet) return b instanceof JSet && a.m.e.size === b.m.e.size && this.entries(a.m).every(e => this.find(b.m, e.k));
    if (a instanceof JMap) return b instanceof JMap && a.e.size === b.e.size && this.entries(a).every(e => { const o = this.find(b, e.k); return o && this.equals(e.v, o.v); });
    if (a instanceof Entry) return b instanceof Entry && this.equals(a.k, b.k) && this.equals(a.v, b.v);
    if (a instanceof Opt) return b instanceof Opt && a.has === b.has && (!a.has || this.equals(a.v, b.v));
    if (a instanceof Obj) {
      const m = this.findMethod(a.c, 'equals', [b]); if (m) return this.invoke(m.m, a, [b], m.c);
      if (a.c.kind === 'record') return b instanceof Obj && b.c === a.c && a.c.comps.every(p => this.equals(a.f.get(p.n), b.f.get(p.n)));
    }
    return false;
  }
  compare(a, b, cmp) {
    if (cmp) return num(this.callFn(cmp, [a, b]));
    if (a === null || b === null) this.throwJ('NullPointerException', null);
    if (typeof a === 'string' && typeof b === 'string') return strCmp(a, b);
    if (isNum(a) && isNum(b)) { const x = num(a), y = num(b); return x < y ? -1 : x > y ? 1 : 0; }
    if (typeof a === 'boolean') return (a ? 1 : 0) - (b ? 1 : 0);
    if (a instanceof Obj) {
      const m = this.findMethod(a.c, 'compareTo', [b]); if (m) return this.invoke(m.m, a, [b], m.c);
      if (a.ordinal !== undefined) return a.ordinal - b.ordinal;
    }
    this.throwJ('ClassCastException', this.typeName(a) + ' cannot be cast to class java.lang.Comparable');
  }

  /* Map */
  token(k) {
    if (k === null) return 'n';
    switch (typeof k) { case 'string': return 's' + k; case 'number': return 'i' + k; case 'bigint': return 'l' + k; case 'boolean': return 'b' + k; }
    if (k instanceof D) return 'd' + k.v; if (k instanceof C) return 'c' + k.v;
    if (k instanceof Obj && !this.findMethod(k.c, 'equals', [k]) && k.c.kind !== 'record') return k;
    return null;
  }
  find(m, k) {
    const t = this.token(k);
    if (t !== null) return m.e.get(t) || null;
    const h = this.hash(k);
    for (const e of m.e.values()) if (e.h === h && this.equals(k, e.k)) return e;
    return null;
  }
  /* head: merge и compute* в Java кладут новый узел в начало корзины, put в конец */
  put(m, k, v, head) {
    if (m.ro) this.throwJ('UnsupportedOperationException', null);
    if (m.kind === 'tree' && k === null) this.throwJ('NullPointerException', null);
    const e = this.find(m, k);
    if (e) { const old = e.v; e.v = v; return old; }
    const t = this.token(k); m.e.set(t === null ? k : t, new Entry(k, v, this.hash(k))); m.mod++;
    const added = m.e.get(t === null ? k : t); m.seq = (m.seq || 0) + 1; added.seq = head ? -m.seq : m.seq;
    if (m.e.size > m.max) m.max = m.e.size;
    return null;
  }
  del(m, k) {
    if (m.ro) this.throwJ('UnsupportedOperationException', null);
    const e = this.find(m, k); if (!e) return null;
    for (const [key, val] of m.e) if (val === e) { m.e.delete(key); break; }
    m.mod++; return e;
  }
  entries(m) {
    const list = [...m.e.values()];
    if (m.kind === 'tree') list.sort((a, b) => this.compare(a.k, b.k, m.cmp));
    else if (m.kind === 'hash') { let cap = 16; while (m.max > cap * 0.75) cap *= 2; const b = e => (e.h ^ (e.h >>> 16)) & (cap - 1); list.sort((x, y) => b(x) - b(y) || x.seq - y.seq); }
    return list;
  }

  /* методы пользовательских классов */
  score(t, v) {
    if (t.dims) return v === null ? 1 : v instanceof Arr && v.t.n === t.n && v.t.dims === t.dims - 1 ? 3 : -100;
    switch (t.n) {
      case 'int': return typeof v === 'number' ? 3 : v instanceof C ? 2 : -100;
      case 'long': return typeof v === 'bigint' ? 3 : typeof v === 'number' || v instanceof C ? 1 : -100;
      case 'double': case 'float': return v instanceof D ? 3 : isNum(v) ? 1 : -100;
      case 'char': return v instanceof C ? 3 : -100;
      case 'boolean': return typeof v === 'boolean' ? 3 : -100;
      case 'Object': return 0;
      case 'String': return typeof v === 'string' ? 3 : v === null ? 1 : -100;
    }
    if (v === null) return 1;
    if (v instanceof Obj) return v.c.name === t.n ? 3 : this.isSub(v.c, t.n) ? 2 : -100;
    return 1;
  }
  findMethod(cls, name, args) {
    let best = null, bs = -1; const seen = new Set();
    const consider = c => {
      for (const m of c.methods) {
        if (m.name !== name) continue;
        const va = m.params.length && m.params[m.params.length - 1].va;
        if (va ? args.length < m.params.length - 1 : m.params.length !== args.length) continue;
        const sig = m.params.map(p => p.t.n + p.t.dims).join();
        if (seen.has(sig)) continue;
        let s = 0; for (let i = 0; i < args.length && !(va && i >= m.params.length - 1); i++) s += this.score(m.params[i].t, args[i]);
        if (s < 0) continue;
        if (va) s -= 0.5;
        if (!m.body) continue;
        seen.add(sig);
        if (s > bs) { bs = s; best = { m, c }; }
      }
    };
    for (let c = cls; c; c = this.supOf(c)) consider(c);
    const ifs = c => { if (!c) return; for (const i of c.ifaces) { const ic = this.cls(i); if (ic) { consider(ic); ifs(ic); } } if (c.anon && c.sup) { const s = this.cls(c.sup); if (s && s.kind === 'interface') { consider(s); ifs(s); } } ifs(this.supOf(c)); };
    if (!best) ifs(cls);
    return best;
  }
  invoke(m, self, args, cls) {
    if (++this.depth > 900) { this.depth = 0; this.throwJ('StackOverflowError', null); }
    const sc = new Scope(cls.env);
    const np = m.params.length;
    for (let i = 0; i < np; i++) {
      const p = m.params[i];
      let v = args[i];
      if (p.va) v = args.length === np && (args[i] instanceof Arr || args[i] === null) ? args[i] : new Arr({ n: p.t.n, dims: p.t.dims - 1 }, args.slice(i).map(x => this.coerce(x, { n: p.t.n, dims: p.t.dims - 1 })));
      sc.m.set(p.n, { v: this.coerce(v, p.t), t: p.t });
    }
    const line = this.line;
    const r = this.exec(m.body, sc, { cls, self });
    this.depth--; this.line = line;
    if (r && r.r !== undefined) { if (m.ret.n === 'void' && !m.ret.dims) this.compileErr('метод void не может возвращать значение'); return this.coerce(r.r, m.ret); }
    if (r && r.ret) return undefined;
    if (m.ret.n !== 'void' || m.ret.dims) this.compileErr('в методе ' + m.name + ' не хватает return');
    return undefined;
  }
  instantiate(c, args, enumBase, enumName, ordinal) {
    this.init(c);
    if (c.kind === 'interface' || (c.mods && c.mods.has('abstract'))) this.compileErr(c.name + ' абстрактный, его объект создать нельзя');
    const o = new Obj(c);
    if (enumName !== undefined) { o.enumName = enumName; o.ordinal = ordinal; }
    for (let k = c; k && !k.builtin; k = this.supOf(k)) {
      for (const f of k.fields) if (!f.stat && !o.f.has(f.name)) o.f.set(f.name, this.defaultOf(f.t));
      if (k.kind === 'record') for (const p of k.comps) o.f.set(p.n, this.defaultOf(p.t));
    }
    if (this.isSub(c, 'Throwable')) { o.f.set('message', o.f.has('message') ? o.f.get('message') : null); o.f.set('cause', null); }
    this.construct(c, o, args, 0);
    return o;
  }
  construct(c, o, args, lvl) {
    if (lvl > 20) this.throwJ('StackOverflowError', null);
    if (c.builtin) {
      let msg = null, cause = null;
      if (args.length === 2) { msg = args[0]; cause = args[1]; }
      else if (args.length === 1) { if (args[0] instanceof Obj && this.isSub(args[0].c, 'Throwable')) { cause = args[0]; msg = this.str(cause); } else msg = args[0] === null ? null : this.str(args[0]); }
      o.f.set('message', msg); o.f.set('cause', cause); return;
    }
    const ctx = { cls: c, self: o };
    let ctor = null, best = -1;
    for (const k of c.ctors) { if (k.params.length !== args.length) continue; let s = 0; k.params.forEach((p, i) => s += this.score(p.t, args[i])); if (s > best) { best = s; ctor = k; } }
    const sc = new Scope(c.env);
    let body = [];
    if (ctor) { ctor.params.forEach((p, i) => sc.m.set(p.n, { v: this.coerce(args[i], p.t), t: p.t })); body = ctor.body.body; }
    else if (c.kind === 'record') {
      if (args.length !== c.comps.length) this.compileErr('у record ' + c.name + ' ' + c.comps.length + ' компонентов, а передано ' + args.length);
      c.comps.forEach((p, i) => sc.m.set(p.n, { v: this.coerce(args[i], p.t), t: p.t }));
      if (c.compact) this.exec(c.compact, sc, ctx);
      c.comps.forEach(p => o.f.set(p.n, sc.m.get(p.n).v));
    } else if (args.length && !c.anon && (c.ctors.length || !c.sup)) this.compileErr('нет конструктора ' + c.name + ' с таким набором аргументов');
    else if (!ctor && c.ctors.length) this.compileErr('нет конструктора ' + c.name + ' без аргументов');
    const first = body[0] && body[0].k === 'Expr' ? body[0].e : null;
    if (first && first.k === 'ThisCall') { this.construct(c, o, first.args.map(a => this.ev(a, sc, ctx)), lvl + 1); body = body.slice(1); }
    else {
      const sup = this.supOf(c);
      if (first && first.k === 'SuperCall') { const a = first.args.map(x => this.ev(x, sc, ctx)); if (sup) this.construct(sup, o, a, lvl + 1); body = body.slice(1); }
      else if (sup && sup.kind !== 'interface') this.construct(sup, o, c.anon ? args : [], lvl + 1);
      for (const f of c.fields) if (!f.stat && f.init) o.f.set(f.name, this.coerce(this.ev(f.init, new Scope(c.env), ctx), f.t));
      for (const b of c.inits) if (!b.stat) this.exec(b.body, new Scope(c.env), ctx);
    }
    const scb = new Scope(sc);
    for (const s of body) { const r = this.exec(s, scb, ctx); if (r) break; }
  }

  callFn(f, args) {
    if (f instanceof Fn) return f.call(args);
    if (f instanceof Obj) {
      for (let c = f.c; c; c = this.supOf(c)) { const m = c.methods.find(m => m.body && !m.stat && m.params.length === args.length && m.name !== 'toString' && m.name !== 'equals' && m.name !== 'hashCode'); if (m) return this.invoke(m, f, args, c); }
    }
    if (f === null) this.throwJ('NullPointerException', null);
    this.compileErr('ожидалась лямбда или функциональный объект');
  }

  /* ---------- инструкции ---------- */
  exec(s, sc, ctx) {
    this.tick();
    if (s.ln) this.line = s.ln;
    switch (s.k) {
      case 'Expr': this.ev(s.e, sc, ctx); return null;
      case 'Var':
        for (const d of s.decls) {
          if (sc.find(d.n) && sc.m.has(d.n)) this.compileErr('переменная ' + d.n + ' уже объявлена');
          let v = UNSET, t = d.t;
          if (d.init) { v = this.ev(d.init.k === 'ArrInit' && !d.init.type ? Object.assign({}, d.init, { type: d.t }) : d.init, sc, ctx); if (t.n === 'var') t = null; else v = this.coerce(v, t); }
          sc.m.set(d.n, { v, t, fin: s.fin });
        }
        return null;
      case 'Block': {
        const inner = new Scope(sc);
        for (const x of s.body) { const r = this.exec(x, inner, ctx); if (r) return r; }
        return null;
      }
      case 'If': {
        const scope = sc;
        if (this.bool(this.ev(s.c, scope, ctx))) return this.exec(s.a, new Scope(scope), ctx);
        return s.b ? this.exec(s.b, new Scope(scope), ctx) : null;
      }
      case 'While': case 'Do': {
        let first = s.k === 'Do';
        for (;;) {
          this.tick();
          if (!first && !this.bool(this.ev(s.c, sc, ctx))) return null;
          first = false;
          const r = this.exec(s.body, new Scope(sc), ctx);
          if (r) { const a = this.loopSignal(r, s); if (a === 'break') return null; if (a !== 'continue') return r; }
        }
      }
      case 'For': {
        const outer = new Scope(sc);
        for (const x of s.init) this.exec(x, outer, ctx);
        for (;;) {
          this.tick();
          if (s.cond && !this.bool(this.ev(s.cond, outer, ctx))) return null;
          const r = this.exec(s.body, new Scope(outer), ctx);
          if (r) { const a = this.loopSignal(r, s); if (a === 'break') return null; if (a !== 'continue') return r; }
          for (const u of s.upd) this.ev(u, outer, ctx);
        }
      }
      case 'ForEach': {
        const src = this.npe(this.ev(s.iter, sc, ctx), 'iterate');
        let step;
        if (src instanceof Arr) { let i = 0; step = () => i < src.a.length ? { v: src.a[i++] } : null; }
        else if (src instanceof JList) { let i = 0; const own = src.src || src, m = own.mod; step = () => { if (i === src.a.length) return null; if (own.mod !== m) this.throwJ('ConcurrentModificationException', null); return { v: src.a[i++] }; }; }
        else if (src instanceof JSet) { const list = this.entries(src.m); let i = 0; const own = src.src || src.m, m = own.mod; step = () => { if (i === list.length) return null; if (own.mod !== m) this.throwJ('ConcurrentModificationException', null); return { v: list[i++].k }; }; }
        else if (src instanceof PQ) { let i = 0; step = () => i < src.a.length ? { v: src.a[i++] } : null; }
        else this.compileErr('for-each работает только с массивами и коллекциями (для Map используйте keySet() или entrySet())');
        for (let x; (x = step());) {
          this.tick();
          const inner = new Scope(sc); const t = s.t.n === 'var' ? null : s.t;
          inner.m.set(s.n, { v: this.coerce(x.v, t), t });
          const r = this.exec(s.body, inner, ctx);
          if (r) { const a = this.loopSignal(r, s); if (a === 'break') return null; if (a !== 'continue') return r; }
        }
        return null;
      }
      case 'Return': if (!s.e) return { ret: true }; { const v = this.ev(s.e, sc, ctx); return v === undefined ? (this.compileErr('нельзя вернуть результат void-метода'), null) : { r: v }; }
      case 'Break': return { brk: true, label: s.label };
      case 'Continue': return { cont: true, label: s.label };
      case 'Yield': return { y: this.ev(s.e, sc, ctx) };
      case 'ArrowValue': { const v = this.ev(s.e, sc, ctx); return { y: v }; }
      case 'Throw': { const o = this.npe(this.ev(s.e, sc, ctx), 'throw'); throw new JThrow(o); }
      case 'Try': return this.execTry(s, sc, ctx);
      case 'Switch': { const r = this.runSwitch(s, sc, ctx); if (r && r.y !== undefined && s.arrow) return null; if (r && r.brk && !r.label) return null; return r && (r.r !== undefined || r.ret || r.cont || r.brk || r.y !== undefined) ? r : null; }
      case 'Label': { s.s.label = s.label; const r = this.exec(s.s, sc, ctx); if (r && r.brk && r.label === s.label) return null; return r; }
      case 'LocalClass': this.declare(s.decl, ctx.cls, sc); return null;
      case 'Empty': return null;
      default: throw new Unsupported('инструкция ' + s.k);
    }
  }
  loopSignal(r, s) {
    if (r.brk && (!r.label || r.label === s.label)) return 'break';
    if (r.cont && (!r.label || r.label === s.label)) return 'continue';
    return null;
  }
  bool(v) { if (typeof v !== 'boolean') this.compileErr('в условии нужен boolean, а получен ' + this.typeName(v)); return v; }
  execTry(s, sc, ctx) {
    const scope = new Scope(sc); const opened = [];
    let result = null;
    try {
      try {
        for (const r of s.res) { const v = this.ev(r.init, scope, ctx); scope.m.set(r.n, { v, t: null }); opened.push(v); }
        result = this.exec(s.body, scope, ctx);
      } finally {
        for (let i = opened.length - 1; i >= 0; i--) if (opened[i] instanceof Obj) this.callMethod(opened[i], 'close', [], ctx);
      }
    } catch (e) {
      let ex = e;
      if (ex instanceof RangeError) { this.depth = 0; ex = new JThrow(this.exc('StackOverflowError', null)); }
      if (!(ex instanceof JThrow)) throw ex;
      const c = s.catches.find(c => c.types.some(t => this.isSub(ex.obj.c, t)));
      if (!c) throw ex;
      const inner = new Scope(sc); inner.m.set(c.n, { v: ex.obj, t: null });
      result = this.exec(c.body, inner, ctx);
    } finally {
      if (s.fin) { const f = this.exec(s.fin, new Scope(sc), ctx); if (f) return f; }
    }
    return result;
  }
  matchPattern(p, v, sc) {
    if (p.k === 'TypePat') {
      const n = p.type.n;
      if (PRIM.has(n) || n === 'var') { if (p.name) sc.m.set(p.name, { v, t: null }); return true; }
      if (!this.isInstance(v, n)) return false;
      if (p.name) sc.m.set(p.name, { v, t: null });
      return true;
    }
    if (!(v instanceof Obj) || !this.isSub(v.c, p.type.n) || !v.c.comps) return false;
    return p.subs.every((s, i) => this.matchPattern(s, v.f.get(v.c.comps[i].n), sc));
  }
  runSwitch(s, sc, ctx) {
    const v = this.ev(s.sel, sc, ctx);
    const scope = new Scope(sc);
    const patterns = s.cases.some(c => c.labels.some(l => l.k === 'TypePat' || l.k === 'RecPat' || (l.k === 'Lit' && l.lt === 'null')));
    if (v === null && !patterns) this.throwJ('NullPointerException', null);
    let idx = -1, def = -1;
    for (let i = 0; i < s.cases.length && idx < 0; i++) {
      for (const l of s.cases[i].labels) {
        if (l.k === 'Default') { def = i; continue; }
        let hit = false;
        if (l.k === 'TypePat' || l.k === 'RecPat') hit = this.matchPattern(l, v, scope);
        else if (l.k === 'Name' && v instanceof Obj && v.enumName !== undefined) hit = v.enumName === l.n;
        else if (l.k === 'Field' && v instanceof Obj && v.enumName !== undefined) hit = v.enumName === l.n;
        else { const x = this.ev(l, scope, ctx); hit = x === null ? v === null : isNum(x) ? isNum(v) && num(x) === num(v) : x === v; }
        if (hit && s.cases[i].guard && !this.bool(this.ev(s.cases[i].guard, scope, ctx))) hit = false;
        if (hit) { idx = i; break; }
      }
    }
    if (idx < 0) idx = def;
    if (idx < 0) { if (!s.stmt || patterns) this.throwJ('IllegalStateException', 'switch: ни одна ветка не подошла'); return null; }
    for (let i = idx; i < s.cases.length; i++) {
      for (const st of s.cases[i].body) { const r = this.exec(st, scope, ctx); if (r) return r; }
      if (s.arrow) break;
    }
    return null;
  }

  /* ---------- выражения ---------- */
  lookupField(cls, name) {
    for (let c = cls; c; c = c.outer) {
      for (let k = c; k; k = this.supOf(k)) {
        this.init(k); const f = k.statics && k.statics.get(name); if (f) return f;
        for (const i of k.ifaces) { const ic = this.cls(i); if (ic) { this.init(ic); const g = ic.statics.get(name); if (g) return g; } }
      }
    }
    return null;
  }
  ref(e, sc, ctx) {
    if (e.k === 'Name') {
      const v = sc.find(e.n); if (v) return { t: v.t, get: () => { if (v.v === UNSET) this.compileErr('переменной ' + e.n + ' не присвоено значение'); return v.v; }, set: x => { if (v.fin && v.v !== UNSET) this.compileErr('нельзя изменить final переменную ' + e.n); v.v = x; } };
      if (ctx.self && ctx.self.f.has(e.n)) return this.fieldRef(ctx.self, e.n, ctx);
      const s = this.lookupField(ctx.cls, e.n); if (s) return { t: s.t, get: () => s.v, set: x => { if (s.fin) this.compileErr('нельзя изменить final поле ' + e.n); s.v = x; } };
      this.compileErr('не найдена переменная «' + e.n + '»');
    }
    if (e.k === 'Field') {
      const o = this.target(e.o, sc, ctx);
      if (o instanceof ClassRef) {
        const c = this.cls(o.n); if (c) { const s = this.lookupField(c, e.n); if (s) return { t: s.t, get: () => s.v, set: x => { if (s.fin) this.compileErr('нельзя изменить final поле ' + e.n); s.v = x; } }; }
        this.compileErr('не найдено поле ' + o.n + '.' + e.n);
      }
      this.npe(o, 'read field "' + e.n + '"');
      return this.fieldRef(o, e.n, ctx);
    }
    if (e.k === 'Index') {
      const a = this.npe(this.ev(e.a, sc, ctx), 'load from array'); const i = num(this.ev(e.i, sc, ctx));
      if (!(a instanceof Arr)) this.compileErr('квадратные скобки работают только с массивами (у списка есть get)');
      if (i < 0 || i >= a.a.length) { this.line = e.ln; this.throwJ('ArrayIndexOutOfBoundsException', 'Index ' + i + ' out of bounds for length ' + a.a.length); }
      return { t: a.t, get: () => a.a[i], set: x => { a.a[i] = x; } };
    }
    this.compileErr('этому выражению нельзя присвоить значение');
  }
  fieldRef(o, n, ctx) {
    if (o instanceof Obj && o.f.has(n)) {
      let f = null; for (let c = o.c; c && !f; c = this.supOf(c)) f = c.fields.find(x => x.name === n);
      return { t: f ? f.t : null, get: () => o.f.get(n), set: x => { if (f && f.fin && !(ctx.self === o)) this.compileErr('нельзя изменить final поле ' + n); if (o.c.kind === 'record' && !(ctx.self === o)) this.compileErr('поля record неизменяемы'); o.f.set(n, x); } };
    }
    if (o instanceof Obj) { const s = this.lookupField(o.c, n); if (s) return { t: s.t, get: () => s.v, set: x => { s.v = x; } }; }
    this.compileErr('нет поля «' + n + '»');
  }
  /* левая часть точки: переменная, поле или имя класса */
  target(e, sc, ctx) {
    if (e.k === 'Name') {
      if (sc.find(e.n) || (ctx.self && ctx.self.f.has(e.n))) return this.ev(e, sc, ctx);
      if (this.lookupField(ctx.cls, e.n)) return this.ev(e, sc, ctx);
      if (this.cls(e.n) || BUILTIN_STATIC.has(e.n)) return new ClassRef(e.n);
      if (e.n === 'Files' || e.n === 'Path' || e.n === 'Scanner') throw new Unsupported('работа с файлами и вводом');
      this.compileErr('не найдено имя «' + e.n + '»');
    }
    if (e.k === 'Field' && e.o.k === 'Name' && e.o.n === 'System' && e.n === 'out') return new ClassRef('System.out');
    if (e.k === 'Field' && e.o.k === 'Name' && e.o.n === 'Map' && e.n === 'Entry') return new ClassRef('Entry');
    return this.ev(e, sc, ctx);
  }

  ev(e, sc, ctx) {
    switch (e.k) {
      case 'Lit': return e.lt === 'double' ? new D(e.v) : e.lt === 'char' ? new C(e.v) : e.v;
      case 'Name': {
        const v = sc.find(e.n);
        if (v) { if (v.v === UNSET) this.compileErr('переменной ' + e.n + ' не присвоено значение'); return v.v; }
        if (ctx.self) { const f = ctx.self.f.get(e.n); if (f !== undefined) return f; }
        const s = this.lookupField(ctx.cls, e.n); if (s) return s.v;
        this.compileErr('не найдена переменная «' + e.n + '»');
      }
      case 'This': if (!ctx.self) this.compileErr('this нельзя использовать в static-контексте'); return ctx.self;
      case 'Bin': return this.binary(e, sc, ctx);
      case 'Assign': {
        const r = this.ref(e.l, sc, ctx);
        if (e.op === '=') {
          let v = this.ev(e.r.k === 'ArrInit' && !e.r.type ? Object.assign({}, e.r, { type: r.t }) : e.r, sc, ctx);
          v = this.coerce(v, e.l.k === 'Index' ? (r.t.dims ? r.t : { n: r.t.n, dims: 0 }) : r.t); r.set(v); return v;
        }
        const op = e.op.slice(0, -1); const cur = r.get();
        let v = this.arith(op, cur, this.ev(e.r, sc, ctx));
        if (typeof cur !== 'string') v = this.castTo(v, { n: this.typeName(cur) === 'int' && r.t && ['byte', 'short'].includes(r.t.n) ? r.t.n : this.typeName(cur), dims: 0 });
        r.set(v); return v;
      }
      case 'PreInc': case 'PostInc': {
        const r = this.ref(e.e, sc, ctx); const old = this.npe(r.get());
        const d = e.op === '++' ? 1 : -1;
        const v = typeof old === 'number' ? (old + d) | 0 : typeof old === 'bigint' ? wrap64(old + BigInt(d)) : old instanceof D ? new D(old.v + d) : old instanceof C ? new C(old.v + d) : this.compileErr('++ и -- только для чисел');
        r.set(v); return e.k === 'PreInc' ? v : old;
      }
      case 'Un': {
        const v = this.ev(e.e, sc, ctx);
        if (e.op === '!') return !this.bool(v);
        this.npe(v);
        if (!isNum(v)) this.compileErr('оператор ' + e.op + ' только для чисел');
        if (e.op === '+') return v instanceof C ? v.v : v;
        if (e.op === '~') return typeof v === 'bigint' ? ~v : ~num(v);
        return typeof v === 'bigint' ? wrap64(-v) : v instanceof D ? new D(-v.v) : (-num(v)) | 0;
      }
      case 'Cond': return this.bool(this.ev(e.c, sc, ctx)) ? this.ev(e.a, sc, ctx) : this.ev(e.b, sc, ctx);
      case 'Cast': return this.castTo(this.ev(e.e, sc, ctx), e.type);
      case 'InstOf': return this.matchPattern(e.pat, this.ev(e.e, sc, ctx), sc);
      case 'Field': {
        const o = this.target(e.o, sc, ctx);
        if (o instanceof Arr) { if (e.n === 'length') return o.a.length; this.compileErr('у массива есть только length (без скобок)'); }
        if (o instanceof ClassRef) {
          const c = this.cls(o.n);
          if (c && !c.builtin) { const f = this.lookupField(c, e.n); if (f) return f.v; this.compileErr('не найдено поле ' + o.n + '.' + e.n); }
          return this.staticField(o.n, e.n);
        }
        if (typeof o === 'string') this.compileErr('длина строки это метод: length()');
        this.npe(o, 'read field "' + e.n + '"');
        return this.fieldRef(o, e.n, ctx).get();
      }
      case 'Index': return this.ref(e, sc, ctx).get();
      case 'Call': return this.call(e, sc, ctx);
      case 'New': return this.create(e, sc, ctx);
      case 'NewArr': {
        const sizes = e.sizes.map(s => num(this.ev(s, sc, ctx)));
        const make = (d, i) => {
          const n = sizes[i];
          if (n < 0) this.throwJ('NegativeArraySizeException', String(n));
          if (n > 2e6) this.throwJ('OutOfMemoryError', 'Java heap space');
          const sub = { n: e.type.n, dims: d - 1 };
          return new Arr(sub, Array.from({ length: n }, () => i + 1 < sizes.length ? make(d - 1, i + 1) : this.defaultOf(sub)));
        };
        return make(e.type.dims, 0);
      }
      case 'ArrInit': {
        if (!e.type) this.compileErr('укажите тип массива: new int[]{...}');
        const sub = { n: e.type.n, dims: e.type.dims - 1 };
        return new Arr(sub, e.items.map(x => this.coerce(this.ev(x.k === 'ArrInit' && !x.type ? Object.assign({}, x, { type: sub }) : x, sc, ctx), sub.n === 'var' ? null : sub)));
      }
      case 'Lambda': {
        const depthScope = sc;
        return new Fn(args => {
          const s = new Scope(depthScope);
          e.params.forEach((p, i) => s.m.set(p.n, { v: p.t && p.t.n !== 'var' ? this.coerce(args[i], p.t) : args[i], t: p.t && p.t.n !== 'var' ? p.t : null }));
          if (e.body.k !== 'Block') { this.tick(); return this.ev(e.body, s, ctx); }
          const r = this.exec(e.body, s, ctx); return r && r.r !== undefined ? r.r : undefined;
        });
      }
      case 'MRef': return this.methodRef(e, sc, ctx);
      case 'Switch': {
        const r = this.runSwitch(e, sc, ctx);
        if (!r || r.y === undefined) this.compileErr('ветка switch-выражения не вернула значение');
        return r.y;
      }
      case 'ClassLit': return new ClassRef(e.o.n);
      case 'ThisCall': case 'SuperCall': this.compileErr('this(...) и super(...) можно вызывать только первой строкой конструктора');
      default: throw new Unsupported('выражение ' + e.k);
    }
  }
  binary(e, sc, ctx) {
    const op = e.op;
    if (op === '&&') return this.bool(this.ev(e.l, sc, ctx)) && this.bool(this.ev(e.r, sc, ctx));
    if (op === '||') return this.bool(this.ev(e.l, sc, ctx)) || this.bool(this.ev(e.r, sc, ctx));
    const a = this.ev(e.l, sc, ctx), b = this.ev(e.r, sc, ctx);
    if (e.ln) this.line = e.ln;
    return this.arith(op, a, b);
  }
  arith(op, a, b) {
    if (op === '+' && (typeof a === 'string' || typeof b === 'string')) { if (a === undefined || b === undefined) this.compileErr('void-метод не возвращает значение'); const r = this.str(a) + this.str(b); if (r.length > 100000) this.throwJ('OutOfMemoryError', 'Java heap space'); return r; }
    if (op === '==' || op === '!=') {
      let eq;
      if (isNum(a) && isNum(b)) eq = (typeof a === 'bigint' || typeof b === 'bigint') && !(a instanceof D || b instanceof D) ? big(a) === big(b) : num(a) === num(b);
      else { if ((typeof a === 'boolean') !== (typeof b === 'boolean') && a !== null && b !== null) this.compileErr('нельзя сравнить ' + this.typeName(a) + ' и ' + this.typeName(b)); eq = a === b; }
      return op === '==' ? eq : !eq;
    }
    if (typeof a === 'boolean' && typeof b === 'boolean') { if (op === '&') return a && b; if (op === '|') return a || b; if (op === '^') return a !== b; }
    this.npe(a); this.npe(b);
    if (!isNum(a) || !isNum(b)) this.compileErr('оператор ' + op + ' нельзя применить к ' + this.typeName(a) + ' и ' + this.typeName(b));
    if (op === '<' || op === '>' || op === '<=' || op === '>=') {
      let x = num(a), y = num(b);
      if ((typeof a === 'bigint' || typeof b === 'bigint') && !(a instanceof D || b instanceof D)) { x = big(a); y = big(b); }
      return op === '<' ? x < y : op === '>' ? x > y : op === '<=' ? x <= y : x >= y;
    }
    if (op === '<<' || op === '>>' || op === '>>>') {
      if (typeof a === 'bigint') { const s = BigInt(Number(big(b) & 63n)); return op === '<<' ? wrap64(a << s) : op === '>>' ? a >> s : wrap64(BigInt.asUintN(64, a) >> s); }
      const x = num(a), s = num(b) & 31; return op === '<<' ? x << s : op === '>>' ? x >> s : (x >>> s) | 0;
    }
    if (a instanceof D || b instanceof D) {
      const x = num(a), y = num(b);
      switch (op) { case '+': return new D(x + y); case '-': return new D(x - y); case '*': return new D(x * y); case '/': return new D(x / y); case '%': return new D(x % y); }
      this.compileErr('оператор ' + op + ' нельзя применить к double');
    }
    if (typeof a === 'bigint' || typeof b === 'bigint') {
      const x = big(a), y = big(b);
      if ((op === '/' || op === '%') && y === 0n) this.throwJ('ArithmeticException', '/ by zero');
      switch (op) { case '+': return wrap64(x + y); case '-': return wrap64(x - y); case '*': return wrap64(x * y); case '/': return wrap64(x / y); case '%': return x % y; case '&': return x & y; case '|': return x | y; case '^': return x ^ y; }
    }
    const x = num(a), y = num(b);
    switch (op) {
      case '+': return (x + y) | 0; case '-': return (x - y) | 0; case '*': return Math.imul(x, y);
      case '/': if (y === 0) this.throwJ('ArithmeticException', '/ by zero'); return (x / y) | 0;
      case '%': if (y === 0) this.throwJ('ArithmeticException', '/ by zero'); return (x % y) | 0;
      case '&': return x & y; case '|': return x | y; case '^': return x ^ y;
    }
    this.compileErr('неизвестный оператор ' + op);
  }

  create(e, sc, ctx) {
    const args = e.args.map(a => this.ev(a, sc, ctx));
    if (e.ln) this.line = e.ln;
    if (e.body) {
      const base = this.cls(e.type);
      const c = Object.assign({}, e.body, base ? (base.kind === 'interface' ? { sup: null, ifaces: [e.type] } : {}) : { sup: null, ifaces: [e.type] });
      const info = this.declare(c, ctx.cls, sc); const o = this.instantiate(info, args);
      if (!base) { const m = info.methods[0]; const f = new Fn(a => this.invoke(m, o, a, info), e.type); f.obj = o; return info.methods.length === 1 && !info.fields.length ? f : o; }
      return o;
    }
    const c = this.cls(e.type);
    if (c) return this.instantiate(c, args);
    const src = args[0];
    const items = x => x instanceof JList || x instanceof PQ ? x.a.slice() : x instanceof JSet ? this.entries(x.m).map(y => y.k) : [];
    switch (e.type) {
      case 'ArrayList': case 'LinkedList': case 'ArrayDeque': case 'Stack': case 'CopyOnWriteArrayList': {
        const l = new JList({ ArrayList: 'array', LinkedList: 'linked', ArrayDeque: 'deque', Stack: 'stack', CopyOnWriteArrayList: 'array' }[e.type]);
        if (src !== undefined && typeof src !== 'number') l.a = items(src); return l;
      }
      case 'HashMap': case 'LinkedHashMap': case 'TreeMap': case 'ConcurrentHashMap': {
        const m = new JMap(e.type === 'TreeMap' ? 'tree' : e.type === 'LinkedHashMap' ? 'linked' : 'hash', src instanceof Fn || (src instanceof Obj) ? src : null);
        if (src instanceof JMap) for (const x of this.entries(src)) this.put(m, x.k, x.v);
        return m;
      }
      case 'HashSet': case 'LinkedHashSet': case 'TreeSet': {
        const s = new JSet(e.type === 'TreeSet' ? 'tree' : e.type === 'LinkedHashSet' ? 'linked' : 'hash', src instanceof Fn || src instanceof Obj ? src : null);
        if (src !== undefined && typeof src !== 'number') for (const x of items(src)) if (!this.find(s.m, x)) this.put(s.m, x, true);
        return s;
      }
      case 'PriorityQueue': {
        const q = new PQ(args.find(a => a instanceof Fn || a instanceof Obj) || null);
        if (src instanceof JList || src instanceof JSet) for (const x of items(src)) this.pqAdd(q, x);
        return q;
      }
      case 'StringBuilder': case 'StringBuffer': return new SB(typeof src === 'string' ? src : '');
      case 'String': return src === undefined ? '' : src instanceof Arr ? src.a.map(x => this.str(x)).join('') : this.str(src);
      case 'Object': { const o = new Obj({ name: 'java.lang.Object', kind: 'class', fields: [], methods: [], ctors: [], inits: [], ifaces: [], sup: null, statics: new Map(), ready: true }); return o; }
      case 'int': case 'Integer': return src;
      case 'Thread': case 'AtomicInteger': case 'AtomicLong': case 'LongAdder': case 'AtomicReference': case 'ReentrantLock': case 'Semaphore': case 'CountDownLatch': return this.newConc(e.type, args);
      case 'Scanner': case 'Random': throw new Unsupported(e.type);
    }
    this.compileErr('неизвестный класс «' + e.type + '»');
  }

  call(e, sc, ctx) {
    let self, args;
    if (e.sup) {
      args = e.args.map(a => this.ev(a, sc, ctx)); this.line = e.ln;
      const sup = this.supOf(ctx.cls);
      let m = sup && this.findMethod(sup, e.n, args);
      if (!m) for (const i of ctx.cls.ifaces) { const ic = this.cls(i); if (ic && (m = this.findMethod(ic, e.n, args))) break; }
      if (m) return this.invoke(m.m, ctx.self, args, m.c);
      if (e.n === 'toString') return (ctx.self.c.name) + '@' + this.fakeHash(ctx.self.id);
      if (e.n === 'equals') return ctx.self === args[0];
      if (e.n === 'hashCode') return Math.imul(ctx.self.id, 0x5bd1e995) >>> 1;
      this.compileErr('в родителе нет метода ' + e.n);
    }
    if (!e.o) {
      args = e.args.map(a => this.ev(a, sc, ctx)); this.line = e.ln;
      for (let c = ctx.cls; c; c = c.outer) {
        const found = this.findMethod(ctx.self && c === ctx.cls ? ctx.self.c : c, e.n, args);
        if (found) {
          this.init(found.c);
          if (!found.m.stat && !(ctx.self && c === ctx.cls)) this.compileErr('нестатический метод ' + e.n + ' нельзя вызвать из static-контекста');
          return this.invoke(found.m, found.m.stat ? null : ctx.self, args, found.c);
        }
      }
      if (e.n === 'values' || e.n === 'valueOf') for (let c = ctx.cls; c; c = c.outer) if (c.kind === 'enum' || (c.sup && this.cls(c.sup) && this.cls(c.sup).kind === 'enum')) return this.call(Object.assign({}, e, { o: { k: 'Name', n: c.kind === 'enum' ? c.name : c.sup } }), sc, ctx);
      const local = sc.find(e.n);
      if (!local && ctx.self) return this.callMethod(ctx.self, e.n, args, ctx);
      this.compileErr('не найден метод ' + e.n + '(' + args.map(a => this.typeName(a)).join(', ') + ')');
    }
    const o = this.target(e.o, sc, ctx);
    args = e.args.map(a => this.ev(a, sc, ctx)); this.line = e.ln;
    if (args.includes(undefined)) this.compileErr('void-метод не возвращает значение');
    if (o instanceof ClassRef) {
      const c = this.cls(o.n);
      if (c) {
        this.init(c);
        if (c.kind === 'enum') {
          if (e.n === 'values') return new Arr({ n: c.name, dims: 0 }, c.values.slice());
          if (e.n === 'valueOf') { const v = c.values.find(x => x.enumName === args[0]); if (!v) this.throwJ('IllegalArgumentException', 'No enum constant ' + c.name + '.' + args[0]); return v; }
        }
        const m = this.findMethod(c, e.n, args);
        if (m) { if (!m.m.stat) this.compileErr('нестатический метод ' + e.n + ' нельзя вызвать через имя класса'); return this.invoke(m.m, null, args, m.c); }
        this.compileErr('в ' + o.n + ' нет метода ' + e.n);
      }
      return this.staticCall(o.n, e.n, args);
    }
    if (o === null) this.throwJ('NullPointerException', 'Cannot invoke "' + e.n + '()" because value is null');
    if (e.n === 'remove' && o instanceof JList && args.length === 1 && typeof args[0] === 'number' && this.boxed(e.args[0], sc)) {
      const i = o.a.findIndex(v => this.equals(v, args[0])); if (i < 0) return false; o.a.splice(i, 1); o.mod++; return true;
    }
    return this.callMethod(o, e.n, args, ctx);
  }

  /* выражение статического типа Integer: тогда list.remove удаляет значение, а не индекс */
  boxed(x, sc) {
    if (x.k === 'Cast') return x.type.n === 'Integer';
    if (x.k === 'Call' && x.o && x.o.k === 'Name' && x.o.n === 'Integer' && x.n === 'valueOf') return true;
    if (x.k === 'Name') { const v = sc.find(x.n); return !!(v && v.t && v.t.n === 'Integer' && !v.t.dims); }
    return false;
  }
  methodRef(e, sc, ctx) {
    const n = e.n;
    if (e.type) {
      if (e.type.dims) return new Fn(a => new Arr({ n: e.type.n, dims: e.type.dims - 1 }, Array.from({ length: num(a[0]) }, () => this.defaultOf({ n: e.type.n, dims: e.type.dims - 1 }))));
      this.compileErr('неверная ссылка на метод');
    }
    const o = this.target(e.o, sc, ctx);
    if (o instanceof ClassRef) {
      const cname = o.n;
      if (n === 'new') return new Fn(a => this.create({ k: 'New', type: cname, args: a.map(v => ({ k: 'Val', v })), body: null }, sc, ctx));
      const c = this.cls(cname);
      if (c) return new Fn(a => {
        this.init(c);
        const s = this.findMethod(c, n, a); if (s && s.m.stat) return this.invoke(s.m, null, a, s.c);
        return this.callMethod(this.npe(a[0]), n, a.slice(1), ctx);
      });
      return new Fn(a => {
        const STATIC_FIRST = { Integer: ['parseInt', 'valueOf', 'sum', 'max', 'min', 'compare', 'toString', 'toBinaryString'], Long: ['parseLong', 'valueOf', 'sum'], Double: ['parseDouble', 'valueOf', 'sum', 'compare', 'max', 'min'], String: ['valueOf', 'join', 'format'], Math: null, Character: null, Objects: null, Arrays: null, 'System.out': null, List: ['of', 'copyOf'], Set: ['of', 'copyOf'], Map: ['of', 'entry'], Stream: ['of'], Collections: null, Boolean: ['parseBoolean'] };
        const s = STATIC_FIRST[cname];
        if (s === null || (s && s.includes(n))) return this.staticCall(cname, n, a);
        return this.callMethod(this.npe(a[0]), n, a.slice(1), ctx);
      });
    }
    this.npe(o);
    return new Fn(a => e.sup ? this.call({ k: 'Call', o: null, n, sup: true, args: a.map(v => ({ k: 'Val', v })), ln: this.line }, sc, ctx) : this.callMethod(o, n, a, ctx));
  }
}

const baseEv = Machine.prototype.ev;
Machine.prototype.ev = function (e, sc, ctx) { return e.k === 'Val' ? e.v : baseEv.call(this, e, sc, ctx); };

g.MiniJavaCore = { parse, Machine, D, C, Arr, Obj, Fn, JList, JMap, JSet, PQ, SB, Opt, Strm, Iter, Entry, ClassRef, Scope,
  JavaSyntax, Unsupported, LimitError, JThrow, num, isNum, big, wrap64, fmtDouble, fixed, strHash, strCmp, PKG };
})(typeof window !== 'undefined' ? window : globalThis);
