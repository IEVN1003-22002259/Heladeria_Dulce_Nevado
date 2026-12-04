"""
M05 · Ingredientes y M06 · Empaques.
Las dos pantallas usan esta misma API; se distinguen con ?tipo=ingrediente o ?tipo=empaque.
"""
from datetime import datetime

from flask import Blueprint, jsonify, request

from database import mysql
from database.utils import consultar, consultar_uno, campos_faltantes, texto
from database.inventario import agregar_lote_insumo, descontar_insumo, existencia_insumo

insumos_bp = Blueprint('insumos', __name__, url_prefix='/api/insumos')

TIPOS = ('ingrediente', 'empaque')


# CONSULTAR TODOS (filtros: ?tipo=&q=&estado=&categoria=)
@insumos_bp.route('/', methods=['GET'])
def lista_insumos():
    cursor = None
    try:
        cursor = mysql.connection.cursor()
        sql = "SELECT * FROM v_stock_insumos WHERE activo = 1"
        parametros = []
        if request.args.get('tipo') in TIPOS:
            sql += " AND tipo = %s"
            parametros.append(request.args['tipo'])
        if request.args.get('q'):
            sql += " AND nombre LIKE %s"
            parametros.append('%' + request.args['q'] + '%')
        if request.args.get('estado'):
            sql += " AND estado_stock = %s"
            parametros.append(request.args['estado'])
        if request.args.get('categoria'):
            sql += " AND categoria = %s"
            parametros.append(request.args['categoria'])
        sql += " ORDER BY nombre"

        insumos = consultar(cursor, sql, parametros)
        for insumo in insumos:
            # existencia expresada en la presentación (ej. 150 vasos = 3 paquetes)
            insumo['existencia_presentaciones'] = round(insumo['existencia'] / insumo['piezas_por_presentacion'], 2)
            insumo['minimo_presentaciones'] = round(insumo['stock_minimo'] / insumo['piezas_por_presentacion'], 2)

        return jsonify({'insumos': insumos, 'mensaje': 'Lista de insumos', 'exito': True}), 200
    except Exception as ex:
        print('Error al consultar insumos:', ex)
        return jsonify({'mensaje': 'Error al consultar los insumos', 'exito': False}), 500
    finally:
        if cursor is not None:
            cursor.close()


# RESUMEN para las tarjetas de arriba (?tipo=ingrediente)
@insumos_bp.route('/resumen', methods=['GET'])
def resumen_insumos():
    tipo = request.args.get('tipo', 'ingrediente')
    cursor = None
    try:
        cursor = mysql.connection.cursor()
        resumen = consultar_uno(cursor, """
            SELECT COUNT(*) AS total,
                   COALESCE(SUM(estado_stock = 'Stock bajo'), 0) AS stock_bajo,
                   COALESCE(SUM(estado_stock = 'Cerca del mínimo'), 0) AS cerca_minimo
            FROM v_stock_insumos WHERE activo = 1 AND tipo = %s
        """, (tipo,))
        cursor.execute("""
            SELECT COUNT(*) FROM lotes_insumo l INNER JOIN insumos i ON i.id_insumo = l.id_insumo
            WHERE i.tipo = %s AND l.cantidad_disponible > 0 AND l.fecha_caducidad IS NOT NULL
              AND l.fecha_caducidad <= CURRENT_DATE + INTERVAL 7 DAY
        """, (tipo,))
        resumen['por_caducar'] = cursor.fetchone()[0]
        return jsonify({'resumen': resumen, 'exito': True}), 200
    except Exception as ex:
        print('Error en resumen de insumos:', ex)
        return jsonify({'mensaje': 'Error al consultar el resumen', 'exito': False}), 500
    finally:
        if cursor is not None:
            cursor.close()


