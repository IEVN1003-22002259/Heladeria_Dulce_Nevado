"""M07 · Recetas y costos  +  M06 · Reglas de empaque."""
from flask import Blueprint, jsonify, request

from database import mysql
from database.utils import consultar, consultar_uno, campos_faltantes, texto
from database.inventario import calcular_costo_receta

recetas_bp = Blueprint('recetas', __name__, url_prefix='/api/recetas')

TIPOS = ('Paletas', 'Bolis', 'Troles', 'Barquillos', 'Sándwiches')


# CONSULTAR TODAS (?tipo=Paletas) con su costo por pieza
@recetas_bp.route('/', methods=['GET'])
def lista_recetas():
    cursor = None
    try:
        cursor = mysql.connection.cursor()
        sql = """
            SELECT r.id_receta, r.id_producto, p.nombre, p.tipo, p.sabor, p.precio, p.imagen, r.rinde_piezas, r.tiempo_horas
            FROM recetas r INNER JOIN productos p ON p.id_producto = r.id_producto
            WHERE p.activo = 1
        """
        parametros = []
        if request.args.get('tipo') in TIPOS:
            sql += " AND p.tipo = %s"
            parametros.append(request.args['tipo'])
        sql += " ORDER BY FIELD(p.tipo,'Paletas','Bolis','Troles','Barquillos','Sándwiches'), p.nombre"

        recetas = consultar(cursor, sql, parametros)
        for receta in recetas:
            costo = calcular_costo_receta(cursor, receta['id_receta'])
            receta['costo_total'] = costo['costo_total']
            receta['costo_pieza'] = costo['costo_pieza']
            receta['margen_porcentaje'] = costo['margen_porcentaje']

        return jsonify({'recetas': recetas, 'mensaje': 'Lista de recetas', 'exito': True}), 200
    except Exception as ex:
        print('Error al consultar recetas:', ex)
        return jsonify({'mensaje': 'Error al consultar las recetas', 'exito': False}), 500
    finally:
        if cursor is not None:
            cursor.close()


# REGLAS DE EMPAQUE (agrupadas por tipo de producto)
@recetas_bp.route('/reglas-empaque', methods=['GET'])
def lista_reglas():
    cursor = None
    try:
        cursor = mysql.connection.cursor()
        reglas = consultar(cursor, """
            SELECT re.id_regla, re.tipo_producto, re.id_insumo, i.nombre AS empaque, re.cantidad_por_pieza
            FROM reglas_empaque re INNER JOIN insumos i ON i.id_insumo = re.id_insumo
            ORDER BY FIELD(re.tipo_producto,'Paletas','Bolis','Troles','Barquillos','Sándwiches'), re.id_regla
        """)
        agrupadas = []
        for tipo in TIPOS:
            items = [r for r in reglas if r['tipo_producto'] == tipo]
            agrupadas.append({
                'tipo_producto': tipo,
                'empaques': items,
                'descripcion': ' · '.join(f"{r['cantidad_por_pieza']:g} {r['empaque'].lower()}" for r in items)
            })
        return jsonify({'reglas': agrupadas, 'exito': True}), 200
    except Exception as ex:
        print('Error al consultar reglas:', ex)
        return jsonify({'mensaje': 'Error al consultar las reglas de empaque', 'exito': False}), 500
    finally:
        if cursor is not None:
            cursor.close()


# MODIFICAR REGLAS DE UN TIPO  { empaques: [{id_insumo, cantidad_por_pieza}] }
@recetas_bp.route('/reglas-empaque/<string:tipo>', methods=['PUT'])
def modificar_reglas(tipo):
    if tipo not in TIPOS:
        return jsonify({'mensaje': 'Tipo de producto no válido', 'exito': False}), 400
    datos = request.get_json(silent=True) or {}
    empaques = datos.get('empaques')
    if not isinstance(empaques, list):
        return jsonify({'mensaje': 'Se requiere la lista de empaques', 'exito': False}), 400

    cursor = None
    try:
        cursor = mysql.connection.cursor()
        cursor.execute("DELETE FROM reglas_empaque WHERE tipo_producto = %s", (tipo,))
        for item in empaques:
            if not item.get('id_insumo') or float(item.get('cantidad_por_pieza') or 0) <= 0:
                continue
            cursor.execute("""
                INSERT INTO reglas_empaque (tipo_producto, id_insumo, cantidad_por_pieza) VALUES (%s, %s, %s)
                ON DUPLICATE KEY UPDATE cantidad_por_pieza = VALUES(cantidad_por_pieza)
            """, (tipo, int(item['id_insumo']), float(item['cantidad_por_pieza'])))
        mysql.connection.commit()
        return jsonify({'mensaje': 'Reglas de empaque guardadas', 'exito': True}), 200
    except Exception as ex:
        mysql.connection.rollback()
        print('Error al guardar reglas:', ex)
        return jsonify({'mensaje': 'Error al guardar las reglas', 'exito': False}), 500
    finally:
        if cursor is not None:
            cursor.close()


