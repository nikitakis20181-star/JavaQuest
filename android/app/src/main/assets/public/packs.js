/* Языковые наборы для код-ревью. Новый язык: добавить сюда набор с теми же полями.
   review: [тема, название, код, номер строки с ошибкой (с 0), объяснение] */
'use strict';
window.PACKS = {
  java: { title: 'Java', review: [
    ['Строки', 'Проверка роли', 'boolean isAdmin(String role) {\n    if (role == "admin") {\n        return true;\n    }\n    return false;\n}', 1, '== сравнивает ссылки. Нужно "admin".equals(role).'],
    ['Коллекции', 'Очистка списка', 'for (String s : names) {\n    if (s.isBlank()) {\n        names.remove(s);\n    }\n}', 2, 'Удаление во время обхода даёт ConcurrentModificationException. Используйте names.removeIf(String::isBlank).'],
    ['Деньги', 'Сумма заказа', 'double total = 0;\nfor (Item i : items) {\n    total += i.price() * i.qty();\n}\nreturn total;', 0, 'double копит ошибки округления. Для денег нужен BigDecimal или long в копейках.'],
    ['Исключения', 'Сохранение', 'try {\n    repository.save(order);\n} catch (Exception e) {\n}\nsendEmail(order);', 2, 'Пустой catch прячет сбой, а письмо уйдёт о несохранённом заказе.'],
    ['SQL', 'Поиск по почте', 'String sql = "SELECT * FROM users "\n    + "WHERE email = \'" + email + "\'";\nStatement st = conn.createStatement();\nResultSet rs = st.executeQuery(sql);', 1, 'SQL-инъекция. Нужен PreparedStatement с параметром.'],
    ['Потоки', 'Счётчик визитов', 'private int visits;\n\npublic void visit() {\n    visits++;\n}', 3, 'visits++ не атомарен. AtomicInteger или LongAdder.'],
    ['Коллекции', 'Ключ в HashMap', 'class UserId {\n    final long id;\n    public boolean equals(Object o) {\n        return o instanceof UserId u && u.id == id;\n    }\n}', 2, 'equals переопределён без hashCode: map не найдёт равный ключ.'],
    ['Null', 'Город клиента', 'Optional<User> user = repo.findById(id);\nString city = user.get().city();\nreturn city;', 1, 'get() на пустом Optional бросает исключение. Используйте orElseThrow с понятной ошибкой или map.'],
    ['Ресурсы', 'Первая строка файла', 'var reader = Files.newBufferedReader(path);\nString first = reader.readLine();\nreturn first;', 0, 'Файл не закрывается. Нужен try-with-resources.'],
    ['Числа', 'Середина диапазона', 'int lo = 0, hi = a.length - 1;\nwhile (lo <= hi) {\n    int mid = (lo + hi) / 2;\n    if (a[mid] == x) return mid;\n    if (a[mid] < x) lo = mid + 1; else hi = mid - 1;\n}', 2, 'lo + hi может переполнить int. Пишите lo + (hi - lo) / 2.'],
    ['Транзакции', 'Перевод денег', 'public void transfer(Long from, Long to, long sum) {\n    accounts.withdraw(from, sum);\n    accounts.deposit(to, sum);\n}', 0, 'Нет @Transactional: при сбое между вызовами деньги пропадут.'],
    ['Безопасность', 'Вход в систему', 'User u = repo.findByEmail(email);\nlog.info("login {} {}", email, password);\nreturn encoder.matches(password, u.hash());', 1, 'Пароль попадает в лог.'],
    ['Потоки', 'Остановка потока', 'private boolean running = true;\n\nvoid loop() {\n    while (running) { work(); }\n}\nvoid stop() { running = false; }', 0, 'Без volatile поток может не увидеть изменение.'],
    ['Null', 'Сравнение чисел', 'Integer a = order.quantity();\nInteger b = stock.quantity();\nif (a == b) {\n    reserve();\n}', 2, 'Integer сравнивается по ссылке. Вне кэша -128..127 равные числа дадут false.']
  ] },
  python: { title: 'Python (проба)', review: [
    ['Функции', 'Корзина', 'def add(item, cart=[]):\n    cart.append(item)\n    return cart', 0, 'Список по умолчанию создаётся один раз и общий для всех вызовов.'],
    ['Исключения', 'Чтение настроек', 'try:\n    cfg = load()\nexcept:\n    pass\nrun(cfg)', 2, 'Голый except с pass прячет ошибку, дальше cfg не определён.'],
    ['SQL', 'Поиск', 'q = f"SELECT * FROM users WHERE name = \'{name}\'"\ncursor.execute(q)', 0, 'SQL-инъекция. Передавайте параметры вторым аргументом execute.'],
    ['Сравнения', 'Проверка статуса', 'status = response.status\nif status is "ok":\n    done()', 1, 'is проверяет тот же ли объект. Для значений нужен ==.'],
    ['Списки', 'Удаление нулей', 'for x in nums:\n    if x == 0:\n        nums.remove(x)', 2, 'Изменение списка во время обхода пропускает элементы.'],
    ['Функции', 'Обработчики', 'buttons = []\nfor i in range(3):\n    buttons.append(lambda: print(i))', 2, 'lambda берёт i в момент вызова: все напечатают 2. Пишите lambda i=i: print(i).']
  ] }
};
