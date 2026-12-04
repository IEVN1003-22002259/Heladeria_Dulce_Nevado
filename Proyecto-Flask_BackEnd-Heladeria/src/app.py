from flask import Flask, jsonify
from flask_cors import CORS

from config import config
from database import mysql
from database.correo import mail

from blueprints.auth.routes import auth_bp
from blueprints.usuarios.routes import usuarios_bp
from blueprints.proveedores.routes import proveedores_bp
from blueprints.insumos.routes import insumos_bp
from blueprints.compras.routes import compras_bp
from blueprints.productos.routes import productos_bp
from blueprints.recetas.routes import recetas_bp
from blueprints.produccion.routes import produccion_bp
from blueprints.terminado.routes import terminado_bp
from blueprints.tienda.routes import tienda_bp
from blueprints.pedidos.routes import pedidos_bp
from blueprints.dashboard.routes import dashboard_bp
from blueprints.sugerencias.routes import sugerencias_bp

app = Flask(__name__)
app.config.from_object(config['development'])
app.json.ensure_ascii = False        # acentos y ñ legibles en las respuestas
app.url_map.strict_slashes = False   # /api/proveedores y /api/proveedores/ funcionan igual

CORS(app)
mysql.init_app(app)
if mail is not None:
    mail.init_app(app)

app.register_blueprint(auth_bp)           # M01 · Acceso
app.register_blueprint(usuarios_bp)       # Usuarios
app.register_blueprint(dashboard_bp)      # M02 · Panel administrativo
app.register_blueprint(proveedores_bp)    # M03 · Proveedores
app.register_blueprint(compras_bp)        # M04 · Compras
app.register_blueprint(insumos_bp)        # M05 · Ingredientes y M06 · Empaques
app.register_blueprint(productos_bp)      # Catálogo de productos
app.register_blueprint(recetas_bp)        # M07 · Recetas y M06 · Reglas de empaque
app.register_blueprint(produccion_bp)     # M08 · Producción
app.register_blueprint(terminado_bp)      # M09 · Producto terminado, congeladores y mermas
app.register_blueprint(tienda_bp)         # M10 · Tienda
app.register_blueprint(pedidos_bp)        # M11 · Compra y M12 · Pedidos
app.register_blueprint(sugerencias_bp)    # Sugerencias de sabores (buscador de la tienda)


@app.route('/')
def inicio():
    return jsonify({'mensaje': 'API Dulce Nevado funcionando', 'exito': True})


def pagina_no_encontrada(error):
    return jsonify({'mensaje': 'Ruta no encontrada', 'exito': False}), 404


def archivo_muy_grande(error):
    return jsonify({'mensaje': 'El archivo pesa más de 10 MB', 'exito': False}), 413


app.register_error_handler(404, pagina_no_encontrada)
app.register_error_handler(413, archivo_muy_grande)


if __name__ == "__main__":
    app.run(host='0.0.0.0', port=5000)
