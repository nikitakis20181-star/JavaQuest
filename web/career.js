/* Карьерный рост: карта навыков, образцы резюме, сборка своего резюме. */
'use strict';
(function () {
  const SKILLS = {
    Junior: ['Java Core и ООП', 'Коллекции', 'Stream API', 'Исключения', 'Git', 'SQL: JOIN, GROUP BY', 'JPA/Hibernate', 'Spring Boot, REST', 'JUnit, Mockito', 'Maven', 'Docker (запуск)', 'HTTP'],
    Middle: ['Многопоточность', 'JVM и GC', 'Транзакции и изоляция', 'Индексы и планы запросов', 'Spring Security', 'Kafka', 'Redis', 'Testcontainers', 'CI/CD', 'Идемпотентность и Outbox', 'Логи и метрики'],
    Senior: ['System design', 'Распределённые транзакции (Saga)', 'Профилирование и тюнинг', 'Отказоустойчивость', 'Архитектурные решения (ADR)', 'Разбор инцидентов', 'Наставничество и ревью']
  };
  const SAMPLES = {
    'Junior': 'Иван Примеров\nJunior Java Developer · Город · email · github.com/example\n\nО себе\nПишу бэкенд на Java и Spring Boot. Сделал два проекта с тестами и Docker. Ищу команду с код-ревью.\n\nНавыки\nJava 21, Spring Boot, Spring Data JPA, PostgreSQL, Flyway, JUnit, Testcontainers, Docker, Git\n\nПроекты\nТрекер задач (github.com/example/tracker)\n• REST API с регистрацией и ролями, 3 сущности, миграции\n• Защитил одновременное редактирование через @Version\n• 40 тестов, сборка в CI\n\nИнтернет-магазин (github.com/example/shop)\n• Резерв товара атомарным UPDATE, тест на параллельные покупки\n• Повторные запросы не создают дубли заказов\n\nОбразование\nВуз или курс, год. Английский: читаю документацию.',
    'Junior с опытом из другой сферы': 'Мария Образцова\nJava Backend Developer (Junior) · email · github.com/example\n\nО себе\n4 года работала в логистике, знаю процессы склада и заказов. Перешла в разработку и сделала сервис учёта поставок.\n\nНавыки\nJava 21, Spring Boot, PostgreSQL, SQL, JUnit, Docker, Git\n\nПроект: учёт поставок\n• Решает знакомую задачу: расхождения остатков при приёмке\n• Отчёт ускорен индексом (замеры в README)\n\nОпыт\nСпециалист по логистике: разбирала расхождения, писала требования к учётной системе.',
    'Middle': 'Пётр Шаблонов\nMiddle Java Developer · email\n\nНавыки\nJava 21, Spring Boot, PostgreSQL, Kafka, Redis, Docker, Kubernetes, Prometheus\n\nОпыт: компания, сервис заказов, 2 года\n• Убрал N+1 и добавил индекс: p95 списка заказов 900 → 120 мс\n• Внедрил Outbox, исчезли потерянные события\n• Вёл ревью и помог новичку выйти на задачи за 3 недели'
  };
  const key = s => 'sk-' + s;
  const count = l => SKILLS[l].filter(s => S.check[key(s)]).length;
  function resume() {
    const have = Object.values(SKILLS).flat().filter(s => S.check[key(s)]);
    return 'Имя Фамилия\nJava Developer · город · email · ссылка на GitHub\n\nО себе\n(2–3 предложения: что умеете и что сделали)\n\nНавыки\n' + (have.join(', ') || '(отметьте навыки выше)') + '\n\nПроекты\n' + (((window.PROJECT_LINES || (() => []))().join('\n\n')) || 'Название (ссылка)\n• задача, которую решает\n• что сделали вы\n• результат или замер') + '\n\nОбразование';
  }
  const base = VIEWS.career, after = AFTER.career;
  VIEWS.career = () => '<h1>Карьерный рост</h1><section class="panel"><h2>Мои навыки</h2><p class="muted">Отмечайте только то, что сможете объяснить и показать в коде.</p>' +
    Object.keys(SKILLS).map(l => '<h3>' + l + ': ' + count(l) + ' из ' + SKILLS[l].length + '</h3><div class="meter hot"><b style="width:' + Math.round(count(l) / SKILLS[l].length * 100) + '%"></b></div>' +
      SKILLS[l].map(s => '<label class="pcheck"><input type="checkbox" data-skill="' + esc(s) + '"' + (S.check[key(s)] ? ' checked' : '') + '><span>' + esc(s) + '</span></label>').join('')).join('') + '</section>' +
    '<section class="panel"><h2>Образцы резюме</h2><p class="muted">Люди и цифры вымышлены. Берите структуру, а пишите только то, что делали сами.</p>' +
    Object.entries(SAMPLES).map(([n, t]) => '<details class="test"><summary>' + esc(n) + '</summary><pre class="code plain wrap">' + esc(t) + '</pre></details>').join('') + '</section>' +
    '<section class="panel"><h2>Моё резюме</h2><textarea id="myres" class="resume" rows="14" aria-label="Моё резюме">' + esc(S.check.resume || resume()) + '</textarea><div class="row"><button class="btn primary" data-act="res-copy">Скопировать</button><button class="btn" data-act="res-new">Собрать заново из навыков</button></div></section>' +
    base().replace(/^<h1>[\s\S]*?<\/h1>/, '');
  AFTER.career = () => {
    if (after) after();
    document.querySelectorAll('[data-skill]').forEach(c => c.addEventListener('change', () => { S.check[key(c.dataset.skill)] = c.checked ? 1 : 0; save(); const y = window.scrollY; render(); window.scrollTo(0, y); }));
    $('#myres').addEventListener('input', e => { S.check.resume = e.target.value; save(); });
  };
  ACT['res-copy'] = () => { const a = $('#myres'); a.select(); const fail = () => toast('Выделено. Скопируйте вручную'); try { navigator.clipboard.writeText(a.value).then(() => toast('Скопировано'), fail); } catch (e) { fail(); } };
  ACT['res-new'] = el => { if (S.check.resume && !el.dataset.sure) { el.dataset.sure = '1'; el.textContent = 'Заменить мой текст?'; return; } S.check.resume = ''; save(); render(); };
})();
