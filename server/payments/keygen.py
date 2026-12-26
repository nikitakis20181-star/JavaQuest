"""Создаёт пару ключей: license.pem (секрет, только на сервере) и открытый ключ для site/pay-config.js."""
import base64, json, pathlib
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import ec

path = pathlib.Path('license.pem')
if path.exists():
    raise SystemExit('license.pem уже есть, не перезаписываю')
key = ec.generate_private_key(ec.SECP256R1())
path.write_bytes(key.private_bytes(serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8, serialization.NoEncryption()))
path.chmod(0o600)
n = key.public_key().public_numbers()
b = lambda x: base64.urlsafe_b64encode(x.to_bytes(32, 'big')).rstrip(b'=').decode()
print('publicKey:', json.dumps({'kty': 'EC', 'crv': 'P-256', 'x': b(n.x), 'y': b(n.y)}))