# CADUCIDADES (?filtro=7 | 30 | vencidos | todos)
@insumos_bp.route('/caducidades', methods=['GET'])
def caducidades():
    filtro = request.args.get('filtro', '7')
    cursor = None
    try:
        cursor = mysql.connection.cursor()
        sql = """
            SELECT l.id_lote, l.codigo_lote, l.cantidad_disponible AS cantidad, l.fecha_caducidad,
                   DATEDIFF(l.fecha_caducidad, CURRENT_DATE) AS dias_restantes,
                   i.id_insumo, i.nombre AS insumo, i.unidad
            FROM lotes_insumo l INNER JOIN insumos i ON i.id_insumo = l.id_insumo
            WHERE i.tipo = 'ingrediente' AND l.cantidad_disponible > 0 AND l.fecha_caducidad IS NOT NULL
        """
        if filtro == '7':
            sql += " AND l.fecha_caducidad BETWEEN CURRENT_DATE AND CURRENT_DATE + INTERVAL 7 DAY"
        elif filtro == '30':
            sql += " AND l.fecha_caducidad BETWEEN CURRENT_DATE AND CURRENT_DATE + INTERVAL 30 DAY"
        elif filtro == 'vencidos':
            sql += " AND l.fecha_caducidad < CURRENT_DATE"
        sql += " ORDER BY l.fecha_caducidad"

        lotes = consultar(cursor, sql)
        return jsonify({'lotes': lotes, 'exito': True}), 200
    except Exception as ex:
        print('Error al consultar caducidades:', ex)
        return jsonify({'mensaje': 'Error al consultar las caducidades', 'exito': False}), 500
    finally:
        if cursor is not None:
            cursor.close()


# ÚLTIMOS AJUSTES DE STOCK
@insumos_bp.route('/ajustes', methods=['GET'])
def lista_ajustes():
    cursor = None
    try:
        cursor = mysql.connection.cursor()
        ajustes = consultar(cursor, """
            SELECT m.fecha, i.nombre AS insumo, i.unidad,
                   IF(SUM(m.cantidad) >= 0, 'Entrada', 'Salida') AS tipo,
                   SUM(m.cantidad) AS cantidad, m.motivo, m.comentario
            FROM movimientos_inventario m INNER JOIN insumos i ON i.id_insumo = m.id_item
            WHERE m.tipo = 'ajuste' AND m.tipo_item = 'insumo'
            GROUP BY m.fecha, m.id_item, i.nombre, i.unidad, m.motivo, m.comentario
            ORDER BY m.fecha DESC LIMIT 15
        """)
        return jsonify({'ajustes': ajustes, 'exito': True}), 200
    except Exception as ex:
        print('Error al consultar ajustes:', ex)
        return jsonify({'mensaje': 'Error al consultar los ajustes', 'exito': False}), 500
    finally:
        if cursor is not None:
            cursor.close()


# REGISTRAR AJUSTE DE STOCK (cuando el conteo físico no coincide)
#   { id_insumo, tipo: 'entrada'|'salida', cantidad, motivo, comentario, fecha_caducidad?, id_usuario? }
@insumos_bp.route('/ajustes', methods=['POST'])
def registrar_ajuste():
    datos = request.get_json(silent=True)
    if not isinstance(datos, dict) or campos_faltantes(datos, ['id_insumo', 'tipo', 'cantidad', 'motivo']):
        return jsonify({'mensaje': 'Insumo, tipo, cantidad y motivo son obligatorios', 'exito': False}), 400

    try:
        cantidad = float(datos['cantidad'])
    except (TypeError, ValueError):
        return jsonify({'mensaje': 'La cantidad no es válida', 'exito': False}), 400
    if cantidad <= 0:
        return jsonify({'mensaje': 'La cantidad debe ser mayor a 0', 'exito': False}), 400
    if datos['tipo'] not in ('entrada', 'salida'):
        return jsonify({'mensaje': 'El tipo debe ser entrada o salida', 'exito': False}), 400

    cursor = None
    try:
        cursor = mysql.connection.cursor()
        insumo = consultar_uno(cursor, "SELECT * FROM insumos WHERE id_insumo = %s", (datos['id_insumo'],))
        if insumo is None:
            return jsonify({'mensaje': 'Insumo no encontrado', 'exito': False}), 404

        comentario = texto(datos, 'comentario')
        id_usuario = datos.get('id_usuario')

        if datos['tipo'] == 'salida':
            descontar_insumo(cursor, insumo['id_insumo'], cantidad, tipo='ajuste',
                             motivo=texto(datos, 'motivo'), referencia='Ajuste manual',
                             comentario=comentario, id_usuario=id_usuario)
        else:
            agregar_lote_insumo(cursor, insumo['id_insumo'], cantidad, insumo['costo_referencia'],
                                'AJ-' + datetime.now().strftime('%y%m%d%H%M'),
                                fecha_caducidad=texto(datos, 'fecha_caducidad'), tipo='ajuste',
                                motivo=texto(datos, 'motivo'), referencia='Ajuste manual',
                                comentario=comentario, id_usuario=id_usuario)

        nueva = existencia_insumo(cursor, insumo['id_insumo'])
        mysql.connection.commit()
        return jsonify({'mensaje': 'Ajuste guardado', 'nueva_existencia': nueva, 'exito': True}), 201

    except ValueError as ex:          # no alcanza el inventario
        mysql.connection.rollback()
        return jsonify({'mensaje': str(ex), 'exito': False}), 400
    except Exception as ex:
        mysql.connection.rollback()
        print('Error al registrar ajuste:', ex)
        return jsonify({'mensaje': 'Error al guardar el ajuste', 'exito': False}), 500
    finally:
        if cursor is not None:
            cursor.close()


