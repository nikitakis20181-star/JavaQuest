"""Сайт JavaQuest с регистрацией, синхронизацией прогресса и админ-панелью. Нужен только Python 3.9+.

Запуск:  ADMIN_EMAIL=you@mail.ru ADMIN_PASSWORD='длинный пароль' python3 app.py
Откроется на http://localhost:8000. На хостинге запускайте за HTTPS и задайте HTTPS=1.
Переменные: PORT, DB (файл базы), WEB (папка сайта), HOST."""
import getpass, hashlib, hmac, json, os, pathlib, re, secrets, sqlite3, sys, time
from http import cookies
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

MAX_BODY = 1_000_000
SESSION_DAYS = 30


def hash_pw(password, salt):
    return hashlib.pbkdf2_hmac('sha256', password.encode(), salt, 600_000)


class Error(Exception):
    def __init__(self, status, text):
        self.status, self.text = status, text


class Store:
    def __init__(self, path):
        self.path = path
        self.fails = {}
        with self.db() as c:
            c.executescript('''
              CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY AUTOINCREMENT, email TEXT UNIQUE NOT NULL, name TEXT NOT NULL,
                salt BLOB NOT NULL, pw BLOB NOT NULL, role TEXT NOT NULL DEFAULT 'student', blocked INT NOT NULL DEFAULT 0,
                created INT NOT NULL, seen INT NOT NULL, state TEXT, rev INT NOT NULL DEFAULT 0);
              CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, user_id INT NOT NULL, expires INT NOT NULL);''')

    def db(self):
        c = sqlite3.connect(self.path, timeout=10)
        c.row_factory = sqlite3.Row
        return c

    def run(self, sql, *args):
        c = self.db()
        try:
            with c:
                return c.execute(sql, args).fetchall()
        finally:
            c.close()

    @staticmethod
    def check_password(password):
        if not isinstance(password, str) or not 8 <= len(password) <= 200:
            raise Error(400, 'Пароль должен быть от 8 до 200 символов.')
        return password

    @staticmethod
    def email(value):
        value = str(value or '').strip().lower()
        if len(value) > 200 or not re.fullmatch(r'[^@\s]+@[^@\s]+\.[^@\s]+', value):
            raise Error(400, 'Проверьте email.')
        return value

    def set_password(self, user_id, password):
        salt = secrets.token_bytes(16)
        self.run('UPDATE users SET salt=?, pw=? WHERE id=?', salt, hash_pw(self.check_password(password), salt), user_id)
        self.run('DELETE FROM sessions WHERE user_id=?', user_id)

    def add_user(self, email, password, name):
        email, password = self.email(email), self.check_password(password)
        name = str(name or '').strip()[:40] or email.split('@')[0]
        salt, now = secrets.token_bytes(16), int(time.time())
        try:
            self.run('INSERT INTO users(email,name,salt,pw,created,seen) VALUES(?,?,?,?,?,?)',
                     email, name, salt, hash_pw(password, salt), now, now)
        except sqlite3.IntegrityError:
            raise Error(409, 'Такой email уже зарегистрирован.')
        return self.run('SELECT * FROM users WHERE email=?', email)[0]

    def make_admin(self, email, password):
        """Пароль всегда берётся из настроек: тот, кто раньше занял этот email, доступа не получит."""
        email = self.email(email)
        rows = self.run('SELECT id FROM users WHERE email=?', email)
        user_id = rows[0]['id'] if rows else self.add_user(email, password, 'Админ')['id']
        self.set_password(user_id, password)
        self.run("UPDATE users SET role='admin', blocked=0 WHERE id=?", user_id)

    def login(self, email, password, ip):
        email = self.email(email)
        key, now = (ip, email), time.time()
        recent = [t for t in self.fails.get(key, []) if now - t < 900]
        if len(recent) >= 5:
            raise Error(429, 'Слишком много попыток. Подождите 15 минут.')
        rows = self.run('SELECT * FROM users WHERE email=?', email)
        salt = rows[0]['salt'] if rows else b'0' * 16
        digest = hash_pw(str(password)[:200], salt)
        if not rows or not hmac.compare_digest(digest, rows[0]['pw']):
            self.fails[key] = recent + [now]
            raise Error(401, 'Неверный email или пароль.')
        if rows[0]['blocked']:
            raise Error(403, 'Аккаунт заблокирован.')
        self.fails.pop(key, None)
        return rows[0]

    def new_session(self, user_id):
        token = secrets.token_urlsafe(32)
        self.run('DELETE FROM sessions WHERE expires<?', int(time.time()))
        self.run('INSERT INTO sessions VALUES(?,?,?)', hashlib.sha256(token.encode()).hexdigest(), user_id,
                 int(time.time()) + SESSION_DAYS * 86400)
        return token

    def user_by_token(self, token):
        rows = self.run('SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token=? AND s.expires>? AND u.blocked=0',
                        hashlib.sha256(token.encode()).hexdigest(), int(time.time()))
        return rows[0] if rows else None

    def admin_list(self):
        out = []
        for u in self.run('SELECT * FROM users ORDER BY created DESC'):
            try:
                s = json.loads(u['state'] or '{}')
                xp, lessons, tasks = int(s.get('xp') or 0), len(s.get('read') or {}), len(s.get('solved') or {})
            except (ValueError, TypeError, AttributeError):
                xp = lessons = tasks = 0
            out.append({'id': u['id'], 'email': u['email'], 'name': u['name'], 'role': u['role'], 'blocked': bool(u['blocked']),
                        'created': u['created'], 'seen': u['seen'], 'xp': xp, 'lessons': lessons, 'tasks': tasks})
        return out


