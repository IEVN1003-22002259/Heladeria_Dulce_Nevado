"""M10 · Tienda (catálogo para clientes) y validaciones del carrito."""
from flask import Blueprint, jsonify, request, current_app

from database import mysql
from database.utils import consultar, consultar_uno
from database.ventas import calcular_carrito, limite_efectivo

tienda_bp = Blueprint('tienda', __name__, url_prefix='/api/tienda')

DESCRIPCION_TIPO = {
    'Paletas': 'Refrescantes y deliciosas',
    'Bolis': 'El sabor en cada momento',
    'Troles': 'Perfectos para compartir',
    'Barquillos': 'Crujientes y únicos',
    'Sándwiches': 'Dos sabores, una sonrisa',
}

# piezas vendidas en los últimos 30 días (para "Más vendidos")
VENDIDOS = """
    (SELECT COALESCE(SUM(d.cantidad), 0) FROM detalle_pedido d
     INNER JOIN pedidos pe ON pe.id_pedido = d.id_pedido
     WHERE d.id_producto = v.id_producto AND pe.estado NOT IN ('Cancelado', 'No recogido')
       AND pe.fecha >= NOW() - INTERVAL 30 DAY)
"""


# CATÁLOGO con filtros: ?tipo=Paletas&sabor=Fresa,Limón&min=0&max=50&q=vainilla&orden=vendidos|precio_asc|precio_desc
@tienda_bp.route('/productos', methods=['GET'])
def catalogo():
    cursor = None
    try:
        cursor = mysql.connection.cursor()
        sql = f"SELECT v.*, {VENDIDOS} AS vendidos FROM v_stock_productos v WHERE v.activo = 1"
        parametros = []

        if request.args.get('tipo'):
            sql += " AND v.tipo = %s"
            parametros.append(request.args['tipo'])
        sabores = [s for s in request.args.get('sabor', '').split(',') if s.strip()]
        if sabores:
            sql += " AND v.sabor IN (" + ', '.join(['%s'] * len(sabores)) + ")"
            parametros += sabores
        if request.args.get('min'):
            sql += " AND v.precio >= %s"
            parametros.append(float(request.args['min']))
        if request.args.get('max'):
            sql += " AND v.precio <= %s"
            parametros.append(float(request.args['max']))
        if request.args.get('q'):
            sql += " AND (v.nombre LIKE %s OR v.sabor LIKE %s OR v.tipo LIKE %s OR v.descripcion LIKE %s)"
            parametros += ['%' + request.args['q'] + '%'] * 4

        orden = request.args.get('orden', 'vendidos')
        if orden == 'precio_asc':
            sql += " ORDER BY v.precio, v.nombre"
        elif orden == 'precio_desc':
            sql += " ORDER BY v.precio DESC, v.nombre"
        elif orden == 'nombre':
            sql += " ORDER BY v.nombre"
        else:
            sql += " ORDER BY vendidos DESC, v.nombre"

        productos = consultar(cursor, sql, parametros)
        return jsonify({'productos': productos, 'exito': True}), 200
    except ValueError:
        return jsonify({'mensaje': 'Filtro de precio no válido', 'exito': False}), 400
    except Exception as ex:
        print('Error al consultar catálogo:', ex)
        return jsonify({'mensaje': 'Error al consultar el catálogo', 'exito': False}), 500
    finally:
        if cursor is not None:
            cursor.close()


# MÁS VENDIDOS (?limite=4)
@tienda_bp.route('/mas-vendidos', methods=['GET'])
def mas_vendidos():
    cursor = None
    try:
        limite = min(int(request.args.get('limite', 4)), 20)
        cursor = mysql.connection.cursor()
        productos = consultar(cursor, f"""
            SELECT v.*, {VENDIDOS} AS vendidos FROM v_stock_productos v
            WHERE v.activo = 1 ORDER BY vendidos DESC, v.disponibles DESC LIMIT %s
        """, (limite,))
        return jsonify({'productos': productos, 'exito': True}), 200
    except Exception as ex:
        print('Error al consultar más vendidos:', ex)
        return jsonify({'mensaje': 'Error al consultar los productos', 'exito': False}), 500
    finally:
        if cursor is not None:
            cursor.close()


