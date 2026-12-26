/* Проекты: тикеты, доска, самопроверка, ревью, защита, строки в резюме. */
'use strict';
(function () {
  const P = [];
  /* этапы: 'Название: пункт; пункт; пункт' */
  const add = (id, lvl, title, goal, stack, data, api, stages, ask) => P.push({ id, lvl, title, goal, stack, data, api, ask, stages: stages.map(s => { const i = s.indexOf(': '); return { t: s.slice(0, i), items: s.slice(i + 2).split('; ') }; }) });
  const BASE = 'Java 21 или 25, Spring Boot, PostgreSQL, Flyway, JUnit, Testcontainers, Docker Compose';
  const start = 'Каркас: проект на start.spring.io и репозиторий Git; docker-compose с PostgreSQL; первая миграция Flyway; health-эндпоинт отвечает 200';
  const ship = 'Выпуск: Dockerfile в несколько стадий; CI запускает тесты на каждый push; README с запуском одной командой; описание API (OpenAPI)';

  add('finance', 'Junior', 'Учёт личных финансов', 'Сервис, где человек записывает доходы и расходы и видит итоги по категориям. Первый полный путь: запрос, правило, база, тест.', 'Java 21, Spring Boot, Spring MVC, PostgreSQL, Spring Data JPA, Flyway, Validation, JUnit 5, Git',
    'categories(id, name UNIQUE)\noperations(id, category_id, type, amount, happened_on, comment)',
    'GET|POST /categories\nGET|POST /operations\nDELETE /operations/{id}\nGET /reports/monthly?month=2026-12',
    ['Каркас: проект на start.spring.io и репозиторий Git; PostgreSQL в docker compose; первая миграция Flyway; приложение стартует', 'Категории: создать и получить список; дубль названия даёт 409; тест сервиса', 'Операции: сумма больше нуля, BigDecimal; валидация запроса и понятная ошибка 400; список с пагинацией', 'Отчёт: итоги по категориям за месяц одним запросом; тесты на пустой месяц и границы дат', 'Выпуск: README с запуском; примеры запросов; CI запускает тесты'],
    'Почему деньги нельзя хранить в double? Где проверяется сумма и почему не только в контроллере?');

  add('tasks', 'Middle', 'Трекер задач команды', 'Сервис, где команды ведут проекты и задачи. Учит полному пути запроса и правам доступа.', BASE + ', Spring Security',
    'users(id, email, password_hash)\nprojects(id, name, owner_id)\nmembers(project_id, user_id, role)\ntasks(id, project_id, title, status, assignee_id, due_date, version)\ncomments(id, task_id, author_id, text, created_at)',
    'POST /auth/register, /auth/login\nGET|POST /projects\nPOST /projects/{id}/members\nGET|POST /projects/{id}/tasks\nPATCH /tasks/{id}\nPOST /tasks/{id}/comments',
    [start, 'Пользователи: регистрация с bcrypt; вход и токен или сессия; тест на неверный пароль', 'Задачи: CRUD с DTO и валидацией; статусы меняются только по разрешённым переходам; фильтры и пагинация; единый формат ошибок', 'Права: чужой проект недоступен; роли owner и member; тесты на 403 и 404', 'Надёжность: оптимистичная блокировка задачи; нет N+1 в списке; интеграционные тесты с Testcontainers', ship],
    'Как вы проверяете права на объект? Что будет, если двое меняют одну задачу?');

  add('shop', 'Middle', 'Интернет-магазин: заказы и склад', 'Каталог, корзина, заказ и резерв товара. Главное: не продать то, чего нет.', BASE + ', Redis',
    'products(id, name, price, stock, version)\ncarts(user_id, product_id, qty)\norders(id, user_id, status, total, idempotency_key UNIQUE)\norder_items(order_id, product_id, qty, price)',
    'GET /products?query=&page=\nPUT /cart/items/{productId}\nPOST /orders (Idempotency-Key)\nPOST /orders/{id}/cancel\nGET /orders/{id}',
    [start, 'Каталог: поиск и пагинация; индекс под поиск, проверен через EXPLAIN; кэш карточки в Redis с инвалидацией', 'Заказ: цена копируется в позицию; списание остатка одним UPDATE с условием; отмена возвращает товар', 'Повторы: повторный POST с тем же ключом не создаёт второй заказ; тест: 50 параллельных покупок последних 10 штук', 'Фон: неоплаченные заказы отменяются по расписанию; не ломается при двух экземплярах', ship],
    'Как вы гарантируете, что остаток не уйдёт в минус?');

  add('bank', 'Middle', 'Переводы между счетами', 'Мини-банк с переводами. Деньги не должны теряться и удваиваться.', BASE,
    'accounts(id, owner_id, currency, balance)\ntransfers(id, from_id, to_id, amount, status, key UNIQUE)\nledger(id, account_id, transfer_id, amount, created_at)',
    'POST /accounts\nPOST /transfers (Idempotency-Key)\nGET /accounts/{id}/statement?from=&to=',
    [start, 'Счета: деньги в BigDecimal и NUMERIC; ограничение balance >= 0 в базе', 'Переводы: двойная запись в ledger; одна транзакция; блокировки в порядке id', 'Проверки: тест на встречные параллельные переводы без deadlock; сумма всех проводок равна нулю', 'Выписка: keyset-пагинация; индекс (account_id, created_at)', ship],
    'Какой уровень изоляции вы выбрали и почему?');

  add('links', 'Middle', 'Сокращатель ссылок с аналитикой', 'Много чтений и мало записей: кэш, асинхронность, нагрузка.', BASE + ', Redis, k6',
    'links(code PK, url, owner_id, expires_at)\nclicks_daily(code, day, count)',
    'POST /links\nGET /{code} (302)\nGET /links/{code}/stats',
    [start, 'Ядро: генерация кода без коллизий; проверка URL; срок действия', 'Скорость: кэш редиректа в Redis; статистика пишется асинхронно пачками', 'Защита: rate limit с ответом 429; нельзя создать ссылку на внутренний адрес', 'Нагрузка: сценарий k6; записаны p95 до и после кэша', ship],
    'Что произойдёт, если Redis недоступен?');

  add('booking', 'Middle', 'API записи к мастеру для Telegram-бота', 'Клиент записывается через бота сам, двойных записей нет. Бота можно оставить на Python: он вызывает ваш Java API.', BASE + ', Spring Security, GitHub Actions',
    'masters(id, name)\nslots: bookings(id, master_id, client_id, starts_at, ends_at, status)\noutbox(id, type, payload, sent_at)',
    'GET /masters/{id}/slots?date=\nPOST /bookings\nPOST /bookings/{id}/cancel',
    [start, 'Время: хранение в UTC; часовой пояс пользователя; Clock внедряется для тестов', 'Пересечения: запрещены в базе (exclusion constraint); конфликт отдаёт 409; чужую запись нельзя прочитать или отменить', 'Уведомления: outbox в одной транзакции с бронью; повторная отправка безопасна', ship],
    'Почему проверки пересечения в коде недостаточно?');

  add('payments', 'Senior', 'Платёжный шлюз', 'Приём платежей через ненадёжного внешнего провайдера (напишите его заглушку сами).', BASE + ', Kafka, Resilience4j, Prometheus',
    'payments(id, merchant_id, key, status, amount)\nattempts(id, payment_id, provider_ref, result)\noutbox(...)', 'POST /payments\nGET /payments/{id}\nPOST /webhooks/provider',
    [start, 'Состояния: явная машина состояний; недопустимые переходы запрещены', 'Сбои: таймауты, повторы с паузой и jitter, circuit breaker; неизвестный статус уточняется сверкой', 'Webhook: проверка подписи; дубли и неверный порядок обработаны', 'Наблюдаемость: метрики, трассировка, алерты; описан разбор выдуманного инцидента', ship],
    'Провайдер ответил таймаутом. Списаны ли деньги? Что вы делаете?');

  add('saga', 'Senior', 'Заказы на микросервисах', 'Заказ, оплата, склад и доставка отдельными сервисами.', BASE + ', Kafka, OpenTelemetry',
    'у каждого сервиса своя база\norder: orders, outbox, inbox', 'POST /orders\nсобытия: OrderCreated, PaymentCaptured, StockReserved, Failed',
    ['Границы: схема сервисов и контракты событий; решение записано в ADR', 'Обмен: outbox и inbox; ключ партиции по заказу; dead letter topic', 'Saga: компенсации; зависшие заказы находит фоновая проверка', 'Совместимость: новое поле события не ломает старых потребителей', 'Отказы: выключите склад и докажите, что заказы не теряются', ship],
    'Когда здесь хватило бы монолита?');

  add('feed', 'Senior', 'Лента новостей', 'Подписки и лента для пользователей с миллионами подписчиков (на тестовых данных).', BASE + ', Kafka, Redis',
    'users, follows(follower_id, author_id), posts(id, author_id, created_at), feed в Redis', 'POST /posts\nPOST /follow/{id}\nGET /feed?cursor=',
    [start, 'Простой вариант: лента собирается запросом; замерена задержка на миллионе постов', 'Fan-out: лента заполняется при публикации; авторы-звёзды подмешиваются при чтении', 'Курсоры: стабильная пагинация без пропусков', 'Расчёт: оценка объёма данных и нагрузки в документе', ship],
    'Где ваша схема сломается при росте в 10 раз?');

  add('notify', 'Senior', 'Платформа уведомлений', 'Email, SMS и push для других сервисов с приоритетами и лимитами.', BASE + ', Kafka, Redis',
    'templates, notifications(id, key, channel, status), preferences', 'POST /notifications\nGET /notifications/{id}',
    [start, 'Каналы: общий интерфейс и провайдеры-заглушки', 'Очереди: приоритеты; повторы с отсрочкой; DLQ и ручной перезапуск', 'Лимиты: на получателя и провайдера, работают при нескольких экземплярах', 'Эксплуатация: дашборд лага и ошибок; выкладка без потери сообщений', ship],
    'Как не отправить одно SMS дважды?');

  add('jobs', 'Senior', 'Распределённый планировщик задач', 'Отложенные и периодические задачи, несколько исполнителей.', BASE,
    'jobs(id, run_at, status, locked_until, attempts, payload)', 'POST /jobs\nGET /jobs/{id}\nDELETE /jobs/{id}',
    [start, 'Захват: SELECT ... FOR UPDATE SKIP LOCKED; аренда с продлением', 'Падения: задача умершего исполнителя подхватывается; обработчики идемпотентны', 'Нагрузка: 10 000 задач на трёх экземплярах; узкое место найдено и устранено', 'Плавная остановка: текущие задачи доделываются', ship],
    'Почему «ровно один раз» недостижимо и что вы делаете вместо этого?');

  const LV = { Junior: { n: 'Начальный', h: '30–40 ч', hrs: 35 }, Middle: { n: 'Средний', h: '60–80 ч', hrs: 70 }, Senior: { n: 'Продвинутый', h: '100–140 ч', hrs: 120 } };
  const RESUME = {
    finance: ['Разработал REST API учёта расходов на Spring Boot и PostgreSQL с миграциями Flyway', 'Добавил валидацию запросов и единый формат ошибок', 'Покрыл правила расчёта unit-тестами'],
    tasks: ['Реализовал роли в проекте и защиту от доступа к чужим данным', 'Защитил одновременное редактирование задач оптимистичной блокировкой', 'Написал интеграционные тесты на Testcontainers'],
    booking: ['Разработал Java API записи к мастеру и подключил к нему Telegram-бота', 'Исключил двойную запись ограничением в PostgreSQL', 'Настроил сборку и тесты в GitHub Actions'],
    shop: ['Защитил склад от перепродажи атомарным списанием остатка', 'Сделал создание заказа идемпотентным', 'Сократил p95 каталога с X до Y мс по своему замеру'],
    links: ['Ускорил редирект кэшем в Redis, p95 с X до Y мс по своему замеру', 'Вынес запись статистики в асинхронную обработку', 'Добавил ограничение частоты запросов'],
    bank: ['Реализовал переводы с двойной записью в одной транзакции', 'Предотвратил deadlock порядком блокировок', 'Сделал повторный запрос перевода безопасным'],
    payments: ['Реализовал интеграцию с ненадёжным провайдером: таймауты, повторы, сверка', 'Обработал дубли и порядок webhook-сообщений', 'Добавил метрики и алерты'],
    saga: ['Спроектировал обмен событиями через Kafka с outbox и inbox', 'Реализовал компенсации Saga', 'Проверил отсутствие потерь при отказе сервиса'],
    feed: ['Реализовал ленту с fan-out и курсорной пагинацией', 'Замерил задержку на миллионе постов', 'Описал расчёт нагрузки и узкие места'],
    notify: ['Построил очередь уведомлений с повторами и DLQ', 'Реализовал лимиты при нескольких экземплярах', 'Настроил дашборд лага и ошибок'],
    jobs: ['Реализовал захват задач через SKIP LOCKED с арендой', 'Обеспечил восстановление задач после падения исполнителя', 'Нашёл и устранил узкое место на 10 000 задач']
  };
  /* вопрос, варианты, номер верного */
  const TEST = {
    Junior: [['Какой HTTP-статус у успешно созданного ресурса?', ['201', '302', '404'], 0], ['Чем сравнить содержимое двух строк?', ['==', 'equals', 'hashCode'], 1], ['Что делает WHERE в SQL?', ['Сортирует строки', 'Отбирает строки', 'Объединяет таблицы'], 1], ['Что хранит Git?', ['Историю изменений кода', 'Данные базы', 'Логи сервера'], 0], ['Какая коллекция хранит пары ключ–значение?', ['List', 'Set', 'Map'], 2]],
    Middle: [['Где обычно начинается транзакция в Spring?', ['В сервисе', 'В контроллере', 'В DTO'], 0], ['Что такое N+1?', ['Лишний запрос на каждую строку списка', 'Переполнение int', 'Ошибка индекса массива'], 0], ['Как правильно хранить пароль?', ['Зашифрованным общим ключом', 'Медленным хэшем с солью', 'В Base64'], 1], ['Что вернуть, если запись уже занята другим?', ['200', '409', '500'], 1], ['Зачем нужен уникальный индекс?', ['Чтобы база не допустила дубль', 'Чтобы уменьшить таблицу', 'Чтобы заменить первичный ключ всегда'], 0]],
    Senior: [['Можно ли гарантировать доставку сообщения ровно один раз по сети?', ['Да, повторами', 'Обычно нет: делают обработку идемпотентной', 'Да, с TCP'], 1], ['Зачем outbox?', ['Чтобы изменение в базе и событие не разошлись', 'Чтобы ускорить SELECT', 'Чтобы хранить логи'], 0], ['Что делает circuit breaker?', ['Перестаёт временно звать падающий сервис', 'Перезапускает базу', 'Шифрует трафик'], 0], ['Таймаут платежа означает, что деньги не списаны?', ['Да', 'Нет, статус неизвестен', 'Зависит от HTTP-метода'], 1], ['Что сохраняет порядок событий в Kafka?', ['Один топик', 'Один ключ и партиция', 'Много консьюмеров'], 1]]
  };
  const MENTOR = [['st', 'Code Style: понятные имена, короткие методы, нет мёртвого кода'], ['ar', 'Архитектура: логика в сервисе, транзакции там же, наружу DTO'], ['te', 'Тесты: проверены отказы и граничные случаи, тесты независимы'], ['se', 'Безопасность: проверка владельца, секреты вне Git, нет склейки SQL'], ['db', 'База: ограничения, индексы, миграции, нет N+1']];
  const SELF = ['mvn verify и автопроверка на GitHub зелёные', 'Я перечитал свой diff в pull request', 'Изменено не больше 300 строк, в PR описано, что и как проверить'];
  const SKILLS = [['Java Core', /./, 'Java Core и ООП'], ['SQL и миграции', /миграц|индекс|SQL|база|базе|запрос/i, 'SQL: JOIN, GROUP BY'], ['REST API', /валидац|DTO|список|эндпоинт|пагинац|поиск|ошиб/i, 'Spring Boot, REST'], ['Тесты', /тест/i, 'JUnit, Mockito'], ['Безопасность', /прав|парол|роли|подпис|чуж|rate limit/i, 'Spring Security'], ['Транзакции', /транзакц|блокиров|повтор|остатк|пересеч|идемпот/i, 'Транзакции и изоляция'], ['Docker и CI', /docker|CI|выпуск/i, 'CI/CD'], ['Кэш и очереди', /redis|kafka|outbox|очеред|кэш|DLQ/i, 'Kafka']];

  const key = (p, i, j) => 'pr-' + p.id + '-' + i + '-' + j;
  const tk = (p, i) => 'tk-' + p.id + '-' + i;
  const status = (p, i) => S.check[tk(p, i)] || 'todo';
  const accepted = p => p.stages.filter((_, i) => status(p, i) === 'done').length;
  const defended = p => accepted(p) === p.stages.length && DEF(p).every((_, i) => S.check['df-' + p.id + '-' + i]);
  const DEF = p => [p.ask, 'Расскажите путь одного запроса от HTTP до базы.', 'Что сломается первым при росте нагрузки?', 'Какое решение вы бы теперь переделали и почему?'];
  const skillsOf = (p, i) => SKILLS.filter(([, re]) => re.test(p.stages[i].t + ': ' + p.stages[i].items.join(' ')));
  const ui3 = { open: {}, ans: {} };
  const byId = () => P.find(x => x.id === route.arg);
  window.PROJECT_LINES = () => P.filter(defended).map(p => p.title + '\n' + RESUME[p.id].map(x => '• ' + x).join('\n'));

  function tree() {
    return '<section class="panel"><h2>Дерево навыков</h2><p class="muted">Три ступени: знаю (отмечено в «Карьере»), применил (принят тикет), защитил (защищён проект).</p><div class="tree">' + SKILLS.map(([name, , sk]) => {
      const know = !!S.check['sk-' + sk];
      const used = P.some(p => p.stages.some((_, i) => status(p, i) === 'done' && skillsOf(p, i).some(x => x[0] === name)));
      const def = P.some(p => defended(p) && p.stages.some((_, i) => skillsOf(p, i).some(x => x[0] === name)));
      const lv = def ? 3 : used ? 2 : know ? 1 : 0;
      return '<div class="node lv' + lv + '"><b>' + name + '</b><small>' + ['ещё не начат', 'знаю', 'применил', 'защитил'][lv] + '</small><i>' + [1, 2, 3].map(n => '<u class="' + ((n === 1 && know) || (n === 2 && used) || (n === 3 && def) ? 'on' : '') + '"></u>').join('') + '</i></div>';
    }).join('') + '</div></section>';
  }

  VIEWS.projects = () => '<h1>Проекты</h1><p class="muted">Делайте как в команде: тикет, ветка, pull request, автопроверка, ревью, защита. Код пишется в IntelliJ IDEA, здесь доска и критерии.</p>' + tree() +
    Object.keys(LV).map(l => '<h2>' + LV[l].n + ' уровень</h2><div class="modes">' + P.filter(p => p.lvl === l).map(p => {
      const a = accepted(p), n = p.stages.length;
      return '<a class="mode pcard" href="#project-' + p.id + '"><b>' + esc(p.title) + '</b><span>' + esc(p.goal) + '</span><span class="chips2"><em class="tag">' + LV[l].h + '</em><em class="tag">' + n + ' тикетов</em>' + (defended(p) ? '<em class="tag ok">Защищён</em>' : '') + '</span><span class="meter"><b style="width:' + Math.round(a / n * 100) + '%"></b></span><span>' + (a ? 'Продолжить: принято ' + a + ' из ' + n : 'Начать') + '</span></a>';
    }).join('') + '</div>').join('');

  const check = (k, text) => '<label class="pcheck"><input type="checkbox" data-pkey="' + k + '"' + (S.check[k] ? ' checked' : '') + '><span>' + esc(text) + '</span></label>';

  function readiness2(p) {
    const q = TEST[p.lvl], got = q.filter((x, i) => ui3.ans[p.lvl + i] === x[2]).length, all = q.every((_, i) => ui3.ans[p.lvl + i] !== undefined);
    return '<details class="panel fold" data-fold="test"' + (ui3.open.test ? ' open' : '') + '><summary>Мини-тест готовности, 5 вопросов</summary>' + q.map((x, i) => '<p><b>' + esc(x[0]) + '</b></p><div class="pills">' + x[1].map((o, j) => '<button data-act="pr-ans" data-k="' + p.lvl + i + '" data-v="' + j + '" aria-pressed="' + (ui3.ans[p.lvl + i] === j) + '">' + esc(o) + '</button>').join('') + '</div>' + (ui3.ans[p.lvl + i] === undefined ? '' : '<small class="' + (ui3.ans[p.lvl + i] === x[2] ? 'okc' : 'badc') + '">' + (ui3.ans[p.lvl + i] === x[2] ? 'Верно' : 'Неверно, правильно: ' + esc(x[1][x[2]])) + '</small>')).join('') +
      (all ? '<div class="note">' + got + ' из 5. ' + (got >= 4 ? 'Можно начинать.' : 'Начинать можно, но сначала полезно повторить уроки из материалов.') + '</div>' : '') + '</details>';
  }

  function materials(p) {
    const words = { Junior: ['REST', 'JPA', 'Flyway'], Middle: ['Security', 'транзакц', 'Testcontainers'], Senior: ['Kafka', 'изоляц', 'метрик'] }[p.lvl];
    const ls = words.map(w => LESSONS.find(l => l.t.toLowerCase().includes(w.toLowerCase())) || LESSONS.find(l => l.md.toLowerCase().includes(w.toLowerCase()))).filter(Boolean);
    return '<ul class="self">' + [...new Set(ls)].map(l => '<li><a href="#' + lessonHash(l) + '">Урок: ' + inl(l.t) + '</a></li>').join('') +
      [['https://spring.io/guides', 'Spring Guides'], ['https://www.postgresql.org/docs/current/', 'Документация PostgreSQL'], ['https://docs.github.com/actions', 'GitHub Actions'], ['https://testcontainers.com', 'Testcontainers']].map(([u, n]) => '<li><a href="' + u + '" target="_blank" rel="noopener">' + n + '</a></li>').join('') + '</ul>';
  }

  function guide(p, i) {
    const g = (window.GUIDES || {})[p.id]; if (!g) return '';
    const s = g.steps[i], id = 'prj-' + p.id + '-' + (i + 1);
    return '<p><b>Зачем.</b> ' + esc(s.why) + '</p><h3>Что делать</h3><ol>' + s.how.map(x => '<li>' + esc(x) + '</li>').join('') + '</ol>' +
      (TASK[id] ? '<p><a class="btn primary" href="#task-' + id + '">' + (S.solved[id] ? 'Код этапа решён ✓' : 'Написать код этапа') + '</a></p>' : '') +
      (s.code ? '<details class="test"><summary>Пример на Spring (посмотрите после своей попытки)</summary><pre class="code"><code>' + hl(s.code) + '</code></pre></details>' : '');
  }

  const STATUS = [['todo', 'К работе'], ['doing', 'В работе'], ['review', 'На ревью'], ['done', 'Готово']];
  const prText = (p, i) => '## Что сделано\n' + p.stages[i].t + '\n\n## Критерии приёмки\n' + p.stages[i].items.map(x => '- [x] ' + x).join('\n') + '\n\n## Как проверить\n1. docker compose up -d\n2. mvn verify\n3. (пример запроса)\n\n## Вопросы ревьюеру\n-';

  function ticket(p, i) {
    const s = p.stages[i], st = status(p, i), open = ui3.open[p.id] === i;
    const btn = (v, text, primary) => '<button class="btn' + (primary ? ' primary' : '') + '" data-act="pr-move" data-i="' + i + '" data-v="' + v + '">' + text + '</button>';
    let body = '';
    if (open) {
      const skills = skillsOf(p, i).map(x => '<em class="tag">' + x[0] + '</em>').join(' ');
      body = '<div class="tbody"><p>' + skills + '</p>' + guide(p, i) + '<h3>Готово, когда (DoD)</h3>' + s.items.map((x, j) => check(key(p, i, j), x)).join('');
      if (st === 'todo') body += '<p>Создайте ветку: <code>git switch -c ticket-' + (i + 1) + '</code></p><div class="row">' + btn('doing', 'Взять в работу', true) + '</div>';
      if (st === 'doing') body += '<h3>Самопроверка перед ревью</h3>' + SELF.map((x, j) => check('self-' + p.id + '-' + i + '-' + j, x)).join('') +
        '<details class="test"><summary>Описание pull request (скопируйте)</summary><pre class="code plain wrap">' + esc(prText(p, i)) + '</pre></details><div class="row">' + btn('review', 'Отправить на ревью', true) + btn('todo', 'Вернуть в очередь') + '</div>';
      if (st === 'review') body += '<h3>Ревью</h3><p class="muted">Откройте pull request на GitHub и попросите проверить ментора или знакомого разработчика. Отметьте пункты, по которым нет блокеров.</p>' + MENTOR.map(([k, x]) => check('mr-' + p.id + '-' + i + '-' + k, x)).join('') +
        '<div class="needs-ai"><textarea id="src" rows="6" aria-label="Код для ревью" placeholder="Вставьте класс из pull request"></textarea><div class="row"><button class="btn" data-act="pr-review" data-i="' + i + '">Черновое ревью от ИИ</button></div><div id="aiout" class="aiout" aria-live="polite"></div></div><div class="row">' + btn('done', 'Принять тикет', true) + btn('doing', 'Есть замечания: доработать') + '</div>';
      if (st === 'done') body += '<p><span class="tag ok">Принят</span></p><div class="row">' + btn('doing', 'Открыть снова') + '</div>';
      body += '<p id="tmsg" class="badc" role="alert"></p></div>';
    }
    return '<div class="ticket' + (open ? ' open' : '') + '" id="t' + i + '"><button class="thead" data-act="pr-open" data-i="' + i + '" aria-expanded="' + open + '"><span><small>Тикет ' + (i + 1) + ' · около ' + Math.round(LV[p.lvl].hrs / p.stages.length) + ' ч</small><b>' + esc(s.t) + '</b></span><em class="tag st-' + st + '">' + STATUS.find(x => x[0] === st)[1] + '</em></button>' + body + '</div>';
  }

  function tree2(p) {
    const feats = { finance: ['category', 'operation', 'report'], tasks: ['auth', 'project', 'task'], booking: ['master', 'booking', 'notification'], shop: ['product', 'cart', 'order'], bank: ['account', 'transfer'], links: ['link', 'stats'] }[p.id] || ['<возможность1>', '<возможность2>'];
    return 'src/main/java/app/\n  common/        config, error\n' + (p.id === 'finance' ? '' : '  security/      вход и права\n') + feats.map(f => '  ' + f + '/\n    web/         controller, dto\n    service/     правила, транзакции\n    repository/\n    domain/      entity, статусы\n').join('') + 'src/main/resources/\n  application.yml\n  db/migration/\nsrc/test/java/app/';
  }

  VIEWS.project = () => {
    const p = byId();
    if (!p) return '<h1>Проект не найден</h1><a href="#projects">Ко всем проектам</a>';
    const a = accepted(p), n = p.stages.length, T = window.PROJECT_TEMPLATE || {};
    const def = a === n ? '<p>Ответьте вслух, лучше другому человеку, и отметьте.</p>' + DEF(p).map((q, i) => check('df-' + p.id + '-' + i, q)).join('') : '<p class="muted">Откроется, когда будут приняты все тикеты. Вопросы: ' + DEF(p).map(esc).join(' ') + '</p>';
    return '<p class="crumb"><a href="#projects">Проекты</a></p><h1>' + esc(p.title) + '</h1><p>' + esc(p.goal) + '</p><p><em class="tag">' + LV[p.lvl].n + '</em> <em class="tag">' + LV[p.lvl].h + '</em> <em class="tag">' + n + ' тикетов</em></p><p class="muted">Стек: ' + esc(p.stack) + '.</p><div class="meter"><b style="width:' + Math.round(a / n * 100) + '%"></b></div>' +
      '<div class="board">' + STATUS.map(([v, t]) => '<div><b>' + p.stages.filter((_, i) => status(p, i) === v).length + '</b><small>' + t + '</small></div>').join('') + '</div>' +
      ((window.GUIDES || {})[p.id] ? '<section class="panel"><h2>Как идти по проекту</h2><p>' + esc(GUIDES[p.id].intro) + '</p></section>' : '') +
      readiness2(p) +
      '<details class="panel fold" data-fold="spec"' + (ui3.open.spec ? ' open' : '') + '><summary>ТЗ: данные, API, структура пакетов, материалы</summary><h3>Данные</h3><pre class="code plain">' + esc(p.data) + '</pre><h3>API</h3><pre class="code plain">' + esc(p.api) + '</pre><h3>Структура пакетов</h3><pre class="code plain">' + esc(tree2(p)) + '</pre><h3>Материалы</h3>' + materials(p) + '</details>' +
      '<details class="panel fold" data-fold="tpl"' + (ui3.open.tpl ? ' open' : '') + '><summary>Шаблон репозитория и автопроверка</summary><p class="muted">Создайте эти файлы в новом репозитории. После этого GitHub будет собирать проект и запускать тесты на каждый pull request.</p>' + Object.entries(T).map(([f, c]) => '<details class="test"><summary><code>' + esc(f) + '</code></summary><pre class="code plain">' + esc(c) + '</pre></details>').join('') + '</details>' +
      '<h2>Тикеты</h2>' + p.stages.map((_, i) => ticket(p, i)).join('') +
      '<section class="panel"><h2>Защита проекта</h2>' + def + '</section>' +
      '<section class="panel"><h2>Строки в резюме</h2>' + (defended(p) ? '<p>Проверьте, что всё это вы действительно сделали. X и Y замените своими замерами.</p>' : '<p class="muted">Заготовка. В резюме переносите после защиты.</p>') + '<pre class="code plain wrap' + (defended(p) ? '' : ' locked') + '">' + esc(RESUME[p.id].map(x => '• ' + x).join('\n')) + '</pre></section>';
  };
  const redraw = () => { const y = window.scrollY; render(); window.scrollTo(0, y); };
  AFTER.project = () => {
    document.querySelectorAll('[data-pkey]').forEach(c => c.addEventListener('change', () => {
      S.check[c.dataset.pkey] = c.checked ? 1 : 0; save();
      if (c.dataset.pkey.startsWith('df-')) redraw();
    }));
    document.querySelectorAll('[data-fold]').forEach(d => d.addEventListener('toggle', () => { ui3.open[d.dataset.fold] = d.open; }));
  };
  ACT['pr-ans'] = el => { ui3.ans[el.dataset.k] = +el.dataset.v; ui3.open.test = true; redraw(); };
  ACT['pr-open'] = el => { const p = byId(), i = +el.dataset.i; ui3.open[p.id] = ui3.open[p.id] === i ? -1 : i; redraw(); };
  ACT['pr-move'] = el => {
    const p = byId(), i = +el.dataset.i, v = el.dataset.v, now = status(p, i);
    let why = '';
    if (v === 'review') {
      if (!p.stages[i].items.every((_, j) => S.check[key(p, i, j)])) why = 'Сначала выполните и отметьте все критерии приёмки.';
      else if (!SELF.every((_, j) => S.check['self-' + p.id + '-' + i + '-' + j])) why = 'Пройдите самопроверку полностью.';
    }
    if (v === 'done' && !MENTOR.every(([k]) => S.check['mr-' + p.id + '-' + i + '-' + k])) why = 'Есть неотмеченные пункты ревью. Это блокеры: исправьте и проверьте снова.';
    if (why) { $('#tmsg').textContent = why; return; }
    if (now === 'review' && v === 'doing') MENTOR.forEach(([k]) => { S.check['mr-' + p.id + '-' + i + '-' + k] = 0; });
    S.check[tk(p, i)] = v === 'todo' ? 0 : v;
    if (v === 'done') toast('Тикет принят. Навыки добавлены в дерево');
    save(); redraw();
  };
  ACT['pr-review'] = el => { const p = byId(), s = p.stages[+el.dataset.i]; ask('Ты строгий ревьюер бэкенд-кода, отвечаешь по-русски и коротко. Проект: ' + p.title + '. Тикет: ' + s.t + '. Критерии: ' + s.items.join('; ') + '\nКод:\n```java\n' + $('#src').value.slice(0, 8000) + '\n```\nНазови до пяти самых важных проблем, пометь каждую: блокер, стоит исправить или мелочь, и объясни, как исправить.', $('#aiout')); };
})();
