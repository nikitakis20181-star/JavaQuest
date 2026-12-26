/* Карта курса: карточки модулей и уроков. */
'use strict';
(function () {
  const mins = l => Math.max(1, Math.round(l.md.split(/\s+/).length / 130));
  function teaser(l) {
    const p = l.md.replace(/```[\s\S]*?```/g, '').split('\n').map(x => x.trim()).find(x => x.length > 40 && !/^[#|>\-*\d]/.test(x)) ||
      l.md.replace(/```[\s\S]*?```/g, '').replace(/^#.*$/gm, '').trim();
    return p.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/(^|\n)\s*(?:[-*]|\d+\.)\s+/g, '$1').replace(/[*`#>|]/g, '').replace(/\s+/g, ' ').slice(0, 150);
  }
  function lessons(id, nx) {
    const list = LESSONS.filter(l => l.mod === id);
    return '<div class="lcards">' + list.map((l, i) => {
      const done = S.read[l.id], next = nx && nx.id === l.id;
      return '<a class="lcard' + (done ? ' done' : '') + (next ? ' next' : '') + '" href="#' + lessonHash(l) + '"><span class="lnum"><span>Урок ' + (i + 1) + '</span><span>' + (done ? 'Пройден ✓' : next ? 'Следующий' : '') + '</span></span><b>' + inl(l.t) + '</b><p>' + esc(teaser(l)) + '</p><small>' + mins(l) + ' мин чтения</small></a>';
    }).join('') + '</div>';
  }
  function body(id, nx) {
    const tab = ui.ptab || 'l';
    const th = THEORY.find(m => m.id === id), qm = MODS.find(m => m.id === id), ts = TASKS.filter(t => t.m === id);
    const tabs = [['l', 'Уроки'], qm && ['q', 'Квизы'], ts.length && ['t', 'Задачи'], th && th.self.length && ['s', 'Проверь себя']].filter(Boolean);
    const cur = tabs.some(t => t[0] === tab) ? tab : 'l';
    let h = '<div class="pills" style="margin:6px 0 12px">' + tabs.map(([v, n]) => '<button data-act="ptab" data-v="' + v + '" aria-pressed="' + (cur === v) + '">' + n + '</button>').join('') + '</div>';
    if (cur === 'l') return h + lessons(id, nx);
    /* остальные вкладки берём из прежней разметки модуля */
    const box = document.createElement('div'); box.innerHTML = moduleBody(id);
    const title = { q: 'Квизы', t: 'Задачи с кодом', s: 'Проверь себя' }[cur];
    const head = [...box.querySelectorAll('h3')].find(x => x.textContent === title);
    return h + (head && head.nextElementSibling ? head.nextElementSibling.outerHTML : '');
  }
  VIEWS.path = () => {
    const nx = nextLesson();
    if (pathOpen === null) pathOpen = nx ? nx.mod : MODIDS[0];
    const read = nRead(), pct = Math.round(read / LESSONS.length * 100);
    return '<h1>Карта курса</h1><section class="chero"><div><small>Пройдено ' + read + ' из ' + LESSONS.length + ' уроков</small><h2>' + (nx ? inl(nx.t) : 'Все уроки пройдены') + '</h2><div class="meter"><b style="width:' + pct + '%"></b></div></div>' +
      (nx ? '<a class="btn" href="#' + lessonHash(nx) + '">' + (read ? 'Продолжить' : 'Начать') + '</a>' : '') + '</section>' +
      '<input id="search" type="search" placeholder="Поиск по урокам: HashMap, транзакция, record" value="' + esc(ui.search) + '" aria-label="Поиск по урокам"><div id="hits" class="hits">' + searchResults(ui.search) + '</div>' +
      '<div class="mods">' + MODIDS.map(id => {
        const open = pathOpen === id, p = Math.round(readiness(id) * 100), all = LESSONS.filter(l => l.mod === id);
        return '<section class="mcard' + (open ? ' open' : '') + '" style="--h:' + hue(id) + '"><button class="mhead" data-act="mod" data-m="' + id + '" aria-expanded="' + open + '"><i>' + id + '</i><span><b>' + esc(modTitle(id)) + '</b><small>' +
          all.filter(l => S.read[l.id]).length + ' из ' + all.length + ' уроков · ' + TASKS.filter(t => t.m === id).length + ' задач</small><span class="meter" style="display:block"><b style="width:' + p + '%"></b></span></span><em>' + p + '%</em></button>' +
          (open ? '<div class="mbody">' + body(id, nx) + '</div>' : '') + '</section>';
      }).join('') + '</div>';
  };
  ACT.ptab = el => { ui.ptab = el.dataset.v; const y = window.scrollY; render(); window.scrollTo(0, y); };
  const lesson = VIEWS.lesson;
  VIEWS.lesson = () => {
    const h = lesson(), l = LESSONS.find(x => x.id === route.arg);
    if (!l) return h;
    const all = LESSONS.filter(x => x.mod === l.mod);
    return h.replace('</h1>', '</h1><div class="lmeta"><span class="tag">Урок ' + (all.indexOf(l) + 1) + ' из ' + all.length + '</span><span class="tag">' + mins(l) + ' мин чтения</span>' + (S.read[l.id] ? '<span class="tag ok">Пройден</span>' : '') + '</div>');
  };
})();