# CATEGORÍAS (tipos de helado) y sabores para los filtros
@tienda_bp.route('/categorias', methods=['GET'])
def categorias():
    cursor = None
    try:
        cursor = mysql.connection.cursor()
        filas = consultar(cursor, """
            SELECT tipo, COUNT(*) AS productos FROM productos WHERE activo = 1
            GROUP BY tipo ORDER BY FIELD(tipo,'Paletas','Bolis','Troles','Barquillos','Sándwiches')
        """)
        for fila in filas:
            fila['descripcion'] = DESCRIPCION_TIPO.get(fila['tipo'], '')
        sabores = [f['sabor'] for f in consultar(cursor, "SELECT DISTINCT sabor FROM productos WHERE activo = 1 ORDER BY sabor")]
        return jsonify({'categorias': filas, 'sabores': sabores, 'exito': True}), 200
    except Exception as ex:
        print('Error al consultar categorías:', ex)
        return jsonify({'mensaje': 'Error al consultar las categorías', 'exito': False}), 500
    finally:
        if cursor is not None:
            cursor.close()


# DETALLE DEL HELADO (con productos relacionados)
@tienda_bp.route('/productos/<int:id_producto>', methods=['GET'])
def detalle_producto(id_producto):
    cursor = None
    try:
        cursor = mysql.connection.cursor()
        producto = consultar_uno(cursor, "SELECT * FROM v_stock_productos WHERE id_producto = %s AND activo = 1", (id_producto,))
        if producto is None:
            return jsonify({'mensaje': 'Producto no encontrado', 'exito': False}), 404

        producto['relacionados'] = consultar(cursor, """
            SELECT * FROM v_stock_productos
            WHERE activo = 1 AND id_producto <> %s AND (tipo = %s OR sabor = %s)
            ORDER BY (tipo = %s) DESC, disponibles DESC LIMIT 4
        """, (id_producto, producto['tipo'], producto['sabor'], producto['tipo']))
        return jsonify({'producto': producto, 'exito': True}), 200
    except Exception as ex:
        print('Error al consultar producto:', ex)
        return jsonify({'mensaje': 'Error al consultar el producto', 'exito': False}), 500
    finally:
        if cursor is not None:
            cursor.close()


# CALCULAR CARRITO / VALIDAR CUPÓN (no guarda nada)
#   { items: [{id_producto, cantidad}], cupon: 'FRESA2X1', tipo_entrega: 'domicilio'|'recoger' }
@tienda_bp.route('/carrito', methods=['POST'])
def calcular():
    datos = request.get_json(silent=True) or {}
    cursor = None
    try:
        cursor = mysql.connection.cursor()
        resumen = calcular_carrito(cursor, datos.get('items'), datos.get('cupon'),
                                   datos.get('tipo_entrega', 'domicilio'), current_app.config['COSTO_ENVIO'])
        return jsonify({'resumen': resumen, 'exito': True}), 200
    except ValueError as ex:
        return jsonify({'mensaje': str(ex), 'exito': False}), 400
    except Exception as ex:
        print('Error al calcular carrito:', ex)
        return jsonify({'mensaje': 'Error al calcular el carrito', 'exito': False}), 500
    finally:
        if cursor is not None:
            cursor.close()


# LÍMITE DE PAGO EN EFECTIVO del cliente
@tienda_bp.route('/limite-efectivo/<int:id_usuario>', methods=['GET'])
def consultar_limite(id_usuario):
    cursor = None
    try:
        cursor = mysql.connection.cursor()
        return jsonify({'limite': limite_efectivo(cursor, id_usuario, current_app.config), 'exito': True}), 200
    except Exception as ex:
        print('Error al consultar límite:', ex)
        return jsonify({'mensaje': 'Error al consultar el límite', 'exito': False}), 500
    finally:
        if cursor is not None:
            cursor.close()