def public(u):
    return {'id': u['id'], 'email': u['email'], 'name': u['name'], 'role': u['role']}


def handler(store, web, secure):
    class H(SimpleHTTPRequestHandler):
        def __init__(self, *a, **kw):
            super().__init__(*a, directory=web, **kw)

        def log_message(self, *args):
            pass

        def list_directory(self, path):
            self.send_error(404)

        def end_headers(self):
            self.send_header('X-Content-Type-Options', 'nosniff')
            self.send_header('X-Frame-Options', 'DENY')
            self.send_header('Referrer-Policy', 'same-origin')
            super().end_headers()

        def reply(self, data, status=200, token=None):
            raw = json.dumps(data).encode()
            self.send_response(status)
            self.send_header('Content-Type', 'application/json')
            self.send_header('Cache-Control', 'no-store')
            self.send_header('Content-Length', str(len(raw)))
            if token is not None:
                age = SESSION_DAYS * 86400 if token else 0
                self.send_header('Set-Cookie', f'jq={token}; Path=/; HttpOnly; SameSite=Lax; Max-Age={age}' + ('; Secure' if secure else ''))
            self.end_headers()
            self.wfile.write(raw)

        def token(self):
            jar = cookies.SimpleCookie()
            try:
                jar.load(self.headers.get('Cookie', ''))
            except cookies.CookieError:
                return ''
            return jar['jq'].value if 'jq' in jar else ''

        def user(self, admin=False):
            u = store.user_by_token(self.token())
            if not u:
                raise Error(401, 'Войдите в аккаунт.')
            if admin and u['role'] != 'admin':
                raise Error(403, 'Только для администратора.')
            return u

        def do_GET(self):
            path = self.path.split('?')[0]
            if not path.startswith('/api/'):
                if '/.' in path:
                    return self.send_error(404)
                return super().do_GET()
            try:
                if path == '/api/me':
                    u = store.user_by_token(self.token())
                    if u:
                        store.run('UPDATE users SET seen=? WHERE id=?', int(time.time()), u['id'])
                    return self.reply({'server': 'javaquest', 'user': public(u) if u else None})
                if path == '/api/state':
                    u = self.user()
                    return self.reply({'state': json.loads(u['state']) if u['state'] else None, 'rev': u['rev']})
                if path == '/api/admin/users':
                    self.user(admin=True)
                    return self.reply({'users': store.admin_list()})
                raise Error(404, 'Нет такого адреса.')
            except Error as e:
                self.reply({'error': e.text}, e.status)

        def do_POST(self):
            try:
                # JSON нельзя отправить с чужого сайта без разрешения CORS: это защита от CSRF
                if not self.headers.get('Content-Type', '').startswith('application/json'):
                    raise Error(415, 'Нужен JSON.')
                size = int(self.headers.get('Content-Length', 0))
                if not 0 < size <= MAX_BODY:
                    raise Error(413, 'Слишком большой запрос.')
                d = json.loads(self.rfile.read(size))
                if not isinstance(d, dict):
                    raise Error(400, 'Неверный запрос.')
                self.post(d)
            except Error as e:
                self.reply({'error': e.text}, e.status)
            except (ValueError, KeyError, TypeError):
                self.reply({'error': 'Неверный запрос.'}, 400)

        def post(self, d):
            path = self.path
            if path == '/api/register':
                if d.get('consent') is not True:
                    raise Error(400, 'Нужно согласие на обработку данных.')
                u = store.add_user(d.get('email'), d.get('password'), d.get('name'))
                return self.reply({'user': public(u)}, token=store.new_session(u['id']))
            if path == '/api/login':
                u = store.login(d.get('email'), d.get('password'), self.client_address[0])
                return self.reply({'user': public(u)}, token=store.new_session(u['id']))
            if path == '/api/logout':
                store.run('DELETE FROM sessions WHERE token=?', hashlib.sha256(self.token().encode()).hexdigest())
                return self.reply({}, token='')
            u = self.user()
            if path == '/api/state':
                if not isinstance(d.get('state'), dict):
                    raise Error(400, 'Неверный прогресс.')
                c = store.db()
                try:
                    with c:
                        n = c.execute('UPDATE users SET state=?, rev=rev+1, seen=? WHERE id=? AND rev=?',
                                      (json.dumps(d['state']), int(time.time()), u['id'], int(d.get('rev', -1)))).rowcount
                finally:
                    c.close()
                if not n:
                    raise Error(409, 'Прогресс изменился на другом устройстве.')
                return self.reply({'rev': int(d['rev']) + 1})
            if path in ('/api/password', '/api/delete'):
                store.login(u['email'], d.get('old'), self.client_address[0])
                if path == '/api/password':
                    store.set_password(u['id'], d.get('password'))
                    return self.reply({}, token=store.new_session(u['id']))
                if u['role'] == 'admin':
                    raise Error(400, 'Администратора удалить нельзя.')
                store.run('DELETE FROM sessions WHERE user_id=?', u['id'])
                store.run('DELETE FROM users WHERE id=?', u['id'])
                return self.reply({}, token='')
            if path == '/api/admin/action':
                self.user(admin=True)
                target, action = int(d['id']), d.get('action')
                rows = store.run('SELECT role FROM users WHERE id=?', target)
                if not rows or rows[0]['role'] == 'admin':
                    raise Error(400, 'Это действие недоступно для этого аккаунта.')
                if action == 'password':
                    store.set_password(target, d.get('password'))
                elif action in ('block', 'unblock'):
                    store.run('UPDATE users SET blocked=? WHERE id=?', int(action == 'block'), target)
                    store.run('DELETE FROM sessions WHERE user_id=?', target)
                elif action == 'delete':
                    store.run('DELETE FROM sessions WHERE user_id=?', target)
                    store.run('DELETE FROM users WHERE id=?', target)
                else:
                    raise Error(400, 'Неизвестное действие.')
                return self.reply({})
            raise Error(404, 'Нет такого адреса.')
    return H


def main():
    env = os.environ
    here = pathlib.Path(__file__).resolve().parent
    web = env.get('WEB') or str(next(p for p in (here.parent / 'web', here.parent / 'site', here / 'web') if p.is_dir()))
    store = Store(env.get('DB', str(here / 'users.db')))
    if env.get('ADMIN_EMAIL') and env.get('ADMIN_PASSWORD'):
        store.make_admin(env['ADMIN_EMAIL'], env['ADMIN_PASSWORD'])
    elif sys.stdin.isatty() and not store.run("SELECT 1 FROM users WHERE role='admin'"):
        print('Первый запуск: создадим администратора (пароль не меньше 8 символов).')
        while True:
            try:
                store.make_admin(input('Email администратора: '), getpass.getpass('Пароль (не виден при вводе): '))
                break
            except Error as e:
                print(e.text)
    address = (env.get('HOST', '127.0.0.1'), int(env.get('PORT', 8000)))
    print(f'JavaQuest: http://localhost:{address[1]}')
    ThreadingHTTPServer(address, handler(store, web, env.get('HTTPS') == '1')).serve_forever()


if __name__ == '__main__':
    main()
