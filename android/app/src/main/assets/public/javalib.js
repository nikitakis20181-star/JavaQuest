/* MiniJava: стандартная библиотека (строки, коллекции, стримы) и внешний API window.MiniJava. */
(function (g) {
'use strict';
const J = g.MiniJavaCore;
const { Machine, D, C, Arr, Obj, Fn, JList, JMap, JSet, PQ, SB, Opt, Strm, Iter, Entry, ClassRef, num, isNum, big, wrap64, fmtDouble, fixed, strCmp } = J;
const P = Machine.prototype;
const UOE = 'UnsupportedOperationException';
const d = x => new D(x);
const bool = x => !!x;

P.fn = function (f) { if (f === null) this.throwJ('NullPointerException', null); return (...a) => { this.tick(); return this.callFn(f, a); }; };
P.fn1 = function (f) { const g = this.fn(f); return v => g(v); };
P.idx = function (i, len, name) { if (typeof i !== 'number' || i < 0 || i >= len) this.throwJ(name || 'IndexOutOfBoundsException', 'Index ' + i + ' out of bounds for length ' + len); return i; };
P.list = function (a, ro) { const l = new JList('array', a); l.ro = !!ro; return l; };
P.items = function (x) {
  if (x instanceof JList || x instanceof PQ || x instanceof Arr) return x.a;
  if (x instanceof JSet) return this.entries(x.m).map(e => e.k);
  this.compileErr('ожидалась коллекция');
};
P.sortArr = function (a, cmp) { a.sort((x, y) => { this.tick(); return this.compare(x, y, cmp); }); };
P.pqAdd = function (q, v) {
  this.npe(v); const a = q.a; a.push(v); let i = a.length - 1;
  if (a.length === 1) this.compare(v, v, q.cmp);
  while (i > 0) { const p = (i - 1) >> 1; if (this.compare(a[i], a[p], q.cmp) >= 0) break; [a[i], a[p]] = [a[p], a[i]]; i = p; }
};
P.pqPoll = function (q) {
  const a = q.a; if (!a.length) return null;
  const top = a[0], last = a.pop();
  if (a.length) {
    a[0] = last; let i = 0;
    for (;;) {
      let l = 2 * i + 1, m = i;
      if (l < a.length && this.compare(a[l], a[m], q.cmp) < 0) m = l;
      if (l + 1 < a.length && this.compare(a[l + 1], a[m], q.cmp) < 0) m = l + 1;
      if (m === i) break; [a[i], a[m]] = [a[m], a[i]]; i = m;
    }
  }
  return top;
};

/* format / printf */
P.format = function (fmt, args) {
  let i = 0;
  return fmt.replace(/%(\d+\$)?([-+ 0,#(]*)(\d+)?(\.\d+)?([a-zA-Z%])/g, (all, pos, flags, width, prec, conv) => {
    if (conv === 'n') return '\n';
    if (conv === '%') return '%';
    const at = pos ? parseInt(pos) - 1 : i++;
    if (at >= args.length) this.throwJ('IllegalArgumentException', "Format specifier '" + all + "'");
    const v = args[at]; let s;
    const p = prec ? +prec.slice(1) : null;
    const group = x => flags.includes(',') ? x.replace(/^(-?)(\d+)/, (_, m, n) => m + n.replace(/\B(?=(\d{3})+(?!\d))/g, ',')) : x;
    const bad = () => this.throwJ('IllegalArgumentException', conv + ' != ' + this.typeName(v));
    if (conv === 's' || conv === 'S') { s = this.str(v); if (p !== null) s = s.slice(0, p); if (conv === 'S') s = s.toUpperCase(); }
    else if (conv === 'd') { if (v !== null && typeof v !== 'number' && typeof v !== 'bigint') bad(); s = group(this.str(v)); if (flags.includes('+') && !s.startsWith('-')) s = '+' + s; }
    else if (conv === 'f') { if (!(v instanceof D)) bad(); s = group(fixed(v.v, p === null ? 6 : p)); if (flags.includes('+') && !s.startsWith('-')) s = '+' + s; }
    else if (conv === 'c') s = v instanceof C ? String.fromCharCode(v.v) : String.fromCharCode(num(v));
    else if (conv === 'b') s = String(v === null ? false : typeof v === 'boolean' ? v : true);
    else if (conv === 'x' || conv === 'X') { s = typeof v === 'bigint' ? BigInt.asUintN(64, v).toString(16) : (v >>> 0).toString(16); if (conv === 'X') s = s.toUpperCase(); }
    else bad();
    if (width && s.length < +width) {
      if (flags.includes('-')) s = s.padEnd(+width);
      else if (flags.includes('0')) s = s[0] === '-' ? '-' + s.slice(1).padStart(+width - 1, '0') : s.padStart(+width, '0');
      else s = s.padStart(+width);
    }
    return s;
  });
};

function javaRegex(m, src, flags) {
  try { return new RegExp(src.replace(/\\p\{(\w+)\}/g, (_, n) => ({ Alpha: '[a-zA-Z]', Digit: '\\d', Alnum: '[a-zA-Z0-9]', Punct: '[!-\\/:-@\\[-`{-~]', L: '\\p{L}', Lu: '\\p{Lu}' }[n] || '\\p{' + n + '}')), (flags || '') + (/\\p\{/.test(src) ? 'u' : '')); }
  catch (_) { m.throwJ('IllegalArgumentException', 'Bad regex: ' + src); }
}

P.stringCall = function (s, n, a) {
  const x = a[0], sub = v => typeof v === 'string' ? v : v instanceof C ? String.fromCharCode(v.v) : typeof v === 'number' ? String.fromCharCode(v) : this.str(this.npe(v));
  const oob = (b, e) => { if (b < 0 || e > s.length || b > e) this.throwJ('StringIndexOutOfBoundsException', 'begin ' + b + ', end ' + e + ', length ' + s.length); };
  switch (n) {
    case 'length': return s.length;
    case 'charAt': this.idx(x, s.length, 'StringIndexOutOfBoundsException'); return new C(s.charCodeAt(x));
    case 'isEmpty': return s.length === 0;
    case 'isBlank': return s.trim() === '';
    case 'substring': case 'subSequence': { const e = a.length > 1 ? a[1] : s.length; oob(x, e); return s.substring(x, e); }
    case 'indexOf': return s.indexOf(sub(x), a.length > 1 ? a[1] : 0);
    case 'lastIndexOf': return a.length > 1 ? s.lastIndexOf(sub(x), a[1]) : s.lastIndexOf(sub(x));
    case 'contains': return s.includes(sub(x));
    case 'startsWith': return s.startsWith(sub(x), a[1] || 0);
    case 'endsWith': return s.endsWith(sub(x));
    case 'toUpperCase': return s.toUpperCase();
    case 'toLowerCase': return s.toLowerCase();
    case 'trim': return s.replace(/^[\x00-\x20]+|[\x00-\x20]+$/g, '');
    case 'strip': return s.trim();
    case 'stripLeading': return s.trimStart();
    case 'stripTrailing': return s.trimEnd();
    case 'equals': return typeof x === 'string' && s === x;
    case 'equalsIgnoreCase': return typeof x === 'string' && s.toLowerCase() === x.toLowerCase();
    case 'compareTo': return strCmp(s, this.npe(x));
    case 'compareToIgnoreCase': return strCmp(s.toLowerCase(), this.npe(x).toLowerCase());
    case 'hashCode': return J.strHash(s);
    case 'toString': case 'intern': return s;
    case 'concat': return s + x;
    case 'repeat': if (x < 0) this.throwJ('IllegalArgumentException', 'count is negative: ' + x); if (x * s.length > 100000) this.throwJ('OutOfMemoryError', 'Java heap space'); return s.repeat(x);
    case 'replace': return s.split(sub(x)).join(sub(a[1]));
    case 'replaceAll': return s.replace(javaRegex(this, x, 'g'), a[1].replace(/\$(\d)/g, '$$$1'));
    case 'replaceFirst': return s.replace(javaRegex(this, x), a[1]);
    case 'matches': return javaRegex(this, '^(?:' + x + ')$').test(s);
    case 'split': {
      const limit = a.length > 1 ? a[1] : 0, re = javaRegex(this, x, 'g'), r = [];
      let last = 0, hit, found = false;
      while ((limit <= 0 || r.length < limit - 1) && (hit = re.exec(s))) {
        if (hit[0] === '') { re.lastIndex++; if (hit.index === 0) continue; if (hit.index >= s.length) break; }
        found = true; r.push(s.slice(last, hit.index)); last = hit.index + hit[0].length;
      }
      r.push(s.slice(last));
      if (limit === 0 && found) while (r.length && r[r.length - 1] === '') r.pop();
      return new Arr({ n: 'String', dims: 0 }, r);
    }
    case 'toCharArray': return new Arr({ n: 'char', dims: 0 }, [...s].map(c => new C(c.charCodeAt(0))));
    case 'chars': return new Strm(function* () { for (let i = 0; i < s.length; i++) yield s.charCodeAt(i); }, 'int');
    case 'lines': return new Strm(function* () { yield* s.split('\n'); });
    case 'formatted': return this.format(s, a);
  }
  this.compileErr('у String нет метода ' + n + ' (или он не поддерживается песочницей)');
};

P.sbCall = function (b, n, a) {
  const x = a[0];
  switch (n) {
    case 'append': b.s += x instanceof Arr && x.t.n === 'char' ? x.a.map(c => this.str(c)).join('') : this.str(x); if (b.s.length > 100000) this.throwJ('OutOfMemoryError', 'Java heap space'); return b;
    case 'toString': return b.s;
    case 'length': return b.s.length;
    case 'isEmpty': return b.s.length === 0;
    case 'charAt': this.idx(x, b.s.length, 'StringIndexOutOfBoundsException'); return new C(b.s.charCodeAt(x));
    case 'reverse': b.s = [...b.s].reverse().join(''); return b;
    case 'insert': if (x < 0 || x > b.s.length) this.throwJ('StringIndexOutOfBoundsException', 'offset ' + x); b.s = b.s.slice(0, x) + this.str(a[1]) + b.s.slice(x); return b;
    case 'deleteCharAt': this.idx(x, b.s.length, 'StringIndexOutOfBoundsException'); b.s = b.s.slice(0, x) + b.s.slice(x + 1); return b;
    case 'delete': { const e = Math.min(a[1], b.s.length); if (x < 0 || x > e) this.throwJ('StringIndexOutOfBoundsException', 'start ' + x + ', end ' + e); b.s = b.s.slice(0, x) + b.s.slice(e); return b; }
    case 'replace': b.s = b.s.slice(0, x) + a[2] + b.s.slice(a[1]); return b;
    case 'setCharAt': this.idx(x, b.s.length, 'StringIndexOutOfBoundsException'); b.s = b.s.slice(0, x) + this.str(a[1]) + b.s.slice(x + 1); return undefined;
    case 'setLength': b.s = b.s.slice(0, x); return undefined;
    case 'equals': return b === x;
    default: return this.stringCall(b.s, n, a);
  }
};

P.listCall = function (l, n, a) {
  const x = a[0], arr = l.a;
  const write = () => { if (l.ro) this.throwJ(UOE, null); l.mod++; };
  const need = () => { if (!arr.length) this.throwJ('NoSuchElementException', null); };
  const head = l.kind !== 'stack';
  switch (n) {
    case 'size': return arr.length;
    case 'isEmpty': case 'empty': return !arr.length;
    case 'get': return arr[this.idx(x, arr.length)];
    case 'set': { if (l.ro) this.throwJ(UOE, null); this.idx(x, arr.length); const o = arr[x]; arr[x] = a[1]; return o; }
    case 'add': write(); if (a.length === 2) { if (x < 0 || x > arr.length) this.idx(x, arr.length); arr.splice(x, 0, a[1]); return undefined; } if (l.kind === 'deque' && x === null) this.throwJ('NullPointerException', null); arr.push(x); return true;
    case 'addLast': case 'offerLast': case 'offer': write(); arr.push(x); return n === 'addLast' ? undefined : true;
    case 'addFirst': case 'offerFirst': write(); arr.unshift(x); return n === 'addFirst' ? undefined : true;
    case 'push': write(); if (head) arr.unshift(x); else arr.push(x); return head ? undefined : x;
    case 'pop': need(); write(); return head ? arr.shift() : arr.pop();
    case 'peek': return arr.length ? (head ? arr[0] : arr[arr.length - 1]) : (head ? null : this.throwJ('NoSuchElementException', null));
    case 'poll': case 'pollFirst': if (!arr.length) return null; write(); return arr.shift();
    case 'pollLast': if (!arr.length) return null; write(); return arr.pop();
    case 'peekFirst': return arr.length ? arr[0] : null;
    case 'peekLast': return arr.length ? arr[arr.length - 1] : null;
    case 'element': case 'getFirst': case 'firstElement': need(); return arr[0];
    case 'getLast': case 'lastElement': need(); return arr[arr.length - 1];
    case 'removeFirst': need(); write(); return arr.shift();
    case 'removeLast': need(); write(); return arr.pop();
    case 'remove': {
      if (!a.length) { need(); write(); return arr.shift(); }
      if (typeof x === 'number' && l.kind !== 'deque') { this.idx(x, arr.length); write(); return arr.splice(x, 1)[0]; }
      const i = arr.findIndex(v => this.equals(v, x)); if (i < 0) return false; write(); arr.splice(i, 1); return true;
    }
    case 'contains': return arr.some(v => this.equals(x, v));
    case 'containsAll': return this.items(x).every(y => arr.some(v => this.equals(y, v)));
    case 'indexOf': return arr.findIndex(v => this.equals(x, v));
    case 'lastIndexOf': for (let i = arr.length - 1; i >= 0; i--) if (this.equals(x, arr[i])) return i; return -1;
    case 'clear': write(); arr.length = 0; return undefined;
    case 'addAll': { write(); const src = this.items(a[a.length - 1]).slice(); if (a.length === 2) arr.splice(x, 0, ...src); else arr.push(...src); return src.length > 0; }
    case 'removeAll': case 'retainAll': { write(); const other = this.items(x); const keep = arr.filter(v => other.some(y => this.equals(y, v)) === (n === 'retainAll')); const ch = keep.length !== arr.length; arr.length = 0; arr.push(...keep); return ch; }
    case 'removeIf': { write(); const f = this.fn(x); const keep = arr.filter(v => !f(v)); const ch = keep.length !== arr.length; arr.length = 0; arr.push(...keep); return ch; }
    case 'replaceAll': { const f = this.fn(x); for (let i = 0; i < arr.length; i++) arr[i] = f(arr[i]); return undefined; }
    case 'sort': if (l.ro) this.throwJ(UOE, null); this.sortArr(arr, x); l.mod++; return undefined;
    case 'forEach': { const f = this.fn(x); arr.slice().forEach(v => f(v)); return undefined; }
    case 'subList': if (x < 0 || a[1] > arr.length || x > a[1]) this.throwJ('IndexOutOfBoundsException', 'fromIndex: ' + x + ', toIndex: ' + a[1]); return this.list(arr.slice(x, a[1]));
    case 'reversed': return this.list(arr.slice().reverse());
    case 'stream': case 'parallelStream': return this.streamOf(() => arr);
    case 'iterator': return new Iter(l);
    case 'toArray': return new Arr({ n: x instanceof Fn ? x.call([0]).t.n : 'Object', dims: 0 }, arr.slice());
  }
  return this.objectCall(l, n, a);
};

P.setCall = function (s, n, a) {
  const x = a[0], m = s.m;
  switch (n) {
    case 'add': if (this.find(m, x)) { if (m.ro) this.throwJ(UOE, null); return false; } this.put(m, x, true); return true;
    case 'contains': return !!this.find(m, x);
    case 'remove': return !!this.del(m, x);
    case 'size': return m.e.size;
    case 'isEmpty': return !m.e.size;
    case 'clear': if (m.ro) this.throwJ(UOE, null); m.e.clear(); m.mod++; return undefined;
    case 'addAll': { let ch = false; for (const y of this.items(x)) if (!this.find(m, y)) { this.put(m, y, true); ch = true; } return ch; }
    case 'containsAll': return this.items(x).every(y => this.find(m, y));
    case 'removeAll': { let ch = false; for (const y of this.items(x)) if (this.del(m, y)) ch = true; return ch; }
    case 'retainAll': { const other = this.items(x); let ch = false; for (const e of this.entries(m)) if (!other.some(y => this.equals(y, e.k))) { this.del(m, e.k); ch = true; } return ch; }
    case 'removeIf': { const f = this.fn(x); let ch = false; for (const e of this.entries(m)) if (f(e.k)) { this.del(m, e.k); ch = true; } return ch; }
    case 'forEach': { const f = this.fn(x); this.entries(m).forEach(e => f(e.k)); return undefined; }
    case 'stream': return this.streamOf(() => this.entries(m).map(e => e.k));
    case 'iterator': return new Iter(this.list(this.entries(m).map(e => e.k)));
    case 'first': case 'getFirst': { const l = this.entries(m); if (!l.length) this.throwJ('NoSuchElementException', null); return l[0].k; }
    case 'last': case 'getLast': { const l = this.entries(m); if (!l.length) this.throwJ('NoSuchElementException', null); return l[l.length - 1].k; }
    case 'floor': case 'ceiling': case 'higher': case 'lower': return this.navigate(m, n, x);
    case 'toArray': return new Arr({ n: 'Object', dims: 0 }, this.entries(m).map(e => e.k));
  }
  return this.objectCall(s, n, a);
};
P.navigate = function (m, kind, k) {
  const list = this.entries(m).map(e => e.k);
  const ok = { floor: c => c <= 0, lower: c => c < 0, ceiling: c => c >= 0, higher: c => c > 0 }[kind];
  const hits = list.filter(v => ok(this.compare(v, k, m.cmp)));
  if (!hits.length) return null;
  return kind === 'floor' || kind === 'lower' ? hits[hits.length - 1] : hits[0];
};

P.mapCall = function (m, n, a) {
  const k = a[0];
  const get = () => this.find(m, k);
  switch (n) {
    case 'put': return this.put(m, k, a[1]);
    case 'get': { const e = get(); return e ? e.v : null; }
    case 'getOrDefault': { const e = get(); return e ? e.v : a[1]; }
    case 'containsKey': return !!get();
    case 'containsValue': return [...m.e.values()].some(e => this.equals(k, e.v));
    case 'size': return m.e.size;
    case 'isEmpty': return !m.e.size;
    case 'remove': { const e = this.del(m, k); return e ? e.v : null; }
    case 'clear': if (m.ro) this.throwJ(UOE, null); m.e.clear(); m.mod++; return undefined;
    case 'putIfAbsent': { const e = get(); if (e && e.v !== null) return e.v; this.put(m, k, a[1]); return null; }
    case 'computeIfAbsent': { const e = get(); if (e && e.v !== null) return e.v; const v = this.fn(a[1])(k); if (v !== null) this.put(m, k, v, true); return v; }
    case 'computeIfPresent': case 'compute': {
      const e = get(); if (n === 'computeIfPresent' && !e) return null;
      const v = this.fn(a[1])(k, e ? e.v : null);
      if (v === null) { if (e) this.del(m, k); } else this.put(m, k, v, true); return v;
    }
    case 'merge': { this.npe(a[1]); const e = get(); const v = e && e.v !== null ? this.fn(a[2])(e.v, a[1]) : a[1]; if (v === null) this.del(m, k); else this.put(m, k, v, true); return v; }
    case 'keySet': { const s = new JSet('linked'); for (const e of this.entries(m)) this.put(s.m, e.k, true); s.src = m; s.part = 'k'; return s; }
    case 'values': { const l = this.list(this.entries(m).map(e => e.v)); l.src = m; l.part = 'v'; return l; }
    case 'entrySet': { const s = new JSet('linked'); for (const e of this.entries(m)) s.m.e.set(e, new Entry(e, true, e.h)); s.src = m; s.part = 'e'; return s; }
    case 'forEach': { const f = this.fn(k); this.entries(m).forEach(e => f(e.k, e.v)); return undefined; }
    case 'replaceAll': { const f = this.fn(k); for (const e of m.e.values()) e.v = f(e.k, e.v); return undefined; }
    case 'firstKey': case 'lastKey': { const l = this.entries(m); if (!l.length) this.throwJ('NoSuchElementException', null); return l[n === 'firstKey' ? 0 : l.length - 1].k; }
    case 'firstEntry': case 'lastEntry': { const l = this.entries(m); return l.length ? l[n === 'firstEntry' ? 0 : l.length - 1] : null; }
    case 'floorKey': return this.navigate(m, 'floor', k);
    case 'ceilingKey': return this.navigate(m, 'ceiling', k);
    case 'higherKey': return this.navigate(m, 'higher', k);
    case 'lowerKey': return this.navigate(m, 'lower', k);
  }
  return this.objectCall(m, n, a);
};

P.objectCall = function (o, n, a) {
  if (n === 'equals') return this.equals(o, a[0]);
  if (n === 'hashCode') return this.hash(o);
  if (n === 'toString' && !a.length) return this.str(o);
  this.compileErr('у типа ' + this.typeName(o) + ' нет метода ' + n + ' (или он не поддерживается песочницей)');
};

/* удаление через keySet/values/entrySet меняет саму Map */
P.viewCall = function (o, n, a) {
  const m = o.src, x = a[0], item = e => o.part === 'k' ? e.k : o.part === 'v' ? e.v : e;
  if (n === 'add' || n === 'addAll') this.throwJ(UOE, null);
  let test;
  if (n === 'removeIf') { const f = this.fn1(x); test = e => f(item(e)); }
  else if (n === 'remove') { let done = false; test = e => !done && this.equals(item(e), x) && (done = true); }
  else if (n === 'removeAll' || n === 'retainAll') { const other = this.items(x); test = e => other.some(y => this.equals(y, item(e))) === (n === 'removeAll'); }
  else test = () => true;
  let changed = false;
  for (const e of this.entries(m)) if (test(e)) { this.del(m, e.k); changed = true; }
  const left = this.entries(m);
  if (o instanceof JList) { o.a.length = 0; left.forEach(e => o.a.push(e.v)); }
  else { o.m.e.clear(); for (const e of left) if (o.part === 'k') this.put(o.m, e.k, true); else o.m.e.set(e, new Entry(e, true, e.h)); }
  return n === 'clear' ? undefined : changed;
};

/* Comparator и функциональные интерфейсы */
P.fnCall = function (f, n, a) {
  const x = a[0];
  if (f.iface && this.cls(f.iface)) {
    const c = this.cls(f.iface);
    const own = c.methods.find(m => m.name === n && m.body && !m.stat && m.params.length === a.length);
    if (own) { const o = f.obj || (f.obj = Object.assign(new Obj(c), { asFn: f })); return this.invoke(own, o, a, c); }
  }
  const cmp = g => new Fn(g);
  switch (n) {
    case 'reversed': return cmp(([p, q]) => this.callFn(f, [q, p]));
    case 'thenComparing': case 'thenComparingInt': case 'thenComparingDouble': case 'thenComparingLong': {
      let next = x;
      if (a.length === 2) next = this.comparing(x, a[1]);
      else if (n !== 'thenComparing' || !(x instanceof Fn && x.isCmp)) next = null;
      return this.asCmp(([p, q]) => { const r = this.callFn(f, [p, q]); if (r !== 0) return r; if (next) return this.callFn(next, [p, q]); try { return this.compare(this.callFn(x, [p]), this.callFn(x, [q])); } catch (e) { return this.callFn(x, [p, q]); } });
    }
    case 'andThen': return new Fn(args => { const r = this.callFn(f, args); if (r === undefined) { this.callFn(x, args); return undefined; } return this.callFn(x, [r]); });
    case 'compose': return new Fn(args => this.callFn(f, [this.callFn(x, args)]));
    case 'negate': return new Fn(args => !this.callFn(f, args));
    case 'and': return new Fn(args => this.callFn(f, args) && this.callFn(x, args));
    case 'or': return new Fn(args => this.callFn(f, args) || this.callFn(x, args));
    case 'equals': return f === x;
    default: return this.callFn(f, a);
  }
};
P.asCmp = function (g) { const f = new Fn(g); f.isCmp = true; return f; };
P.comparing = function (key, cmp) { return this.asCmp(([p, q]) => this.compare(this.callFn(key, [p]), this.callFn(key, [q]), cmp)); };

P.callMethod = function (o, n, a, ctx) {
  if (o === null) this.throwJ('NullPointerException', 'Cannot invoke "' + n + '()" because value is null');
  if (o instanceof Obj) {
    const m = this.findMethod(o.c, n, a);
    if (m) return this.invoke(m.m, m.m.stat ? null : o, a, m.c);
    if (o.asFn) return this.callFn(o.asFn, a);
    const c = o.c;
    if (o.enumName !== undefined) {
      if (n === 'name') return o.enumName;
      if (n === 'ordinal') return o.ordinal;
      if (n === 'compareTo') return o.ordinal - a[0].ordinal;
    }
    if (c.kind === 'record' && !a.length && c.comps.some(p => p.n === n)) return o.f.get(n);
    if (this.isSub(c, 'Throwable')) {
      if (n === 'getMessage' || n === 'getLocalizedMessage') return o.f.get('message');
      if (n === 'getCause') return o.f.get('cause');
      if (n === 'printStackTrace') { this.print(this.str(o) + '\n'); return undefined; }
    }
    if (n === 'getClass') return new ClassRef(o.enumName !== undefined ? c.name.split('$')[0] : c.name);
    return this.objectCall(o, n, a);
  }
  if (typeof o === 'string') return this.stringCall(o, n, a);
  if (o instanceof SB) return this.sbCall(o, n, a);
  if (o && o.src && ['add', 'addAll', 'remove', 'removeIf', 'removeAll', 'retainAll', 'clear'].includes(n)) return this.viewCall(o, n, a);
  if (o instanceof JList) return this.listCall(o, n, a);
  if (o instanceof JMap) return this.mapCall(o, n, a);
  if (o instanceof JSet) return this.setCall(o, n, a);
  if (o instanceof Strm) return this.streamCall(o, n, a);
  if (o instanceof Opt) return this.optCall(o, n, a);
  if (o instanceof Conc) { const r = this.concCall(o, n, a); if (r !== NOPE) return r; return this.objectCall(o, n, a); }
  if (o instanceof Summary && Object.prototype.hasOwnProperty.call(o.get, n)) return o.get[n]();
  if (o instanceof Fn) return this.fnCall(o, n, a);
  if (o instanceof PQ) {
    switch (n) {
      case 'add': case 'offer': this.pqAdd(o, a[0]); return true;
      case 'poll': return this.pqPoll(o);
      case 'remove': if (!a.length) { if (!o.a.length) this.throwJ('NoSuchElementException', null); return this.pqPoll(o); } { const i = o.a.findIndex(v => this.equals(v, a[0])); if (i < 0) return false; const rest = o.a.filter((_, k) => k !== i); o.a.length = 0; rest.forEach(v => this.pqAdd(o, v)); return true; }
      case 'peek': return o.a.length ? o.a[0] : null;
      case 'element': if (!o.a.length) this.throwJ('NoSuchElementException', null); return o.a[0];
      case 'size': return o.a.length;
      case 'isEmpty': return !o.a.length;
      case 'contains': return o.a.some(v => this.equals(a[0], v));
      case 'clear': o.a.length = 0; return undefined;
      case 'addAll': for (const v of this.items(a[0])) this.pqAdd(o, v); return true;
      case 'stream': return this.streamOf(() => o.a);
    }
    return this.objectCall(o, n, a);
  }
  if (o instanceof Entry) {
    if (n === 'getKey') return o.k; if (n === 'getValue') return o.v;
    if (n === 'setValue') { const old = o.v; o.v = a[0]; return old; }
    return this.objectCall(o, n, a);
  }
  if (o instanceof Iter) {
    const l = o.list;
    if (n === 'hasNext') return o.i !== l.a.length;
    if (n === 'next') { if (l.mod !== o.mod) this.throwJ('ConcurrentModificationException', null); if (o.i >= l.a.length) this.throwJ('NoSuchElementException', null); o.last = o.i; return l.a[o.i++]; }
    if (n === 'remove') { if (o.last < 0) this.throwJ('IllegalStateException', null); l.a.splice(o.last, 1); o.i = o.last; o.last = -1; l.mod++; o.mod = l.mod; return undefined; }
  }
  if (o instanceof ClassRef) {
    if (n === 'getSimpleName') return o.n.replace(/\$anon\d+$/, '');
    if (n === 'getName') return this.cls(o.n) && this.cls(o.n).builtin ? J.PKG(o.n) + o.n : o.n;
    if (n === 'equals') return a[0] instanceof ClassRef && a[0].n === o.n;
  }
  if (o instanceof Arr) {
    if (n === 'length') this.compileErr('у массива length пишется без скобок');
    if (n === 'clone') return new Arr(o.t, o.a.slice());
    return this.objectCall(o, n, a);
  }
  if (isNum(o) || typeof o === 'boolean') {
    switch (n) {
      case 'intValue': return this.castTo(o, { n: 'int' });
      case 'longValue': return this.castTo(o, { n: 'long' });
      case 'doubleValue': return d(num(o));
      case 'compareTo': case 'compare': return this.compare(o, a[0]);
      case 'equals': return this.equals(o, a[0]);
      case 'hashCode': return this.hash(o);
      case 'toString': return this.str(o);
      case 'booleanValue': return o;
    }
    this.compileErr('у примитива нет метода ' + n);
  }
  return this.objectCall(o, n, a);
};

/* Стримы: ленивые, на генераторах */
class Summary {
  constructor(r, kind, m) {
    const pick = (dir, empty) => r.length ? r.reduce((a, b) => (m.compare(b, a, null) * dir > 0 ? b : a)) : empty;
    const big0 = v => kind === 'long' ? BigInt(v) : kind === 'double' ? d(v) : v;
    this.get = {
      getCount: () => BigInt(r.length),
      getSum: () => kind === 'double' ? m.sum(r, 'double') : r.reduce((p, v) => p + BigInt(num(v)), 0n),
      getMin: () => pick(-1, kind === 'double' ? d(Infinity) : big0(2147483647)),
      getMax: () => pick(1, kind === 'double' ? d(-Infinity) : big0(-2147483648)),
      getAverage: () => d(r.length ? r.reduce((p, v) => p + num(v), 0) / r.length : 0)
    };
  }
}
/* Конкурентные типы. Задачи выполняются по очереди в одном потоке: проверяется логика и API, а не гонки. */
const NOPE = {};
class Conc { constructor(type, v) { this.type = type; this.v = v; this.id = -1; } }
P.newConc = function (type, a) {
  const c = new Conc(type, null);
  if (type === 'AtomicInteger') c.v = a.length ? num(a[0]) | 0 : 0;
  else if (type === 'AtomicLong' || type === 'LongAdder') c.v = a.length ? BigInt(num(a[0])) : 0n;
  else if (type === 'AtomicReference') c.v = a.length ? a[0] : null;
  else if (type === 'Semaphore' || type === 'CountDownLatch') c.v = num(a[0]);
  else if (type === 'ReentrantLock') c.v = 0;
  else if (type === 'Thread') c.v = a[0] || null;
  return c;
};
P.future = function (run) {
  const f = new Conc('Future', null);
  try { f.v = run(); } catch (e) { if (!(e instanceof J.JThrow)) throw e; f.err = e; }
  return f;
};
P.join = function (f, wrapper) {
  if (f.err) this.throwJ(wrapper, 'задача завершилась исключением');
  return f.v;
};
P.concCall = function (o, n, a) {
  const x = a[0], t = o.type;
  if (t === 'AtomicInteger' || t === 'AtomicLong' || t === 'LongAdder') {
    const long = t !== 'AtomicInteger', k = v => long ? BigInt(num(v)) : num(v) | 0, add = d0 => { const old = o.v; o.v = long ? wrap64(o.v + d0) : (o.v + d0) | 0; return old; };
    const one = long ? 1n : 1;
    switch (n) {
      case 'get': case 'intValue': case 'longValue': case 'sum': return o.v;
      case 'set': o.v = k(x); return undefined;
      case 'incrementAndGet': add(one); return o.v;
      case 'decrementAndGet': add(-one); return o.v;
      case 'getAndIncrement': return add(one);
      case 'getAndDecrement': return add(-one);
      case 'increment': add(one); return undefined;
      case 'decrement': add(-one); return undefined;
      case 'add': add(k(x)); return undefined;
      case 'addAndGet': add(k(x)); return o.v;
      case 'getAndAdd': return add(k(x));
      case 'updateAndGet': o.v = k(this.callFn(x, [o.v])); return o.v;
      case 'compareAndSet': if (o.v !== k(x)) return false; o.v = k(a[1]); return true;
      case 'toString': return String(o.v);
    }
  }
  if (t === 'AtomicReference') {
    switch (n) {
      case 'get': return o.v;
      case 'set': o.v = x; return undefined;
      case 'getAndSet': { const old = o.v; o.v = x; return old; }
      case 'updateAndGet': o.v = this.callFn(x, [o.v]); return o.v;
      case 'compareAndSet': if (o.v !== x) return false; o.v = a[1]; return true;
    }
  }
  if (t === 'ReentrantLock') {
    switch (n) {
      case 'lock': case 'lockInterruptibly': o.v++; return undefined;
      case 'tryLock': o.v++; return true;
      case 'unlock': if (!o.v) this.throwJ('IllegalMonitorStateException', null); o.v--; return undefined;
      case 'isLocked': case 'isHeldByCurrentThread': return o.v > 0;
      case 'getHoldCount': return o.v;
    }
  }
  if (t === 'Semaphore') {
    switch (n) {
      case 'tryAcquire': { const need = a.length === 1 ? num(x) : 1; if (o.v < need) return false; o.v -= need; return true; }
      case 'acquire': if (o.v < 1) this.throwJ('IllegalStateException', 'поток заблокировался бы навсегда: свободных разрешений нет'); o.v--; return undefined;
      case 'release': o.v++; return undefined;
      case 'availablePermits': return o.v;
    }
  }
  if (t === 'CountDownLatch') {
    switch (n) {
      case 'countDown': if (o.v > 0) o.v--; return undefined;
      case 'getCount': return BigInt(o.v);
      case 'await': if (o.v > 0) this.throwJ('IllegalStateException', 'await заблокировался бы навсегда: счётчик не дошёл до нуля'); return undefined;
    }
  }
  if (t === 'Thread') {
    switch (n) {
      case 'start': if (o.started) this.throwJ('IllegalThreadStateException', null); o.started = true; if (o.v) this.callFn(o.v, []); return undefined;
      case 'run': if (o.v) this.callFn(o.v, []); return undefined;
      case 'join': return undefined;
      case 'isAlive': return false;
    }
  }
  if (t === 'Executor') {
    const submit = f => { if (o.closed) this.throwJ('RejectedExecutionException', null); return this.future(() => this.callFn(f, [])); };
    switch (n) {
      case 'submit': return submit(x);
      case 'execute': submit(x); return undefined;
      case 'invokeAll': return this.list(this.items(x).map(submit), false);
      case 'shutdown': case 'close': o.closed = true; return undefined;
      case 'awaitTermination': return true;
      case 'isShutdown': return !!o.closed;
    }
  }
  if (t === 'Future') {
    const then = run => { if (o.err) return o; return this.future(run); };
    switch (n) {
      case 'get': return this.join(o, 'ExecutionException');
      case 'join': return this.join(o, 'CompletionException');
      case 'isDone': return true;
      case 'thenApply': return then(() => this.callFn(x, [o.v]));
      case 'thenAccept': return then(() => { this.callFn(x, [o.v]); return null; });
      case 'thenCombine': if (x.err) return x; return then(() => this.callFn(a[1], [o.v, x.v]));
      case 'thenCompose': return then(() => this.join(this.callFn(x, [o.v]), 'CompletionException'));
      case 'exceptionally': return o.err ? this.future(() => this.callFn(x, [o.err.v !== undefined ? o.err.v : null])) : o;
      case 'orTimeout': return o;
    }
  }
  return NOPE;
};
P.streamOf = function (get, kind) { return new Strm(function* () { yield* get(); }, kind); };
P.optCall = function (o, n, a) {
  const x = a[0];
  switch (n) {
    case 'isPresent': return o.has;
    case 'isEmpty': return !o.has;
    case 'get': case 'orElseThrow': case 'getAsInt': case 'getAsDouble': case 'getAsLong':
      if (o.has) return o.v;
      if (x) throw new J.JThrow(this.callFn(x, []));
      return this.throwJ('NoSuchElementException', 'No value present');
    case 'orElse': return o.has ? o.v : x;
    case 'orElseGet': return o.has ? o.v : this.callFn(x, []);
    case 'map': { if (!o.has) return o; const v = this.callFn(x, [o.v]); return new Opt(v !== null, v); }
    case 'flatMap': return o.has ? this.callFn(x, [o.v]) : o;
    case 'filter': return o.has && this.callFn(x, [o.v]) ? o : new Opt(false, null);
    case 'ifPresent': if (o.has) this.callFn(x, [o.v]); return undefined;
    case 'ifPresentOrElse': if (o.has) this.callFn(x, [o.v]); else this.callFn(a[1], []); return undefined;
    case 'or': return o.has ? o : this.callFn(x, []);
  }
  return this.objectCall(o, n, a);
};
P.sum = function (arr, kind) {
  if (kind === 'double') return d(arr.reduce((s, v) => s + num(v), 0));
  if (kind === 'long') return arr.reduce((s, v) => wrap64(s + big(v)), 0n);
  return arr.reduce((s, v) => (s + num(v)) | 0, 0);
};
P.streamCall = function (s, n, a) {
  const m = this, x = a[0], it = s.gen, kind = s.kind;
  const f = x instanceof Fn || x instanceof Obj ? m.fn(x) : null;
  const all = () => { const r = []; for (const v of it()) { m.tick(); r.push(v); } return r; };
  const num2 = k => v => k === 'double' ? d(num(v)) : k === 'long' ? big(v) : v instanceof C ? v.v : v;
  const lazy = (g, k) => new Strm(g, k || kind);
  switch (n) {
    case 'filter': return lazy(function* () { for (const v of it()) { m.tick(); if (f(v)) yield v; } });
    case 'map': { const c = kind === 'obj' ? v => v : num2(kind); return lazy(function* () { for (const v of it()) { m.tick(); yield c(f(v)); } }); }
    case 'mapToInt': case 'mapToDouble': case 'mapToLong': { const k = { mapToInt: 'int', mapToDouble: 'double', mapToLong: 'long' }[n]; const c = num2(k); return lazy(function* () { for (const v of it()) { m.tick(); yield c(f(v)); } }, k); }
    case 'mapToObj': return lazy(function* () { for (const v of it()) { m.tick(); yield f(v); } }, 'obj');
    case 'boxed': return lazy(it, 'obj');
    case 'asDoubleStream': return lazy(function* () { for (const v of it()) yield d(num(v)); }, 'double');
    case 'flatMap': return lazy(function* () { for (const v of it()) { m.tick(); yield* f(v).gen(); } });
    case 'peek': return lazy(function* () { for (const v of it()) { m.tick(); f(v); yield v; } });
    case 'distinct': return lazy(function* () { const seen = new JMap('linked'); for (const v of it()) { m.tick(); if (!m.find(seen, v)) { m.put(seen, v, true); yield v; } } });
    case 'sorted': return lazy(function* () { const r = all(); m.sortArr(r, x || null); yield* r; });
    case 'limit': return lazy(function* () { let c = num(x); if (c <= 0) return; for (const v of it()) { m.tick(); yield v; if (--c <= 0) return; } });
    case 'skip': return lazy(function* () { let c = num(x); for (const v of it()) { m.tick(); if (c > 0) c--; else yield v; } });
    case 'takeWhile': return lazy(function* () { for (const v of it()) { m.tick(); if (!f(v)) return; yield v; } });
    case 'dropWhile': return lazy(function* () { let on = false; for (const v of it()) { m.tick(); if (!on && !f(v)) on = true; if (on) yield v; } });
    case 'forEach': case 'forEachOrdered': for (const v of it()) { m.tick(); f(v); } return undefined;
    case 'collect': return m.collect(all(), x);
    case 'toList': return m.list(all(), true);
    case 'toArray': return new Arr({ n: kind === 'obj' ? (x instanceof Fn ? x.call([0]).t.n : 'Object') : kind, dims: 0 }, all());
    case 'count': return BigInt(all().length);
    case 'sum': return m.sum(all(), kind);
    case 'summaryStatistics': return new Summary(all(), kind, m);
    case 'average': { const r = all(); return r.length ? new Opt(true, d(r.reduce((p, v) => p + num(v), 0) / r.length)) : new Opt(false, null); }
    case 'min': case 'max': {
      let best, has = false; const dir = n === 'min' ? -1 : 1;
      for (const v of it()) { m.tick(); if (!has || m.compare(v, best, x || null) * dir > 0) { best = v; has = true; } }
      return new Opt(has, has ? best : null);
    }
    case 'reduce': {
      if (a.length >= 2) { let acc = x; const g2 = m.fn(a[1]); for (const v of it()) acc = g2(acc, v); return acc; }
      let acc, has = false; for (const v of it()) { if (!has) { acc = v; has = true; } else acc = f(acc, v); } return new Opt(has, has ? acc : null);
    }
    case 'anyMatch': for (const v of it()) { m.tick(); if (f(v)) return true; } return false;
    case 'allMatch': for (const v of it()) { m.tick(); if (!f(v)) return false; } return true;
    case 'noneMatch': for (const v of it()) { m.tick(); if (f(v)) return false; } return true;
    case 'findFirst': case 'findAny': for (const v of it()) { if (v === null) m.throwJ('NullPointerException', null); return new Opt(true, v); } return new Opt(false, null);
    case 'iterator': return new Iter(m.list(all()));
    case 'parallel': case 'sequential': return s;
  }
  return this.objectCall(s, n, a);
};
/* коллектор это объект {run(items)} */
class Collector { constructor(run) { this.run = run; } }
P.collect = function (items, c) { if (!(c instanceof Collector)) this.compileErr('collect ожидает коллектор из Collectors'); return c.run(items); };
P.collectors = function (n, a) {
  const [x, y, z] = a, m = this;
  switch (n) {
    case 'toList': return new Collector(r => m.list(r.slice()));
    case 'toUnmodifiableList': return new Collector(r => m.list(r.slice(), true));
    case 'toSet': return new Collector(r => { const s = new JSet('hash'); r.forEach(v => { if (!m.find(s.m, v)) m.put(s.m, v, true); }); return s; });
    case 'toCollection': return new Collector(r => { const c = m.callFn(x, []); r.forEach(v => m.callMethod(c, 'add', [v])); return c; });
    case 'joining': return new Collector(r => { const s = r.map(v => m.str(v)).join(x === undefined ? '' : x); return y === undefined ? s : y + s + z; });
    case 'counting': return new Collector(r => BigInt(r.length));
    case 'summingInt': return new Collector(r => m.sum(r.map(m.fn1(x)), 'int'));
    case 'summingLong': return new Collector(r => m.sum(r.map(m.fn1(x)), 'long'));
    case 'summingDouble': return new Collector(r => m.sum(r.map(m.fn1(x)), 'double'));
    case 'averagingInt': case 'averagingDouble': case 'averagingLong': return new Collector(r => d(r.length ? r.map(m.fn1(x)).reduce((p, v) => p + num(v), 0) / r.length : 0));
    case 'minBy': case 'maxBy': return new Collector(r => m.streamCall(m.streamOf(() => r), n === 'minBy' ? 'min' : 'max', [x]));
    case 'mapping': return new Collector(r => y.run(r.map(m.fn1(x))));
    case 'filtering': return new Collector(r => y.run(r.filter(m.fn1(x))));
    case 'collectingAndThen': return new Collector(r => m.callFn(y, [x.run(r)]));
    case 'reducing': return new Collector(r => r.reduce((p, v) => m.callFn(y, [p, v]), x));
    case 'groupingBy': case 'partitioningBy': {
      return new Collector(r => {
        const kind = a.length === 3 ? 'tree' : 'hash';
        let map = a.length === 3 ? m.callFn(y, []) : new JMap(kind);
        const down = a.length === 3 ? z : a.length === 2 ? y : m.collectors('toList', []);
        const groups = new JMap(map.kind, map.cmp);
        const key = m.fn(x);
        if (n === 'partitioningBy') { m.put(groups, false, []); m.put(groups, true, []); }
        for (const v of r) {
          const k = key(v); if (k === null) m.throwJ('NullPointerException', 'element cannot be mapped to a null key');
          let e = m.find(groups, k); if (!e) { m.put(groups, k, []); e = m.find(groups, k); }
          e.v.push(v);
        }
        for (const e of m.entries(groups)) m.put(map, e.k, down.run(e.v));
        return map;
      });
    }
    case 'toMap': return new Collector(r => {
      const map = a.length === 4 ? m.callFn(a[3], []) : new JMap('hash'), kf = m.fn(x), vf = m.fn(y);
      for (const v of r) {
        const k = kf(v), val = vf(v), e = m.find(map, k);
        if (e) { if (!z) m.throwJ('IllegalStateException', 'Duplicate key ' + m.str(k) + ' (attempted merging values ' + m.str(e.v) + ' and ' + m.str(val) + ')'); e.v = m.callFn(z, [e.v, val]); }
        else m.put(map, k, val);
      }
      return map;
    });
  }
  this.compileErr('Collectors.' + n + ' не поддерживается песочницей');
};

P.staticField = function (c, n) {
  const k = c + '.' + n;
  switch (k) {
    case 'TimeUnit.MILLISECONDS': return 'MILLISECONDS'; case 'TimeUnit.SECONDS': return 'SECONDS'; case 'TimeUnit.MINUTES': return 'MINUTES';
    case 'Integer.MAX_VALUE': return 2147483647; case 'Integer.MIN_VALUE': return -2147483648;
    case 'Long.MAX_VALUE': return 9223372036854775807n; case 'Long.MIN_VALUE': return -9223372036854775808n;
    case 'Double.MAX_VALUE': return d(Number.MAX_VALUE); case 'Double.MIN_VALUE': return d(Number.MIN_VALUE);
    case 'Double.POSITIVE_INFINITY': return d(Infinity); case 'Double.NEGATIVE_INFINITY': return d(-Infinity); case 'Double.NaN': return d(NaN);
    case 'Math.PI': return d(Math.PI); case 'Math.E': return d(Math.E);
    case 'Boolean.TRUE': return true; case 'Boolean.FALSE': return false;
    case 'System.out': return new ClassRef('System.out');
    case 'String.CASE_INSENSITIVE_ORDER': return this.asCmp(([p, q]) => strCmp(p.toLowerCase(), q.toLowerCase()));
  }
  this.compileErr('не найдено поле ' + k);
};

function parseIntJ(m, s, min, max) {
  if (typeof s !== 'string' || !/^[+-]?\d+$/.test(s)) m.throwJ('NumberFormatException', s === null ? 'Cannot parse null string: null' : 'For input string: "' + s + '"');
  const v = BigInt(s); if (v < min || v > max) m.throwJ('NumberFormatException', 'For input string: "' + s + '"');
  return v;
}

P.staticCall = function (c, n, a) {
  const [x, y] = a, m = this;
  const bad = () => m.compileErr('метод ' + c + '.' + n + ' не поддерживается песочницей или вызван с другими аргументами');
  const anyD = () => x instanceof D || y instanceof D, anyL = () => typeof x === 'bigint' || typeof y === 'bigint';
  const list = () => a.length === 1 && x instanceof Arr && x.t.n !== 'int' ? x.a.slice() : a.slice();
  switch (c) {
    case 'System.out':
      if (n === 'println') { m.print((a.length ? (x instanceof Arr && x.t.n === 'char' ? x.a.map(v => m.str(v)).join('') : m.str(x)) : '') + '\n'); return undefined; }
      if (n === 'print') { m.print(m.str(x)); return undefined; }
      if (n === 'printf' || n === 'format') { m.print(m.format(x, a.length === 2 && a[1] instanceof Arr && a[1].t.n === 'Object' ? a[1].a : a.slice(1))); return undefined; }
      return bad();
    case 'System':
      if (n === 'currentTimeMillis') return BigInt(Date.now());
      if (n === 'nanoTime') return BigInt(Math.round(performance.now() * 1e6));
      if (n === 'arraycopy') { const [src, sp, dst, dp, len] = a; m.npe(src); m.npe(dst); if (sp < 0 || dp < 0 || len < 0 || sp + len > src.a.length || dp + len > dst.a.length) m.throwJ('ArrayIndexOutOfBoundsException', 'arraycopy: last source index out of bounds'); const part = src.a.slice(sp, sp + len); for (let i = 0; i < len; i++) dst.a[dp + i] = part[i]; return undefined; }
      return bad();
    case 'Math': {
      a.forEach(v => { if (!isNum(v)) bad(); });
      switch (n) {
        case 'abs': return anyD() ? d(Math.abs(x.v)) : typeof x === 'bigint' ? wrap64(x < 0n ? -x : x) : Math.abs(num(x)) | 0;
        case 'max': case 'min': { if (anyD()) return d(Math[n](num(x), num(y))); if (anyL()) return (big(x) > big(y)) === (n === 'max') ? big(x) : big(y); return Math[n](num(x), num(y)); }
        case 'pow': return d(Math.pow(num(x), num(y)));
        case 'sqrt': case 'floor': case 'ceil': case 'cbrt': case 'log': case 'log10': case 'exp': case 'sin': case 'cos': return d(Math[n](num(x)));
        case 'hypot': return d(Math.hypot(num(x), num(y)));
        case 'round': return Number.isNaN(num(x)) ? 0n : BigInt(Math.floor(num(x) + 0.5));
        case 'random': return d(Math.random());
        case 'floorDiv': case 'floorMod': { if (num(y) === 0) m.throwJ('ArithmeticException', '/ by zero'); const q = Math.floor(num(x) / num(y)); const r = n === 'floorDiv' ? q : num(x) - q * num(y); return anyL() ? BigInt(r) : r | 0; }
        case 'addExact': case 'multiplyExact': case 'subtractExact': {
          const r = n === 'addExact' ? big(x) + big(y) : n === 'multiplyExact' ? big(x) * big(y) : big(x) - big(y);
          const bits = anyL() ? 64 : 32; if (BigInt.asIntN(bits, r) !== r) m.throwJ('ArithmeticException', (bits === 64 ? 'long' : 'integer') + ' overflow');
          return bits === 64 ? r : Number(r);
        }
        case 'toIntExact': { if (BigInt.asIntN(32, big(x)) !== big(x)) m.throwJ('ArithmeticException', 'integer overflow'); return Number(x); }
        case 'signum': return d(Math.sign(num(x)));
      }
      return bad();
    }
    case 'Integer':
      switch (n) {
        case 'parseInt': case 'valueOf': if (typeof x === 'number') return x; if (x instanceof C) return x.v; return Number(parseIntJ(m, x, -2147483648n, 2147483647n));
        case 'toString': return m.str(x);
        case 'compare': return x < y ? -1 : x > y ? 1 : 0;
        case 'sum': return (x + y) | 0;
        case 'max': return Math.max(x, y); case 'min': return Math.min(x, y);
        case 'abs': return Math.abs(x);
        case 'signum': return Math.sign(x);
        case 'toBinaryString': return (x >>> 0).toString(2);
        case 'toHexString': return (x >>> 0).toString(16);
        case 'bitCount': return (x >>> 0).toString(2).replace(/0/g, '').length;
      }
      return bad();
    case 'Long':
      switch (n) {
        case 'parseLong': case 'valueOf': return typeof x === 'string' ? parseIntJ(m, x, -9223372036854775808n, 9223372036854775807n) : big(x);
        case 'compare': return big(x) < big(y) ? -1 : big(x) > big(y) ? 1 : 0;
        case 'sum': return wrap64(big(x) + big(y));
        case 'max': return big(x) > big(y) ? big(x) : big(y); case 'min': return big(x) < big(y) ? big(x) : big(y);
        case 'toString': return m.str(x);
      }
      return bad();
    case 'Double':
      switch (n) {
        case 'parseDouble': case 'valueOf': { if (isNum(x)) return d(num(x)); const s = m.npe(x).trim(); if (!/^[+-]?(\d+\.?\d*([eE][+-]?\d+)?|\.\d+|Infinity|NaN)[dDfF]?$/.test(s)) m.throwJ('NumberFormatException', 'For input string: "' + x + '"'); return d(parseFloat(s)); }
        case 'compare': return num(x) < num(y) ? -1 : num(x) > num(y) ? 1 : 0;
        case 'isNaN': return Number.isNaN(num(x));
        case 'isInfinite': return !Number.isFinite(num(x)) && !Number.isNaN(num(x));
        case 'sum': return d(num(x) + num(y));
        case 'max': return d(Math.max(num(x), num(y))); case 'min': return d(Math.min(num(x), num(y)));
        case 'toString': return m.str(d(num(x)));
      }
      return bad();
    case 'Boolean':
      if (n === 'parseBoolean' || n === 'valueOf') return typeof x === 'boolean' ? x : typeof x === 'string' && x.toLowerCase() === 'true';
      return bad();
    case 'Character': {
      const code = num(x), ch = String.fromCharCode(code);
      switch (n) {
        case 'isDigit': return /\p{Nd}/u.test(ch);
        case 'isLetter': return /\p{L}/u.test(ch);
        case 'isLetterOrDigit': return /[\p{L}\p{Nd}]/u.test(ch);
        case 'isAlphabetic': return /\p{L}/u.test(ch);
        case 'isWhitespace': return /[\t\n\u000b\f\r \u001c-\u001f]/.test(ch);
        case 'isUpperCase': return /\p{Lu}/u.test(ch);
        case 'isLowerCase': return /\p{Ll}/u.test(ch);
        case 'toUpperCase': return x instanceof C ? new C(ch.toUpperCase().charCodeAt(0)) : ch.toUpperCase().charCodeAt(0);
        case 'toLowerCase': return x instanceof C ? new C(ch.toLowerCase().charCodeAt(0)) : ch.toLowerCase().charCodeAt(0);
        case 'getNumericValue': return /\d/.test(ch) ? +ch : /[a-z]/i.test(ch) ? parseInt(ch, 36) : -1;
        case 'digit': { const v = parseInt(ch, y); return Number.isNaN(v) ? -1 : v; }
        case 'valueOf': return x;
        case 'toString': return ch;
        case 'compare': return code - num(y);
      }
      return bad();
    }
    case 'String':
      if (n === 'valueOf' || n === 'copyValueOf') return x instanceof Arr && x.t.n === 'char' ? x.a.map(v => m.str(v)).join('') : m.str(x);
      if (n === 'format') return m.format(x, a.length === 2 && y instanceof Arr && y.t.n === 'Object' ? y.a : a.slice(1));
      if (n === 'join') return (a.length === 2 && typeof y !== 'string' ? m.items(y) : a.slice(1)).map(v => m.str(v)).join(x);
      return bad();
    case 'Objects':
      switch (n) {
        case 'equals': return x === null ? y === null : m.equals(x, y);
        case 'hash': return a.reduce((h, v) => (Math.imul(h, 31) + m.hash(v)) | 0, 1);
        case 'hashCode': return m.hash(x);
        case 'toString': return x === null && a.length === 2 ? y : m.str(x);
        case 'isNull': return x === null;
        case 'nonNull': return x !== null;
        case 'requireNonNull': if (x === null) m.throwJ('NullPointerException', y === undefined ? null : y); return x;
        case 'requireNonNullElse': return x !== null ? x : y;
        case 'compare': return x === y ? 0 : m.compare(x, y, a[2]);
      }
      return bad();
    case 'List': case 'Set': {
      if (n === 'copyOf') { a = m.items(x).slice(); } else if (n !== 'of') return bad(); else a = list();
      if (a.some(v => v === null)) m.throwJ('NullPointerException', null);
      if (c === 'List') return m.list(a.slice(), true);
      const s = new JSet('hash');
      for (const v of a) { if (m.find(s.m, v)) { if (n === 'of') m.throwJ('IllegalArgumentException', 'duplicate element: ' + m.str(v)); } else m.put(s.m, v, true); }
      s.m.ro = true; return s;
    }
    case 'Map': {
      const map = new JMap('hash');
      if (n === 'entry') return new Entry(x, y);
      if (n === 'of') for (let i = 0; i < a.length; i += 2) { if (m.find(map, a[i])) m.throwJ('IllegalArgumentException', 'duplicate key: ' + m.str(a[i])); m.put(map, a[i], a[i + 1]); }
      else if (n === 'copyOf') for (const e of m.entries(x)) m.put(map, e.k, e.v);
      else if (n === 'ofEntries') for (const e of a) m.put(map, e.k, e.v);
      else return bad();
      map.ro = true; return map;
    }
    case 'Entry':
      if (n === 'comparingByKey') return m.comparing(new Fn(([e]) => e.k), x);
      if (n === 'comparingByValue') return m.comparing(new Fn(([e]) => e.v), x);
      return bad();
    case 'Optional':
      if (n === 'of') return new Opt(true, m.npe(x));
      if (n === 'ofNullable') return new Opt(x !== null, x);
      if (n === 'empty') return new Opt(false, null);
      return bad();
    case 'Function': case 'UnaryOperator':
      if (n === 'identity') return new Fn(([v]) => v);
      return bad();
    case 'Comparator':
      if (n === 'naturalOrder') return m.asCmp(([p, q]) => m.compare(p, q));
      if (n === 'reverseOrder') return m.asCmp(([p, q]) => m.compare(q, p));
      if (n.startsWith('comparing')) return m.comparing(x, y);
      if (n === 'nullsFirst' || n === 'nullsLast') { const w = n === 'nullsFirst' ? -1 : 1; return m.asCmp(([p, q]) => p === null ? (q === null ? 0 : w) : q === null ? -w : m.compare(p, q, x)); }
      return bad();
    case 'Collectors': return m.collectors(n, a);
    case 'Stream':
      if (n === 'of') { const items = list(); return m.streamOf(() => items); }
      if (n === 'empty') return m.streamOf(() => []);
      if (n === 'iterate') return new Strm(function* () { let v = x; if (a.length === 3) { while (m.callFn(y, [v])) { yield v; v = m.callFn(a[2], [v]); m.tick(); } } else for (;;) { m.tick(); yield v; v = m.callFn(y, [v]); } });
      if (n === 'generate') return new Strm(function* () { for (;;) { m.tick(); yield m.callFn(x, []); } });
      return bad();
    case 'IntStream': case 'LongStream': {
      const k = c === 'IntStream' ? 'int' : 'long', conv = v => k === 'long' ? BigInt(v) : v;
      if (n === 'range' || n === 'rangeClosed') { const lo = num(x), hi = num(y) + (n === 'rangeClosed' ? 1 : 0); return new Strm(function* () { for (let i = lo; i < hi; i++) { m.tick(); yield conv(i); } }, k); }
      if (n === 'of') { const items = x instanceof Arr ? x.a : a; return m.streamOf(() => items, k); }
      if (n === 'iterate') return new Strm(function* () { let v = x; for (;;) { m.tick(); yield v; v = m.callFn(y, [v]); } }, k);
      return bad();
    }
    case 'Arrays': {
      if (n === 'asList') { if (a.length === 1 && x instanceof Arr && !['int', 'long', 'double', 'char', 'boolean'].includes(x.t.n)) { const l = new JList('array', x.a); l.fixedSize = true; return l; } return m.list(a.slice()); }
      const arr = m.npe(x); if (!(arr instanceof Arr)) return bad();
      switch (n) {
        case 'toString': return '[' + arr.a.map(v => m.str(v)).join(', ') + ']';
        case 'deepToString': return m.deep(arr);
        case 'sort': if (a.length === 3) { const part = arr.a.slice(y, a[2]); m.sortArr(part, null); part.forEach((v, i) => arr.a[y + i] = v); } else m.sortArr(arr.a, y || null); return undefined;
        case 'stream': { const k = ['int', 'long', 'double'].includes(arr.t.n) && !arr.t.dims ? arr.t.n : 'obj'; const lo = a.length === 3 ? y : 0, hi = a.length === 3 ? a[2] : arr.a.length; return m.streamOf(() => arr.a.slice(lo, hi), k); }
        case 'fill': arr.a.fill(m.coerce(a[a.length - 1], arr.t), a.length === 4 ? y : 0, a.length === 4 ? a[2] : arr.a.length); return undefined;
        case 'copyOf': { if (y < 0) m.throwJ('NegativeArraySizeException', String(y)); return new Arr(arr.t, Array.from({ length: y }, (_, i) => i < arr.a.length ? arr.a[i] : m.defaultOf(arr.t))); }
        case 'copyOfRange': { if (y < 0 || y > arr.a.length) m.throwJ('ArrayIndexOutOfBoundsException', 'from index ' + y); return new Arr(arr.t, Array.from({ length: a[2] - y }, (_, i) => y + i < arr.a.length ? arr.a[y + i] : m.defaultOf(arr.t))); }
        case 'equals': return y !== null && arr.a.length === y.a.length && arr.a.every((v, i) => m.equals(v, y.a[i]));
        case 'hashCode': return arr.a.reduce((h, v) => (Math.imul(h, 31) + m.hash(v)) | 0, 1);
        case 'binarySearch': { let lo = 0, hi = arr.a.length - 1; while (lo <= hi) { const mid = (lo + hi) >> 1, r = m.compare(arr.a[mid], y); if (r < 0) lo = mid + 1; else if (r > 0) hi = mid - 1; else return mid; } return -(lo + 1); }
      }
      return bad();
    }
    case 'Collections': {
      if (n === 'emptyList') return m.list([], true);
      if (n === 'emptyMap') { const mp = new JMap('hash'); mp.ro = true; return mp; }
      if (n === 'emptySet') { const s = new JSet('hash'); s.m.ro = true; return s; }
      if (n === 'reverseOrder') return m.asCmp(([p, q]) => x ? m.compare(q, p, x) : m.compare(q, p));
      if (n === 'singletonList') return m.list([x], true);
      if (n === 'nCopies') return m.list(Array(x).fill(y), true);
      m.npe(x);
      switch (n) {
        case 'sort': if (x.ro) m.throwJ(UOE, null); m.sortArr(x.a, y || null); x.mod++; return undefined;
        case 'reverse': if (x.ro) m.throwJ(UOE, null); x.a.reverse(); return undefined;
        case 'shuffle': x.a.sort(() => Math.random() - 0.5); return undefined;
        case 'swap': { const i = m.idx(y, x.a.length), j = m.idx(a[2], x.a.length); [x.a[i], x.a[j]] = [x.a[j], x.a[i]]; return undefined; }
        case 'max': case 'min': { const r = m.streamCall(m.streamOf(() => m.items(x)), n, [y || null]); if (!r.has) m.throwJ('NoSuchElementException', null); return r.v; }
        case 'frequency': return m.items(x).filter(v => m.equals(y, v)).length;
        case 'unmodifiableList': return m.list(x.a, true);
        case 'unmodifiableSet': { const s = new JSet('hash'); s.m.e = x.m.e; s.m.kind = x.m.kind; s.m.max = x.m.max; s.m.ro = true; return s; }
        case 'unmodifiableMap': { const mp = new JMap(x.kind, x.cmp); mp.e = x.e; mp.max = x.max; mp.ro = true; return mp; }
        case 'addAll': a.slice(1).forEach(v => m.callMethod(x, 'add', [v])); return true;
      }
      return bad();
    }
    case 'Thread': throw new J.Unsupported('статические методы Thread');
    case 'Executors':
      if (n.startsWith('new')) return new Conc('Executor', null);
      return bad();
    case 'CompletableFuture':
      if (n === 'supplyAsync') return m.future(() => m.callFn(x, []));
      if (n === 'runAsync') return m.future(() => { m.callFn(x, []); return null; });
      if (n === 'completedFuture') return m.future(() => x);
      if (n === 'allOf') return m.future(() => { for (const f of a) m.join(f, 'CompletionException'); return null; });
      return bad();
  }
  return bad();
};
P.deep = function (v) { return v instanceof Arr ? '[' + v.a.map(x => this.deep(x)).join(', ') + ']' : this.str(v); };

/* ---------- внешний API ---------- */
function describe(err, m) {
  if (err instanceof J.JThrow) {
    const o = err.obj; let head;
    try { head = m.str(o); } catch (_) { head = o.c.name; }
    return { kind: 'exception', type: o.c.name, message: 'Exception in thread "main" ' + head, line: m.line };
  }
  if (err instanceof J.JavaSyntax) return { kind: 'compile', message: (err.line ? 'Строка ' + err.line + ': ' : '') + err.message };
  if (err instanceof J.LimitError) return { kind: 'limit', message: err.message };
  if (err instanceof J.Unsupported) return { kind: 'unsupported', message: 'Песочница не умеет: ' + err.message + '. Запустите этот код в IDE.' };
  if (err instanceof RangeError) return { kind: 'exception', type: 'StackOverflowError', message: 'Exception in thread "main" java.lang.StackOverflowError', line: m && m.line };
  return { kind: 'internal', message: 'Песочница не справилась с этим кодом (' + (err && err.message) + '). Проверьте его в IDE.' };
}
function findMain(m) {
  for (const c of m.classes.values()) { if (c.builtin) continue; const meth = c.methods.find(x => x.name === 'main' && x.stat); if (meth) return { c, meth }; }
  return null;
}
/* Запуск программы: main или инструкции верхнего уровня */
function run(source, opts) {
  let m = null;
  try {
    const unit = J.parse(source);
    m = new Machine(unit, opts);
    m.init(m.topCls);
    const ctx = { cls: m.topCls, self: null };
    if (unit.stmts.length) { const sc = new J.Scope(null); for (const s of unit.stmts) { const r = m.exec(s, sc, ctx); if (r) break; } }
    else {
      const main = findMain(m);
      if (!main) return { out: '', error: { kind: 'compile', message: 'Не найден метод public static void main(String[] args)' } };
      m.init(main.c);
      m.invoke(main.meth, null, main.meth.params.length ? [new Arr({ n: 'String', dims: 0 }, [])] : [], main.c);
    }
    return { out: m.out, error: null };
  } catch (e) { return { out: m ? m.out : '', error: describe(e, m) }; }
}
/* Значение в том виде, в каком его показывает проверка тестов */
function show(m, v) { return v === undefined ? '' : v instanceof Arr ? m.deep(v) : m.str(v); }
/* Проверка: код решения + фрагмент теста, значение последнего выражения сравнивается с ожидаемым */
function evalTest(source, snippet, opts) {
  let m = null;
  try {
    const unit = J.parse(source);
    const code = snippet.trim().replace(/;?$/, ';');
    const stmts = [];
    const probe = J.parse('void __t() { __v(' + '); }'); void probe;
    const parts = splitLast(code);
    const test = J.parse('static void __t() {\n' + parts.head + '\n__result(' + parts.last + ');\n}').top.methods[0].body.body;
    stmts.push(...test);
    m = new Machine(unit, opts);
    m.init(m.topCls);
    const ctx = { cls: m.topCls, self: null }, sc = new J.Scope(null);
    let value = '';
    try {
      for (const s of stmts) {
        if (s.k === 'Expr' && s.e.k === 'Call' && s.e.n === '__result') value = show(m, m.ev(s.e.args[0], sc, ctx));
        else m.exec(s, sc, ctx);
      }
    } catch (e) {
      if (e instanceof J.JThrow) return { value: 'throws ' + e.obj.c.name, out: m.out, error: null, thrown: describe(e, m) };
      if (e instanceof RangeError) return { value: 'throws StackOverflowError', out: m.out, error: null };
      throw e;
    }
    return { value, out: m.out, error: null };
  } catch (e) { return { value: null, out: m ? m.out : '', error: describe(e, m) }; }
}
/* делит «a(); b(); c» на инструкции и последнее выражение */
function splitLast(code) {
  let depth = 0, cut = 0, quote = null;
  const s = code.replace(/;\s*$/, '');
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quote) { if (c === '\\') i++; else if (c === quote) quote = null; continue; }
    if (c === '"' || c === "'") quote = c;
    else if (c === '(' || c === '{' || c === '[') depth++;
    else if (c === ')' || c === '}' || c === ']') depth--;
    else if (c === ';' && depth === 0) cut = i + 1;
  }
  return { head: s.slice(0, cut), last: s.slice(cut).trim() };
}

g.MiniJava = { run, evalTest, splitLast };
})(typeof window !== 'undefined' ? window : globalThis);
