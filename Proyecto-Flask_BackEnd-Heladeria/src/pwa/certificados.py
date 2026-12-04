"""
Certificados HTTPS para usar Dulce Nevado como PWA en la red local.

- Crea UNA autoridad certificadora (CA) "Dulce Nevado CA local". Se instala una vez
  en cada dispositivo (PC, Android, iPhone) para que confíe en el servidor.
- Crea el certificado del servidor con todas las IP de esta computadora.
  Si cambias de red (otra IP), se vuelve a generar SOLO el del servidor
  y los dispositivos no tienen que reinstalar nada.

Uso:  python pwa/certificados.py            (desde la carpeta src)
"""
import ipaddress
import os
import socket
import sys
from datetime import datetime, timedelta, timezone

from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from cryptography.x509.oid import ExtendedKeyUsageOID, NameOID

CARPETA = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'certificados')
CA_CRT = os.path.join(CARPETA, 'dulce-nevado-ca.crt')
CA_KEY = os.path.join(CARPETA, 'dulce-nevado-ca.key')
SERVIDOR_CRT = os.path.join(CARPETA, 'servidor.crt')
SERVIDOR_KEY = os.path.join(CARPETA, 'servidor.key')


def ips_de_esta_pc():
    """Todas las IPv4 de la computadora (Wi-Fi, cable, zona con cobertura móvil)"""
    ips = {'127.0.0.1', '192.168.137.1'}   # 192.168.137.1 = "Zona con cobertura móvil" de Windows
    try:
        for ip in socket.gethostbyname_ex(socket.gethostname())[2]:
            ips.add(ip)
    except OSError:
        pass
    try:
        for info in socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET):
            ips.add(info[4][0])
    except OSError:
        pass
    try:   # la IP con la que sale a la red
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(('8.8.8.8', 80))
        ips.add(s.getsockname()[0])
        s.close()
    except OSError:
        pass
    return sorted(ip for ip in ips if not ip.startswith('169.254.'))


def ip_principal():
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(('8.8.8.8', 80))
        ip = s.getsockname()[0]
        s.close()
        return ip
    except OSError:
        otras = [ip for ip in ips_de_esta_pc() if ip not in ('127.0.0.1',)]
        return otras[0] if otras else '127.0.0.1'


def _guardar(ruta, datos):
    with open(ruta, 'wb') as archivo:
        archivo.write(datos)


def _llave():
    return rsa.generate_private_key(public_exponent=65537, key_size=2048)


def crear_ca():
    llave = _llave()
    nombre = x509.Name([
        x509.NameAttribute(NameOID.COUNTRY_NAME, 'MX'),
        x509.NameAttribute(NameOID.ORGANIZATION_NAME, 'Dulce Nevado'),
        x509.NameAttribute(NameOID.COMMON_NAME, 'Dulce Nevado CA local'),
    ])
    ahora = datetime.now(timezone.utc)
    certificado = (
        x509.CertificateBuilder()
        .subject_name(nombre).issuer_name(nombre)
        .public_key(llave.public_key())
        .serial_number(x509.random_serial_number())
        .not_valid_before(ahora - timedelta(days=1))
        .not_valid_after(ahora + timedelta(days=3650))
        .add_extension(x509.BasicConstraints(ca=True, path_length=0), critical=True)
        .add_extension(x509.KeyUsage(digital_signature=True, key_cert_sign=True, crl_sign=True,
                                     content_commitment=False, key_encipherment=False, data_encipherment=False,
                                     key_agreement=False, encipher_only=False, decipher_only=False), critical=True)
        .add_extension(x509.SubjectKeyIdentifier.from_public_key(llave.public_key()), critical=False)
        .sign(llave, hashes.SHA256())
    )
    _guardar(CA_KEY, llave.private_bytes(serialization.Encoding.PEM, serialization.PrivateFormat.TraditionalOpenSSL,
                                         serialization.NoEncryption()))
    _guardar(CA_CRT, certificado.public_bytes(serialization.Encoding.PEM))
    print('  + CA creada:', CA_CRT)


def crear_servidor(ips):
    with open(CA_KEY, 'rb') as f:
        ca_llave = serialization.load_pem_private_key(f.read(), password=None)
    with open(CA_CRT, 'rb') as f:
        ca = x509.load_pem_x509_certificate(f.read())

    llave = _llave()
    nombres = [x509.DNSName('localhost'), x509.DNSName(socket.gethostname())]
    nombres += [x509.IPAddress(ipaddress.ip_address(ip)) for ip in ips]
    ahora = datetime.now(timezone.utc)
    certificado = (
        x509.CertificateBuilder()
        .subject_name(x509.Name([
            x509.NameAttribute(NameOID.ORGANIZATION_NAME, 'Dulce Nevado'),
            x509.NameAttribute(NameOID.COMMON_NAME, 'Dulce Nevado ' + ip_principal()),
        ]))
        .issuer_name(ca.subject)
        .public_key(llave.public_key())
        .serial_number(x509.random_serial_number())
        .not_valid_before(ahora - timedelta(days=1))
        .not_valid_after(ahora + timedelta(days=397))      # iPhone y Chrome aceptan máximo ~13 meses
        .add_extension(x509.SubjectAlternativeName(nombres), critical=False)
        .add_extension(x509.BasicConstraints(ca=False, path_length=None), critical=True)
        .add_extension(x509.KeyUsage(digital_signature=True, key_encipherment=True, key_cert_sign=False, crl_sign=False,
                                     content_commitment=False, data_encipherment=False, key_agreement=False,
                                     encipher_only=False, decipher_only=False), critical=True)
        .add_extension(x509.ExtendedKeyUsage([ExtendedKeyUsageOID.SERVER_AUTH]), critical=False)
        .add_extension(x509.AuthorityKeyIdentifier.from_issuer_public_key(ca_llave.public_key()), critical=False)
        .sign(ca_llave, hashes.SHA256())
    )
    _guardar(SERVIDOR_KEY, llave.private_bytes(serialization.Encoding.PEM, serialization.PrivateFormat.TraditionalOpenSSL,
                                               serialization.NoEncryption()))
    # El archivo del servidor lleva también la CA (cadena completa)
    _guardar(SERVIDOR_CRT, certificado.public_bytes(serialization.Encoding.PEM) + ca.public_bytes(serialization.Encoding.PEM))
    print('  + Certificado del servidor para:', ', '.join(ips))


def ips_del_certificado():
    try:
        with open(SERVIDOR_CRT, 'rb') as f:
            cert = x509.load_pem_x509_certificate(f.read())
        if cert.not_valid_after_utc < datetime.now(timezone.utc) + timedelta(days=7):
            return set()           # por vencer: se rehace
        san = cert.extensions.get_extension_for_class(x509.SubjectAlternativeName).value
        return {str(ip) for ip in san.get_values_for_type(x509.IPAddress)}
    except Exception:
        return set()


def preparar(forzar=False):
    """Crea lo que falte. Devuelve la IP principal."""
    os.makedirs(CARPETA, exist_ok=True)
    if forzar or not (os.path.exists(CA_CRT) and os.path.exists(CA_KEY)):
        crear_ca()
        forzar = True
    ips = ips_de_esta_pc()
    if forzar or not set(ips) <= ips_del_certificado() or not os.path.exists(SERVIDOR_KEY):
        crear_servidor(ips)
    else:
        print('  = Certificados al dia para:', ', '.join(ips))
    return ip_principal()


if __name__ == '__main__':
    ip = preparar(forzar='--nueva-ca' in sys.argv)
    print('  IP de esta PC:', ip)
