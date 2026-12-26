/* JavaQuest, ядро: данные, прогресс, синхронизация, разметка, подсветка, редактор, ИИ. */
'use strict';
const KEY = 'javaquest.v1';
const MODS = (window.MODS || []).slice().sort((a, b) => a.id - b.id);
const THEORY = window.THEORY || [];
const TASKS = window.TASKS || [];
const CARDS = window.CARDS || [];
const LESSONS = []; THEORY.forEach(m => m.lessons.forEach(l => { l.mod = m.id; LESSONS.push(l); }));
const TASK = Object.fromEntries(TASKS.map(t => [t.id, t]));
const Q = {}; /* вопросы квизов по id «модуль.квест.номер», id не меняются между версиями */
MODS.forEach(m => m.quests.forEach((qu, qi) => qu.qs.forEach((q, i) => { q.id = m.id + '.' + qi + '.' + i; q.mod = m.id; Q[q.id] = q; })));
const modTitle = id => (MODS.find(m => m.id === id) || THEORY.find(m => m.id === id) || { title: 'Модуль ' + id }).title;
const MODIDS = [...new Set([...THEORY.map(m => m.id), ...MODS.map(m => m.id)])].sort((a, b) => a - b);
const HUES = [212, 262, 28, 168, 330, 196, 45, 232, 138, 8, 286];
const hue = id => HUES[(id - 1) % HUES.length];
const qkey = (m, qi) => 'm' + m.id + 'q' + qi;

/* ---------- утилиты ---------- */
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const plural = (n, a, b, c) => { const m = n % 100, k = n % 10; return m > 10 && m < 15 ? c : k === 1 ? a : k > 1 && k < 5 ? b : c; };
const dayStr = (d = new Date()) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const dayShift = n => { const d = new Date(); d.setDate(d.getDate() - n); return dayStr(d); };

/* ---------- прогресс ---------- */
const defState = () => ({ xp: 0, streak: 0, lastDay: '', done: {}, read: {}, stats: {}, mistakes: [], badges: {}, best: { interview: 0 }, bestCombo: 0, casesSolved: 0, fixed: 0,
  gems: 0, freeze: 1, solved: {}, peeked: {}, code: {}, play: '', cards: {}, days: {}, goal: 60, daily: '', check: {}, reset: 0, t: 0 });
let S = defState();
try { const raw = localStorage.getItem(KEY); if (raw) { const old = JSON.parse(raw); S = Object.assign(defState(), old); if (old.gems === undefined) S.gems = Math.floor((old.xp || 0) / 20); } } catch (e) { /* нет хранилища */ }

