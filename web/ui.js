/* Спокойный интерфейс: пять разделов в меню, главная с одним действием, остальное в хабах. */
'use strict';
(function () {
  NAV.push(['practice', 'Практика', 'code'], ['me', 'Прогресс', 'star']);
  const MENU = [['home', 'Главная', 'home'], ['path', 'Курс', 'path'], ['practice', 'Практика', 'code'], ['interview', 'Собес', 'chat'], ['me', 'Прогресс', 'user']];
  const PARENT = {
    lesson: 'path', task: 'practice', tasks: 'practice', sql: 'practice', sqltask: 'practice', play: 'practice', projects: 'practice', project: 'practice',
    shift: 'practice', review: 'practice', incidents: 'practice', train: 'practice', blitz: 'practice', exam: 'interview',
    profile: 'me', ready: 'me', blind: 'me', duo: 'me', notes: 'me', career: 'me', pro: 'me', more: 'practice'
  };
  const item = id => NAV.find(n => n[0] === id);

  const chrome = renderChrome;
  renderChrome = function () {
    chrome();
    const cur = PARENT[route.name] || route.name;
    const links = MENU.map(([id, label, ic]) => '<a href="#' + id + '"' + (cur === id ? ' aria-current="page"' : '') + '>' + icon(ic) + '<span>' + label + '</span></a>').join('');
    $('#rail nav').innerHTML = links;
    $('#tabbar').innerHTML = links;
  };

  /* плитка раздела: название и одна строка пояснения */
  const tile = id => {
    const n = item(id);
    return n ? '<a class="tile" href="#' + id + '">' + icon(n[2]) + '<span><b>' + n[1] + '</b><small>' + (NAVINFO[id] || '') + '</small></span></a>' : '';
  };
  const group = (title, ids) => '<h2>' + title + '</h2><div class="tiles">' + ids.map(tile).join('') + '</div>';
  Object.assign(NAVINFO, {
    tasks: 'Код с автопроверкой', sql: 'Запросы на настоящей базе', play: 'Свободный код на Java', projects: 'Тикеты, ревью и защита',
    train: 'Вопросы и работа над ошибками', profile: 'Уровень, награды, настройки', ready: 'Что подтянуть', duo: 'Сравнить с партнёром',
    notes: 'Ваши записи и закладки', career: 'Резюме и чек-лист', exam: 'Вопросы на время'
  });

  VIEWS.practice = () => '<div class="calm"><h1>Практика</h1>' +
    group('Писать код', ['tasks', 'sql', 'projects', 'play']) +
    group('Как на работе', ['shift', 'review', 'incidents']) +
    group('Повторить', ['train', 'blitz']) + '</div>';
  VIEWS.more = VIEWS.practice;

  const interview = VIEWS.interview;
  VIEWS.interview = () => interview() + (chat || flip ? '' : '<div class="tiles after">' + tile('exam') + '</div>');

  VIEWS.me = () => {
    const l = levelOf(S.xp), lg = league();
    const bars = MODIDS.map(m => { const p = Math.round(readiness(m) * 100); return '<a href="#path" data-act="openmod" data-m="' + m + '" style="--h:' + hue(m) + '"><span>' + esc(modTitle(m)) + '</span><i><b style="width:' + p + '%"></b></i><em>' + p + '%</em></a>'; }).join('');
    return '<div class="calm"><h1>Прогресс</h1>' +
      '<section class="panel"><p class="lead">Уровень ' + l + ': ' + rank(l) + '</p><p class="muted">' + S.xp + ' XP. Лига «' + lg.name + '», за 7 дней ' + lg.xp + ' XP.</p>' +
      '<div class="counts"><div><b>' + nRead() + '</b><span>из ' + LESSONS.length + ' уроков</span></div><div><b>' + nSolved() + '</b><span>из ' + TASKS.length + ' задач</span></div><div><b>' + nCorrect() + '</b><span>верных ответов</span></div></div></section>' +
      '<details class="panel"><summary>Прогресс по модулям</summary><div class="bars">' + bars + '</div></details>' +
      '<div class="tiles">' + ['profile', 'ready', 'blind', 'career', 'notes', 'duo', 'pro'].map(tile).join('') + '</div></div>';
  };

  VIEWS.home = () => {
    const l = nextLesson(), t = nextTask(), d = dailyTask(), due = Math.min(12, dueCards().length);
    const goal = Math.min(100, Math.round(todayXP() / S.goal * 100)), days = liveStreak();
    const main = l ? { kind: (S.xp ? 'Продолжить: урок ' : 'Первый урок ') + l.id, title: l.t, href: lessonHash(l), btn: S.xp ? 'Продолжить' : 'Начать' }
      : t ? { kind: 'Следующая задача', title: t.t, href: 'task-' + t.id, btn: 'Решать' }
      : { kind: 'Курс пройден', title: 'Повторите слабые темы', href: 'ready', btn: 'Открыть' };
    const row = (ic, title, sub, href) => '<a class="tile" href="#' + href + '">' + icon(ic) + '<span><b>' + esc(title) + '</b><small>' + esc(sub) + '</small></span></a>';
    return '<div class="calm"><h1>' + (S.xp ? 'С возвращением' : 'Начнём путь в Java') + '</h1>' +
      '<div class="goal"><span>Сегодня ' + todayXP() + ' из ' + S.goal + ' XP</span><span>Серия: ' + days + ' ' + plural(days, 'день', 'дня', 'дней') + '</span><div class="meter hot"><b style="width:' + goal + '%"></b></div></div>' +
      '<section class="panel hero"><small>' + main.kind + '</small><h2>' + inl(main.title) + '</h2><a class="btn primary big" href="#' + main.href + '">' + main.btn + '</a></section>' +
      '<h2>Ещё на сегодня</h2><div class="stack">' +
      (S.daily === dayStr() ? '' : row('code', 'Задача дня, +30 XP', d.t, 'task-' + d.id)) +
      row('bag', 'Код-ревью', 'Найдите ошибку в чужом коде', 'review') +
      (due ? row('chat', 'Карточки к собеседованию', due + ' ' + plural(due, 'вопрос', 'вопроса', 'вопросов'), 'interview') : '') +
      '</div></div>';
  };

  const css = document.createElement('style');
  css.textContent = `
#view{padding-top:44px}
#view.v-home,#view.v-practice,#view.v-me,#view.v-more{max-width:720px}
h1{font-size:28px;margin-bottom:24px}
.panel{padding:24px;margin-bottom:20px}
.calm>h2{margin:40px 0 14px;font-size:16px;color:var(--muted)}
.goal{display:flex;flex-wrap:wrap;justify-content:space-between;gap:8px 16px;margin-bottom:28px;color:var(--muted)}
.goal .meter{width:100%}
.hero{padding:36px 32px}
.hero small{color:var(--muted);font-size:14px}
.hero h2{font-size:24px;margin:8px 0 28px}
.btn.big{padding:13px 34px;font-size:17px;justify-content:center}
.stack{display:grid;gap:12px}
.tiles{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:14px}
.tiles.after{margin-top:24px}
.tile{display:flex;gap:16px;align-items:center;padding:20px;border:1px solid var(--line);border-radius:16px;background:var(--panel);text-decoration:none;color:var(--ink);min-width:0}
.tile:hover{border-color:var(--accent)}
.tile .ic{width:24px;height:24px;color:var(--accent)}
.tile span{display:grid;min-width:0;line-height:1.4}
.tile small{color:var(--muted)}
.lead{font:600 20px/1.3 var(--body);margin-bottom:4px}
details.panel summary{cursor:pointer;font-weight:600}
details.panel .bars{margin-top:18px;gap:14px}
#railstats .chips .chip:not(.fire){display:none}
@media (max-width:860px){
  #view{padding:24px 18px 120px}
  #top .chips .chip:not(.fire){display:none}
  #top{flex-wrap:nowrap}
  #tabbar a{font-size:11px}
  h1{font-size:24px}
  .hero{padding:26px 20px}
  .hero .btn.big{width:100%}
  .tiles{grid-template-columns:minmax(0,1fr)}
}`;
  document.head.appendChild(css);
  renderChrome(); if (route.name === 'home') render();
})();
