/* JavaQuest, экраны и обработка действий. */
'use strict';
let route = { name: 'home', arg: '' };
let run = null;      /* текущий квиз */
let timer = null;    /* интервал таймера */
let snippets = [];   /* java-блоки открытого урока */
let taskUI = {};     /* подсказка, решение, результаты открытой задачи */
let flip = null;     /* колода карточек */
let chat = null;     /* диалог с ИИ-интервьюером */
let ui = { mod: 0, lvl: 0, status: 'all', search: '', topic: '' };
let pathOpen = null;

const NAV = [['home', 'Главная', 'home'], ['path', 'Карта курса', 'path'], ['tasks', 'Задачи', 'code'], ['sql', 'SQL', 'db'], ['projects', 'Проекты', 'bag'], ['train', 'Тренажёр', 'bolt'], ['interview', 'Собеседование', 'chat'], ['play', 'Песочница', 'play'], ['career', 'Карьера', 'bag'], ['profile', 'Профиль', 'user']];
const XP_TASK = [0, 20, 35, 60];
const LVL = ['', 'Лёгкая', 'Средняя', 'Сложная'];

function go(hash) { if (location.hash === '#' + hash) onHash(); else location.hash = hash; }
function onHash() {
  const h = (location.hash || '#home').slice(1);
  const m = /^(lesson|task|sql|project)-(.+)$/.exec(h);
  const next = m ? { name: m[1] === 'sql' ? 'sqltask' : m[1], arg: m[1] === 'lesson' ? m[2].replace('-', '.') : m[2] } : { name: h === 'more' || NAV.some(n => n[0] === h) ? h : 'home', arg: '' };
  if (next.name !== route.name || next.arg !== route.arg) { taskUI = {}; stopTimer(); run = null; flip = null; if (aiAbort) aiAbort.abort(); }
  route = next; render(); window.scrollTo(0, 0);
}
function rerender() { renderChrome(); if (!['task', 'play', 'sqltask', 'project'].includes(route.name) && !run && !chat && !flip) render(); }

function renderChrome() {
  const cur = { lesson: 'path', task: 'tasks', sqltask: 'sql', project: 'projects' }[route.name] || route.name;
  const links = NAV.map(([id, label, ic]) => '<a href="#' + id + '"' + (cur === id ? ' aria-current="page"' : '') + '>' + icon(ic) + '<span>' + label + '</span></a>').join('');
  $('#rail nav').innerHTML = links;
  const MAIN = [['home', 'Главная', 'home'], ['path', 'Курс', 'path'], ['tasks', 'Задачи', 'code'], ['interview', 'Собес', 'chat'], ['more', 'Ещё', 'more']];
  const tab = MAIN.some(x => x[0] === cur) ? cur : 'more';
  $('#tabbar').innerHTML = MAIN.map(([id, label, ic]) => '<a href="#' + id + '"' + (tab === id ? ' aria-current="page"' : '') + '>' + icon(ic) + '<span>' + label + '</span></a>').join('');
  const l = levelOf(S.xp), p = (S.xp - levelStart(l)) / (levelStart(l + 1) - levelStart(l));
  const chips = '<span class="chip fire" title="Дней подряд">' + icon('fire') + liveStreak() + '</span><span class="chip gem" title="Кристаллы">' + icon('gem') + S.gems + '</span><span class="chip" title="Опыт">' + S.xp + ' XP</span>';
  $('#top .chips').innerHTML = chips;
  $('#railstats').innerHTML = '<div class="chips">' + chips + '</div><div class="lvl"><b>Уровень ' + l + '</b><span>' + rank(l) + '</span></div><div class="meter hot"><b style="width:' + Math.round(p * 100) + '%"></b></div>';
}

const VIEWS = {};
function render() {
  renderChrome();
  const v = $('#view');
  v.className = 'v-' + route.name + (run ? ' v-quiz' : '');
  if (run) { v.innerHTML = quizView(); return; }
  v.innerHTML = VIEWS[route.name]();
  if (AFTER[route.name]) AFTER[route.name]();
}
const AFTER = {};

