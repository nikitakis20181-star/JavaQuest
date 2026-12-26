/* Аккаунты: работает только когда сайт открыт через server/app.py. Без сервера ничего не меняется. */
'use strict';
(function () {
  if (!/^https?:$/.test(location.protocol) || window.claude) return;
  let me = null, rev = 0, ready = false, timer = null, users = null, note = '';

  async function api(path, body) {
    const r = await fetch('api/' + path, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {});
    const d = await r.json();
    if (!r.ok) { const e = new Error(d.error || 'Ошибка сервера'); e.status = r.status; throw e; }
    return d;
  }
  async function pull() {
    const d = await api('state'); rev = d.rev;
    const other = S.check.owner && S.check.owner !== me.id;   // на устройстве остался прогресс другого человека
    const base = other ? defState() : S;
    S = d.state ? merge(base, Object.assign(defState(), d.state)) : base;
    S.check.owner = me.id; persist();
  }
  async function push(retry) {
    if (!me) return true;
    try { rev = (await api('state', { state: S, rev })).rev; return true; }
    catch (e) {
      if (e.status === 409 && !retry) { await pull(); return push(true); }
      if (e.status === 401) { me = null; render(); toast('Войдите заново, чтобы прогресс сохранялся на сервере'); }
      return false;
    }
  }
  const prevSave = save;
  save = function () { prevSave(); if (me && ready) { clearTimeout(timer); timer = setTimeout(push, 1500); } };
  document.addEventListener('visibilitychange', () => { if (document.hidden && me && ready) { clearTimeout(timer); push(); } });

  async function enter(user) { me = user; ready = false; await pull(); ready = true; await push(); }

  const field = (id, label, type, auto) => '<label class="field">' + label + '<input id="' + id + '" type="' + type + '" autocomplete="' + auto + '"></label>';
  let mode = 'login';
  function accountView() {
    if (me) return '<div class="calm"><h1>Аккаунт</h1><section class="panel"><p class="lead">' + esc(me.name) + '</p><p class="muted">' + esc(me.email) + '. Прогресс сохраняется на сервере.</p><button class="btn" data-act="a-out">Выйти</button></section>' +
      '<details class="panel"><summary>Сменить пароль</summary>' + field('a-old', 'Текущий пароль', 'password', 'current-password') + field('a-new', 'Новый пароль', 'password', 'new-password') + '<button class="btn" data-act="a-pass">Сменить</button></details>' +
      (me.role === 'admin' ? '' : '<details class="panel"><summary>Удалить аккаунт</summary><p>Аккаунт и прогресс на сервере удалятся без восстановления.</p>' + field('a-del', 'Пароль', 'password', 'current-password') + '<button class="btn" data-act="a-delete">Удалить навсегда</button></details>') +
      '<p role="status" id="a-msg">' + esc(note) + '</p></div>';
    const reg = mode === 'register';
    return '<div class="calm narrow"><h1>' + (reg ? 'Регистрация' : 'Вход') + '</h1><form class="panel" id="a-form">' + (reg ? field('a-name', 'Имя', 'text', 'name') : '') +
      field('a-email', 'Email', 'email', 'email') + field('a-pw', 'Пароль' + (reg ? ', не меньше 8 символов' : ''), 'password', reg ? 'new-password' : 'current-password') +
      (reg ? '<label class="check"><input id="a-ok" type="checkbox"> <span>Согласен на обработку данных по <a href="privacy.html" target="_blank" rel="noopener">политике</a></span></label>' : '') +
      '<button class="btn primary big">' + (reg ? 'Создать аккаунт' : 'Войти') + '</button><p role="status" id="a-msg">' + esc(note) + '</p></form>' +
      '<button class="btn ghost" data-act="a-mode">' + (reg ? 'Уже есть аккаунт? Войти' : 'Нет аккаунта? Зарегистрироваться') + '</button></div>';
  }
  const say = t => { note = t; const m = $('#a-msg'); if (m) m.textContent = t; };
  async function submit(e) {
    e.preventDefault(); say('Подождите…');
    try {
      const body = { email: $('#a-email').value, password: $('#a-pw').value };
      if (mode === 'register') Object.assign(body, { name: $('#a-name').value, consent: $('#a-ok').checked });
      await enter((await api(mode === 'register' ? 'register' : 'login', body)).user);
      note = ''; go('home'); render(); toast('Вы вошли. Прогресс сохраняется.');
    } catch (err) { say(err.status ? err.message : 'Нет связи с сервером.'); }
  }
  ACT['a-mode'] = () => { mode = mode === 'login' ? 'register' : 'login'; note = ''; render(); };
  ACT['a-out'] = async () => {
    clearTimeout(timer);
    if (!await push()) return say('Прогресс не отправлен, поэтому выход отменён. Проверьте интернет.');
    try { await api('logout', {}); } catch (e) { return say('Нет связи с сервером.'); }
    me = null; S = defState(); persist(); location.hash = 'account'; location.reload();
  };
  ACT['a-pass'] = async () => { try { await api('password', { old: $('#a-old').value, password: $('#a-new').value }); note = 'Пароль изменён.'; render(); } catch (e) { say(e.message); } };
  ACT['a-delete'] = async () => {
    try { clearTimeout(timer); await api('delete', { old: $('#a-del').value }); me = null; S = defState(); persist(); location.hash = 'account'; location.reload(); }
    catch (e) { say(e.message); }
  };

  /* ---------- админ ---------- */
  const day = t => new Date(t * 1000).toLocaleDateString('ru-RU');
  function adminView() {
    if (!me || me.role !== 'admin') return '<h1>Админ-панель</h1><p>Только для администратора. <a href="#account">Войти</a></p>';
    if (!users) { load(); return '<h1>Админ-панель</h1><p class="muted">Загружаю…</p>'; }
    const week = Date.now() / 1000 - 7 * 86400;
    return '<div class="calm"><h1>Админ-панель</h1><section class="panel"><div class="counts"><div><b>' + users.length + '</b><span>пользователей</span></div><div><b>' + users.filter(u => u.seen > week).length + '</b><span>были за 7 дней</span></div></div></section>' +
      '<div class="stack">' + users.map(u => '<details class="panel user"><summary>' + esc(u.name) + ' <small class="muted">' + esc(u.email) + '</small>' + (u.role === 'admin' ? ' <em class="tag">админ</em>' : u.blocked ? ' <em class="tag l3">заблокирован</em>' : '') + '</summary>' +
        '<p>' + Number(u.xp) + ' XP, уроков ' + Number(u.lessons) + ', решено задач ' + Number(u.tasks) + '.<br><span class="muted">Регистрация ' + day(u.created) + ', был ' + day(u.seen) + '.</span></p>' +
        (u.role === 'admin' ? '' : '<div class="row"><button class="btn" data-act="adm" data-do="' + (u.blocked ? 'unblock' : 'block') + '" data-id="' + Number(u.id) + '">' + (u.blocked ? 'Разблокировать' : 'Заблокировать') + '</button><button class="btn ghost" data-act="adm" data-do="delete" data-id="' + Number(u.id) + '">Удалить</button></div>' +
          '<div class="row"><input id="np' + Number(u.id) + '" type="text" autocomplete="off" placeholder="Новый пароль" aria-label="Новый пароль"><button class="btn" data-act="adm" data-do="password" data-id="' + Number(u.id) + '">Задать пароль</button></div>') + '</details>').join('') + '</div></div>';
  }
  async function load() {
    try { users = (await api('admin/users')).users; if (route.name === 'admin') render(); }
    catch (e) { toast(e.message); }
  }
  ACT.adm = async el => {
    const id = +el.dataset.id, action = el.dataset.do;
    if (action === 'delete' && !el.dataset.sure) { el.dataset.sure = '1'; el.textContent = 'Точно удалить?'; return; }
    try { await api('admin/action', { id, action, password: action === 'password' ? $('#np' + id).value : undefined }); toast('Готово'); users = null; render(); }
    catch (e) { toast(e.message); }
  };

  function install() {
    NAV.push(['account', 'Аккаунт', 'user'], ['admin', 'Админ-панель', 'gem']);
    VIEWS.account = accountView; VIEWS.admin = adminView;
    AFTER.account = () => { const f = $('#a-form'); if (f) f.addEventListener('submit', submit); };
    const tile = (href, title, sub) => '<a class="tile" href="#' + href + '">' + icon('user') + '<span><b>' + title + '</b><small>' + sub + '</small></span></a>';
    const meView = VIEWS.me;
    VIEWS.me = () => meView().replace('</h1>', '</h1><div class="tiles mine">' + tile('account', me ? 'Аккаунт' : 'Войти или зарегистрироваться', me ? esc(me.email) : 'Прогресс на всех устройствах') + (me && me.role === 'admin' ? tile('admin', 'Админ-панель', 'Пользователи и их прогресс') : '') + '</div>');
    const homeView = VIEWS.home;
    VIEWS.home = () => me ? homeView() : homeView().replace('</h1>', '</h1><p><a href="#account">Войдите или зарегистрируйтесь</a>, чтобы прогресс сохранялся на всех устройствах.</p>');
    const css = document.createElement('style');
    css.textContent = '.field{display:grid;gap:6px;margin-bottom:16px}.field input{background:var(--bg);border:1px solid var(--line);border-radius:10px;padding:11px 12px;min-width:0}.check{display:flex;gap:10px;margin-bottom:16px}.narrow{max-width:420px;margin:0 auto}.narrow .btn.big{width:100%}.tiles.mine{margin-bottom:20px}.user summary{overflow-wrap:anywhere;cursor:pointer}';
    document.head.appendChild(css);
  }

  api('me').then(async d => {
    if (d.server !== 'javaquest') return;
    install();
    if (d.user) await enter(d.user);
    onHash();
    if (/^#(account|admin)$/.test(location.hash)) render();
  }).catch(() => { /* сервера нет: сайт работает как раньше */ });
})();
