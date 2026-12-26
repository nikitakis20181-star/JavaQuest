/* Прод-инциденты, блиц, отчёт о прогрессе, праздничный салют и тариф Pro. */
'use strict';
(function () {
  const P = window.PAY || { enabled: false, plans: [] };
  NAV.splice(NAV.findIndex(n => n[0] === 'exam'), 0, ['incidents', 'Инциденты', 'fire'], ['blitz', 'Спринт', 'bolt'], ['pro', P.store ? 'Отчёт' : 'Pro', 'gem']);
  Object.assign(NAVINFO, { incidents: 'Прод сломался: разберитесь', blitz: '60 секунд и серия множителей', pro: 'Тариф и сертификат' });

  /* ---------- лицензия ---------- */
  let lic = null;
  const b64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  async function verify(token) {
    try {
      const [body, sig] = String(token).split('.');
      const key = await crypto.subtle.importKey('jwk', P.publicKey, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
      if (!await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, b64(sig), new TextEncoder().encode(body))) return null;
      const d = JSON.parse(new TextDecoder().decode(b64(body)));
      return !d.exp || d.exp * 1000 > Date.now() ? d : null;
    } catch (e) { return null; }
  }
  const isPro = () => !P.enabled || !!lic;
  const refresh = () => (P.enabled && S.check.license ? verify(S.check.license).then(d => { lic = d; }) : Promise.resolve());
  const lock = what => '<section class="panel"><h2>Это часть Pro</h2><p>' + what + '</p><a class="btn primary" href="#pro">Посмотреть тариф</a></section>';

  /* ---------- инциденты: в каждом шаге первый вариант верный ---------- */
  const INC = [
    ['Деньги списались дважды', 'Клиент пишет: за один заказ два списания. В логах два одинаковых POST с разницей в секунду.', [
      ['Что сделать в первую очередь?', ['Остановить ущерб: найти дубли и вернуть деньги, затем чинить причину', 'Сразу переписать сервис оплаты', 'Удалить вторую строку из базы и никому не говорить'], 'Сначала клиенты и деньги, потом код.'],
      ['Почему появился дубль?', ['Запрос повторили после таймаута, а сервер не умеет узнавать повтор', 'PostgreSQL сам повторяет INSERT', 'Виноват сборщик мусора'], 'Клиенты и сети повторяют запросы: это норма.'],
      ['Надёжное исправление?', ['Ключ идемпотентности с уникальным ограничением в базе', 'Выключить кнопку на фронтенде', 'Проверка SELECT перед INSERT'], 'Два потока пройдут SELECT одновременно, а уникальный индекс пропустит только один.']]],
    ['Список заказов тормозит', 'Страница из 50 заказов открывается 8 секунд. Неделю назад было быстро.', [
      ['С чего начать?', ['Измерить: включить лог SQL и посмотреть число и время запросов', 'Добавить сервер', 'Переписать на другой фреймворк'], 'Без замера чинят не то.'],
      ['В логе 101 запрос на одну страницу. Что это?', ['N+1 из ленивых связей', 'Нормальная работа JPA', 'Атака на базу'], 'Один запрос за списком и по запросу на каждую связь.'],
      ['Как исправить?', ['join fetch или EntityGraph, для списка DTO-проекция', 'Сделать все связи EAGER', 'Увеличить пул соединений'], 'EAGER прячет проблему и тянет лишнее везде.']]],
    ['Сервис падает с OutOfMemoryError', 'Раз в сутки контейнер перезапускается.', [
      ['Что собрать?', ['Дамп кучи при OOM и графики памяти', 'Только перезапускать по расписанию', 'Увеличить -Xmx и закрыть задачу'], 'Флаг HeapDumpOnOutOfMemoryError сохранит улики.'],
      ['В дампе миллионы объектов в static Map. Причина?', ['Самодельный кэш без ограничения и вытеснения', 'Слишком много потоков', 'Утечка в JVM'], 'Всё, до чего можно дойти от static-поля, не удаляется.'],
      ['Исправление?', ['Кэш с лимитом размера и временем жизни', 'Вызывать System.gc() по таймеру', 'Заменить HashMap на TreeMap'], 'Caffeine или Redis умеют вытеснять записи.']]],
    ['Остаток ушёл в минус', 'На складе −3 ноутбука после распродажи.', [
      ['Где ошибка?', ['Проверка остатка и списание разделены, два заказа прошли проверку одновременно', 'int переполнился', 'Ошибка округления'], 'Это гонка «проверил, потом сделал».'],
      ['Поможет ли synchronized в сервисе при трёх копиях приложения?', ['Нет: у каждой копии свой монитор', 'Да, всегда', 'Да, если метод static'], 'Защита должна быть там, где общие данные.'],
      ['Что сделать?', ['UPDATE ... SET stock = stock - ? WHERE stock >= ? и CHECK (stock >= 0)', 'Сделать Thread.sleep перед списанием', 'Пересчитывать остаток ночью'], 'Один атомарный запрос и ограничение как страховка.']]],
    ['Пул соединений исчерпан', 'Все запросы висят: connection is not available.', [
      ['Что проверить?', ['Долгие транзакции и что происходит внутри них', 'Версию Java', 'Размер jar-файла'], 'Соединение занято, пока идёт транзакция.'],
      ['Внутри @Transactional идёт HTTP-вызов на 30 секунд. Что не так?', ['Соединение с базой простаивает всё это время', 'HTTP нельзя вызывать из Java', 'Нужна аннотация @Async на репозитории'], 'Внешние вызовы выносят из транзакции.'],
      ['Правильный план?', ['Короткие транзакции до и после вызова, таймаут на HTTP', 'Пул на 1000 соединений', 'Убрать все транзакции'], 'Большой пул лишь переносит очередь в базу.']]],
    ['Пароль базы попал в GitHub', 'Коллега заметил application.yml с паролем в публичном репозитории.', [
      ['Первое действие?', ['Сменить пароль', 'Удалить файл новым коммитом и успокоиться', 'Сделать репозиторий приватным и всё'], 'Считайте секрет утёкшим: он уже мог быть скопирован.'],
      ['Где хранить секреты?', ['В переменных окружения или хранилище секретов', 'В комментарии в коде', 'В README'], 'В Git остаётся только имя переменной.'],
      ['Как не повторить?', ['.gitignore и проверка секретов в CI', 'Просить всех быть внимательнее', 'Запретить коммиты по пятницам'], 'Автоматика надёжнее памяти.']]],
    ['Задача по расписанию отправила письма трижды', 'Приложение развернули в трёх копиях.', [
      ['Почему трижды?', ['@Scheduled срабатывает в каждой копии', 'SMTP повторяет письма', 'Ошибка часового пояса'], 'Копии не знают друг о друге.'],
      ['Как разделить работу?', ['Захватывать записи в базе: FOR UPDATE SKIP LOCKED или общий замок', 'static boolean sent', 'Запускать задачу реже'], 'Нужна общая для копий точка согласования.'],
      ['Воркер упал после захвата. Что нужно?', ['Срок аренды, после которого задачу берут снова, и идемпотентная отправка', 'Считать задачу выполненной', 'Удалить задачу'], 'Падения случаются между любыми двумя строками.']]],
    ['Ночью изменилась дата у платежей', 'Платежи в 23:30 по Москве попали в отчёт за другой день.', [
      ['Вероятная причина?', ['Сервер считает дату в своём часовом поясе, а отчёт по московскому', 'База теряет минуты', 'LocalDate округляет вверх'], 'Один и тот же момент имеет разные даты в разных поясах.'],
      ['Что хранить?', ['Момент в UTC (Instant, timestamptz), а пояс применять при показе и в отчёте', 'Строку «вчера вечером»', 'LocalDateTime без пояса'], 'LocalDateTime не говорит, какой это момент.'],
      ['Как тестировать?', ['Передавать Clock и проверять границу суток', 'Ждать полуночи', 'Менять часы на сервере'], 'Clock делает время входным параметром.']]]
  ];
  const FREE = 3;
  let inc = null;
  const mix = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const best = () => (S.check.inc = S.check.inc || {});
  const opts = i => mix(INC[i][2][0][1].map((t, n) => n));
  VIEWS.incidents = () => {
    if (!inc) return '<h1>Прод-инциденты</h1><p class="muted">Вы дежурный разработчик. В каждом случае три решения подряд.</p><div class="modes">' + INC.map((x, i) => '<button class="mode" data-act="i-open" data-v="' + i + '"><b>' + x[0] + '</b><span>' + (best()[i] === 3 ? 'Решён без ошибок ✓' : best()[i] !== undefined ? 'Лучший результат: ' + Number(best()[i]) + ' из 3' : 'Не решён') + (P.enabled && i >= FREE ? ' · Pro' : '') + '</span></button>').join('') + '</div>';
    const [title, story, steps] = INC[inc.i];
    if (inc.i >= FREE && !isPro()) return '<h1>' + title + '</h1>' + lock('Бесплатно открыты первые три инцидента.') + '<button class="btn" data-act="i-back">К списку</button>';
    if (inc.s === steps.length) return '<h1>' + title + '</h1><section class="panel"><h2>Разбор закрыт: ' + inc.ok + ' из 3</h2><p>' + (inc.ok === 3 ? 'Отличное дежурство.' : 'Пройдите ещё раз и обратите внимание на объяснения.') + '</p><button class="btn primary" data-act="i-back">Другой инцидент</button></section>';
    const [q, a, why] = steps[inc.s];
    return '<h1>' + title + '</h1><section class="panel"><p>' + story + '</p><h2>Шаг ' + (inc.s + 1) + ': ' + q + '</h2><div class="choices">' + inc.order.map(n => '<button class="btn choice' + (inc.pick !== null && n === 0 ? ' right' : inc.pick === n ? ' wrong' : '') + '" data-act="i-pick" data-v="' + n + '"' + (inc.pick !== null ? ' disabled' : '') + '>' + esc(a[n]) + '</button>').join('') + '</div>' + (inc.pick !== null ? '<div class="note">' + (inc.pick === 0 ? 'Верно. ' : 'Не лучшее решение. ') + esc(why) + '</div><button class="btn primary" data-act="i-next">Дальше</button>' : '') + '</section><button class="btn ghost" data-act="i-back">К списку</button>';
  };
  ACT['i-open'] = el => { const i = +el.dataset.v; inc = { i, s: 0, ok: 0, pick: null, order: opts(i) }; render(); window.scrollTo(0, 0); };
  ACT['i-pick'] = el => { inc.pick = +el.dataset.v; if (!inc.pick) inc.ok++; render(); };
  ACT['i-next'] = () => { inc.s++; inc.pick = null; inc.order = mix([0, 1, 2]); if (inc.s === 3) { if (!(best()[inc.i] >= inc.ok)) best()[inc.i] = inc.ok; save(); if (inc.ok === 3) salute(); } render(); };
  ACT['i-back'] = () => { inc = null; render(); window.scrollTo(0, 0); };

  /* ---------- блиц ---------- */
  let bz = null, bzTimer = null;
  const pool = () => Object.values(Q).filter(q => q.t === 'mcq' && q.o && !q.code);
  function nextQ() { const q = pool()[Math.floor(Math.random() * pool().length)]; bz.q = q; bz.opts = mix(q.o.map((t, i) => i)); }
  function stop() { clearInterval(bzTimer); bz.done = true; if (bz.score > (S.check.blitz || 0)) { S.check.blitz = bz.score; bz.record = true; salute(); } save(); if (route.name === 'blitz') render(); }
  VIEWS.blitz = () => {
    if (!bz) return '<h1>Спринт</h1><section class="panel"><p>60 секунд на вопросы. Верные ответы подряд увеличивают множитель, ошибка его сбрасывает и отнимает 3 секунды.</p><p><b>Рекорд: ' + Number(S.check.blitz || 0) + '</b></p><button class="btn primary" data-act="b-start">Старт</button></section>';
    if (bz.done) return '<h1>Время вышло: ' + bz.score + '</h1><section class="panel"><p>' + (bz.record ? 'Новый рекорд!' : 'Рекорд: ' + Number(S.check.blitz || 0)) + '</p><button class="btn primary" data-act="b-start">Ещё раз</button></section>';
    return '<h1>Спринт</h1><p class="chips2"><em class="tag">Осталось <span id="bztime">' + Math.max(0, Math.ceil((bz.end - Date.now()) / 1000)) + '</span> с</em><em class="tag">Очки ' + bz.score + '</em><em class="tag">Множитель ×' + Math.min(5, 1 + bz.combo) + '</em></p><section class="panel"><p><b>' + inl(bz.q.q) + '</b></p><div class="choices">' + bz.opts.map(i => '<button class="btn choice" data-act="b-ans" data-v="' + i + '">' + inl(bz.q.o[i]) + '</button>').join('') + '</div>' + (bz.miss ? '<p class="muted">Прошлый верный ответ: ' + inl(bz.miss) + '</p>' : '') + '</section>';
  };
  ACT['b-start'] = () => {
    bz = { end: Date.now() + 60000, score: 0, combo: 0 }; nextQ(); clearInterval(bzTimer);
    bzTimer = setInterval(() => { if (Date.now() >= bz.end) return stop(); const t = $('#bztime'); if (t) t.textContent = Math.ceil((bz.end - Date.now()) / 1000); }, 250);
    render();
  };
  ACT['b-ans'] = el => { if (+el.dataset.v === 0) { bz.score += Math.min(5, 1 + bz.combo); bz.combo++; bz.miss = ''; } else { bz.combo = 0; bz.end -= 3000; bz.miss = bz.q.o[0]; } nextQ(); render(); };

  /* ---------- салют ---------- */
  function salute() {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const box = document.createElement('div'); box.className = 'salute'; box.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < 60; i++) { const p = document.createElement('i'); p.style.cssText = 'left:' + Math.random() * 100 + '%;background:hsl(' + Math.random() * 360 + ' 80% 55%);animation-delay:' + Math.random() * .4 + 's'; box.appendChild(p); }
    document.body.appendChild(box); setTimeout(() => box.remove(), 2400);
  }
  const wins = () => nSolved() + Object.keys(S.solved).filter(k => k.startsWith('sql-')).length + Object.keys(S.check).filter(k => k.startsWith('tk-') && S.check[k] === 'done').length;
  let seen = null;
  const origSave = save;
  save = function () { origSave(); const n = wins(); if (seen !== null && n > seen) salute(); seen = n; };
  setTimeout(() => { seen = wins(); }, 500);

  /* ---------- отчёт о прогрессе ---------- */
  function certificate(name) {
    const c = document.createElement('canvas'); c.width = 1200; c.height = 800;
    const g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, 1200, 800);
    g.strokeStyle = '#4a3fd6'; g.lineWidth = 14; g.strokeRect(30, 30, 1140, 740);
    g.textAlign = 'center'; g.fillStyle = '#151a2d';
    const line = (t, y, size, color) => { g.fillStyle = color || '#151a2d'; g.font = '600 ' + size + 'px system-ui, sans-serif'; g.fillText(t, 600, y, 1060); };
    line('JavaQuest', 140, 44, '#4a3fd6'); line('Отчёт о прогрессе в обучении', 230, 36); line(name, 340, 60);
    line('Уроков: ' + nRead() + ' · Задач на Java: ' + nSolved() + ' · Опыт: ' + S.xp + ' XP', 450, 30);
    line('Дата: ' + new Date().toLocaleDateString('ru-RU'), 510, 28);
    line('Самопроверка в тренажёре. Не является документом об образовании.', 690, 24, '#575f79');
    return c.toDataURL('image/png');
  }

  /* ---------- страница Pro ---------- */
  VIEWS.pro = () => {
    const code = S.check.license;
    const report = '<section class="panel"><h2>Отчёт о прогрессе</h2>' + (isPro() ? '<label>Имя <input id="certname" maxlength="40" value="' + esc(S.check.myname || '') + '"></label> <button class="btn" data-act="cert">Создать картинку</button><div id="certout"></div>' : '<p>Доступен в Pro.</p>') + '</section>';
    if (P.store) return '<h1>Отчёт о прогрессе</h1>' + report;   // сборка для магазинов: без цен и внешней оплаты
    return '<h1>JavaQuest Pro</h1>' +
      (!P.enabled ? '<section class="panel"><p><b>Сейчас всё открыто бесплатно.</b> Приём оплаты ещё не подключён.</p></section>' : lic ? '<section class="panel"><p><b>Pro активен</b>' + (lic.exp ? ' до ' + new Date(lic.exp * 1000).toLocaleDateString('ru-RU') : '') + '.</p></section>' : '') +
      '<div class="modes">' + P.plans.map(p => '<div class="mode"><b>' + esc(p.title) + '</b><span>' + Number(p.price) + ' ₽ за ' + Number(p.days) + ' дней, без автопродления</span><span>Все инциденты и отчёт о прогрессе картинкой</span><button class="btn primary" data-act="pay" data-v="' + esc(p.code) + '"' + (P.enabled ? '' : ' disabled') + '>Оплатить</button></div>').join('') + '</div>' +
      (P.enabled ? '<section class="panel"><label>Email для чека и восстановления <input id="payemail" type="email" autocomplete="email"></label><p id="paymsg" role="status"></p>' + (S.check.order ? '<button class="btn" data-act="pay-check">Я оплатил, проверить</button>' : '') + '<h3>Уже есть код доступа?</h3><textarea id="licin" class="resume" rows="2" aria-label="Код доступа">' + esc(code || '') + '</textarea><button class="btn" data-act="lic-set">Активировать</button></section>' : '') +
      report;
  };
  const msg = t => { const m = $('#paymsg'); if (m) m.textContent = t; };
  ACT.cert = () => { const url = certificate($('#certname').value.trim() || 'Ученик'); $('#certout').innerHTML = '<img class="cert" alt="Отчёт о прогрессе" src="' + url + '"><p><a class="btn" download="javaquest.png" href="' + url + '">Скачать</a></p>'; };
  async function activate(token) {
    const d = await verify(token);
    if (!d) return msg('Код недействителен или срок доступа истёк.');
    S.check.license = token; S.check.order = ''; lic = d; save(); render(); salute();
  }
  ACT['lic-set'] = () => activate($('#licin').value.trim());
  ACT.pay = async el => {
    const email = $('#payemail').value.trim();
    if (!/^\S+@\S+\.\S+$/.test(email)) return msg('Укажите email.');
    msg('Создаю платёж…');
    try {
      const r = await fetch(P.api + '/api/pay', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ plan: el.dataset.v, email }) });
      const d = await r.json();
      if (!r.ok || !/^https:\/\//.test(d.url)) throw new Error();
      S.check.order = d.order; save(); location.href = d.url;
    } catch (e) { msg('Не получилось создать платёж. Деньги не списаны, попробуйте позже.'); }
  };
  ACT['pay-check'] = async () => {
    msg('Проверяю…');
    try {
      const r = await fetch(P.api + '/api/license?order=' + encodeURIComponent(S.check.order));
      const d = await r.json();
      if (d.license) return activate(d.license);
      msg('Оплата пока не подтверждена. Попробуйте через минуту.');
    } catch (e) { msg('Нет связи с сервером.'); }
  };
  setTimeout(() => refresh().then(() => { if (route.name === 'pro' || route.name === 'incidents') render(); }), 600);

  const css = document.createElement('style');
  css.textContent = `
.salute{position:fixed;inset:0;pointer-events:none;z-index:70;overflow:hidden}
.salute i{position:absolute;top:-12px;width:8px;height:12px;border-radius:2px;animation:fall 1.8s ease-in forwards}
@keyframes fall{to{transform:translateY(105vh) rotate(720deg);opacity:.2}}
.choices{display:grid;gap:8px;margin:10px 0}
.choice{justify-content:flex-start;text-align:left;white-space:normal;height:auto}
.choice.right{border-color:var(--good);background:var(--good-soft);opacity:1}
.choice.wrong{border-color:var(--bad);background:var(--bad-soft);opacity:1}
.cert{max-width:100%;margin-top:10px;border-radius:10px}
#payemail,#certname{background:var(--bg);border:1px solid var(--line);border-radius:8px;padding:6px 10px;max-width:100%}`;
  document.head.appendChild(css);
})();
/* ссылка на политику конфиденциальности в сборке для магазинов */
(function () {
  if (!(window.PAY && window.PAY.store)) return;
  const profile = VIEWS.profile;
  VIEWS.profile = () => profile() + '<p><a href="privacy.html">Политика конфиденциальности</a></p>';
})();
