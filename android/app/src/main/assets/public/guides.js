/* Путеводители по первым двум проектам: зачем, что делать, пример кода, задание с проверкой. */
'use strict';
window.GUIDES = {
finance: {
  intro: 'Самый первый проект. Делайте по одному тикету и не добавляйте лишнего: регистрация здесь не нужна. Если знаете Python: контроллер это как обработчик в FastAPI, JPA похож на Django ORM, Flyway на миграции.',
  steps: [
  { why: 'Сначала приложение должно запускаться. Иначе ошибки настройки смешаются с ошибками кода.', how: ['Возьмите шаблон из блока «Шаблон репозитория»', 'Запустите docker compose up -d', 'Запустите mvn verify, потом приложение', 'Сделайте первый коммит и отправьте на GitHub'] },
  { why: 'Самая маленькая сущность: на ней видно все слои.', how: ['Миграция таблицы categories с UNIQUE', 'Entity, repository, service, controller', 'Дубль названия превратите в ответ 409', 'Напишите тест сервиса'] },
  { why: 'Здесь появляется проверка данных: сервер не должен верить клиенту.', how: ['record CreateOperationRequest с @Positive и @NotNull', '@Valid в контроллере', 'Тип amount: BigDecimal и numeric(12,2)', 'Список с Pageable'] },
  { why: 'Отчёт учит считать в базе, а не перебирать всё в Java.', how: ['SQL: SUM и GROUP BY по категории', 'Границы месяца: дата >= первого числа и < первого числа следующего', 'DTO для строки отчёта', 'Тесты: пустой месяц, 31 декабря, 1 января'] },
  { why: 'Проверяющий должен запустить проект за пять минут.', how: ['README: что это, как запустить, три примера запросов', 'Проверьте, что workflow на GitHub зелёный', 'Убедитесь, что паролей в репозитории нет'] }
]},
tasks: {
  intro: 'Это первый проект, поэтому идите строго по этапам. На каждом: прочитайте «зачем», решите задание здесь, затем повторите то же в своём проекте на Spring и отметьте пункты. Запрос всегда идёт так: controller принимает HTTP, service решает по правилам, repository говорит с базой. Если не знаете, куда писать код, задайте вопрос «это про HTTP, про правило или про хранение?».',
  steps: [
  { why: 'Пока приложение не запускается с базой, всё остальное проверить нечем. Миграции нужны, чтобы схема БД жила в Git.',
    how: ['Соберите проект на start.spring.io: Web, Data JPA, PostgreSQL, Flyway, Validation', 'Напишите compose.yaml с PostgreSQL и запустите docker compose up', 'Создайте V1__init.sql и убедитесь, что приложение стартует', 'Добавьте общий формат ошибки'],
    code: '@RestControllerAdvice\nclass Errors {\n    @ExceptionHandler(NoSuchElementException.class)\n    ProblemDetail notFound(NoSuchElementException e) {\n        return ProblemDetail.forStatusAndDetail(HttpStatus.NOT_FOUND, e.getMessage());\n    }\n}' },
  { why: 'Без пользователя нельзя понять, чьи это задачи. Пароли хранят только хэшем.',
    how: ['Таблица users с уникальным email', 'UserService.register: проверки, затем passwordEncoder.encode', 'Контроллер принимает record с @Valid', 'Тест: повторный email даёт 409'],
    code: 'record RegisterRequest(@Email @NotBlank String email, @Size(min = 8) String password) {}\n\n@PostMapping("/auth/register")\n@ResponseStatus(HttpStatus.CREATED)\nUserDto register(@Valid @RequestBody RegisterRequest r) {\n    return users.register(r.email(), r.password());\n}' },
  { why: 'Здесь появляется бизнес-логика. Правила переходов должны жить в одном месте, а не в контроллерах.',
    how: ['Сущности Project и Task, связь многие-к-одному LAZY', 'Переходы статусов в enum или сервисе', 'Отдавайте DTO, не сущности', 'Список задач с Pageable'],
    code: '@Transactional\nTaskDto move(long id, Status to) {\n    Task task = repo.findById(id).orElseThrow();\n    task.moveTo(to);          // бросает исключение при запрещённом переходе\n    return TaskDto.from(task); // UPDATE сделает dirty checking\n}' },
  { why: 'Самая частая дыра в проектах новичков: подменил id в адресе и увидел чужое.',
    how: ['Таблица members с ролью', 'Проверка участия в сервисе перед каждым действием', 'Не участнику отвечайте 404', 'Тесты от имени чужого пользователя'],
    code: 'Member member = members.findByProjectIdAndUserId(projectId, userId)\n        .orElseThrow(() -> new NoSuchElementException("Проект не найден"));\nif (!member.canDelete()) throw new AccessDeniedException("Нет прав");' },
  { why: 'Двое открыли одну задачу: без версии второй молча сотрёт правки первого.',
    how: ['Поле @Version в Task', 'Клиент присылает версию, конфликт отдаёт 409', 'Включите SQL-лог и уберите N+1', 'Интеграционный тест с Testcontainers'],
    code: '@Entity\nclass Task {\n    @Id @GeneratedValue Long id;\n    @Version long version;\n}\n\n@Query("select t from Task t left join fetch t.assignee where t.project.id = :id")\nList<Task> findForBoard(@Param("id") long id);' },
  { why: 'Проект, который нельзя запустить за пять минут, на собеседовании не посмотрят.',
    how: ['Многостадийный Dockerfile', 'GitHub Actions: mvn verify на каждый push', 'README: что это, как запустить, примеры запросов', 'Напишите, что бы улучшили дальше'],
    code: 'FROM eclipse-temurin:25-jdk AS build\nWORKDIR /app\nCOPY . .\nRUN ./mvnw -q package -DskipTests\n\nFROM eclipse-temurin:25-jre\nCOPY --from=build /app/target/*.jar /app.jar\nUSER 1000\nENTRYPOINT ["java", "-jar", "/app.jar"]' }
]},
shop: {
  intro: 'Второй проект про целостность данных. Главный вопрос на каждом шаге: что будет, если два запроса придут одновременно или один придёт дважды?',
  steps: [
  { why: 'Ошибка в копейках это настоящая потеря денег, поэтому сначала решают, как их хранить.',
    how: ['Каркас как в трекере', 'Цена: NUMERIC и BigDecimal или копейки в long', 'Миграция таблицы products с CHECK (stock >= 0)'],
    code: 'CREATE TABLE products (\n    id    bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,\n    name  text NOT NULL,\n    price numeric(12,2) NOT NULL CHECK (price >= 0),\n    stock int NOT NULL CHECK (stock >= 0)\n);' },
  { why: 'Каталог читают чаще всего. Без пагинации и индекса он первым начнёт тормозить.',
    how: ['GET /products с query, page, size', 'Ограничьте size', 'Посмотрите EXPLAIN до и после индекса', 'Добавьте кэш карточки и сброс при изменении'],
    code: '@Cacheable(value = "product", key = "#id")\nProductDto get(long id) { ... }\n\n@CacheEvict(value = "product", key = "#id")\nvoid updatePrice(long id, BigDecimal price) { ... }' },
  { why: 'Проверить остаток, а потом списать двумя шагами значит продать лишнее.',
    how: ['Списание одним UPDATE с условием', 'Заказ и списание в одной транзакции', 'Цена копируется в order_items', 'Тест на параллельные покупки'],
    code: '@Modifying\n@Query("update Product p set p.stock = p.stock - :qty where p.id = :id and p.stock >= :qty")\nint reserve(@Param("id") long id, @Param("qty") int qty);\n// 0 обновлённых строк: товара не хватает, откатываем заказ' },
  { why: 'Сеть рвётся, клиент повторяет запрос. Второй заказ появиться не должен.',
    how: ['Заголовок Idempotency-Key', 'UNIQUE (user_id, idempotency_key)', 'При нарушении уникальности вернуть прежний заказ'],
    code: '@PostMapping("/orders")\nResponseEntity<OrderDto> create(@RequestHeader("Idempotency-Key") String key,\n                                @Valid @RequestBody OrderRequest body) {\n    return ResponseEntity.status(201).body(orders.create(key, body));\n}' },
  { why: 'Неоплаченные заказы держат товар. Его надо возвращать на склад.',
    how: ['@Scheduled раз в минуту', 'Обновлять только заказы в статусе NEW', 'Возврат остатка в той же транзакции', 'Clock для тестов'],
    code: '@Scheduled(fixedDelay = 60_000)\n@Transactional\nvoid expire() {\n    Instant limit = clock.instant().minus(Duration.ofMinutes(30));\n    orders.findExpired(limit).forEach(Order::cancelAndRelease);\n}' },
  { why: 'Показать цифры «было и стало» это сильный аргумент на интервью.',
    how: ['Actuator и метрики', 'Нагрузочный сценарий, запишите p95', 'Dockerfile, CI, README', 'Опишите один найденный и исправленный затык'],
    code: 'management:\n  endpoints:\n    web:\n      exposure:\n        include: health,metrics' }
]}};