# CONSULTAR UNO (con sus lotes y últimos movimientos)
@insumos_bp.route('/<int:id_insumo>', methods=['GET'])
def leer_insumo(id_insumo):
    cursor = None
    try:
        cursor = mysql.connection.cursor()
        insumo = consultar_uno(cursor, "SELECT * FROM v_stock_insumos WHERE id_insumo = %s", (id_insumo,))
        if insumo is None:
            return jsonify({'mensaje': 'Insumo no encontrado', 'exito': False}), 404

        insumo['lotes'] = consultar(cursor, """
            SELECT id_lote, codigo_lote, cantidad_inicial, cantidad_disponible, costo_unitario,
                   fecha_entrada, fecha_caducidad
            FROM lotes_insumo WHERE id_insumo = %s AND cantidad_disponible > 0
            ORDER BY fecha_caducidad IS NULL, fecha_caducidad, fecha_entrada
        """, (id_insumo,))
        insumo['movimientos'] = consultar(cursor, """
            SELECT fecha, tipo, cantidad, motivo, referencia FROM movimientos_inventario
            WHERE tipo_item = 'insumo' AND id_item = %s ORDER BY fecha DESC, id_movimiento DESC LIMIT 20
        """, (id_insumo,))
        return jsonify({'insumo': insumo, 'exito': True}), 200
    except Exception as ex:
        print('Error al consultar insumo:', ex)
        return jsonify({'mensaje': 'Error al consultar el insumo', 'exito': False}), 500
    finally:
        if cursor is not None:
            cursor.close()


def leer_datos(datos):
    return (
        texto(datos, 'nombre'), datos['tipo'], texto(datos, 'categoria'), texto(datos, 'unidad'),
        texto(datos, 'presentacion', texto(datos, 'unidad')),
        float(datos.get('piezas_por_presentacion') or 1), float(datos.get('stock_minimo') or 0),
        float(datos.get('costo_referencia') or 0), datos.get('id_proveedor') or None
    )


# REGISTRAR (la existencia inicial se registra después con un ajuste de entrada o una compra)
@insumos_bp.route('/', methods=['POST'])
def registrar_insumo():
    datos = request.get_json(silent=True)
    if not isinstance(datos, dict) or campos_faltantes(datos, ['nombre', 'tipo', 'unidad']):
        return jsonify({'mensaje': 'Nombre, tipo y unidad son obligatorios', 'exito': False}), 400
    if datos['tipo'] not in TIPOS:
        return jsonify({'mensaje': 'Tipo no válido', 'exito': False}), 400

    cursor = None
    try:
        cursor = mysql.connection.cursor()
        cursor.execute("SELECT id_insumo FROM insumos WHERE nombre = %s AND activo = 1", (texto(datos, 'nombre'),))
        if cursor.fetchone() is not None:
            return jsonify({'mensaje': 'Ya existe un insumo con ese nombre', 'exito': False}), 409

        cursor.execute("""
            INSERT INTO insumos (nombre, tipo, categoria, unidad, presentacion, piezas_por_presentacion,
                                 stock_minimo, costo_referencia, id_proveedor)
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)
        """, leer_datos(datos))
        mysql.connection.commit()
        return jsonify({'mensaje': 'Insumo registrado correctamente', 'id_insumo': cursor.lastrowid, 'exito': True}), 201
    except Exception as ex:
        mysql.connection.rollback()
        print('Error al registrar insumo:', ex)
        return jsonify({'mensaje': 'Error al registrar el insumo', 'exito': False}), 500
    finally:
        if cursor is not None:
            cursor.close()