# CALCULADORA DE COSTO (simulación, no guarda nada)
#   { id_receta, piezas, margen, precios: {id_insumo: costo, 'mano_obra': costo_por_lote} }
@recetas_bp.route('/calcular', methods=['POST'])
def calcular():
    datos = request.get_json(silent=True) or {}
    if campos_faltantes(datos, ['id_receta']):
        return jsonify({'mensaje': 'Selecciona una receta', 'exito': False}), 400

    cursor = None
    try:
        piezas = int(datos.get('piezas') or 0) or None
        margen = float(datos.get('margen') or 0)
        if margen < 0 or margen >= 100:
            return jsonify({'mensaje': 'El margen debe estar entre 0 y 99 %', 'exito': False}), 400

        cursor = mysql.connection.cursor()
        resultado = calcular_costo_receta(cursor, int(datos['id_receta']), piezas, datos.get('precios') or {})
        if resultado is None:
            return jsonify({'mensaje': 'Receta no encontrada', 'exito': False}), 404

        # Precio sugerido: el costo representa (100 - margen)% del precio
        resultado['margen_deseado'] = margen
        resultado['precio_sugerido'] = round(resultado['costo_pieza'] / (1 - margen / 100), 2)
        return jsonify({'resultado': resultado, 'exito': True}), 200
    except (TypeError, ValueError):
        return jsonify({'mensaje': 'Revisa los valores de la simulación', 'exito': False}), 400
    except Exception as ex:
        print('Error en calculadora:', ex)
        return jsonify({'mensaje': 'Error al calcular', 'exito': False}), 500
    finally:
        if cursor is not None:
            cursor.close()


# CONSULTAR UNA (con desglose de costos)
@recetas_bp.route('/<int:id_receta>', methods=['GET'])
def leer_receta(id_receta):
    cursor = None
    try:
        cursor = mysql.connection.cursor()
        receta = consultar_uno(cursor, """
            SELECT r.*, p.nombre, p.tipo, p.sabor, p.precio
            FROM recetas r INNER JOIN productos p ON p.id_producto = r.id_producto
            WHERE r.id_receta = %s
        """, (id_receta,))
        if receta is None:
            return jsonify({'mensaje': 'Receta no encontrada', 'exito': False}), 404

        receta['insumos'] = consultar(cursor, """
            SELECT ri.id_insumo, i.nombre, i.unidad, ri.cantidad
            FROM receta_insumos ri INNER JOIN insumos i ON i.id_insumo = ri.id_insumo
            WHERE ri.id_receta = %s ORDER BY ri.id_receta_insumo
        """, (id_receta,))
        receta['pasos'] = [p.strip() for p in (receta['preparacion'] or '').split('\n') if p.strip()]
        receta['costos'] = calcular_costo_receta(cursor, id_receta)
        return jsonify({'receta': receta, 'exito': True}), 200
    except Exception as ex:
        print('Error al consultar receta:', ex)
        return jsonify({'mensaje': 'Error al consultar la receta', 'exito': False}), 500
    finally:
        if cursor is not None:
            cursor.close()


def validar(datos):
    if not isinstance(datos, dict) or campos_faltantes(datos, ['id_producto', 'rinde_piezas']):
        return 'Producto y piezas que rinde son obligatorios'
    try:
        if int(datos['rinde_piezas']) <= 0:
            return 'Las piezas que rinde deben ser mayores a 0'
    except (TypeError, ValueError):
        return 'Las piezas que rinde no son válidas'
    insumos = datos.get('insumos')
    if not isinstance(insumos, list) or len(insumos) == 0:
        return 'La receta debe tener al menos un ingrediente'
    for item in insumos:
        try:
            if int(item['id_insumo']) <= 0 or float(item['cantidad']) <= 0:
                return 'Revisa las cantidades de los ingredientes'
        except (KeyError, TypeError, ValueError):
            return 'Revisa las cantidades de los ingredientes'
    return None


def guardar_insumos(cursor, id_receta, insumos):
    cursor.execute("DELETE FROM receta_insumos WHERE id_receta = %s", (id_receta,))
    for item in insumos:
        cursor.execute("INSERT INTO receta_insumos (id_receta, id_insumo, cantidad) VALUES (%s, %s, %s)",
                       (id_receta, int(item['id_insumo']), float(item['cantidad'])))


