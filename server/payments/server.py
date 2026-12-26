"""Сервер оплаты JavaQuest: ЮKassa -> подписанный код доступа.
Переменные окружения: YK_SHOP_ID, YK_SECRET, APP_URL (адрес сайта), LICENSE_KEY (license.pem), DB, PORT.
Запускайте за HTTPS (nginx, Caddy или хостинг)."""
import base64, json, os, secrets, sqlite3, time, urllib.parse, urllib.request, uuid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec, utils

PLANS = {'month': (29900, 30, 'JavaQuest Pro на месяц'), 'year': (199000, 365, 'JavaQuest Pro на год')}


def b64(data):
    return base64.urlsafe_b64encode(data).rstrip(b'=').decode()


class Shop:
    def __init__(self, shop_id, secret, app_url, key_pem, db=':memory:', api='https://api.yookassa.ru/v3'):
        self.auth = 'Basic ' + base64.b64encode(f'{shop_id}:{secret}'.encode()).decode()
        self.app_url, self.api, self.db_path = app_url.rstrip('/'), api, db
        self.key = serialization.load_pem_private_key(key_pem, None)
        with self.db() as c:
            c.execute('CREATE TABLE IF NOT EXISTS orders(token TEXT PRIMARY KEY, provider_id TEXT UNIQUE,'
                      ' plan TEXT, email TEXT, kopecks INT, paid_at INT)')

    def db(self):
        return sqlite3.connect(self.db_path, timeout=10)

    def call(self, method, path, body=None, key=None):
        headers = {'Authorization': self.auth, 'Content-Type': 'application/json'}
        if key:
            headers['Idempotence-Key'] = key
        req = urllib.request.Request(self.api + path, json.dumps(body).encode() if body else None, headers, method=method)
        with urllib.request.urlopen(req, timeout=20) as r:
            return json.load(r)

    def create(self, plan, email):
        kopecks, _, title = PLANS[plan]   # цену берём только с сервера
        token = secrets.token_urlsafe(32)
        p = self.call('POST', '/payments', {
            'amount': {'value': f'{kopecks // 100}.{kopecks % 100:02d}', 'currency': 'RUB'},
            'capture': True,
            'confirmation': {'type': 'redirect', 'return_url': self.app_url + '/#pro'},
            'description': title,
        }, str(uuid.uuid4()))
        with self.db() as c:
            c.execute('INSERT INTO orders VALUES(?,?,?,?,?,NULL)', (token, p['id'], plan, email, kopecks))
        return {'order': token, 'url': p['confirmation']['confirmation_url']}

    def confirm(self, provider_id):
        """Уведомлению не верим: статус и сумму спрашиваем у ЮKassa."""
        with self.db() as c:
            row = c.execute('SELECT kopecks, paid_at FROM orders WHERE provider_id=?', (provider_id,)).fetchone()
        if not row or row[1]:
            return
        p = self.call('GET', '/payments/' + urllib.parse.quote(provider_id, safe=''))
        if p.get('status') == 'succeeded' and round(float(p['amount']['value']) * 100) == row[0] and p['amount']['currency'] == 'RUB':
            with self.db() as c:
                c.execute('UPDATE orders SET paid_at=? WHERE provider_id=? AND paid_at IS NULL', (int(time.time()), provider_id))

    def license(self, token):
        q = 'SELECT provider_id, plan, paid_at FROM orders WHERE token=?'
        with self.db() as c:
            row = c.execute(q, (token,)).fetchone()
        if not row:
            return None
        if not row[2]:
            self.confirm(row[0])          # на случай, если уведомление не дошло
            with self.db() as c:
                row = c.execute(q, (token,)).fetchone()
        if not row[2]:
            return None
        body = b64(json.dumps({'plan': row[1], 'exp': row[2] + PLANS[row[1]][1] * 86400}).encode())
        r, s = utils.decode_dss_signature(self.key.sign(body.encode(), ec.ECDSA(hashes.SHA256())))
        return body + '.' + b64(r.to_bytes(32, 'big') + s.to_bytes(32, 'big'))


def handler(shop):
    origin = '{0.scheme}://{0.netloc}'.format(urllib.parse.urlsplit(shop.app_url))

    class H(BaseHTTPRequestHandler):
        def log_message(self, *args):   # не пишем в лог email и токены заказов
            pass

        def reply(self, status, data):
            raw = json.dumps(data).encode()
            self.send_response(status)
            self.send_header('Content-Type', 'application/json')
            self.send_header('Content-Length', str(len(raw)))
            self.send_header('Access-Control-Allow-Origin', origin)
            self.send_header('Access-Control-Allow-Headers', 'Content-Type')
            self.end_headers()
            self.wfile.write(raw)

        def do_OPTIONS(self):
            self.reply(204, {})

        def do_GET(self):
            u = urllib.parse.urlsplit(self.path)
            if u.path != '/api/license':
                return self.reply(404, {})
            try:
                lic = shop.license(urllib.parse.parse_qs(u.query).get('order', [''])[0])
                self.reply(200, {'license': lic})
            except OSError:
                self.reply(502, {'error': 'provider'})

        def do_POST(self):
            try:
                size = int(self.headers.get('Content-Length', 0))
                if not 0 < size <= 65536:
                    return self.reply(400, {})
                data = json.loads(self.rfile.read(size))
                if self.path == '/api/pay':
                    email = str(data.get('email', ''))
                    if data.get('plan') not in PLANS or '@' not in email or len(email) > 200:
                        return self.reply(400, {})
                    return self.reply(200, shop.create(data['plan'], email))
                if self.path == '/api/webhook':
                    shop.confirm(str(data['object']['id']))
                    return self.reply(200, {})
                self.reply(404, {})
            except (ValueError, KeyError, TypeError, AttributeError):
                self.reply(400, {})
            except OSError:
                self.reply(502, {'error': 'provider'})
    return H


if __name__ == '__main__':
    env = os.environ
    with open(env.get('LICENSE_KEY', 'license.pem'), 'rb') as f:
        pem = f.read()
    shop = Shop(env['YK_SHOP_ID'], env['YK_SECRET'], env['APP_URL'], pem, env.get('DB', 'shop.db'))
    ThreadingHTTPServer(('0.0.0.0', int(env.get('PORT', 8000))), handler(shop)).serve_forever()
