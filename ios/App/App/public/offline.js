/* Только для версии одним файлом: прогресс можно держать в обычном файле на диске. */
'use strict';
(function () {
  if (location.protocol !== 'file:') return;
  const NAME = 'javaquest-progress.json';
  let handle = null, savedAt = +(S.check.fileSaved || 0), timer = null;
  const fresh = !S.t;
  const when = t => new Date(t).toLocaleString('ru-RU', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
  const dirty = () => S.t > savedAt;
  async function writeHandle() { const w = await handle.createWritable(); await w.write(JSON.stringify(S)); await w.close(); }
  const origSave = save;
  save = function () {
    origSave();
    if (handle) { clearTimeout(timer); timer = setTimeout(() => writeHandle().then(() => { savedAt = S.t; }, () => { handle = null; toast('Автосохранение в файл остановлено'); }), 1000); }
  };
  async function toFile() {
    S.check.fileSaved = Date.now(); S.t = S.check.fileSaved; persist();
    try {
      if (window.showSaveFilePicker) {
        handle = await window.showSaveFilePicker({ suggestedName: NAME });
        await writeHandle(); toast('Сохранено. Пока страница открыта, файл обновляется сам');
      } else {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([JSON.stringify(S)], { type: 'application/json' }));
        a.download = NAME; document.body.appendChild(a); a.click(); a.remove();
        toast('Файл прогресса в папке «Загрузки»');
      }
      savedAt = S.t; render();
    } catch (e) { handle = null; if (!e || e.name !== 'AbortError') toast('Не получилось сохранить файл'); }
  }
  function fromFile() {
    const i = document.createElement('input'); i.type = 'file'; i.accept = '.json,application/json';
    i.onchange = () => i.files[0] && i.files[0].text().then(text => {
      const d = JSON.parse(text);
      if (typeof d.xp !== 'number' || !d.done) throw new Error();
      S = Object.assign(defState(), d, { reset: Date.now() }); persist(); savedAt = S.t; render(); toast('Прогресс загружен');
    }).catch(() => toast('Это не файл прогресса JavaQuest'));
    i.click();
  }
  const panel = () => '<section class="panel"><h2>Прогресс в файле</h2><p class="muted">' +
    (fresh ? 'В этом браузере сохранённого прогресса не нашлось. Если вы уже занимались, загрузите свой файл.' : 'Прогресс прошлых занятий найден в браузере. Для надёжности держите копию в файле.') +
    ' ' + (savedAt ? 'Последнее сохранение в файл: ' + when(savedAt) + '.' : 'В файл ещё не сохраняли.') +
    '</p><div class="row"><button class="btn primary" data-act="file-save">Сохранить в файл</button><button class="btn" data-act="file-load">Загрузить из файла</button></div></section>';
  ACT['file-save'] = toFile;
  ACT['file-load'] = fromFile;
  for (const name of ['home', 'profile']) { const v = VIEWS[name]; VIEWS[name] = () => v() + panel(); }
  addEventListener('beforeunload', e => { if (!handle && dirty()) { e.preventDefault(); e.returnValue = ''; } });
})();