# REGISTRAR  { id_producto, rinde_piezas, tiempo_horas, costo_mano_obra, preparacion, insumos: [{id_insumo, cantidad}] }
@recetas_bp.route('/', methods=['POST'])
def registrar_receta():
    datos = request.get_json(silent=True)
    error = validar(datos)
    if error:
        return jsonify({'mensaje': error, 'exito': False}), 400

    cursor = None
    try:
        cursor = mysql.connection.cursor()
        cursor.execute("SELECT id_receta FROM recetas WHERE id_producto = %s", (datos['id_producto'],))
        if cursor.fetchone() is not None:
            return jsonify({'mensaje': 'Ese producto ya tiene receta. Edítala en lugar de crear otra', 'exito': False}), 409

        cursor.execute("""
            INSERT INTO recetas (id_producto, rinde_piezas, tiempo_horas, costo_mano_obra, preparacion)
            VALUES (%s, %s, %s, %s, %s)
        """, (datos['id_producto'], int(datos['rinde_piezas']), float(datos.get('tiempo_horas') or 6),
              float(datos.get('costo_mano_obra') or 0), texto(datos, 'preparacion')))
        id_receta = cursor.lastrowid
        guardar_insumos(cursor, id_receta, datos['insumos'])
        mysql.connection.commit()
        return jsonify({'mensaje': 'Receta registrada correctamente', 'id_receta': id_receta, 'exito': True}), 201
    except Exception as ex:
        mysql.connection.rollback()
        print('Error al registrar receta:', ex)
        return jsonify({'mensaje': 'Error al registrar la receta', 'exito': False}), 500
    finally:
        if cursor is not None:
            cursor.close()


# MODIFICAR
@recetas_bp.route('/<int:id_receta>', methods=['PUT'])
def modificar_receta(id_receta):
    datos = request.get_json(silent=True)
    error = validar(datos)
    if error:
        return jsonify({'mensaje': error, 'exito': False}), 400

    cursor = None
    try:
        cursor = mysql.connection.cursor()
        cursor.execute("SELECT id_receta FROM recetas WHERE id_receta = %s", (id_receta,))
        if cursor.fetchone() is None:
            return jsonify({'mensaje': 'No existe una receta con ese ID', 'exito': False}), 404
        cursor.execute("SELECT id_receta FROM recetas WHERE id_producto = %s AND id_receta <> %s",
                       (datos['id_producto'], id_receta))
        if cursor.fetchone() is not None:
            return jsonify({'mensaje': 'Ese producto ya tiene otra receta', 'exito': False}), 409

        cursor.execute("""
            UPDATE recetas SET id_producto = %s, rinde_piezas = %s, tiempo_horas = %s,
                   costo_mano_obra = %s, preparacion = %s
            WHERE id_receta = %s
        """, (datos['id_producto'], int(datos['rinde_piezas']), float(datos.get('tiempo_horas') or 6),
              float(datos.get('costo_mano_obra') or 0), texto(datos, 'preparacion'), id_receta))
        guardar_insumos(cursor, id_receta, datos['insumos'])
        mysql.connection.commit()
        return jsonify({'mensaje': 'Receta modificada correctamente', 'exito': True}), 200
    except Exception as ex:
        mysql.connection.rollback()
        print('Error al modificar receta:', ex)
        return jsonify({'mensaje': 'Error al modificar la receta', 'exito': False}), 500
    finally:
        if cursor is not None:
            cursor.close()


# ELIMINAR (no se puede si ya se produjo con ella)
@recetas_bp.route('/<int:id_receta>', methods=['DELETE'])
def eliminar_receta(id_receta):
    cursor = None
    try:
        cursor = mysql.connection.cursor()
        cursor.execute("SELECT id_receta FROM recetas WHERE id_receta = %s", (id_receta,))
        if cursor.fetchone() is None:
            return jsonify({'mensaje': 'No existe una receta con ese ID', 'exito': False}), 404
        cursor.execute("SELECT COUNT(*) FROM ordenes_produccion WHERE id_receta = %s", (id_receta,))
        if cursor.fetchone()[0] > 0:
            return jsonify({'mensaje': 'No se puede eliminar: ya hay órdenes de producción con esta receta', 'exito': False}), 400

        cursor.execute("DELETE FROM recetas WHERE id_receta = %s", (id_receta,))
        mysql.connection.commit()
        return jsonify({'mensaje': 'Receta eliminada correctamente', 'exito': True}), 200
    except Exception as ex:
        mysql.connection.rollback()
        print('Error al eliminar receta:', ex)
        return jsonify({'mensaje': 'Error al eliminar la receta', 'error': str(ex), 'exito': False}), 500
    finally:
        if cursor is not None:
            cursor.close()