/* ---------- главная ---------- */
const nextLesson = () => LESSONS.find(l => !S.read[l.id]);
const nextTask = () => TASKS.filter(t => !S.solved[t.id]).sort((a, b) => a.m - b.m)[0];
function nextQuest() { for (const m of MODS) for (let qi = 0; qi < m.quests.length; qi++) if (!S.done[qkey(m, qi)]) return { m, qi }; return null; }
function dailyTask() { let h = 0; for (const c of dayStr()) h = (h * 31 + c.charCodeAt(0)) >>> 0; return TASKS[h % TASKS.length]; }
const lessonHash = l => 'lesson-' + l.id.replace('.', '-');
function ring(p, label, sub) {
  return '<div class="ring" style="--p:' + Math.min(1, p) + '"><div><b>' + label + '</b><span>' + sub + '</span></div></div>';
}
VIEWS.home = () => {
  const l = nextLesson(), t = nextTask(), q = nextQuest(), d = dailyTask(), lg = league();
  const due = dueCards().length, sq = (window.SQL_TASKS || []).find(x => !S.solved['sql-' + x.id]);
  const total = Math.round(MODIDS.reduce((s, m) => s + readiness(m), 0) / MODIDS.length * 100);
  const week = []; for (let i = 6; i >= 0; i--) { const k = dayShift(i), x = S.days[k] || 0; week.push('<i class="' + (x ? 'on' : '') + (i === 0 ? ' now' : '') + '" title="' + k + ': ' + x + ' XP">' + ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'][new Date(k + 'T12:00').getDay()] + '</i>'); }
  const step = (ic, kind, title, href, btn) => '<a class="step" href="#' + href + '">' + icon(ic) + '<span><small>' + kind + '</small><b>' + esc(title) + '</b></span><em>' + btn + '</em></a>';
  return '<h1>' + (S.xp ? 'С возвращением' : 'Начнём путь в Java') + '</h1>' +
    '<div class="home">' +
    '<section class="panel today">' + ring(todayXP() / S.goal, todayXP(), 'из ' + S.goal + ' XP') +
    '<div><h2>Цель на сегодня</h2><p class="muted">Серия: ' + liveStreak() + ' ' + plural(liveStreak(), 'день', 'дня', 'дней') + '. Заморозок: ' + S.freeze + '.</p><div class="week">' + week.join('') + '</div></div></section>' +
    '<section class="panel"><h2>План на сегодня</h2><div class="steps">' +
    (l ? step('path', 'Урок ' + l.id, l.t, lessonHash(l), 'Читать') : '') +
    (t ? step('code', 'Задача, ' + LVL[t.l].toLowerCase(), t.t, 'task-' + t.id, 'Решать') : '') +
    (sq ? step('db', 'SQL, ' + LVL[sq.l].toLowerCase(), sq.t, 'sql-' + sq.id, 'Решать') : '') +
    (q ? '<button class="step" data-act="quest" data-m="' + q.m.id + '" data-q="' + q.qi + '">' + icon('bolt') + '<span><small>Квиз, модуль ' + q.m.id + '</small><b>' + esc(q.m.quests[q.qi].title) + '</b></span><em>Играть</em></button>' : '') +
    (due ? step('chat', 'Карточки к собеседованию', 'Колода на сегодня: ' + Math.min(12, due) + ' ' + plural(Math.min(12, due), 'вопрос', 'вопроса', 'вопросов'), 'interview', 'Открыть') : '') +
    '</div></section>' +
    '<section class="panel daily"><h2>Задача дня</h2><p><b>' + esc(d.t) + '</b><br><span class="muted">' + esc(modTitle(d.m)) + '</span></p>' +
    (S.daily === dayStr() ? '<span class="tag ok">Выполнена</span>' : '<a class="btn primary" href="#task-' + d.id + '">Решить за +30 XP</a>') + '</section>' +
    '<section class="panel"><h2>Личная лига: ' + lg.name + '</h2><p class="muted">За 7 дней ' + lg.xp + ' XP' + (lg.next ? '. До лиги «' + lg.next[1] + '» ещё ' + (lg.next[0] - lg.xp) + '.' : '. Это высшая лига.') + '</p><div class="meter hot"><b style="width:' + (lg.next ? Math.round(lg.xp / lg.next[0] * 100) : 100) + '%"></b></div>' +
    '<div class="counts"><div><b>' + nRead() + '</b><span>из ' + LESSONS.length + ' уроков</span></div><div><b>' + nSolved() + '</b><span>из ' + TASKS.length + ' задач</span></div><div><b>' + nCorrect() + '</b><span>верных ответов</span></div></div></section>' +
    '<section class="panel wide"><h2>Прогресс по модулям курса: ' + total + '%</h2><div class="bars">' +
    MODIDS.map(m => { const p = Math.round(readiness(m) * 100); return '<a href="#path" data-act="openmod" data-m="' + m + '" style="--h:' + hue(m) + '"><span>' + esc(modTitle(m)) + '</span><i><b style="width:' + p + '%"></b></i><em>' + p + '%</em></a>'; }).join('') +
    '</div></section></div>';
};

/* ---------- карта курса ---------- */
function moduleBody(id) {
  const th = THEORY.find(m => m.id === id), qm = MODS.find(m => m.id === id), ts = TASKS.filter(t => t.m === id);
  let h = '';
  if (th) h += '<h3>Уроки</h3><ol class="stations">' + th.lessons.map(l => '<li class="' + (S.read[l.id] ? 'done' : '') + '"><a href="#' + lessonHash(l) + '">' + inl(l.t) + '</a></li>').join('') + '</ol>';
  if (qm) h += '<h3>Квизы</h3><div class="quests">' + qm.quests.map((qu, qi) => { const d = S.done[qkey(qm, qi)]; return '<button data-act="quest" data-m="' + id + '" data-q="' + qi + '"><span>' + esc(qu.title) + '</span><em>' + (d ? '★'.repeat(d.stars) + '☆'.repeat(3 - d.stars) : qu.qs.length + ' вопр.') + '</em></button>'; }).join('') + '</div>';
  if (ts.length) h += '<h3>Задачи с кодом</h3><div class="pills">' + ts.map(t => '<a href="#task-' + t.id + '" class="l' + t.l + (S.solved[t.id] ? ' done' : '') + '">' + (S.solved[t.id] ? icon('check') : '') + esc(t.t) + '</a>').join('') + '</div>';
  if (th && th.self.length) h += '<h3>Проверь себя</h3><ul class="self">' + th.self.map(s => '<li>' + inl(s) + '</li>').join('') + '</ul>';
  return h;
}
function searchResults(q) {
  const s = q.trim().toLowerCase(); if (s.length < 2) return '';
  const hits = LESSONS.filter(l => (l.t + ' ' + l.md).toLowerCase().includes(s)).sort((a, b) => b.t.toLowerCase().includes(s) - a.t.toLowerCase().includes(s)).slice(0, 12);
  return hits.length ? hits.map(l => '<a href="#' + lessonHash(l) + '"><b>' + l.id + '</b> ' + inl(l.t) + '</a>').join('') : '<p class="muted">В уроках такого нет.</p>';
}
VIEWS.path = () => {
  if (pathOpen === null) { const l = nextLesson(); pathOpen = l ? l.mod : MODIDS[0]; }
  return '<h1>Карта курса</h1><input id="search" type="search" placeholder="Поиск по урокам: HashMap, транзакция, record" value="' + esc(ui.search) + '" aria-label="Поиск по урокам"><div id="hits" class="hits">' + searchResults(ui.search) + '</div>' +
    '<div class="metro">' + MODIDS.map(id => {
      const open = pathOpen === id, p = Math.round(readiness(id) * 100);
      return '<section class="line' + (open ? ' open' : '') + '" style="--h:' + hue(id) + '"><button class="head" data-act="mod" data-m="' + id + '" aria-expanded="' + open + '"><i>' + id + '</i><span><b>' + esc(modTitle(id)) + '</b><small>' +
        LESSONS.filter(l => l.mod === id).length + ' уроков, ' + TASKS.filter(t => t.m === id).length + ' задач, ' + p + '% освоено</small></span></button>' + (open ? '<div class="body">' + moduleBody(id) + '</div>' : '') + '</section>';
    }).join('') + '</div>';
};
AFTER.path = () => { $('#search').addEventListener('input', e => { ui.search = e.target.value; $('#hits').innerHTML = searchResults(ui.search); }); };

/* ---------- урок ---------- */
VIEWS.lesson = () => {
  const i = LESSONS.findIndex(l => l.id === route.arg);
  if (i < 0) return '<h1>Урок не найден</h1><a href="#path">К карте курса</a>';
  const l = LESSONS[i], prev = LESSONS[i - 1], next = LESSONS[i + 1];
  snippets = [];
  const rel = TASKS.filter(t => t.m === l.mod && !S.solved[t.id]).slice(0, 3);
  return '<article class="lesson" style="--h:' + hue(l.mod) + '"><p class="crumb"><a href="#path" data-act="openmod" data-m="' + l.mod + '">Модуль ' + l.mod + '. ' + esc(modTitle(l.mod)) + '</a></p><h1>' + inl(l.t) + '</h1>' +
    md(l.md, snippets) +
    '<div class="aibox needs-ai"><h2>Спроси наставника по этому уроку</h2><div class="row"><button class="btn" data-act="ai-simple">Объясни проще</button><button class="btn" data-act="ai-example">Пример из реальной работы</button></div><form id="askform" class="row"><input id="askq" placeholder="Свой вопрос по уроку" aria-label="Свой вопрос по уроку"><button class="btn">Спросить</button></form><div id="aiout" class="aiout" aria-live="polite"></div></div>' +
    '<div class="row end"><button class="btn primary" data-act="read" data-id="' + l.id + '">' + (S.read[l.id] ? 'Дальше' : 'Изучил, +10 XP') + '</button></div>' +
    (rel.length ? '<h2>Закрепи кодом</h2><div class="pills">' + rel.map(t => '<a href="#task-' + t.id + '" class="l' + t.l + '">' + esc(t.t) + '</a>').join('') + '</div>' : '') +
    '<div class="pager">' + (prev ? '<a href="#' + lessonHash(prev) + '">← ' + inl(prev.t) + '</a>' : '<span></span>') + (next ? '<a href="#' + lessonHash(next) + '">' + inl(next.t) + ' →</a>' : '') + '</div></article>';
};
function lessonAsk(q) {
  const l = LESSONS.find(x => x.id === route.arg);
  ask('Ты наставник по Java для начинающего разработчика. Отвечай по-русски, коротко и по делу, с небольшим примером кода, если он помогает.\n\nТема урока «' + l.t + '»:\n' + l.md.slice(0, 6000) + '\n\nЗапрос ученика: ' + q, $('#aiout'));
}
AFTER.lesson = () => { $('#askform').addEventListener('submit', e => { e.preventDefault(); const q = $('#askq').value.trim(); if (q) lessonAsk(q); }); };

/* ---------- задачи ---------- */
function taskRows() {
  const list = TASKS.filter(t => (!ui.mod || t.m === ui.mod) && (!ui.lvl || t.l === ui.lvl) && (ui.status === 'all' || (ui.status === 'done') === !!S.solved[t.id])).sort((a, b) => a.m - b.m || (a.series || '').localeCompare(b.series || '') || (a.step || 0) - (b.step || 0) || a.l - b.l);
  if (!list.length) return '<p class="muted">Под эти фильтры задач нет.</p>';
  return list.map(t => '<a class="trow' + (S.solved[t.id] ? ' done' : '') + '" href="#task-' + t.id + '" style="--h:' + hue(t.m) + '"><i>' + (S.solved[t.id] ? icon('check') : '') + '</i><span><b>' + esc(t.t) + '</b><small>' + esc(modTitle(t.m)) + '</small></span><em class="tag l' + t.l + '">' + LVL[t.l] + '</em><em class="xp">' + XP_TASK[t.l] + ' XP</em></a>').join('');
}
VIEWS.more = () => '<h1>Ещё разделы</h1><div class="modes">' + NAV.filter(n => !['home', 'path', 'tasks', 'interview'].includes(n[0])).map(([id, label, ic]) => '<a class="mode" href="#' + id + '">' + icon(ic) + '<b>' + label + '</b><span>' + (NAVINFO[id] || '') + '</span></a>').join('') + '</div>';
const NAVINFO = { projects: '11 проектов: тикеты, ревью, защита', train: 'Вопросы с генератором, блиц и работа над ошибками', sql: 'Запросы с собеседований на настоящей базе', play: 'Запустите любой свой код', career: 'Чек-лист, резюме, поиск работы', profile: 'Опыт, серия дней, значки, настройки' };
VIEWS.tasks = () => {
  const mods = [...new Set(TASKS.map(t => t.m))].sort((a, b) => a - b);
  const opt = (v, label, cur) => '<option value="' + v + '"' + (String(cur) === String(v) ? ' selected' : '') + '>' + esc(label) + '</option>';
  return '<h1>Задачи с автопроверкой</h1><p class="muted">Решено ' + nSolved() + ' из ' + TASKS.length + '. Пишите код, нажимайте «Проверить», тесты покажут, что не так.</p>' +
    '<div class="filters"><select id="fmod" aria-label="Модуль">' + opt(0, 'Все модули', ui.mod) + mods.map(m => opt(m, m + '. ' + modTitle(m), ui.mod)).join('') + '</select>' +
    '<select id="flvl" aria-label="Сложность">' + opt(0, 'Любая сложность', ui.lvl) + [1, 2, 3].map(l => opt(l, LVL[l], ui.lvl)).join('') + '</select>' +
    '<select id="fst" aria-label="Статус">' + opt('all', 'Все', ui.status) + opt('todo', 'Нерешённые', ui.status) + opt('done', 'Решённые', ui.status) + '</select></div><div id="rows" class="rows">' + taskRows() + '</div>';
};
AFTER.tasks = () => {
  const upd = () => { ui.mod = +$('#fmod').value; ui.lvl = +$('#flvl').value; ui.status = $('#fst').value; $('#rows').innerHTML = taskRows(); };
  ['#fmod', '#flvl', '#fst'].forEach(s => $(s).addEventListener('change', upd));
};

const draft = t => S.code[t.id] !== undefined ? S.code[t.id] : t.starter;
VIEWS.task = () => {
  const t = TASK[route.arg];
  if (!t) return '<h1>Задача не найдена</h1><a href="#tasks">Ко всем задачам</a>';
  const ex = t.out ? '<h3>Ожидаемый вывод</h3><pre class="code plain">' + esc(t.expect) + '</pre>'
    : '<h3>Примеры</h3><table class="ex"><thead><tr><th>Вызов</th><th>Результат</th></tr></thead><tbody>' + t.tests.slice(0, 3).map(([a, b]) => '<tr><td><code>' + esc(a) + '</code></td><td><code>' + esc(b) + '</code></td></tr>').join('') + '</tbody></table>';
  return '<p class="crumb">' + (t.id.startsWith('prj-') ? '<a href="#project-' + t.id.split('-')[1] + '">← К проекту</a> · ' : '') + '<a href="#tasks">Все задачи</a> / ' + esc(modTitle(t.m)) + '</p>' +
    '<div class="work"><section class="brief"><h1>' + esc(t.t) + '</h1><p><span class="tag l' + t.l + '">' + LVL[t.l] + '</span> <span class="tag">' + XP_TASK[t.l] + ' XP</span>' + (S.solved[t.id] ? ' <span class="tag ok">Решена</span>' : '') + '</p><p>' + inl(t.d) + '</p>' + ex +
    '<div class="row"><button class="btn" data-act="hint">Подсказка</button><button class="btn" data-act="solution">Решение</button></div><div id="help" aria-live="polite"></div></section>' +
    '<section class="bench">' + editorHtml(draft(t), 'Решение задачи «' + t.t + '»') +
    '<div class="row"><button class="btn primary" data-act="check">Проверить</button>' + (t.out ? '' : '<button class="btn" data-act="runcode">Запустить</button>') + '<button class="btn ghost" data-act="restore">Сначала</button>' + (t.step > 1 ? '<button class="btn" data-act="prevcode">Взять мой код прошлого шага</button>' : '') + '<span class="muted hintkey">Ctrl + Enter</span></div>' +
    '<div id="results" aria-live="polite"></div>' +
    '<div class="aibox needs-ai"><div class="row"><b>Наставник</b><button class="btn sm" data-act="ai-nudge">Намекни</button><button class="btn sm" data-act="ai-why">Почему не работает?</button><button class="btn sm" data-act="ai-review">Оцени мой код</button></div><div id="aiout" class="aiout" aria-live="polite"></div></div>' +
    '</section></div>';
};
AFTER.task = () => {
  const t = TASK[route.arg]; if (!t) return;
  bindEditor(v => { S.code[t.id] = v; save(); }, () => checkTask());
};
function checkTask() {
  const t = TASK[route.arg], src = $('#src').value, box = $('#results');
  let rows = [], error = null;
  if (t.out) {
    const r = MiniJava.run(src);
    error = r.error;
    const ok = !r.error && r.out.trimEnd() === t.expect.trimEnd();
    rows.push({ ok, html: '<div class="io"><div><small>Ожидался вывод</small><pre>' + esc(t.expect) + '</pre></div><div><small>Ваш вывод</small><pre>' + esc(r.out || '(пусто)') + '</pre></div></div>' });
  } else {
    for (const [snip, want] of t.tests) {
      const r = MiniJava.evalTest(src, snip);
      if (r.error && (r.error.kind === 'compile' || r.error.kind === 'unsupported')) { error = r.error; rows = []; break; }
      const ok = r.value === want;
      rows.push({ ok, snip, want, got: r.error ? r.error.message : r.thrown && !ok ? r.thrown.message : r.value, out: r.out });
    }
  }
  const passed = rows.filter(r => r.ok).length, all = !error && rows.length > 0 && passed === rows.length;
  taskUI.fail = error ? error.message : all ? '' : rows.filter(r => !r.ok).map(r => r.snip ? r.snip + ' → ожидалось ' + r.want + ', получено ' + r.got : 'вывод не совпал').slice(0, 3).join('\n');
  let h = '';
  if (error) h = '<div class="verdict bad"><b>' + (error.kind === 'compile' ? 'Ошибка компиляции' : error.kind === 'exception' ? 'Программа упала' : 'Не получилось запустить') + '</b><pre>' + esc(error.message) + '</pre></div>';
  if (!error || (t.out && rows.length)) {
    h += '<div class="verdict ' + (all ? 'good' : 'bad') + '"><b>' + (all ? 'Все тесты пройдены' : t.out ? 'Вывод не совпал' : 'Пройдено ' + passed + ' из ' + rows.length) + '</b></div>' +
      rows.map((r, i) => r.html ? r.html : '<details class="test ' + (r.ok ? 'good' : 'bad') + '"' + (!r.ok && rows.findIndex(x => !x.ok) === i ? ' open' : '') + '><summary>' + (r.ok ? '✓' : '✗') + ' Тест ' + (i + 1) + '</summary><dl><dt>Вызов</dt><dd><code>' + esc(r.snip) + '</code></dd><dt>Ожидалось</dt><dd><code>' + esc(r.want) + '</code></dd><dt>Получено</dt><dd><code>' + esc(r.got === null || r.got === '' ? '(пусто)' : r.got) + '</code></dd>' + (r.out ? '<dt>Консоль</dt><dd><pre>' + esc(r.out) + '</pre></dd>' : '') + '</dl></details>').join('');
  }
  if (all) h += solved(t);
  box.innerHTML = h;
  box.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}
function solved(t) {
  let msg = '';
  if (!S.solved[t.id]) {
    S.solved[t.id] = Date.now();
    const xp = S.peeked[t.id] ? Math.round(XP_TASK[t.l] / 2) : XP_TASK[t.l];
    gain(xp, t.l * 2); msg = '+' + xp + ' XP, +' + t.l * 2 + ' ' + plural(t.l * 2, 'кристалл', 'кристалла', 'кристаллов');
  }
  if (dailyTask().id === t.id && S.daily !== dayStr()) { S.daily = dayStr(); gain(30, 5); msg += ' Задача дня: +30 XP.'; }
  const nx = (t.series && TASK['s-' + t.series + '-' + (t.step + 1)]) || TASKS.filter(x => !S.solved[x.id]).sort((a, b) => (a.m < t.m) - (b.m < t.m) || a.m - b.m)[0];
  return '<div class="win">' + (msg ? '<span>' + esc(msg) + '</span>' : '') + (nx ? '<a class="btn primary" href="#task-' + nx.id + '">Следующая задача</a>' : '<b>Все задачи решены</b>') + '</div>';
}
function runFree() {
  const r = MiniJava.run($('#src').value), box = $('#results');
  const noMain = r.error && /main/.test(r.error.message);
  box.innerHTML = noMain ? '<p class="muted">В коде нет метода main, запускать нечего. Нажмите «Проверить»: тесты сами вызовут ваши методы.</p>' : consoleHtml(r);
}
const consoleHtml = r => '<pre class="console">' + esc(r.out || (r.error ? '' : '(программа ничего не вывела)')) + (r.error ? '<span class="err">' + esc(r.error.message) + '</span>' : '') + '</pre>';
function taskAsk(mode) {
  const t = TASK[route.arg];
  const want = { nudge: 'Дай один наводящий намёк, не показывая готовое решение и не переписывая мой код.', why: 'Объясни, почему мой код не проходит проверку. Укажи на конкретное место, но не пиши решение целиком.', review: 'Оцени мой код как на ревью: корректность, граничные случаи, сложность по времени, читаемость. Дай оценку от 1 до 10 и до трёх улучшений.' }[mode];
  ask('Ты наставник по Java, отвечаешь по-русски и коротко.\nЗадача: ' + t.t + '. ' + t.d + '\n\nМой код:\n```java\n' + $('#src').value.slice(0, 5000) + '\n```\n' + (taskUI.fail ? '\nРезультат проверки:\n' + taskUI.fail + '\n' : '') + '\n' + want + '\nКод запускается в учебном интерпретаторе, не в настоящей JVM.', $('#aiout'));
}

/* ---------- песочница ---------- */
const EXAMPLES = {
  'Привет, мир': 'public class Main {\n    public static void main(String[] args) {\n        System.out.println("Привет, Java!");\n    }\n}\n',
  'Коллекции': 'var stock = new HashMap<String, Integer>();\nstock.put("кофе", 3);\nstock.merge("кофе", 2, Integer::sum);\nstock.putIfAbsent("чай", 7);\nfor (var e : stock.entrySet()) {\n    System.out.println(e.getKey() + ": " + e.getValue());\n}\n',
  'Stream API': 'record Order(String city, int total) {}\n\nvar orders = List.of(new Order("Омск", 500), new Order("Уфа", 900), new Order("Омск", 300));\nvar byCity = orders.stream()\n    .collect(Collectors.groupingBy(Order::city, TreeMap::new, Collectors.summingInt(Order::total)));\nSystem.out.println(byCity);\n',
  'ООП': 'abstract class Animal {\n    abstract String sound();\n}\nclass Dog extends Animal {\n    String sound() { return "гав"; }\n}\nclass Cat extends Animal {\n    String sound() { return "мяу"; }\n}\n\nfor (Animal a : List.of(new Dog(), new Cat())) {\n    System.out.println(a.sound());\n}\n',
  'sealed и switch': 'sealed interface Shape {}\nrecord Circle(double r) implements Shape {}\nrecord Square(double side) implements Shape {}\n\nstatic double area(Shape s) {\n    return switch (s) {\n        case Circle c -> Math.PI * c.r() * c.r();\n        case Square q -> q.side() * q.side();\n    };\n}\n\nSystem.out.printf("%.2f%n", area(new Circle(2)));\n'
};
VIEWS.play = () => '<h1>Песочница</h1><p class="muted">Пишите классы, методы или просто инструкции без main. Это учебный интерпретатор: потоки, файлы, ввод с клавиатуры, java.time и BigDecimal здесь не работают, и часть ошибок компиляции он не заметит.</p>' +
  '<div class="filters"><select id="example" aria-label="Примеры"><option value="">Вставить пример</option>' + Object.keys(EXAMPLES).map(k => '<option>' + k + '</option>').join('') + '</select></div>' +
  '<section class="bench">' + editorHtml(S.play || EXAMPLES['Привет, мир']) + '<div class="row"><button class="btn primary" data-act="playrun">Запустить</button><span class="muted hintkey">Ctrl + Enter</span></div><div id="results" aria-live="polite"></div>' +
  '<div class="aibox needs-ai"><div class="row"><b>Наставник</b><button class="btn sm" data-act="ai-explain">Объясни этот код</button></div><div id="aiout" class="aiout" aria-live="polite"></div></div></section>';
const playRun = () => { $('#results').innerHTML = consoleHtml(MiniJava.run($('#src').value)); };
AFTER.play = () => {
  bindEditor(v => { S.play = v; save(); }, playRun);
  $('#example').addEventListener('change', e => { if (EXAMPLES[e.target.value]) { S.play = EXAMPLES[e.target.value]; save(); render(); } });
};

/* ---------- квизы ---------- */
const TYPE = { mcq: 'Вопрос с собеседования', out: 'Что выведет код', case: 'Задача с реальной работы', order: 'Расставь по порядку', bug: 'Найди ошибку', review: 'Код-ревью', log: 'Разбор лога', multi: 'Несколько вариантов' };
VIEWS.train = () => {
  const n = S.mistakes.filter(id => Q[id]).length;
  return '<h1>Тренажёр</h1><div class="modes">' +
    '<button data-act="gen"><b>Что выведет код: без конца</b><span>Каждый раз новые числа и строки. 10 вопросов в раунде.</span></button>' +
    '<button data-act="blitz"><b>Блиц</b><span>15 случайных вопросов из всего курса, по 30 секунд.</span></button>' +
    '<button data-act="mistakes"' + (n ? '' : ' disabled') + '><b>Работа над ошибками</b><span>' + (n ? n + ' ' + plural(n, 'вопрос', 'вопроса', 'вопросов') + ' к повторению' : 'Ошибок пока нет') + '</span></button></div>' +
    MODS.map(m => '<section class="panel" style="--h:' + hue(m.id) + '"><h2><i class="dot"></i>' + esc(m.title) + '</h2><div class="quests">' + m.quests.map((qu, qi) => { const d = S.done[qkey(m, qi)]; return '<button data-act="quest" data-m="' + m.id + '" data-q="' + qi + '"><span>' + esc(qu.title) + '</span><em>' + (d ? '★'.repeat(d.stars) + '☆'.repeat(3 - d.stars) : qu.qs.length + ' вопр.') + '</em></button>'; }).join('') + '</div></section>').join('');
};
function prep(q) {
  if (q.t === 'order') return { q, items: shuffle(q.items.map((t, i) => ({ t, i }))), picked: [] };
  if (q.t === 'multi') return { q, opts: shuffle(q.o.map((t, i) => ({ t, ok: q.ok.includes(i) }))), chosen: new Set() };
  return { q, opts: shuffle(q.o.map((t, i) => ({ t, ok: i === 0 }))) };
}
function startRun(cfg) {
  stopTimer();
  run = Object.assign({ i: 0, correct: 0, wrong: 0, xp: 0, combo: 0, sec: 0 }, cfg);
  nextQ();
}
function nextQ() {
  stopTimer();
  if (run.i >= run.list.length) return finishRun();
  run.cur = prep(run.list[run.i]); run.answered = false; run.sel = null; run.timeout = false;
  render(); window.scrollTo(0, 0);
  if (run.sec) startTimer(run.sec);
}
function stopTimer() { if (timer) { clearInterval(timer); timer = null; } }
function startTimer(sec) {
  const t0 = Date.now();
  timer = setInterval(() => {
    const el = $('.timer b'); if (!el) return;
    const left = 1 - (Date.now() - t0) / (sec * 1000);
    el.style.width = Math.max(0, left * 100) + '%';
    if (left <= 0) { stopTimer(); if (run && !run.answered) answer(false, true); }
  }, 200);
}
function answer(ok, timeout) {
  if (run.answered) return;
  stopTimer(); run.answered = true; run.timeout = !!timeout; run.ok = ok;
  const q = run.cur.q;
  let xp = 0;
  if (ok) {
    run.correct++; run.combo++; S.bestCombo = Math.max(S.bestCombo, run.combo);
    if (q.id) { const seen = S.stats[q.id] && S.stats[q.id].c; xp = seen ? 2 : q.t === 'case' ? 15 : 10; if (q.t === 'case' && !seen) S.casesSolved++; } else xp = 4;
  } else { run.wrong++; run.combo = 0; }
  if (q.id) {
    const st = S.stats[q.id] || (S.stats[q.id] = { c: 0, w: 0, last: false });
    if (ok) { st.c++; st.last = true; const k = S.mistakes.indexOf(q.id); if (k >= 0) { S.mistakes.splice(k, 1); S.fixed++; } }
    else { st.w++; st.last = false; if (!S.mistakes.includes(q.id)) S.mistakes.push(q.id); }
  }
  run.xp += xp;
  if (xp) gain(xp, 0); else { touchDay(); save(); }
  render();
  const nb = $('#nextBtn'); if (nb) { nb.focus({ preventScroll: true }); nb.scrollIntoView({ block: 'nearest' }); }
}
function finishRun() {
  stopTimer(); run.finished = true;
  if (run.key) {
    const stars = run.wrong === 0 ? 3 : run.wrong <= 1 ? 2 : run.correct >= run.list.length / 2 ? 1 : 0;
    run.stars = stars;
    if (stars) { const prev = S.done[run.key]; S.done[run.key] = { stars: Math.max(stars, prev ? prev.stars : 0) }; const bonus = prev ? 5 : 20 + 10 * stars; run.xp += bonus; gain(bonus, prev ? 0 : stars); }
  }
  if (run.kind === 'mock') S.best.interview = Math.max(S.best.interview, run.correct);
  checkBadges(); save(); render(); window.scrollTo(0, 0);
}
function quizView() {
  const r = run;
  if (r.finished) {
    const p = r.correct / r.list.length;
    return '<div class="panel result"><div class="big">' + r.correct + ' из ' + r.list.length + '</div><h1>' + (r.key && !r.stars ? 'Квиз пока не зачтён' : p >= 0.8 ? 'Сильный результат' : p >= 0.5 ? 'Неплохо, есть что подтянуть' : 'Стоит повторить тему') + '</h1>' +
      (r.stars ? '<p class="stars">' + '★'.repeat(r.stars) + '☆'.repeat(3 - r.stars) + '</p>' : '') + '<p class="muted">+' + r.xp + ' XP за раунд.' + (r.wrong && r.list[0].id ? ' Ошибки попали в «Работу над ошибками».' : '') + '</p><div class="row center"><button class="btn primary" data-act="again">Ещё раунд</button><button class="btn" data-act="quit">Выйти</button></div></div>';
  }
  const c = r.cur, q = c.q;
  let h = '<div class="qhead"><button class="x" data-act="quit" aria-label="Выйти">×</button><div class="meter"><b style="width:' + Math.round(r.i / r.list.length * 100) + '%"></b></div><span class="chip">' + (r.i + 1) + ' / ' + r.list.length + '</span></div>' +
    (r.sec ? '<div class="timer"><b></b></div>' : '') + '<div class="panel"><span class="tag">' + (TYPE[q.t] || 'Вопрос') + '</span><p class="qtext">' + inl(q.q) + '</p>' + (q.code ? '<pre class="code"><code>' + (!q.lang || q.lang === 'java' ? hl(q.code) : esc(q.code)) + '</code></pre>' : '');
  if (q.t === 'order') {
    h += '<ol class="slots">' + c.items.map((_, i) => { const k = c.picked[i]; if (k === undefined) return '<li></li>'; return '<li class="' + (r.answered ? (c.items[k].i === i ? 'good' : 'bad') : '') + '"><button data-act="unpick" data-i="' + i + '"' + (r.answered ? ' disabled' : '') + '>' + esc(c.items[k].t) + '</button></li>'; }).join('') + '</ol><div class="opts">' +
      c.items.map((it, k) => c.picked.includes(k) || r.answered ? '' : '<button class="opt" data-act="pick" data-i="' + k + '">' + esc(it.t) + '</button>').join('') + '</div>';
  } else {
    h += '<div class="opts">' + c.opts.map((o, k) => {
      let cls = 'opt';
      if (r.answered) { if (o.ok) cls += ' good'; else if (r.sel === k || (c.chosen && c.chosen.has(k))) cls += ' bad'; } else if (c.chosen && c.chosen.has(k)) cls += ' on';
      return '<button class="' + cls + '" data-act="opt" data-i="' + k + '"' + (r.answered ? ' disabled' : '') + '><kbd>' + (k + 1) + '</kbd><span>' + esc(o.t) + '</span></button>';
    }).join('') + '</div>' + (q.t === 'multi' && !r.answered ? '<button class="btn primary" data-act="multi">Ответить</button>' : '');
  }
  h += '</div>';
  if (r.answered) h += '<div class="feedback ' + (r.ok ? 'good' : 'bad') + '" role="status"><h2>' + (r.ok ? 'Верно' : r.timeout ? 'Время вышло' : 'Неверно') + '</h2><p>' + inl(q.e) + '</p>' +
    (q.t === 'order' && !r.ok ? '<p><b>Правильный порядок:</b> ' + q.items.map((t, i) => (i + 1) + '. ' + esc(t)).join('; ') + '</p>' : '') +
    '<div class="row end">' + (q.r && LESSONS.some(l => l.id === q.r) ? '<a href="#lesson-' + q.r.replace('.', '-') + '">Повторить урок ' + q.r + '</a>' : '') + '<button class="btn primary" id="nextBtn" data-act="next">' + (r.i + 1 < r.list.length ? 'Дальше' : 'Завершить') + '</button></div></div>';
  return h;
}
function startQuest(mid, qi) {
  const m = MODS.find(x => x.id === mid), qu = m.quests[qi];
  startRun({ kind: 'quest', key: qkey(m, qi), list: shuffle(qu.qs), again: () => startQuest(mid, qi) });
}
const pool = () => Object.values(Q);
function startMock() { startRun({ kind: 'mock', list: shuffle(pool().filter(q => q.t !== 'order')).slice(0, 15), sec: 45, again: startMock }); }
function startBlitz() { startRun({ kind: 'blitz', list: shuffle(pool().filter(q => q.t !== 'order' && q.t !== 'case')).slice(0, 15), sec: 30, again: startBlitz }); }
function startGen() { startRun({ kind: 'gen', list: window.generate(10), again: startGen }); }
function startMistakes() { const list = shuffle(S.mistakes.filter(id => Q[id])).slice(0, 10).map(id => Q[id]); if (list.length) startRun({ kind: 'mistakes', list, again: () => { startMistakes(); if (run && run.finished) { run = null; render(); } } }); }

/* ---------- собеседование ---------- */
const CARD = CARDS.map((c, i) => Object.assign({ id: 'c' + c.k }, c));
const BOXES = [0, 1, 3, 7, 21];
const dueCards = topic => CARD.filter(c => (!topic || c.topic === topic) && (!S.cards[c.id] || S.cards[c.id].due <= dayStr()));
function startCards(topic) {
  const due = dueCards(topic), repeat = due.filter(c => S.cards[c.id]), fresh = due.filter(c => !S.cards[c.id]);
  let list = [...shuffle(repeat), ...shuffle(fresh)].slice(0, 12);
  if (!list.length) list = shuffle(CARD.filter(c => !topic || c.topic === topic)).slice(0, 12);
  flip = { list, i: 0, open: false, known: 0 }; render(); window.scrollTo(0, 0);
}
function gradeCard(ok) {
  const c = flip.list[flip.i], prev = S.cards[c.id] || { box: 0 };
  const box = ok ? Math.min(4, prev.box + 1) : 0;
  const d = new Date(); d.setDate(d.getDate() + BOXES[box]);
  const first = !prev.day || prev.day !== dayStr();
  S.cards[c.id] = { box, due: dayStr(d), day: dayStr() };
  if (ok) flip.known++;
  if (first) gain(2, 0); else save();
  flip.i++; flip.open = false; render();
}
VIEWS.interview = () => {
  if (flip) {
    if (flip.i >= flip.list.length) return '<div class="panel result"><div class="big">' + flip.known + ' из ' + flip.list.length + '</div><h1>Колода разобрана</h1><p class="muted">Что не вспомнили, вернётся сегодня же, остальное через несколько дней.</p><div class="row center"><button class="btn primary" data-act="cards">Ещё колода</button><button class="btn" data-act="cards-exit">Готово</button></div></div>';
    const c = flip.list[flip.i];
    return '<div class="qhead"><button class="x" data-act="cards-exit" aria-label="Закрыть">×</button><div class="meter"><b style="width:' + Math.round(flip.i / flip.list.length * 100) + '%"></b></div><span class="chip">' + (flip.i + 1) + ' / ' + flip.list.length + '</span></div>' +
      '<div class="panel flash"><span class="tag">' + esc(c.topic) + '</span><p class="qtext">' + inl(c.q) + '</p>' + (flip.open ? '<div class="answer">' + md(c.a) + '</div><div class="row center"><button class="btn" data-act="card-no">Не вспомнил</button><button class="btn primary" data-act="card-yes">Знал</button></div>' : '<p class="muted">Ответьте вслух, потом откройте эталон.</p><button class="btn primary" data-act="card-open">Показать ответ</button>') + '</div>';
  }
  const topics = [...new Set(CARD.map(c => c.topic))];
  return '<h1>Подготовка к собеседованию</h1><div class="modes">' +
    '<button data-act="mock"><b>Пробное интервью</b><span>15 вопросов, 45 секунд на каждый. Рекорд: ' + S.best.interview + ' из 15.</span></button>' +
    '<button data-act="livecode"><b>Live coding</b><span>Случайная задача средней или высокой сложности. Решайте вслух, засеките 20 минут.</span></button></div>' +
    (CARD.length ? '<section class="panel"><h2>Вопросы с разбором: ' + CARD.length + '</h2><p class="muted">Карточки с интервальным повторением: новых и ждущих повторения: ' + dueCards().length + '.</p><div class="row"><button class="btn primary" data-act="cards">Повторять всё</button></div><div class="pills">' +
      topics.map(t => '<button data-act="cards" data-topic="' + esc(t) + '">' + esc(t) + ' <small>' + CARD.filter(c => c.topic === t && S.cards[c.id] && S.cards[c.id].box > 0).length + '/' + CARD.filter(c => c.topic === t).length + '</small></button>').join('') + '</div></section>' : '') +
    '<section class="panel needs-ai"><h2>ИИ-интервьюер</h2><p class="muted">Задаёт вопросы по одному, разбирает ваши ответы своими словами и задаёт уточняющие, как живой интервьюер.</p>' +
    '<div class="row"><select id="ivtopic" aria-label="Тема интервью">' + ['Java Core и ООП', 'Коллекции и Stream API', 'Многопоточность', 'SQL, JPA и транзакции', 'Spring Boot и REST', 'Смешанное техническое', 'HR-интервью и рассказ о себе', 'System design для Junior'].map(t => '<option' + (ui.topic === t ? ' selected' : '') + '>' + t + '</option>').join('') + '</select><button class="btn primary" data-act="iv-start">' + (chat ? 'Начать заново' : 'Начать') + '</button></div>' +
    '<div class="chat" id="chat">' + (chat ? chat.map(m => '<div class="msg ' + m.role + '">' + md(m.content) + '</div>').join('') : '') + '</div>' +
    (chat ? '<form id="ivform"><textarea id="ivtext" rows="3" placeholder="Ваш ответ" aria-label="Ваш ответ"></textarea><div class="row end"><button class="btn primary">Ответить</button></div></form>' : '') + '</section>' +
    (CARD.length ? '' : '');
};
const ivSystem = () => 'Ты опытный технический интервьюер, проводишь собеседование на позицию Java Junior (Java 21 и 25, Spring Boot 3 и 4). Тема: ' + ui.topic + '. Говори по-русски. Задавай ровно один вопрос за раз. После ответа кандидата кратко разбери его: что верно, что упущено, оценка от 1 до 5, затем следующий или уточняющий вопрос. После восьмого вопроса дай итог: уровень, сильные стороны, что подучить. Не выдумывай за кандидата ответы.';
async function ivTurn() {
  const box = document.createElement('div'); box.className = 'msg assistant'; $('#chat').appendChild(box);
  const msgs = [{ role: 'user', content: ivSystem() + '\n\nЗдравствуйте, я готов.' }, ...chat.slice(-14)];
  while (msgs.length > 1 && msgs[1].role === 'user') msgs.splice(1, 1);
  const mine = chat, text = await ask(msgs, box);
  if (text && chat === mine) chat.push({ role: 'assistant', content: text });
}
AFTER.interview = () => {
  const f = $('#ivform'); if (!f) return;
  f.addEventListener('submit', e => {
    e.preventDefault(); const t = $('#ivtext').value.trim(); if (!t) return;
    if (chat.length && chat[chat.length - 1].role === 'user') chat[chat.length - 1].content = t; else chat.push({ role: 'user', content: t });
    const d = document.createElement('div'); d.className = 'msg user'; d.textContent = t; $('#chat').appendChild(d); $('#ivtext').value = '';
    gain(5, 0); ivTurn();
  });
};

/* ---------- карьера ---------- */
const CHECK = ['Есть GitHub с 2–3 аккуратными репозиториями и README', 'Итоговый проект запускается одной командой (Docker Compose)', 'В проекте есть тесты и CI', 'Резюме на одну страницу со стеком и результатами', 'Готов рассказ о себе на 2 минуты', 'Готов рассказ о проекте на 5 минут', 'Прошёл 3 пробных собеседования', 'Решил 50 задач в этом приложении', 'Составил список вопросов работодателю', 'Откликаюсь на вакансии каждый день'];
VIEWS.career = () => {
  const ex = window.EXTRAS || {};
  const done = CHECK.filter((_, i) => S.check[i]).length;
  return '<h1>Карьера: от учёбы до оффера</h1><section class="panel"><h2>Чек-лист кандидата: ' + done + ' из ' + CHECK.length + '</h2><div class="checks">' + CHECK.map((c, i) => '<label><input type="checkbox" id="ck' + i + '" data-ck="' + i + '"' + (S.check[i] ? ' checked' : '') + '><span>' + c + '</span></label>').join('') + '</div></section>' +
    ['Подготовка к собеседованию', 'Итоговый проект (недели 25–26)', 'Полезные ресурсы', 'О курсе'].filter(k => ex[k]).map(k => '<details class="panel doc"><summary>' + esc(k.replace(/ \(.*\)/, '')) + '</summary>' + md(ex[k]) + '</details>').join('');
};
AFTER.career = () => { document.querySelectorAll('[data-ck]').forEach(el => el.addEventListener('change', () => { S.check[el.dataset.ck] = el.checked; save(); render(); })); };

/* ---------- профиль ---------- */
VIEWS.profile = () => {
  const l = levelOf(S.xp);
  const cells = []; const offset = (new Date().getDay() + 6) % 7;
  for (let i = 15 * 7 + offset; i >= 0; i--) { const k = dayShift(i), x = S.days[k] || 0; cells.push('<i class="h' + (!x ? 0 : x < 30 ? 1 : x < 80 ? 2 : 3) + '" title="' + k + ': ' + x + ' XP"></i>'); }
  return '<h1>Уровень ' + l + ': ' + rank(l) + '</h1><p class="muted">' + S.xp + ' XP, до следующего уровня ' + (levelStart(l + 1) - S.xp) + '. ' + (syncState === 'ok' ? 'Прогресс синхронизируется между вашими устройствами.' : 'Прогресс хранится в этом браузере.') + '</p>' +
    '<section class="panel"><h2>Активность за 16 недель</h2><div class="heat">' + cells.join('') + '</div></section>' +
    '<section class="panel"><h2>Магазин</h2><div class="shop"><div><b>Заморозка серии</b><span class="muted">Спасает серию, если пропустить один день. У вас: ' + S.freeze + '.</span><button class="btn" data-act="buy-freeze"' + (S.gems < 20 || S.freeze >= 3 ? ' disabled' : '') + '>' + icon('gem') + ' 20</button></div>' +
    '<div><b>Цель на день</b><span class="muted">Сколько XP набирать ежедневно.</span><select id="goal" aria-label="Цель на день">' + [30, 60, 100, 150, 250].map(g => '<option value="' + g + '"' + (S.goal === g ? ' selected' : '') + '>' + g + ' XP</option>').join('') + '</select></div></div></section>' +
    '<section class="panel"><h2>Награды: ' + BADGES.filter(b => S.badges[b[0]]).length + ' из ' + BADGES.length + '</h2><div class="badges">' + BADGES.map(([id, t, d]) => '<div class="' + (S.badges[id] ? 'got' : '') + '">' + icon('star') + '<b>' + t + '</b><small>' + d + '</small></div>').join('') + '</div></section>' +
    '<section class="panel"><h2>Перенос прогресса</h2><textarea id="dump" rows="3" placeholder="Нажмите «Показать», чтобы получить код прогресса, или вставьте сюда свой и нажмите «Загрузить»" aria-label="Код прогресса"></textarea><div class="row"><button class="btn" data-act="export">Показать и скопировать</button><button class="btn" data-act="import">Загрузить</button><button class="btn ghost" data-act="wipe">Сбросить прогресс</button></div></section>';
};
AFTER.profile = () => { $('#goal').addEventListener('change', e => { S.goal = +e.target.value; save(); renderChrome(); }); };

/* ---------- действия ---------- */
const ACT = {
  openmod: el => { pathOpen = +el.dataset.m; if (route.name === 'path') render(); },
  mod: el => { pathOpen = pathOpen === +el.dataset.m ? 0 : +el.dataset.m; render(); },
  quest: el => startQuest(+el.dataset.m, +el.dataset.q),
  opt: el => {
    if (!run || run.answered) return;
    const k = +el.dataset.i, c = run.cur;
    if (c.q.t === 'multi') { c.chosen.has(k) ? c.chosen.delete(k) : c.chosen.add(k); render(); return; }
    run.sel = k; answer(c.opts[k].ok);
  },
  multi: () => { const c = run.cur; if (c.chosen.size) answer(c.opts.every((o, k) => o.ok === c.chosen.has(k))); },
  pick: el => { const c = run.cur; c.picked.push(+el.dataset.i); if (c.picked.length === c.items.length) answer(c.picked.every((k, i) => c.items[k].i === i)); else render(); },
  unpick: el => { run.cur.picked.splice(+el.dataset.i, 1); render(); },
  next: () => { run.i++; nextQ(); },
  again: () => { const f = run.again; run = null; f(); },
  quit: () => { stopTimer(); run = null; render(); },
  gen: startGen, blitz: startBlitz, mistakes: startMistakes, mock: startMock,
  read: el => {
    const id = el.dataset.id, i = LESSONS.findIndex(l => l.id === id);
    if (!S.read[id]) { S.read[id] = Date.now(); gain(10, 0); }
    if (LESSONS[i + 1]) go(lessonHash(LESSONS[i + 1])); else go('path');
  },
  snippet: el => { S.play = snippets[+el.dataset.i]; save(); go('play'); },
  'ai-simple': () => lessonAsk('Объясни эту тему проще, как новичку, с бытовой аналогией.'),
  'ai-example': () => lessonAsk('Покажи, где это применяется в реальной работе бэкенд-разработчика, с коротким кодом.'),
  'ai-nudge': () => taskAsk('nudge'), 'ai-why': () => taskAsk('why'), 'ai-review': () => taskAsk('review'),
  'ai-explain': () => ask('Объясни по-русски, по шагам и коротко, что делает этот код на Java и что он выведет:\n```java\n' + $('#src').value.slice(0, 5000) + '\n```', $('#aiout')),
  prevcode: () => { const t = TASK[route.arg], prev = S.code['s-' + t.series + '-' + (t.step - 1)]; if (prev === undefined) { toast('Кода прошлого шага нет'); return; } S.code[t.id] = prev; save(); render(); },
  check: () => checkTask(), runcode: runFree, playrun: playRun,
  hint: () => { const t = TASK[route.arg]; $('#help').innerHTML = '<div class="note">' + inl(t.hint) + '</div>'; },
  solution: () => {
    const t = TASK[route.arg];
    if (!S.solved[t.id] && !taskUI.confirm) { taskUI.confirm = true; $('#help').innerHTML = '<div class="note">Если открыть решение до того, как задача решена, опыта будет вдвое меньше.<div class="row"><button class="btn sm" data-act="solution">Всё равно открыть</button></div></div>'; return; }
    if (!S.solved[t.id]) { S.peeked[t.id] = true; save(); }
    $('#help').innerHTML = '<pre class="code"><code>' + hl(t.sol) + '</code></pre>';
  },
  restore: () => { const t = TASK[route.arg]; if (!taskUI.restore && S.code[t.id] !== undefined && S.code[t.id] !== t.starter) { taskUI.restore = true; toast('Нажмите «Сначала» ещё раз, чтобы стереть свой код'); return; } delete S.code[t.id]; save(); taskUI = {}; render(); },
  cards: el => startCards(el.dataset.topic || ''),
  'cards-exit': () => { flip = null; render(); },
  'card-open': () => { flip.open = true; render(); },
  'card-yes': () => gradeCard(true), 'card-no': () => gradeCard(false),
  livecode: () => { const list = TASKS.filter(t => t.l > 1 && !S.solved[t.id]); const t = shuffle(list.length ? list : TASKS)[0]; go('task-' + t.id); },
  'iv-start': () => { if (!sampleFn) return; ui.topic = $('#ivtopic').value; chat = []; render(); ivTurn(); },
  'buy-freeze': () => { if (S.gems >= 20 && S.freeze < 3) { S.gems -= 20; S.freeze++; save(); render(); toast('Заморозка куплена'); } },
  export: () => { const a = $('#dump'); a.value = JSON.stringify(S); a.select(); const fail = () => toast('Выделено. Скопируйте вручную'); try { navigator.clipboard.writeText(a.value).then(() => toast('Скопировано'), fail); } catch (e) { fail(); } },
  import: () => {
    try {
      const d = JSON.parse($('#dump').value);
      if (typeof d.xp !== 'number' || !d.done) throw new Error();
      S = Object.assign(defState(), d, { reset: Date.now() }); save(); render(); toast('Прогресс загружен');
    } catch (e) { toast('Это не похоже на код прогресса'); }
  },
  wipe: el => {
    if (el.dataset.sure) { S = Object.assign(defState(), { reset: Date.now() }); save(); render(); toast('Прогресс сброшен'); return; }
    el.dataset.sure = '1'; el.textContent = 'Точно сбросить всё?';
  }
};
document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]'); if (!el || el.disabled) return;
  const f = ACT[el.dataset.act]; if (f) f(el);
});
document.addEventListener('keydown', e => {
  if (!run || run.finished || e.ctrlKey || e.metaKey || e.altKey) return;
  if (!run.answered && /^[1-9]$/.test(e.key)) { const b = document.querySelectorAll('.opt')[+e.key - 1]; if (b) b.click(); }
});
window.addEventListener('hashchange', onHash);
/* остальные скрипты страницы должны успеть подключить свои экраны */
const boot = () => { initAI(); onHash(); initSync(); };
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else setTimeout(boot, 0);
