"""
Servidor de Dulce Nevado para usarlo como PWA en la red local (celulares, tablets, otras PC).

  https://IP:8443  → la app (Angular compilado) + la API de Flask, en la MISMA dirección
  http://IP:8080   → página para descargar e instalar el certificado en cada dispositivo

Uso (desde la carpeta src):  python pwa/servidor.py
Antes: compilar Angular con "ng build" (lo hace 3_actualizar_app.bat).
"""
import mimetypes
import os
import sys
import threading

CARPETA_SRC = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, CARPETA_SRC)
os.chdir(CARPETA_SRC)

from flask import Flask, abort, jsonify, request, send_from_directory   # noqa: E402
from werkzeug.serving import make_server                                 # noqa: E402

from pwa import certificados                                             # noqa: E402
from app import app                                                      # noqa: E402  (la misma API de siempre)

PUERTO_APP = int(os.environ.get('PUERTO_APP', 8443))
PUERTO_AYUDA = int(os.environ.get('PUERTO_AYUDA', 8080))
ANGULAR = os.path.abspath(os.path.join(CARPETA_SRC, '..', '..', 'Proyecto-Angular_FrontEnd-Heladeria',
                                       'dist', 'heladeria-dulce-nevado', 'browser'))

mimetypes.add_type('application/manifest+json', '.webmanifest')
mimetypes.add_type('text/javascript', '.js')
mimetypes.add_type('text/javascript', '.mjs')


# ---------------- La app de Angular en la misma dirección que la API ----------------

def servir_angular(ruta=''):
    if ruta.startswith('api/') or ruta == 'api':
        return jsonify({'mensaje': 'Ruta no encontrada', 'exito': False}), 404
    if not os.path.isdir(ANGULAR):
        return ('<h2>Falta compilar Angular</h2><p>Ejecuta <b>3_actualizar_app.bat</b> (hace <code>ng build</code>) '
                'y vuelve a abrir esta página.</p>'), 503
    archivo = os.path.join(ANGULAR, ruta)
    if ruta and os.path.isfile(archivo):
        respuesta = send_from_directory(ANGULAR, ruta)
    else:
        respuesta = send_from_directory(ANGULAR, 'index.html')   # rutas de Angular (/tienda, /admin...)
    if ruta in ('', 'index.html', 'ngsw-worker.js', 'ngsw.json', 'manifest.webmanifest') or not os.path.isfile(archivo):
        respuesta.headers['Cache-Control'] = 'no-cache'
    return respuesta


app.view_functions['inicio'] = servir_angular                 # "/" ahora es la app
app.add_url_rule('/<path:ruta>', 'angular', servir_angular)


# ---------------- Página de ayuda (HTTP) para instalar el certificado ----------------

ayuda = Flask('ayuda')


@ayuda.route('/dulce-nevado-ca.crt')
def descargar_ca():
    return send_from_directory(certificados.CARPETA, 'dulce-nevado-ca.crt',
                               mimetype='application/x-x509-ca-cert', as_attachment=True)