let syncRef = null, codeRef = null, syncTimer = null, syncState = 'local';
function persist() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* приватный режим */ } }
function save() { S.t = Date.now(); persist(); if (syncRef) { clearTimeout(syncTimer); syncTimer = setTimeout(push, 2500); } }
async function push() {
  if (!syncRef) return;
  try {
    const light = Object.assign({}, S, { code: {}, play: '' });
    await syncRef.set({ json: JSON.stringify(light), t: S.t });
    let code = JSON.stringify({ code: S.code, play: S.play });
    if (code.length < 150000) await codeRef.set({ json: code, t: S.t });
    syncState = 'ok';
  } catch (e) { syncState = 'err'; }
}
/* слияние прогресса с двух устройств: ничего пройденного не теряется */
function merge(a, b) {
  if ((a.reset || 0) !== (b.reset || 0)) return (a.reset || 0) > (b.reset || 0) ? a : Object.assign(defState(), b);
  const newer = (b.t || 0) > (a.t || 0) ? b : a, older = newer === a ? b : a;
  const out = Object.assign(defState(), older, newer);
  for (const k of ['done', 'read', 'stats', 'badges', 'solved', 'peeked', 'cards', 'code', 'check']) out[k] = Object.assign({}, older[k], newer[k]);
  out.days = Object.assign({}, a.days); for (const d in b.days) out.days[d] = Math.max(out.days[d] || 0, b.days[d]);
  out.xp = Math.max(a.xp, b.xp);
  const last = a.lastDay > b.lastDay ? a : a.lastDay < b.lastDay ? b : (a.streak > b.streak ? a : b);
  out.streak = last.streak; out.lastDay = last.lastDay;
  return out;
}
async function initSync() {
  if (!window.claude || !window.claude.use) return;
  try {
    const [db, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')]);
    if (!db || !user) return;
    const id = await user.id(); if (!id) return;
    const ref = db.doc('data/users/' + id + '/state'), cref = db.doc('data/users/' + id + '/code');
    const [snap, csnap] = await Promise.all([ref.get(), cref.get()]);
    if (!snap.exists && snap.metadata && snap.metadata.fromCache) return;
    if (snap.exists) {
      const remote = JSON.parse(snap.data().json);
      if (csnap.exists) Object.assign(remote, JSON.parse(csnap.data().json));
      const local = S;
      S = merge(local, remote);
      if (!S.play) S.play = local.play || remote.play || '';
      persist();
    }
    syncRef = ref; codeRef = cref; syncState = 'ok';
    if (S.xp > 0) push();
    if (typeof rerender === 'function') rerender();
  } catch (e) { syncState = 'err'; }
}

/* ---------- опыт, серия, награды ---------- */
const levelOf = xp => Math.floor(Math.sqrt(xp / 60)) + 1;
const levelStart = l => (l - 1) * (l - 1) * 60;
const RANKS = ['Стажёр', 'Ученик', 'Кодер', 'Разработчик', 'Уверенный Junior', 'Сильный Junior', 'Почти Middle'];
const rank = l => RANKS[Math.min(RANKS.length - 1, Math.floor((l - 1) / 3))];
const todayXP = () => S.days[dayStr()] || 0;
const weekXP = () => { let s = 0; for (let i = 0; i < 7; i++) s += S.days[dayShift(i)] || 0; return s; };
const LEAGUES = [[0, 'Бронза'], [200, 'Серебро'], [500, 'Золото'], [1000, 'Платина'], [2000, 'Алмаз']];
const league = () => { const w = weekXP(); let i = 0; while (i + 1 < LEAGUES.length && w >= LEAGUES[i + 1][0]) i++; return { name: LEAGUES[i][1], xp: w, next: LEAGUES[i + 1] || null }; };
/* серия с учётом пропуска: то, что покажем до первого занятия сегодня */
function liveStreak() {
  if (S.lastDay === dayStr() || S.lastDay === dayShift(1)) return S.streak;
  return S.lastDay === dayShift(2) && S.freeze > 0 ? S.streak : 0;
}
function touchDay() {
  const t = dayStr(); if (S.lastDay === t) return;
  if (S.lastDay === dayShift(1)) S.streak++;
  else if (S.lastDay === dayShift(2) && S.freeze > 0) { S.freeze--; S.streak++; toast('Заморозка сохранила серию'); }
  else S.streak = 1;
  S.lastDay = t;
}
function gain(xp, gems) {
  const before = levelOf(S.xp), had = todayXP();
  touchDay(); S.xp += xp; S.days[dayStr()] = had + xp; S.gems += gems || 0;
  if (had < S.goal && had + xp >= S.goal) { S.gems += 5; toast('Дневная цель выполнена: +5 кристаллов'); }
  if (levelOf(S.xp) > before) toast('Новый уровень: ' + levelOf(S.xp) + ', ' + rank(levelOf(S.xp)));
  checkBadges(); save(); renderChrome();
}
const nSolved = () => TASKS.filter(t => S.solved[t.id]).length;
const nRead = () => LESSONS.filter(l => S.read[l.id]).length;
const nCorrect = () => Object.values(S.stats).reduce((s, x) => s + (x.c || 0), 0);
const BADGES = [
  ['run', 'Первый запуск', 'Реши первую задачу', () => nSolved() >= 1],
  ['t10', 'Набил руку', 'Реши 10 задач', () => nSolved() >= 10],
  ['t50', 'Полсотни', 'Реши 50 задач', () => nSolved() >= 50],
  ['tall', 'Задачник закрыт', 'Реши все задачи', () => TASKS.length && nSolved() >= TASKS.length],
  ['read10', 'Читатель', 'Изучи 10 уроков', () => nRead() >= 10],
  ['read50', 'Эрудит', 'Изучи 50 уроков', () => nRead() >= 50],
  ['readall', 'Весь курс', 'Изучи все уроки', () => LESSONS.length && nRead() >= LESSONS.length],
  ['s3', 'Три дня подряд', 'Серия 3 дня', () => S.streak >= 3],
  ['s7', 'Неделя', 'Серия 7 дней', () => S.streak >= 7],
  ['s30', 'Месяц', 'Серия 30 дней', () => S.streak >= 30],
  ['perfect', 'Чистая победа', 'Пройди квиз без ошибок', () => Object.values(S.done).some(d => d.stars === 3)],
  ['c100', 'Сто ответов', '100 верных ответов', () => nCorrect() >= 100],
  ['combo', 'Комбо', '10 верных подряд', () => S.bestCombo >= 10],
  ['sql10', 'Дружу с SQL', 'Реши 10 SQL-задач', () => Object.keys(S.solved).filter(k => k.startsWith('sql-')).length >= 10],
  ['sqlall', 'Мастер запросов', 'Реши все SQL-задачи', () => window.SQL_TASKS && window.SQL_TASKS.every(t => S.solved['sql-' + t.id])],
  ['iv', 'Готов к интервью', '80% на пробном собеседовании', () => S.best.interview >= 12],
  ['l10', 'Уровень 10', 'Набери 4860 XP', () => levelOf(S.xp) >= 10]
];
function checkBadges() { BADGES.forEach(([id, title, , ok]) => { if (!S.badges[id] && ok()) { S.badges[id] = Date.now(); toast('Награда: ' + title); } }); }
function readiness(mod) {
  const ls = LESSONS.filter(l => l.mod === mod), ts = TASKS.filter(t => t.m === mod);
  const qs = Object.values(Q).filter(q => q.mod === mod);
  const parts = [];
  if (ls.length) parts.push([0.3, ls.filter(l => S.read[l.id]).length / ls.length]);
  if (qs.length) parts.push([0.3, qs.filter(q => S.stats[q.id] && S.stats[q.id].last).length / qs.length]);
  if (ts.length) parts.push([0.4, ts.filter(t => S.solved[t.id]).length / ts.length]);
  const w = parts.reduce((s, p) => s + p[0], 0);
  return w ? parts.reduce((s, p) => s + p[0] * p[1], 0) / w : 0;
}

/* ---------- подсветка и разметка ---------- */
const KW = new Set('abstract assert boolean break byte case catch char class continue default do double else enum extends final finally float for if implements import instanceof int interface long new package private protected public record return sealed permits short static super switch synchronized this throw throws try var void volatile while yield when true false null'.split(' '));
function hl(code) {
  const re = /(\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$))|("""[\s\S]*?(?:"""|$)|"(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?)|(@\w+)|\b(\d[\d_]*(?:\.\d+)?[LlfFdD]?)\b|([A-Za-z_\u0400-\u04FF][\w\u0400-\u04FF]*)/g;
  let out = '', last = 0, m;
  while ((m = re.exec(code))) {
    out += esc(code.slice(last, m.index));
    const t = esc(m[0]);
    const cls = m[1] ? 'c' : m[2] ? 's' : m[3] ? 'a' : m[4] ? 'n' : KW.has(m[5]) ? 'k' : /^[A-Z]/.test(m[5]) ? 't' : '';
    out += cls ? '<span class="' + cls + '">' + t + '</span>' : t;
    last = re.lastIndex;
    if (re.lastIndex === m.index) re.lastIndex++;
  }
  return out + esc(code.slice(last));
}
const inl = s => esc(s).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/\[([^\]]+)\]\((https:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
/* snippets: сюда складываются java-блоки, чтобы кнопка открывала их в песочнице */
function md(src, snippets) {
  const L = String(src).split('\n'); let out = '', i = 0;
  const cells = r => r.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map(c => inl(c.trim().replace(/\\\|/g, '|')));
  while (i < L.length) {
    const l = L[i]; let m;
    if ((m = /^\s*```(\w*)/.exec(l))) {
      const lang = m[1] || 'java', ind = l.indexOf('`'), buf = []; i++;
      while (i < L.length && !/^\s*```/.test(L[i])) buf.push(L[i++].slice(ind));
      i++;
      const code = buf.join('\n');
      let btn = '';
      if (snippets && lang === 'java') { snippets.push(code); btn = '<button class="run" data-act="snippet" data-i="' + (snippets.length - 1) + '">Открыть в песочнице</button>'; }
      out += '<div class="codewrap"><pre class="code"><code>' + (lang === 'java' ? hl(code) : esc(code)) + '</code></pre>' + btn + '</div>';
      continue;
    }
    if ((m = /^(#{1,6}) (.*)/.exec(l))) { const n = Math.min(4, Math.max(2, m[1].length - 2)); out += '<h' + n + '>' + inl(m[2]) + '</h' + n + '>'; i++; continue; }
    if (/^\|/.test(l)) {
      const rows = []; while (i < L.length && /^\|/.test(L[i])) rows.push(L[i++]);
      const body = rows.filter(r => !/^\|[\s:|-]+$/.test(r));
      out += '<div class="tablewrap"><table><thead><tr>' + cells(body[0]).map(c => '<th>' + c + '</th>').join('') + '</tr></thead><tbody>' + body.slice(1).map(r => '<tr>' + cells(r).map(c => '<td>' + c + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>';
      continue;
    }
    if (/^\s*([-*]|\d+\.) /.test(l)) {
      const ordered = /^\s*\d+\./.test(l), items = [];
      while (i < L.length && /^\s*([-*]|\d+\.) /.test(L[i])) { const x = L[i++]; items.push('<li' + (/^\s{2,}/.test(x) ? ' class="sub"' : '') + '>' + inl(x.replace(/^\s*([-*]|\d+\.) /, '')) + '</li>'); }
      out += (ordered ? '<ol>' : '<ul>') + items.join('') + (ordered ? '</ol>' : '</ul>');
      continue;
    }
    if (/^> /.test(l)) { const q = []; while (i < L.length && /^> /.test(L[i])) q.push(L[i++].slice(2)); out += '<blockquote>' + inl(q.join(' ')) + '</blockquote>'; continue; }
    if (!l.trim()) { i++; continue; }
    const p = [];
    while (i < L.length && L[i].trim() && !/^(\s*```|#{1,6} |\||\s*[-*] |\s*\d+\. |> )/.test(L[i])) p.push(L[i++]);
    if (!p.length) p.push(L[i++]);
    out += '<p>' + inl(p.join(' ')) + '</p>';
  }
  return out;
}

/* ---------- интерфейсные мелочи ---------- */
function toast(msg) {
  const box = $('#toasts'); if (!box) return;
  const d = document.createElement('div'); d.className = 'toast'; d.textContent = msg; box.appendChild(d);
  setTimeout(() => d.remove(), 3600);
}
const icon = n => '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">' + ({
  home: '<path d="M3 11 12 3l9 8v10h-6v-6H9v6H3z"/>',
  path: '<path d="M6 3a3 3 0 0 1 1 5.8V11h7a4 4 0 0 1 4 4v.2a3 3 0 1 1-2 0V15a2 2 0 0 0-2-2H7v2.2a3 3 0 1 1-2 0V8.8A3 3 0 0 1 6 3z"/>',
  code: '<path d="m8 6-6 6 6 6 1.6-1.6L5.2 12l4.4-4.4zm8 0-1.6 1.6 4.4 4.4-4.4 4.4L16 18l6-6z"/>',
  play: '<path d="M7 4v16l13-8z"/>',
  bolt: '<path d="M13 2 4 14h6l-1 8 9-12h-6z"/>',
  chat: '<path d="M4 4h16v13H9l-5 4z"/>',
  bag: '<path d="M9 3h6l1 3h5v14H3V6h5zm1.4 2-.3 1h3.8l-.3-1z"/>',
  user: '<circle cx="12" cy="8" r="4.5"/><path d="M3 21c1-5 5-7 9-7s8 2 9 7z"/>',
  fire: '<path d="M12 2c1 4-3 5-3 9a3 3 0 0 0 6 0c0-1-.5-2-1-3 3 1 5 4 5 7a7 7 0 0 1-14 0c0-5 5-7 7-13z"/>',
  gem: '<path d="M7 3h10l5 6-10 12L2 9z"/>',
  check: '<path d="M9.5 17.5 4 12l1.8-1.8 3.7 3.7 8.7-8.7L20 7z"/>',
  db: '<path d="M12 2c4.4 0 8 1.3 8 3s-3.6 3-8 3-8-1.3-8-3 3.6-3 8-3zM4 8c1.7 1.3 4.7 2 8 2s6.3-.7 8-2v3c0 1.700-3.600 3-8 3s-8-1.300-8-3zm0 6c1.7 1.3 4.7 2 8 2s6.3-.7 8-2v5c0 1.7-3.6 3-8 3s-8-1.3-8-3z"/>',
  more: '<circle cx="5" cy="12" r="2.2"/><circle cx="12" cy="12" r="2.2"/><circle cx="19" cy="12" r="2.2"/>',
  star: '<path d="M12 2l3 6.5 7 .8-5.2 4.8 1.5 7L12 17.6 5.7 21l1.5-7L2 9.3l7-.8z"/>'
})[n] + '</svg>';

/* ---------- редактор кода ---------- */
const PAIRS = { '(': ')', '[': ']', '{': '}', '"': '"', "'": "'" };
function editorHtml(value, label) {
  return '<div class="ed"><pre class="gutter" aria-hidden="true"></pre><div class="edscroll"><div class="edin"><pre class="edhl" aria-hidden="true"><code></code></pre>' +
    '<textarea id="src" spellcheck="false" autocapitalize="off" autocomplete="off" autocorrect="off" wrap="off" aria-label="' + esc(label || 'Код на Java') + '">' + esc(value) + '</textarea></div></div></div>' +
    '<div class="keys">' + ['→|', '{', '}', '(', ')', ';', '"', '[', ']', '=', '+', '<', '>', '.', '!'].map(k => '<button type="button" data-key="' + esc(k) + '">' + esc(k) + '</button>').join('') + '</div>';
}
function insert(ta, text, back) {
  ta.focus();
  let ok = false; try { ok = document.execCommand('insertText', false, text); } catch (e) { ok = false; }
  if (!ok) { ta.setRangeText(text, ta.selectionStart, ta.selectionEnd, 'end'); ta.dispatchEvent(new Event('input', { bubbles: true })); }
  if (back) ta.selectionStart = ta.selectionEnd = ta.selectionStart - back;
}
function bindEditor(onChange, onRun, paintWith) {
  const ta = $('#src'); if (!ta) return;
  const code = $('.edhl code'), gutter = $('.gutter');
  const paint = () => { code.innerHTML = (paintWith || hl)(ta.value) + '\n '; gutter.textContent = ta.value.split('\n').map((_, i) => i + 1).join('\n'); };
  let escaped = false;
  ta.addEventListener('input', () => { paint(); onChange(ta.value); });
  ta.addEventListener('keydown', e => {
    const s = ta.selectionStart, end = ta.selectionEnd, v = ta.value, next = v[s];
    if (e.key === 'Escape') { escaped = true; return; }
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); onRun(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Tab') {
      if (escaped) { escaped = false; return; }
      e.preventDefault();
      if (e.shiftKey) { const ls = v.lastIndexOf('\n', s - 1) + 1, n = Math.min(4, /^ */.exec(v.slice(ls))[0].length); if (n) { ta.setSelectionRange(ls, ls + n); insert(ta, ''); try { document.execCommand('delete'); } catch (x) { /* уже удалено */ } ta.selectionStart = ta.selectionEnd = Math.max(ls, s - n); } }
      else insert(ta, '    ');
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const line = v.slice(v.lastIndexOf('\n', s - 1) + 1, s), ind = /^ */.exec(line)[0], open = /\{\s*$/.test(line);
      if (open && next === '}') insert(ta, '\n' + ind + '    \n' + ind, ind.length + 1);
      else insert(ta, '\n' + ind + (open ? '    ' : ''));
    } else if (s === end && next === e.key && ')]}"\''.includes(e.key)) { e.preventDefault(); ta.selectionStart = ta.selectionEnd = s + 1; }
    else if (PAIRS[e.key] && s === end && (!next || /[\s)\]};,]/.test(next))) { e.preventDefault(); insert(ta, e.key + PAIRS[e.key], 1); }
    else if (e.key === '}' && /^\s+$/.test(v.slice(v.lastIndexOf('\n', s - 1) + 1, s))) { const ls = v.lastIndexOf('\n', s - 1) + 1; e.preventDefault(); ta.setSelectionRange(ls, s); insert(ta, ' '.repeat(Math.max(0, s - ls - 4)) + '}'); }
    else if (e.key === 'Backspace' && s === end && s > 0 && PAIRS[v[s - 1]] === next) { e.preventDefault(); ta.setSelectionRange(s - 1, s + 1); insert(ta, ''); try { document.execCommand('delete'); } catch (x) { /* уже удалено */ } }
  });
  document.querySelectorAll('.keys button').forEach(b => {
    b.addEventListener('pointerdown', e => e.preventDefault());
    b.addEventListener('click', () => { const k = b.dataset.key; if (k === '→|') insert(ta, '    '); else if (PAIRS[k] && k !== '"') insert(ta, k + PAIRS[k], 1); else insert(ta, k); });
  });
  paint();
}

/* ---------- Claude на странице ---------- */
let sampleFn = null, aiAbort = null;
function initAI() {
  if (!window.claude || !window.claude.use) return;
  window.claude.use('sample').then(s => { sampleFn = s; if (s) document.documentElement.classList.add('ai'); });
}
async function ask(input, box) {
  if (!sampleFn) { box.textContent = 'ИИ-наставник доступен только на claude.ai для вошедших пользователей.'; return null; }
  if (aiAbort) aiAbort.abort();
  const ctl = aiAbort = new AbortController();
  box.classList.add('busy'); box.textContent = 'Думаю…';
  try {
    const r = await sampleFn(input, { signal: ctl.signal, cache: false, onText: ({ text }) => { box.textContent = text; } });
    box.innerHTML = md(r.text) + (r.truncated ? '<p class="muted">Ответ обрезан.</p>' : '');
    return r.text;
  } catch (e) {
    if (ctl.signal.aborted) return null;
    box.textContent = e && e.code === 'not_granted' ? 'Вы не разрешили странице обращаться к Claude.' : e && e.code === 'rate_limited' ? 'Лимит запросов к Claude исчерпан. Попробуйте позже.' : 'Не получилось получить ответ. Нажмите ещё раз.';
    return null;
  } finally { box.classList.remove('busy'); }
}
