/* Поиск по всему сайту, тема и шрифт, заметки, пробный экзамен, карта готовности, режим вдвоём. */
'use strict';
(function () {
  NAV.splice(NAV.findIndex(n => n[0] === 'profile'), 0, ['exam', 'Экзамен', 'bolt'], ['ready', 'Готовность', 'star'], ['notes', 'Заметки', 'path'], ['duo', 'Вдвоём', 'user']);
  Object.assign(NAVINFO, { exam: 'Пробное собеседование на время', ready: 'Что подтянуть до отклика на вакансии', notes: 'Ваши конспекты и закладки', duo: 'Сравните прогресс с партнёром' });

  /* ---------- тема и шрифт ---------- */
  const THEMES = [['', 'Как в системе'], ['light', 'Светлая'], ['dark', 'Тёмная']], FONTS = [['15px', 'Мелкий'], ['', 'Обычный'], ['18px', 'Крупный']];
  const look = () => {
    const t = S.check.theme, r = document.documentElement;
    if (t) r.dataset.theme = t; else if (r.dataset.byuser) delete r.dataset.theme;
    r.dataset.byuser = t ? '1' : '';
    document.body.style.fontSize = S.check.font || '';
  };
  const pick = (act, list, cur) => '<div class="pills">' + list.map(([v, n]) => '<button data-act="' + act + '" data-v="' + v + '" aria-pressed="' + ((cur || '') === v) + '">' + n + '</button>').join('') + '</div>';
  ACT['x-theme'] = el => { S.check.theme = el.dataset.v; save(); look(); render(); };
  ACT['x-font'] = el => { S.check.font = el.dataset.v; save(); look(); render(); };
  const profile = VIEWS.profile;
  VIEWS.profile = () => profile() + '<section class="panel"><h2>Оформление</h2>' + pick('x-theme', THEMES, S.check.theme) + pick('x-font', FONTS, S.check.font) + '</section>';

  /* ---------- общий поиск ---------- */
  const box = document.createElement('div');
  box.id = 'finder'; box.hidden = true;
  box.innerHTML = '<div role="dialog" aria-label="Поиск по сайту"><div class="row"><input id="fq" type="search" placeholder="Урок, задача, вопрос: HashMap, транзакция" aria-label="Что найти"><button class="btn" data-act="x-close">Закрыть</button></div><div id="fres"></div></div>';
  document.body.appendChild(box);
  let index = null;
  const build = () => [
    ...LESSONS.map(l => ['Урок', l.t, l.md, lessonHash(l)]),
    ...TASKS.map(t => ['Задача', t.t, t.d || '', 'task-' + t.id]),
    ...(window.SQL_TASKS || []).map(t => ['SQL', t.t, t.d || '', 'sql-' + t.id]),
    ...(window.CARDS || []).map(c => ['Вопрос', c.q, c.a, '', c.a]),
    ...NAV.map(n => ['Раздел', n[1], NAVINFO[n[0]] || '', n[0]])
  ].map(x => ({ k: x[0], t: x[1], low: x[1].toLowerCase(), body: x[2].toLowerCase(), h: x[3], a: x[4] }));
  function find(q) {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) return '<p class="muted">Ищет по урокам, задачам, SQL и вопросам с собеседований. Открыть с клавиатуры: Ctrl+K или ⌘K.</p>';
    index = index || build();
    const hit = index.map(x => ({ x, s: words.every(w => x.low.includes(w)) ? 2 : words.every(w => x.low.includes(w) || x.body.includes(w)) ? 1 : 0 })).filter(r => r.s).sort((a, b) => b.s - a.s).slice(0, 40);
    if (!hit.length) return '<p class="muted">Ничего не нашлось. Попробуйте одно слово.</p>';
    return hit.map(({ x }) => x.h ? '<a class="fhit" href="#' + x.h + '"><small>' + x.k + '</small><span>' + inl(x.t) + '</span></a>' : '<details class="test"><summary><small>Вопрос</small> ' + inl(x.t) + '</summary><div class="prose">' + md(x.a) + '</div></details>').join('');
  }
  const openFind = () => { box.hidden = false; $('#fres').innerHTML = find($('#fq').value); $('#fq').focus(); };
  const closeFind = () => { box.hidden = true; };
  $('#fq').addEventListener('input', e => { $('#fres').innerHTML = find(e.target.value); });
  box.addEventListener('click', e => { if (e.target === box || e.target.closest('a')) closeFind(); });
  addEventListener('hashchange', closeFind);
  addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && e.code === 'KeyK') { e.preventDefault(); openFind(); }
    else if (e.key === 'Escape') closeFind();
  });
  ACT['x-find'] = openFind; ACT['x-close'] = closeFind;
  const tool = '<button class="btn findbtn" data-act="x-find">Поиск</button>';
  $('#top').insertAdjacentHTML('beforeend', tool);
  $('#rail .brand').insertAdjacentHTML('afterend', tool);

  /* ---------- заметки и закладки ---------- */
  const notes = () => (S.check.notes = S.check.notes || {});
  const marks = () => (S.check.marks = S.check.marks || {});
  const lessonV = VIEWS.lesson, lessonA = AFTER.lesson;
  VIEWS.lesson = () => {
    const h = lessonV(), l = LESSONS.find(x => x.id === route.arg);
    if (!l) return h;
    return h + '<section class="panel"><h2>Моя заметка</h2><textarea id="note" class="resume" rows="4" aria-label="Заметка к уроку" placeholder="Запишите своими словами: так запоминается лучше">' + esc(notes()[l.id] || '') + '</textarea><div class="row"><button class="btn" data-act="x-mark" aria-pressed="' + !!marks()[l.id] + '">' + (marks()[l.id] ? 'В закладках ✓' : 'В закладки') + '</button><a class="btn ghost" href="#notes">Все заметки</a></div></section>';
  };
  AFTER.lesson = () => {
    if (lessonA) lessonA();
    const n = $('#note');
    if (n) n.addEventListener('input', () => { if (n.value.trim()) notes()[route.arg] = n.value; else delete notes()[route.arg]; save(); });
  };
  ACT['x-mark'] = el => { const m = marks(), on = !m[route.arg]; if (on) m[route.arg] = 1; else delete m[route.arg]; save(); el.textContent = on ? 'В закладках ✓' : 'В закладки'; el.setAttribute('aria-pressed', on); };
  VIEWS.notes = () => {
    const ls = LESSONS.filter(l => notes()[l.id] || marks()[l.id]);
    return '<h1>Заметки и закладки</h1>' + (ls.length ? ls.map(l => '<section class="panel"><h2><a href="#' + lessonHash(l) + '">' + inl(l.t) + '</a></h2>' + (marks()[l.id] ? '<em class="tag">Закладка</em>' : '') + (notes()[l.id] ? '<p class="pre">' + esc(notes()[l.id]) + '</p>' : '') + '</section>').join('') : '<section class="panel"><p>Пока пусто. Откройте любой урок: внизу есть поле для заметки и кнопка «В закладки».</p><a class="btn primary" href="#path">К урокам</a></section>');
  };

  /* ---------- пробный экзамен ---------- */
  const MODES = { quick: ['Разминка', 10, 8], junior: ['Собеседование Junior', 30, 25], full: ['Большой экзамен', 50, 45] };
  let ex = null, clock = null;
  const mix = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  function start(mode) {
    const by = {};
    mix(Object.values(Q).filter(q => ['mcq', 'out', 'case'].includes(q.t) && q.o)).forEach(q => (by[q.mod] = by[q.mod] || []).push(q));
    const list = [], n = MODES[mode][1], mods = mix(Object.keys(by));
    while (list.length < n && mods.some(m => by[m].length)) for (const m of mods) if (list.length < n && by[m].length) list.push(by[m].pop());
    ex = { mode, list: mix(list).map(q => ({ q, opts: mix(q.o.map((t, i) => ({ t, ok: i === 0 }))), a: -1 })), i: 0, end: Date.now() + MODES[mode][2] * 60000, done: false };
    clearInterval(clock); clock = setInterval(tick, 1000);
  }
  const left = () => { const s = Math.max(0, Math.round((ex.end - Date.now()) / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  function tick() {
    if (!ex || ex.done) return clearInterval(clock);
    if (Date.now() >= ex.end) return finish();
    const t = $('#extime'); if (t) t.textContent = left();
  }
  function finish() {
    ex.done = true; clearInterval(clock);
    const ok = ex.list.filter(x => x.a >= 0 && x.opts[x.a].ok).length;
    ex.ok = ok;
    (S.check.exams = S.check.exams || []).unshift({ d: dayStr(), mode: ex.mode, pct: Math.round(ok / ex.list.length * 100) });
    S.check.exams.length = Math.min(S.check.exams.length, 30);
    save(); if (route.name === 'exam') { render(); window.scrollTo(0, 0); }
  }
  VIEWS.exam = () => {
    if (!ex) {
      const h = S.check.exams || [];
      return '<h1>Пробный экзамен</h1><p class="muted">Вопросы из всех модулей на время. Разбор показывается только в конце, как на настоящем интервью.</p><div class="modes">' + Object.entries(MODES).map(([k, [name, n, m]]) => '<button class="mode" data-act="x-start" data-v="' + k + '"><b>' + name + '</b><span>' + n + ' вопросов, ' + m + ' минут</span></button>').join('') + '</div>' +
        (h.length ? '<section class="panel"><h2>История</h2>' + h.slice(0, 10).map(e => '<p>' + esc(String(e.d)) + ', ' + (MODES[e.mode] || ['Экзамен'])[0] + ': <b class="' + (e.pct >= 70 ? 'okc' : 'badc') + '">' + Number(e.pct) + '%</b></p>').join('') + '</section>' : '');
    }
    if (ex.done) {
      const pct = Math.round(ex.ok / ex.list.length * 100), bad = ex.list.filter(x => !(x.a >= 0 && x.opts[x.a].ok));
      const weak = {}; bad.forEach(x => { weak[x.q.mod] = (weak[x.q.mod] || 0) + 1; });
      return '<h1>Результат: ' + pct + '%</h1><section class="panel"><p>' + ex.ok + ' из ' + ex.list.length + '. ' + (pct >= 85 ? 'Отличный уровень по этим темам.' : pct >= 70 ? 'Хорошо. Закройте слабые темы ниже.' : 'Пока рано. Начните с тем, где больше всего ошибок.') + '</p>' +
        (bad.length ? '<h3>Слабые темы</h3>' + Object.entries(weak).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([m, n]) => '<p><a href="#path" data-act="openmod" data-m="' + m + '">' + esc(modTitle(+m)) + '</a>: ошибок ' + n + '</p>').join('') : '') +
        '<div class="row"><button class="btn primary" data-act="x-reset">Ещё раз</button></div></section>' +
        bad.map(x => '<section class="panel"><p><b>' + inl(x.q.q) + '</b></p>' + (x.q.code ? '<pre class="code"><code>' + hl(x.q.code) + '</code></pre>' : '') + '<p class="badc">Ваш ответ: ' + (x.a < 0 ? 'нет ответа' : inl(x.opts[x.a].t)) + '</p><p class="okc">Верно: ' + inl(x.q.o[0]) + '</p><p class="muted">' + inl(x.q.e || '') + '</p></section>').join('');
    }
    const x = ex.list[ex.i], last = ex.i === ex.list.length - 1;
    return '<h1>Вопрос ' + (ex.i + 1) + ' из ' + ex.list.length + '</h1><p class="chips2"><em class="tag">Осталось <span id="extime">' + left() + '</span></em><em class="tag">Отвечено ' + ex.list.filter(y => y.a >= 0).length + '</em></p><div class="meter"><b style="width:' + Math.round((ex.i + 1) / ex.list.length * 100) + '%"></b></div><section class="panel"><p><b>' + inl(x.q.q) + '</b></p>' + (x.q.code ? '<pre class="code"><code>' + hl(x.q.code) + '</code></pre>' : '') +
      '<div class="answers">' + x.opts.map((o, i) => '<button class="btn answer" data-act="x-ans" data-v="' + i + '" aria-pressed="' + (x.a === i) + '">' + inl(o.t) + '</button>').join('') + '</div><div class="row">' + (ex.i ? '<button class="btn" data-act="x-nav" data-v="-1">Назад</button>' : '') + (last ? '' : '<button class="btn primary" data-act="x-nav" data-v="1">Дальше</button>') + '<button class="btn' + (last ? ' primary' : ' ghost') + '" data-act="x-finish">Завершить</button></div></section>';
  };
  ACT['x-start'] = el => { start(el.dataset.v); render(); };
  ACT['x-ans'] = el => { ex.list[ex.i].a = +el.dataset.v; render(); };
  ACT['x-nav'] = el => { ex.i += +el.dataset.v; render(); window.scrollTo(0, 0); };
  ACT['x-finish'] = el => { const miss = ex.list.filter(x => x.a < 0).length; if (miss && !el.dataset.sure) { el.dataset.sure = '1'; el.textContent = 'Без ответа: ' + miss + '. Точно?'; return; } finish(); };
  ACT['x-reset'] = () => { ex = null; render(); };

  /* ---------- готовность ---------- */
  function parts() {
    const sq = window.SQL_TASKS || [], cards = window.CARDS || [];
    const tickets = Object.keys(S.check).filter(k => k.startsWith('tk-') && S.check[k] === 'done').length;
    const best = Math.max(0, ...(S.check.exams || []).filter(e => e.mode !== 'quick').map(e => Number(e.pct) || 0));
    return [
      ['Теория', 15, nRead() / LESSONS.length, nRead() + ' из ' + LESSONS.length + ' уроков', 'path'],
      ['Задачи на Java', 25, Math.min(1, nSolved() / 150), nSolved() + ' решено, ориентир 150', 'tasks'],
      ['SQL', 15, Math.min(1, sq.filter(t => S.solved['sql-' + t.id]).length / 30), sq.filter(t => S.solved['sql-' + t.id]).length + ' решено, ориентир 30', 'sql'],
      ['Вопросы интервью', 15, Math.min(1, cards.filter(c => (S.cards['c' + c.k] || {}).box >= 2).length / 150), cards.filter(c => (S.cards['c' + c.k] || {}).box >= 2).length + ' закреплено, ориентир 150', 'interview'],
      ['Проекты', 20, Math.min(1, tickets / 12), tickets + ' принятых тикетов, ориентир 12', 'projects'],
      ['Пробный экзамен', 10, Math.min(1, best / 85), best ? 'лучший результат ' + best + '%' : 'ещё не сдавался', 'exam']
    ];
  }
  const score = () => Math.round(parts().reduce((s, p) => s + p[1] * p[2], 0));
  VIEWS.ready = () => {
    const ps = parts(), n = score(), weak = ps.filter(p => p[2] < 1).sort((a, b) => b[1] * (1 - b[2]) - a[1] * (1 - a[2])).slice(0, 3);
    return '<h1>Готовность: ' + n + '%</h1><p class="muted">Оценка по вашей активности на этом сайте. Ориентиры выбраны для подготовки и не гарантируют приглашение или оффер.</p><section class="panel">' +
      ps.map(([name, , v, note, to]) => '<a class="rrow" href="#' + to + '"><span><b>' + name + '</b><small>' + note + '</small></span><em>' + Math.round(v * 100) + '%</em><span class="meter"><b style="width:' + Math.round(v * 100) + '%"></b></span></a>').join('') + '</section>' +
      (weak.length ? '<section class="panel"><h2>Что даст больше всего</h2>' + weak.map(p => '<p><a class="btn" href="#' + p[4] + '">' + p[0] + '</a></p>').join('') + '</section>' : '');
  };

  /* ---------- вдвоём ---------- */
  const week = () => { let s = 0; for (let i = 0; i < 7; i++) s += S.days[dayShift(i)] || 0; return s; };
  const FIELDS = [['w', 'XP за 7 дней'], ['x', 'Опыт всего'], ['s', 'Дней подряд'], ['l', 'Уроков'], ['t', 'Задач'], ['r', 'Готовность, %']];
  const me = () => ({ n: S.check.myname || 'Я', d: dayStr(), w: week(), x: S.xp, s: liveStreak(), l: nRead(), t: nSolved(), r: score() });
  const encode = o => 'JQ1.' + btoa(unescape(encodeURIComponent(JSON.stringify(o))));
  function decode(code) {
    const o = JSON.parse(decodeURIComponent(escape(atob(code.trim().replace(/^JQ1\./, '')))));
    const r = { n: String(o.n || 'Партнёр').slice(0, 30), d: String(o.d || '').slice(0, 10) };
    FIELDS.forEach(([k]) => { if (typeof o[k] !== 'number') throw new Error(); r[k] = o[k]; });
    return r;
  }
  VIEWS.duo = () => {
    const a = me(), b = S.check.partner;
    return '<h1>Вдвоём</h1><p class="muted">Прогресс у каждого свой. Отправьте партнёру свой код в мессенджере и вставьте сюда его код.</p>' +
      (b ? '<section class="panel"><h2>' + (a.w === b.w ? 'На этой неделе ничья' : 'Впереди на этой неделе: ' + esc(a.w > b.w ? a.n : b.n)) + '</h2><table class="duo"><tr><th></th><th>' + esc(a.n) + '</th><th>' + esc(b.n) + '</th></tr>' + FIELDS.map(([k, t]) => '<tr><td>' + t + '</td><td class="' + (a[k] > b[k] ? 'win' : '') + '">' + Number(a[k]) + '</td><td class="' + (b[k] > a[k] ? 'win' : '') + '">' + Number(b[k]) + '</td></tr>').join('') + '</table><p class="muted">Данные партнёра на ' + esc(b.d) + '.</p></section>' : '') +
      '<section class="panel"><h2>Мой код</h2><label>Имя <input id="myname" maxlength="30" value="' + esc(S.check.myname || '') + '"></label><textarea id="mycode" class="resume" rows="3" readonly aria-label="Мой код">' + encode(a) + '</textarea><button class="btn primary" data-act="x-copy">Скопировать</button></section>' +
      '<section class="panel"><h2>Код партнёра</h2><textarea id="pcode" class="resume" rows="3" aria-label="Код партнёра" placeholder="JQ1.…"></textarea><button class="btn" data-act="x-partner">Сравнить</button></section>';
  };
  AFTER.duo = () => $('#myname').addEventListener('input', e => { S.check.myname = e.target.value; save(); $('#mycode').value = encode(me()); });
  ACT['x-copy'] = () => { const a = $('#mycode'); a.select(); const fail = () => toast('Выделено. Скопируйте вручную'); try { navigator.clipboard.writeText(a.value).then(() => toast('Скопировано'), fail); } catch (e) { fail(); } };
  ACT['x-partner'] = () => { try { S.check.partner = decode($('#pcode').value); save(); render(); window.scrollTo(0, 0); } catch (e) { toast('Это не похоже на код партнёра'); } };

  /* ---------- главная ---------- */
  const home = VIEWS.home;
  VIEWS.home = () => {
    const n = score(), card = (h, t, d) => '<a class="mode" href="#' + h + '"><b>' + t + '</b><span>' + d + '</span></a>';
    return home() + '<section class="panel"><h2>Готовность: ' + n + '%</h2><div class="meter"><b style="width:' + n + '%"></b></div></section><div class="modes">' + card('ready', 'Что подтянуть', 'Разбор по шести направлениям') + card('exam', 'Пробный экзамен', 'Вопросы на время') + card('duo', 'Вдвоём', 'Кто впереди на этой неделе') + card('notes', 'Мои заметки', 'Конспекты и закладки') + '</div>';
  };

  look();
  const css = document.createElement('style');
  css.textContent = `
#finder{position:fixed;inset:0;z-index:60;background:rgba(8,10,20,.55);padding:calc(env(safe-area-inset-top,0px) + 24px) 12px 12px;overflow:auto}
#finder[hidden]{display:none}
#finder>div{max-width:640px;margin:0 auto;background:var(--panel);border:1px solid var(--line);border-radius:16px;padding:14px}
#finder input{flex:1;min-width:0;background:var(--bg);border:1px solid var(--line);border-radius:10px;padding:9px 12px}
.fhit{display:flex;gap:10px;padding:8px 4px;border-bottom:1px solid var(--line);text-decoration:none;color:var(--ink)}
.fhit small,#finder summary small{color:var(--muted);flex:none;width:64px;display:inline-block}
.findbtn{padding:6px 14px}
.pre{white-space:pre-wrap}
.answers{display:grid;gap:8px;margin-bottom:12px}
.answer{text-align:left;justify-content:flex-start;white-space:normal}
.answer[aria-pressed=true]{border-color:var(--accent);background:var(--accent-soft)}
.rrow{display:grid;grid-template-columns:1fr auto;gap:4px 10px;padding:10px 0;text-decoration:none;color:var(--ink)}
.rrow>span:first-child{display:grid}.rrow small{color:var(--muted)}.rrow em{font-style:normal;font-weight:700}
.rrow .meter{grid-column:1/-1}
.duo{width:100%;border-collapse:collapse;table-layout:fixed}
.duo td,.duo th{border-bottom:1px solid var(--line);padding:7px 4px;text-align:left}
.duo .win{color:var(--good);font-weight:700}
#myname{background:var(--bg);border:1px solid var(--line);border-radius:8px;padding:5px 10px;margin:0 0 8px;max-width:100%}`;
  document.head.appendChild(css);
})();
