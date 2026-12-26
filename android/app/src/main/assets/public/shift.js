/* Рабочая смена, код-ревью, карта слепых зон и открытие новых режимов. */
'use strict';
(function () {
  const PACKS = window.PACKS;
  NAV.splice(1, 0, ['shift', 'Смена', 'bag']);
  NAV.splice(NAV.findIndex(n => n[0] === 'train') + 1, 0, ['review', 'Код-ревью', 'code'], ['blind', 'Слепые зоны', 'gem']);
  Object.assign(NAVINFO, { shift: 'Один рабочий день разработчика за 10 минут', review: 'Найдите строку с ошибкой', blind: 'Где вы уверены, но ошибаетесь' });
  const st = () => (S.check.sh = S.check.sh || { reviews: 0, shifts: 0, sure: {}, seen: {}, last: '' });
  const mix = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const lang = () => PACKS[S.check.lang] ? S.check.lang : 'java';

  /* ---------- открытия: что и когда становится доступно ---------- */
  const UNLOCKS = [
    ['Код-ревью', 'Доступно сразу', () => true],
    ['Рабочая смена', 'Разберите 3 фрагмента на ревью', () => st().reviews >= 3],
    ['Слепые зоны', 'Ответьте со ставкой 10 раз', () => Object.values(st().sure).reduce((n, t) => n + t.n, 0) >= 10],
    ['Ночь релиза', 'Закройте 3 смены', () => st().shifts >= 3]
  ];
  const open = i => UNLOCKS[i][2]();
  const locked = (title, i) => '<h1>' + title + '</h1><section class="panel"><h2>Ещё не открыто</h2><p>' + UNLOCKS[i][1] + '.</p><a class="btn primary" href="#review">К код-ревью</a></section>';
  const roadmap = () => '<section class="panel"><h2>Открытия</h2><ul class="unlocks">' + UNLOCKS.map((u, i) => '<li class="' + (open(i) ? 'on' : '') + '"><b>' + (open(i) ? '✓ ' : '') + u[0] + '</b><span>' + (open(i) ? 'открыто' : u[1]) + '</span></li>').join('') + '</ul></section>';

  /* ---------- ставка на уверенность ---------- */
  const SURE = [['Уверен', 15, -5], ['Сомневаюсь', 10, 0], ['Гадаю', 6, 0]];
  function record(topic, sure, ok) {
    const key = (lang() === 'java' ? '' : PACKS[lang()].title + ': ') + topic;
    const t = st().sure[key] = st().sure[key] || { n: 0, ok: 0, sure: 0, bad: 0 };
    t.n++; if (ok) t.ok++; if (sure === 0) { t.sure++; if (!ok) t.bad++; }
    st().reviews++; save();
  }

  /* ---------- карточка ревью ---------- */
  let cur = null, timer = null;
  function deal(used) {
    const list = PACKS[lang()].review, seen = st().seen;
    const free = list.map((x, i) => i).filter(i => !(used || []).includes(i));
    const min = Math.min(...free.map(i => seen[lang() + i] || 0));
    const i = mix(free.filter(i => (seen[lang() + i] || 0) === min))[0];
    return { i, pick: null, sure: null };
  }
  function card(c) {
    const [topic, title, code, bug, why] = PACKS[lang()].review[c.i], done = c.sure !== null;
    return '<section class="panel"><p><em class="tag">' + topic + '</em></p><h2>' + title + '</h2><p class="muted">Нажмите на строку с ошибкой.</p><div class="diff">' +
      code.split('\n').map((l, n) => '<button class="ln' + (done && n === bug ? ' right' : done && n === c.pick ? ' wrong' : c.pick === n ? ' sel' : '') + '" data-act="r-line" data-v="' + n + '"' + (done ? ' disabled' : '') + ' aria-pressed="' + (c.pick === n) + '"><i>' + (n + 1) + '</i><code>' + (esc(l) || ' ') + '</code></button>').join('') + '</div>' +
      (!done && c.pick !== null ? '<p>Насколько вы уверены?</p><div class="row">' + SURE.map((s, k) => '<button class="btn" data-act="r-sure" data-v="' + k + '">' + s[0] + '</button>').join('') + '</div>' : '') +
      (done ? '<div class="note">' + (c.pick === bug ? 'Нашли. ' : c.pick < 0 ? 'Время вышло. ' : 'Ошибка в другой строке. ') + esc(why) + '</div><button class="btn primary" data-act="r-next">Дальше</button>' : '') + '</section>';
  }
  function answer(c, sure) {
    const [topic, , , bug] = PACKS[lang()].review[c.i], ok = c.pick === bug;
    c.sure = sure; c.ok = ok; st().seen[lang() + c.i] = (st().seen[lang() + c.i] || 0) + 1;
    record(topic, sure, ok);
    const xp = ok ? SURE[sure][1] * (cur && cur.night ? 2 : 1) : SURE[sure][2];
    if (xp > 0) gain(xp, 0);
    clearInterval(timer);
  }
  function startTimer() {
    clearInterval(timer);
    if (!cur || !cur.night) return;
    cur.end = Date.now() + 25000;
    timer = setInterval(() => {
      if (route.name !== 'review' || !cur || cur.c.sure !== null) return clearInterval(timer);
      const left = Math.ceil((cur.end - Date.now()) / 1000), el = $('#nleft');
      if (el) el.textContent = Math.max(0, left);
      if (left <= 0) { cur.c.pick = -1; answer(cur.c, 2); render(); }
    }, 250);
  }
  VIEWS.review = () => {
    if (!cur) cur = { c: deal(), night: false };
    return '<h1>Код-ревью</h1><div class="row">' + Object.keys(PACKS).map(k => '<button class="btn' + (lang() === k ? ' primary' : '') + '" data-act="r-lang" data-v="' + k + '" aria-pressed="' + (lang() === k) + '">' + PACKS[k].title + '</button>').join('') +
      (open(3) ? '<button class="btn' + (cur.night ? ' primary' : '') + '" data-act="r-night" aria-pressed="' + cur.night + '">Ночь релиза: 25 с, XP ×2</button>' : '') + '</div>' +
      (cur.night && cur.c.sure === null ? '<p><em class="tag">Осталось <span id="nleft">' + Math.max(0, Math.ceil((cur.end - Date.now()) / 1000)) + '</span> с</em></p>' : '') + card(cur.c) + roadmap();
  };
  ACT['r-lang'] = el => { S.check.lang = el.dataset.v; save(); cur = null; shift = null; clearInterval(timer); render(); };
  ACT['r-night'] = () => { cur = { c: deal(), night: !cur.night }; startTimer(); render(); };
  const active = () => route.name === 'shift' ? shift.c : cur.c;
  ACT['r-line'] = el => { active().pick = +el.dataset.v; render(); };
  ACT['r-sure'] = el => { answer(active(), +el.dataset.v); render(); };
  ACT['r-next'] = () => {
    if (route.name === 'shift') {
      shift.results.push(shift.c.ok); shift.used.push(shift.c.i);
      if (shift.results.length === 3) finish(); else shift.c = deal(shift.used);
    } else { cur.c = deal([cur.c.i]); startTimer(); }
    render(); window.scrollTo(0, 0);
  };

  /* ---------- рабочая смена ---------- */
  let shift = null;
  const RANKS = ['Стажёр', 'Младший разработчик', 'Разработчик', 'Старший разработчик', 'Тимлид'];
  const rankName = () => RANKS[Math.min(RANKS.length - 1, Math.floor(st().shifts / 5))];
  const weak = () => Object.entries(st().sure).filter(e => e[1].n > e[1].ok).sort((a, b) => a[1].ok / a[1].n - b[1].ok / b[1].n)[0];
  function finish() {
    const ok = shift.results.filter(Boolean).length;
    shift.done = ok;
    if (st().last !== dayStr()) { st().shifts++; st().last = dayStr(); shift.counted = true; gain(20 + ok * 10, 3); }
    save();
  }
  VIEWS.shift = () => {
    if (!open(1)) return locked('Рабочая смена', 1) + roadmap();
    const w = weak();
    if (!shift) return '<h1>Рабочая смена</h1><section class="panel"><p><b>Ваша должность: ' + rankName() + '.</b> Закрытых смен: ' + st().shifts + '.</p><h2>Утренний стендап</h2><p>' +
      (w ? 'Тимлид: «Чаще всего ошибки в теме «' + esc(w[0]) + '». Будь внимательнее».' : 'Тимлид: «Сегодня три пулл-реквеста на проверку. Начинай».') +
      '</p><p class="muted">Три ревью и отчёт в конце. В зачёт идёт одна смена в день.</p><button class="btn primary" data-act="s-start">' + (st().last === dayStr() ? 'Тренировочная смена' : 'Начать смену') + '</button></section>' + roadmap();
    if (shift.done !== undefined) {
      const report = 'Отчёт за ' + new Date().toLocaleDateString('ru-RU') + ': проверено 3 пулл-реквеста, найдено ошибок ' + shift.done + ' из 3' + (w ? ', повторить тему «' + w[0] + '»' : '') + '.';
      return '<h1>Смена закрыта</h1><section class="panel"><p>' + esc(report) + '</p><p>' + (shift.counted ? 'Смена засчитана. До повышения: ' + (5 - st().shifts % 5) + ' смен.' : 'Тренировка: сегодняшняя смена уже была засчитана.') + '</p><button class="btn primary" data-act="s-end">Готово</button></section>' + roadmap();
    }
    return '<h1>Пулл-реквест ' + (shift.results.length + 1) + ' из 3</h1>' + card(shift.c);
  };
  ACT['s-start'] = () => { shift = { results: [], used: [], c: deal() }; render(); };
  ACT['s-end'] = () => { shift = null; render(); };

  /* ---------- слепые зоны ---------- */
  VIEWS.blind = () => {
    if (!open(2)) return locked('Слепые зоны', 2) + roadmap();
    const rows = Object.entries(st().sure).sort((a, b) => b[1].bad - a[1].bad || a[1].ok / a[1].n - b[1].ok / b[1].n);
    return '<h1>Слепые зоны</h1><p class="muted">Опаснее всего не то, чего вы не знаете, а то, в чём ошибаетесь уверенно.</p>' + rows.map(([t, v]) => '<section class="panel"><h2>' + esc(t) + '</h2><p>Верно ' + Number(v.ok) + ' из ' + Number(v.n) + '.' + (v.sure ? ' Отвечали «уверен» ' + Number(v.sure) + ' раз, из них ошиблись ' + Number(v.bad) + '.' : '') + '</p>' + (v.bad ? '<p><em class="tag">Слепая зона</em></p>' : '') + '</section>').join('');
  };

  const css = document.createElement('style');
  css.textContent = `
.diff{display:grid;margin:10px 0;border:1px solid var(--line);border-radius:10px;overflow:hidden}
.ln{display:flex;gap:10px;align-items:flex-start;text-align:left;background:none;border:0;border-bottom:1px solid var(--line);padding:8px 10px;color:inherit;font:inherit;cursor:pointer;min-width:0}
.ln:disabled{cursor:default;opacity:1}
.ln i{font-style:normal;color:var(--muted);min-width:1.5em}
.ln code{white-space:pre-wrap;overflow-wrap:anywhere;min-width:0;background:none;padding:0}
.ln.sel{background:var(--line)}.ln.right{background:var(--good-soft)}.ln.wrong{background:var(--bad-soft)}
.unlocks{list-style:none;padding:0;display:grid;gap:8px}
.unlocks li{display:flex;justify-content:space-between;gap:10px;opacity:.65}.unlocks li.on{opacity:1}`;
  document.head.appendChild(css);
})();
