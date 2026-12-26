"""Проверка сервера с поддельной ЮKassa: python3 test_server.py"""
import base64, json, threading, unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec, utils

from server import Shop

PAY = {}


class Fake(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def send(self, data):
        self.send_response(200)
        self.end_headers()
        self.wfile.write(json.dumps(data).encode())

    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers['Content-Length'])))
        assert self.headers['Idempotence-Key']
        PAY['p1'] = {'id': 'p1', 'status': 'pending', 'amount': body['amount'],
                     'confirmation': {'confirmation_url': 'https://pay.test/p1'}}
        self.send(PAY['p1'])

    def do_GET(self):
        self.send(PAY[self.path.rsplit('/', 1)[1]])


class Test(unittest.TestCase):
    def test_flow(self):
        srv = ThreadingHTTPServer(('127.0.0.1', 0), Fake)
        threading.Thread(target=srv.serve_forever, daemon=True).start()
        key = ec.generate_private_key(ec.SECP256R1())
        pem = key.private_bytes(serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8, serialization.NoEncryption())
        import tempfile, os
        shop = Shop('1', 's', 'https://app.test', pem, os.path.join(tempfile.mkdtemp(), 'db'), f'http://127.0.0.1:{srv.server_port}')
        order = shop.create('month', 'a@b.ru')
        self.assertEqual(PAY['p1']['amount']['value'], '299.00')
        shop.confirm('p1')                          # поддельное уведомление: платёж ещё не прошёл
        self.assertIsNone(shop.license(order['order']))
        PAY['p1']['status'] = 'succeeded'
        PAY['p1']['amount'] = {'value': '1.00', 'currency': 'RUB'}
        self.assertIsNone(shop.license(order['order']))   # чужая сумма
        PAY['p1']['amount'] = {'value': '299.00', 'currency': 'RUB'}
        token = shop.license(order['order'])
        body, sig = token.split('.')
        raw = base64.urlsafe_b64decode(sig + '==')
        key.public_key().verify(utils.encode_dss_signature(int.from_bytes(raw[:32], 'big'), int.from_bytes(raw[32:], 'big')),
                                body.encode(), ec.ECDSA(hashes.SHA256()))
        self.assertIsNone(shop.license('чужой'))
        srv.shutdown()


if __name__ == '__main__':
    unittest.main()