@ayuda.route('/')
@ayuda.route('/<path:_ruta>')
def pagina_ayuda(_ruta=''):
    url_app = f'https://{request.host.split(":")[0]}:{PUERTO_APP}'
    return f'''<!doctype html><html lang="es"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>Instalar Dulce Nevado</title>
<style>
 body{{font-family:system-ui,Segoe UI,Roboto,sans-serif;background:#FAF8F4;color:#3A3A3A;margin:0;padding:20px;line-height:1.5}}
 .c{{max-width:640px;margin:auto}} h1{{color:#C9405C;margin:.2em 0}} h2{{margin:1.4em 0 .3em;font-size:1.15em}}
 .t{{background:#fff;border-radius:18px;padding:18px 20px;box-shadow:0 1px 4px #0001;margin:14px 0}}
 a.b{{display:block;text-align:center;padding:14px;border-radius:14px;font-weight:700;text-decoration:none;margin:10px 0}}
 .r{{background:#F49BAB;color:#3A3A3A}} .m{{background:#9FE0C9;color:#3A3A3A}} ol{{padding-left:1.2em}} li{{margin:.35em 0}}
 code{{background:#F4EFE8;padding:2px 6px;border-radius:6px}}
</style></head><body><div class="c">
<h1>🍦 Dulce Nevado</h1><p>Para instalar la app en este dispositivo, primero instala el certificado (solo una vez).</p>
<div class="t"><a class="b r" href="/dulce-nevado-ca.crt">1. Descargar certificado</a>
<a class="b m" href="{url_app}">2. Abrir la app</a><p style="text-align:center;margin:0"><code>{url_app}</code></p></div>

<div class="t"><h2>🤖 Android</h2><ol>
<li>Toca <b>Descargar certificado</b>.</li>
<li>Abre <b>Ajustes → Seguridad y privacidad → Más ajustes de seguridad → Cifrado y credenciales → Instalar un certificado → Certificado de CA</b>
 (en algunos: <i>Ajustes → Seguridad → Instalar desde almacenamiento</i>). Busca "certificado CA" en Ajustes si no lo encuentras.</li>
<li>Toca <b>Instalar de todos modos</b>, elige el archivo <code>dulce-nevado-ca.crt</code> de Descargas.</li>
<li>Abre <b>{url_app}</b> en <b>Chrome</b>, espera unos segundos y usa <b>Instalar app</b> (o ⋮ → Instalar app).</li></ol></div>

<div class="t"><h2>🍎 iPhone / iPad</h2><ol>
<li>Abre esta página en <b>Safari</b> y toca <b>Descargar certificado</b> → <b>Permitir</b>.</li>
<li><b>Ajustes → General → VPN y gestión de dispositivos</b> → "Dulce Nevado CA local" → <b>Instalar</b>.</li>
<li><b>Ajustes → General → Información → Ajustes de certificados de confianza</b> → activa <b>Dulce Nevado CA local</b>.</li>
<li>Abre <b>{url_app}</b> en Safari → <b>Compartir</b> → <b>Agregar a inicio</b>.</li></ol></div>

<div class="t"><h2>💻 Otra computadora (Windows)</h2><ol>
<li>Descarga el certificado y ábrelo → <b>Instalar certificado</b> → Usuario actual →
 <b>Colocar todos los certificados en el siguiente almacén</b> → <b>Entidades de certificación raíz de confianza</b> → Aceptar.</li>
<li>Cierra y abre Chrome/Edge, entra a <b>{url_app}</b> y presiona el ícono de instalar en la barra de direcciones.</li></ol></div>
<p style="font-size:.85em;color:#777">El dispositivo debe estar conectado a la misma red Wi-Fi que la computadora de Dulce Nevado.</p>
</div></body></html>'''


def iniciar_ayuda():
    servidor = make_server('0.0.0.0', PUERTO_AYUDA, ayuda, threaded=True)
    servidor.serve_forever()


if __name__ == '__main__':
    print('\n  Preparando certificados...')
    ip = certificados.preparar()
    if not os.path.isdir(ANGULAR):
        print('\n  [AVISO] No encuentro Angular compilado en:\n   ', ANGULAR, '\n  Ejecuta 3_actualizar_app.bat (ng build).')
    threading.Thread(target=iniciar_ayuda, daemon=True).start()
    print(f'''
  ==============================================================
   DULCE NEVADO funcionando (deja esta ventana abierta)

   App (PC, celulares y tablets):   https://{ip}:{PUERTO_APP}
   En esta PC tambien:              https://localhost:{PUERTO_APP}
   Instalar certificado (1a vez):   http://{ip}:{PUERTO_AYUDA}
  ==============================================================
''')
    app.run(host='0.0.0.0', port=PUERTO_APP, ssl_context=(certificados.SERVIDOR_CRT, certificados.SERVIDOR_KEY),
            threaded=True, debug=False, use_reloader=False)
