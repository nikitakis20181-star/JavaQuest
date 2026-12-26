/* SQL-тренажёр: настоящая SQLite в браузере (sql.js), задачи с автопроверкой. */
'use strict';
(function () {
  const ENGINE = window.SQL_ENGINE || 'sql-asm.js';
  const TASKS_SQL = window.SQL_TASKS || [];
  const BY = Object.fromEntries(TASKS_SQL.map(t => [t.id, t]));
  const XP = [0, 15, 30, 50];
  const FREE = { id: 'free', l: 0, t: 'Свободный запрос', d: 'Пишите любые запросы к учебной базе. Каждый запуск начинается с чистых данных.' };
  const WORDS = new Set('select from where group by having order limit offset join left right inner outer full cross on as and or not in is null like between exists distinct union all insert into values update set delete create table drop alter primary key foreign references index view with recursive case when then else end over partition asc desc count sum avg min max round coalesce cast integer text begin commit rollback rank dense_rank row_number lag lead strftime julianday substr length lower upper check unique default'.split(' '));
  let lib = null, loading = null;
  const ui2 = { lvl: 0 };

  function engine() {
    if (lib) return Promise.resolve(lib);
    if (!loading && window.initSqlJs) loading = window.initSqlJs().then(x => (lib = x)).catch(e => { loading = null; throw e; });
    if (!loading) {
      loading = new Promise((res, rej) => {
        const s = document.createElement('script');
        s.src = ENGINE;
        s.onload = () => window.initSqlJs().then(x => { lib = x; res(x); }, rej);
        s.onerror = () => { s.remove(); rej(new Error('load')); };
        document.head.appendChild(s);
      }).catch(e => { loading = null; throw e; });
    }
    return loading;
  }

  function hlSql(code) {
    const re = /(--[^\n]*|\/\*[\s\S]*?(?:\*\/|$))|('(?:''|[^'])*'?)|\b(\d+(?:\.\d+)?)\b|([A-Za-z_]\w*)/g;
    let out = '', last = 0, m;
    while ((m = re.exec(code))) {
      out += esc(code.slice(last, m.index));
      const cls = m[1] ? 'c' : m[2] ? 's' : m[3] ? 'n' : WORDS.has(m[4].toLowerCase()) ? 'k' : '';
      out += cls ? '<span class="' + cls + '">' + esc(m[0]) + '</span>' : esc(m[0]);
      last = re.lastIndex;
      if (re.lastIndex === m.index) re.lastIndex++;
    }
    return out + esc(code.slice(last));
  }

  /* Выполняет скрипт на чистой базе, возвращает последнюю таблицу результата (не больше 200 строк). */
  function exec(SQL, script, check) {
    const db = new SQL.Database();
    try {
      db.run(window.SQL_SCHEMA);
      let last = null, n = 0;
      for (const st of db.iterateStatements(script)) {
        const cols = st.getColumnNames(), rows = [];
        while (st.step()) { if (cols.length) rows.push(st.get()); if (rows.length >= 200) break; }
        if (cols.length) last = { cols, rows };
        n++;
      }
      if (check) for (const st of db.iterateStatements(check)) {
        const cols = st.getColumnNames(), rows = [];
        while (st.step()) rows.push(st.get());
        last = { cols, rows, state: true };
      }
      return { table: last, n };
    } catch (e) {
      return { error: String(e && e.message || e) };
    } finally { db.close(); }
  }

  const cell = v => v === null ? 'NULL' : typeof v === 'number' ? String(Math.round(v * 1e4) / 1e4) : String(v);
  function same(a, b, ordered) {
    if (!a || !b) return 'Запрос не вернул таблицу. Нужен SELECT.';
    if (a.cols.length !== b.cols.length) return 'Нужно столбцов: ' + b.cols.length + ', у вас: ' + a.cols.length + '.';
    if (a.rows.length !== b.rows.length) return 'Нужно строк: ' + b.rows.length + ', у вас: ' + a.rows.length + '.';
    const norm = t => t.rows.map(r => JSON.stringify(r.map(cell)));
    const x = norm(a), y = norm(b);
    const sx = [...x].sort(), sy = [...y].sort();
    if (sx.some((r, i) => r !== sy[i])) return 'Строки не совпадают с ожидаемыми. Сравните значения и порядок столбцов.';
    if (ordered && x.some((r, i) => r !== y[i])) return 'Данные верные, но порядок строк другой. Проверьте ORDER BY.';
    return '';
  }

  function table(t, empty) {
    if (!t) return '<p class="muted">' + (empty || 'Запрос выполнен, таблицы в ответе нет.') + '</p>';
    return '<div class="tablewrap sqlt"><table><thead><tr>' + t.cols.map(c => '<th>' + esc(c) + '</th>').join('') + '</tr></thead><tbody>' +
      (t.rows.length ? t.rows.map(r => '<tr>' + r.map(v => '<td' + (v === null ? ' class="null"' : '') + '>' + esc(cell(v)) + '</td>').join('') + '</tr>').join('') : '<tr><td colspan="' + t.cols.length + '" class="null">нет строк</td></tr>') +
      '</tbody></table></div>';
  }

  const key = t => 'sql-' + t.id;
  /* Таблицы с данными готовы заранее: видны сразу, даже если движок базы не загрузился. */
  function tablesHtml(t) {
    const all = window.SQL_TABLES || {}, need = t.tabs && t.tabs.length ? t.tabs : [];
    const one = (n, open) => '<details class="test"' + (open ? ' open' : '') + '><summary><code>' + n + '</code> <small>' + all[n].rows.length + ' строк: ' + all[n].cols.join(', ') + '</small></summary>' + table(all[n]) + '</details>';
    const rest = Object.keys(all).filter(n => !need.includes(n));
    return need.map(n => one(n, true)).join('') + (need.length && rest.length ? '<p class="muted">Остальные таблицы базы:</p>' : '') + rest.map(n => one(n, false)).join('');
  }
  const solvedCount = () => TASKS_SQL.filter(t => S.solved[key(t)]).length;

  VIEWS.sql = () => {
    const list = TASKS_SQL.filter(t => !ui2.lvl || t.l === ui2.lvl);
    return '<h1>SQL-тренажёр</h1><p class="muted">Решено ' + solvedCount() + ' из ' + TASKS_SQL.length + '. Настоящая база данных прямо в браузере: интернет-магазин, отделы и счета. Диалект SQLite, основные запросы пишутся так же, как в PostgreSQL; даты здесь обрабатываются через strftime и julianday.</p>' +
      '<div class="pills">' + [[0, 'Все'], [1, 'Основы'], [2, 'JOIN и группировка'], [3, 'Уровень собеседования']].map(([v, n]) => '<button data-act="sql-lvl" data-l="' + v + '"' + (ui2.lvl === v ? ' aria-pressed="true"' : '') + '>' + n + '</button>').join('') + '<a href="#sql-free">Свободный запрос</a></div>' +
      '<div class="rows">' + list.map(t => '<a class="trow' + (S.solved[key(t)] ? ' done' : '') + '" href="#sql-' + t.id + '" style="--h:' + [0, 150, 215, 265][t.l] + '"><i>' + (S.solved[key(t)] ? icon('check') : '') + '</i><span><b>' + esc(t.t) + '</b><small>' + inl(t.d) + '</small></span><em class="tag l' + t.l + '">' + LVL[t.l] + '</em><em class="xp">' + XP[t.l] + ' XP</em></a>').join('') + '</div>';
  };

  const task = () => route.arg === 'free' ? FREE : BY[route.arg];
  VIEWS.sqltask = () => {
    const t = task();
    if (!t) return '<h1>Задача не найдена</h1><a href="#sql">Ко всем задачам</a>';
    const draft = S.code[key(t)] !== undefined ? S.code[key(t)] : t.id === 'free' ? 'SELECT * FROM employees LIMIT 5;' : '';
    return '<p class="crumb"><a href="#sql">SQL-тренажёр</a></p><div class="work"><section class="brief"><h1>' + esc(t.t) + '</h1>' +
      (t.l ? '<p><span class="tag l' + t.l + '">' + LVL[t.l] + '</span> <span class="tag">' + XP[t.l] + ' XP</span>' + (S.solved[key(t)] ? ' <span class="tag ok">Решена</span>' : '') + '</p>' : '') +
      '<p>' + inl(t.d) + '</p>' +
      (t.check ? '<p class="muted">Это задача на изменение данных. Проверяется состояние базы после ваших запросов.</p>' : '') +
      '<h3>Таблицы</h3><div id="schema">' + tablesHtml(t) + '</div>' +
      (t.id === 'free' ? '' : '<h3>Ожидаемый результат</h3><div id="expect">' + table(t.exp) + '</div><div class="row"><button class="btn" data-act="sql-hint">Подсказка</button><button class="btn" data-act="sql-solution">Решение</button></div><div id="help" aria-live="polite"></div>') +
      '</section><section class="bench">' + editorHtml(draft, 'SQL-запрос') +
      '<div class="row"><button class="btn' + (t.id === 'free' ? ' primary' : '') + '" data-act="sql-run">Запустить</button>' + (t.id === 'free' ? '' : '<button class="btn primary" data-act="sql-check">Проверить</button>') + '<span class="muted hintkey">Ctrl + Enter</span></div><div id="results" aria-live="polite"></div>' +
      (t.id === 'free' ? '' : '<div class="aibox needs-ai"><div class="row"><b>Наставник</b><button class="btn sm" data-act="sql-ai">Разбери мой запрос</button></div><div id="aiout" class="aiout" aria-live="polite"></div></div>') +
      '</section></div>';
  };

  AFTER.sqltask = () => {
    const t = task(); if (!t) return;
    bindEditor(v => { S.code[key(t)] = v; save(); }, () => doRun(t.id !== 'free'), hlSql);
    engine().catch(() => {});
  };

  function doRun(check) {
    const t = task(), src = $('#src').value, box = $('#results'), id = route.arg;
    if (!src.trim()) { box.innerHTML = '<p class="muted">Напишите запрос.</p>'; return; }
    box.innerHTML = '<p class="muted">Выполняю…</p>';
    engine().then(SQL => {
      if (route.name !== 'sqltask' || route.arg !== id) return;
      const res = exec(SQL, src, t.check);
      if (res.error) { box.innerHTML = '<div class="verdict bad"><b>Ошибка SQL</b><pre>' + esc(res.error) + '</pre></div>'; return; }
      const head = t.check ? '<h3>Состояние после ваших запросов</h3>' : '';
      if (!check) { box.innerHTML = head + table(res.table); return; }
      const ref = exec(SQL, t.sol, t.check).table;
      const why = same(res.table, ref, t.ordered);
      let h = '<div class="verdict ' + (why ? 'bad' : 'good') + '"><b>' + (why ? 'Пока неверно' : 'Верно') + '</b>' + (why ? '<p>' + esc(why) + '</p>' : '') + '</div>';
      if (!why) h += win(t);
      box.innerHTML = h + head + table(res.table);
    }).catch(e => { box.innerHTML = '<div class="note">Не удалось запустить базу данных (' + esc(String(e && e.message || e)) + '). Нажмите кнопку ещё раз.</div>'; });
  }

  function win(t) {
    let msg = '';
    if (!S.solved[key(t)]) {
      S.solved[key(t)] = Date.now();
      const xp = S.peeked[key(t)] ? Math.round(XP[t.l] / 2) : XP[t.l];
      gain(xp, t.l * 2);
      msg = '+' + xp + ' XP';
    }
    const i = TASKS_SQL.indexOf(t);
    const nx = [...TASKS_SQL.slice(i + 1), ...TASKS_SQL.slice(0, i)].find(x => !S.solved[key(x)]);
    return '<div class="win">' + (msg ? '<span>' + msg + '</span>' : '') + (nx ? '<a class="btn primary" href="#sql-' + nx.id + '">Следующая задача</a>' : '<b>Все SQL-задачи решены</b>') + '</div>';
  }

  Object.assign(ACT, {
    'sql-lvl': el => { ui2.lvl = +el.dataset.l; render(); },
    'sql-run': () => doRun(false),
    'sql-check': () => doRun(true),
    'sql-retry': () => render(),
    'sql-hint': () => { $('#help').innerHTML = '<div class="note">' + inl(task().hint) + '</div>'; },
    'sql-solution': () => {
      const t = task();
      if (!S.solved[key(t)] && !taskUI.confirm) { taskUI.confirm = true; $('#help').innerHTML = '<div class="note">Если открыть решение до того, как задача решена, опыта будет вдвое меньше.<div class="row"><button class="btn sm" data-act="sql-solution">Всё равно открыть</button></div></div>'; return; }
      if (!S.solved[key(t)]) { S.peeked[key(t)] = true; save(); }
      $('#help').innerHTML = '<pre class="code"><code>' + hlSql(t.sol) + '</code></pre>';
    },
    'sql-ai': () => { const t = task(); ask('Ты наставник по SQL, отвечаешь по-русски и коротко. Задача: ' + t.d + '\nМой запрос:\n```sql\n' + $('#src').value.slice(0, 3000) + '\n```\nОбъясни, что в нём верно и что нет, и дай намёк, не переписывая решение целиком. Упомяни, если на большой таблице он будет медленным.', $('#aiout')); }
  });
})();