# MODIFICAR (no cambia la existencia; para eso están los ajustes)
@insumos_bp.route('/<int:id_insumo>', methods=['PUT'])
def modificar_insumo(id_insumo):
    datos = request.get_json(silent=True)
    if not isinstance(datos, dict) or campos_faltantes(datos, ['nombre', 'tipo', 'unidad']):
        return jsonify({'mensaje': 'Nombre, tipo y unidad son obligatorios', 'exito': False}), 400
    if datos['tipo'] not in TIPOS:
        return jsonify({'mensaje': 'Tipo no válido', 'exito': False}), 400

    cursor = None
    try:
        cursor = mysql.connection.cursor()
        cursor.execute("SELECT id_insumo FROM insumos WHERE id_insumo = %s", (id_insumo,))
        if cursor.fetchone() is None:
            return jsonify({'mensaje': 'No existe un insumo con ese ID', 'exito': False}), 404

        cursor.execute("""
            UPDATE insumos SET nombre = %s, tipo = %s, categoria = %s, unidad = %s, presentacion = %s,
                   piezas_por_presentacion = %s, stock_minimo = %s, costo_referencia = %s, id_proveedor = %s
            WHERE id_insumo = %s
        """, leer_datos(datos) + (id_insumo,))
        mysql.connection.commit()
        return jsonify({'mensaje': 'Insumo modificado correctamente', 'exito': True}), 200
    except Exception as ex:
        mysql.connection.rollback()
        print('Error al modificar insumo:', ex)
        return jsonify({'mensaje': 'Error al modificar el insumo', 'exito': False}), 500
    finally:
        if cursor is not None:
            cursor.close()


# ELIMINAR (si ya se usó en recetas, compras o lotes, solo se desactiva)
@insumos_bp.route('/<int:id_insumo>', methods=['DELETE'])
def eliminar_insumo(id_insumo):
    cursor = None
    try:
        cursor = mysql.connection.cursor()
        cursor.execute("SELECT id_insumo FROM insumos WHERE id_insumo = %s", (id_insumo,))
        if cursor.fetchone() is None:
            return jsonify({'mensaje': 'No existe un insumo con ese ID', 'exito': False}), 404

        cursor.execute("""
            SELECT (SELECT COUNT(*) FROM receta_insumos WHERE id_insumo = %s)
                 + (SELECT COUNT(*) FROM reglas_empaque WHERE id_insumo = %s)
                 + (SELECT COUNT(*) FROM detalle_compra WHERE id_insumo = %s)
                 + (SELECT COUNT(*) FROM lotes_insumo WHERE id_insumo = %s)
        """, (id_insumo,) * 4)
        if cursor.fetchone()[0] > 0:
            cursor.execute("UPDATE insumos SET activo = 0 WHERE id_insumo = %s", (id_insumo,))
            mensaje = 'El insumo tiene historial, así que se desactivó en lugar de eliminarse'
        else:
            cursor.execute("DELETE FROM proveedor_precios WHERE id_insumo = %s", (id_insumo,))
            cursor.execute("DELETE FROM insumos WHERE id_insumo = %s", (id_insumo,))
            mensaje = 'Insumo eliminado correctamente'

        mysql.connection.commit()
        return jsonify({'mensaje': mensaje, 'exito': True}), 200
    except Exception as ex:
        mysql.connection.rollback()
        print('Error al eliminar insumo:', ex)
        return jsonify({'mensaje': 'Error al eliminar el insumo', 'error': str(ex), 'exito': False}), 500
    finally:
        if cursor is not None:
            cursor.close()
