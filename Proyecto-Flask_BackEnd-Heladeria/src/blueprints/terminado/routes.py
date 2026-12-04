"""M09 · Producto terminado, congeladores y mermas."""
from flask import Blueprint, jsonify, request

from database import mysql
from database.utils import consultar, consultar_uno, campos_faltantes, texto
from database.inventario import descontar_insumo, descontar_producto

terminado_bp = Blueprint('terminado', __name__, url_prefix='/api')

ESTADO_LOTE = """
    CASE
      WHEN lp.fecha_caducidad < CURRENT_DATE THEN 'Vencido'
      WHEN lp.fecha_caducidad = CURRENT_DATE THEN 'Vence hoy'
      WHEN lp.fecha_caducidad = CURRENT_DATE + INTERVAL 1 DAY THEN 'Vence mañana'
      WHEN lp.fecha_caducidad <= CURRENT_DATE + INTERVAL 3 DAY THEN 'Vence pronto'
      ELSE 'Fresco'
    END
"""


# ---------------------------------------------------------------------
# PRODUCTO TERMINADO (Stock listo)
# ---------------------------------------------------------------------

@terminado_bp.route('/producto-terminado', methods=['GET'])
def stock_listo():
    cursor = None
    try:
        cursor = mysql.connection.cursor()
        sql = f"""
            SELECT lp.id_lote_producto, lp.codigo_lote, lp.piezas_disponibles AS piezas, lp.fecha_caducidad,
                   lp.costo_unitario, p.id_producto, p.nombre AS producto, p.tipo,
                   c.id_congelador, c.nombre AS ubicacion, {ESTADO_LOTE} AS estado
            FROM lotes_producto lp
            INNER JOIN productos p ON p.id_producto = lp.id_producto
            LEFT JOIN congeladores c ON c.id_congelador = lp.id_congelador
            WHERE lp.piezas_disponibles > 0
        """
        parametros = []
        if request.args.get('tipo'):
            sql += " AND p.tipo = %s"
            parametros.append(request.args['tipo'])
        sql += " ORDER BY lp.fecha_caducidad"
        lotes = consultar(cursor, sql, parametros)

        por_tipo = consultar(cursor, """
            SELECT t.tipo, COALESCE(SUM(lp.piezas_disponibles), 0) AS piezas
            FROM (SELECT 'Paletas' AS tipo UNION ALL SELECT 'Bolis' UNION ALL SELECT 'Troles'
                  UNION ALL SELECT 'Barquillos' UNION ALL SELECT 'Sándwiches') t
            LEFT JOIN productos p ON p.tipo = t.tipo
            LEFT JOIN lotes_producto lp ON lp.id_producto = p.id_producto AND lp.fecha_caducidad >= CURRENT_DATE
            GROUP BY t.tipo
            ORDER BY FIELD(t.tipo,'Paletas','Bolis','Troles','Barquillos','Sándwiches')
        """)
        return jsonify({'lotes': lotes, 'por_tipo': por_tipo, 'exito': True}), 200
    except Exception as ex:
        print('Error al consultar producto terminado:', ex)
        return jsonify({'mensaje': 'Error al consultar el producto terminado', 'exito': False}), 500
    finally:
        if cursor is not None:
            cursor.close()


# ---------------------------------------------------------------------
# CONGELADORES
# ---------------------------------------------------------------------

@terminado_bp.route('/congeladores', methods=['GET'])
def lista_congeladores():
    cursor = None
    try:
        cursor = mysql.connection.cursor()
        congeladores = consultar(cursor, """
            SELECT c.*,
                   (SELECT b.temperatura FROM bitacora_temperatura b WHERE b.id_congelador = c.id_congelador
                    ORDER BY b.fecha_hora DESC LIMIT 1) AS temperatura_actual,
                   (SELECT COALESCE(SUM(lp.piezas_disponibles), 0) FROM lotes_producto lp
                    WHERE lp.id_congelador = c.id_congelador) AS piezas,
                   (SELECT GROUP_CONCAT(DISTINCT LOWER(p.tipo) ORDER BY p.tipo SEPARATOR ', ')
                    FROM lotes_producto lp INNER JOIN productos p ON p.id_producto = lp.id_producto
                    WHERE lp.id_congelador = c.id_congelador AND lp.piezas_disponibles > 0) AS contiene
            FROM congeladores c ORDER BY c.id_congelador
        """)
        for c in congeladores:
            c['ocupacion'] = round(c['piezas'] / c['capacidad_piezas'] * 100) if c['capacidad_piezas'] else 0
            c['temperatura_ok'] = c['temperatura_actual'] is None or c['temperatura_actual'] <= c['temperatura_meta']
            c['contiene'] = (c['contiene'] or 'vacío').capitalize()
        return jsonify({'congeladores': congeladores, 'exito': True}), 200
    except Exception as ex:
        print('Error al consultar congeladores:', ex)
        return jsonify({'mensaje': 'Error al consultar los congeladores', 'exito': False}), 500
    finally:
        if cursor is not None:
            cursor.close()


@terminado_bp.route('/congeladores/<int:id_congelador>/contenido', methods=['GET'])
def contenido_congelador(id_congelador):
    cursor = None
    try:
        cursor = mysql.connection.cursor()
        lotes = consultar(cursor, f"""
            SELECT lp.codigo_lote, p.nombre AS producto, lp.piezas_disponibles AS piezas, lp.fecha_caducidad,
                   {ESTADO_LOTE} AS estado
            FROM lotes_producto lp INNER JOIN productos p ON p.id_producto = lp.id_producto
            WHERE lp.id_congelador = %s AND lp.piezas_disponibles > 0
            ORDER BY lp.fecha_caducidad
        """, (id_congelador,))
        return jsonify({'lotes': lotes, 'exito': True}), 200
    except Exception as ex:
        print('Error al consultar contenido:', ex)
        return jsonify({'mensaje': 'Error al consultar el contenido', 'exito': False}), 500
    finally:
        if cursor is not None:
            cursor.close()


# REGISTRAR TEMPERATURA  { temperatura, registro }
@terminado_bp.route('/congeladores/<int:id_congelador>/temperatura', methods=['POST'])
def registrar_temperatura(id_congelador):
    datos = request.get_json(silent=True) or {}
    try:
        temperatura = float(datos.get('temperatura'))
    except (TypeError, ValueError):
        return jsonify({'mensaje': 'Escribe una temperatura válida', 'exito': False}), 400
    if temperatura < -40 or temperatura > 15:
        return jsonify({'mensaje': 'La temperatura parece incorrecta', 'exito': False}), 400

    cursor = None
    try:
        cursor = mysql.connection.cursor()
        cursor.execute("SELECT id_congelador FROM congeladores WHERE id_congelador = %s", (id_congelador,))
        if cursor.fetchone() is None:
            return jsonify({'mensaje': 'Congelador no encontrado', 'exito': False}), 404
        cursor.execute("""
            INSERT INTO bitacora_temperatura (id_congelador, temperatura, registro) VALUES (%s, %s, %s)
        """, (id_congelador, temperatura, texto(datos, 'registro')))
        mysql.connection.commit()
        return jsonify({'mensaje': 'Temperatura registrada', 'exito': True}), 201
    except Exception as ex:
        mysql.connection.rollback()
        print('Error al registrar temperatura:', ex)
        return jsonify({'mensaje': 'Error al registrar la temperatura', 'exito': False}), 500
    finally:
        if cursor is not None:
            cursor.close()


# BITÁCORA DE HOY (una fila por hora, una columna por congelador)
@terminado_bp.route('/congeladores/bitacora', methods=['GET'])
def bitacora():
    cursor = None
    try:
        cursor = mysql.connection.cursor()
        congeladores = consultar(cursor, "SELECT id_congelador, nombre FROM congeladores ORDER BY id_congelador")
        registros = consultar(cursor, """
            SELECT DATE_FORMAT(fecha_hora, '%%H:%%i') AS hora, id_congelador, temperatura, registro
            FROM bitacora_temperatura WHERE DATE(fecha_hora) = CURRENT_DATE
            ORDER BY fecha_hora
        """)
        filas = {}
        for r in registros:
            fila = filas.setdefault(r['hora'], {'hora': r['hora'], 'temperaturas': {}, 'registro': r['registro']})
            fila['temperaturas'][str(r['id_congelador'])] = r['temperatura']
        return jsonify({'congeladores': congeladores, 'filas': list(filas.values()), 'exito': True}), 200
    except Exception as ex:
        print('Error al consultar bitácora:', ex)
        return jsonify({'mensaje': 'Error al consultar la bitácora', 'exito': False}), 500
    finally:
        if cursor is not None:
            cursor.close()


# ---------------------------------------------------------------------
# MERMAS
# ---------------------------------------------------------------------

@terminado_bp.route('/mermas', methods=['GET'])
def lista_mermas():
    cursor = None
    try:
        cursor = mysql.connection.cursor()
        mermas = consultar(cursor, """
            SELECT m.id_merma, m.fecha, m.tipo, m.cantidad, m.motivo, m.costo_perdido, m.observaciones,
                   IF(m.tipo = 'Insumo', i.nombre, p.nombre) AS item,
                   IF(m.tipo = 'Insumo', i.unidad, 'pieza') AS unidad
            FROM mermas m
            LEFT JOIN insumos i   ON m.tipo = 'Insumo' AND i.id_insumo = m.id_item
            LEFT JOIN productos p ON m.tipo = 'Producto terminado' AND p.id_producto = m.id_item
            ORDER BY m.fecha DESC LIMIT 50
        """)

        resumen = consultar_uno(cursor, """
            SELECT COALESCE(SUM(costo_perdido), 0) AS costo_mes FROM mermas
            WHERE YEAR(fecha) = YEAR(CURRENT_DATE) AND MONTH(fecha) = MONTH(CURRENT_DATE)
        """)
        cursor.execute("""
            SELECT COALESCE(SUM(costo_total), 0) FROM ordenes_produccion
            WHERE YEAR(fecha) = YEAR(CURRENT_DATE) AND MONTH(fecha) = MONTH(CURRENT_DATE)
        """)
        produccion_mes = float(cursor.fetchone()[0])
        resumen['porcentaje_produccion'] = round(resumen['costo_mes'] / produccion_mes * 100, 1) if produccion_mes else 0

        motivo = consultar_uno(cursor, """
            SELECT motivo, SUM(costo_perdido) AS costo FROM mermas
            WHERE YEAR(fecha) = YEAR(CURRENT_DATE) AND MONTH(fecha) = MONTH(CURRENT_DATE)
            GROUP BY motivo ORDER BY costo DESC LIMIT 1
        """)
        resumen['motivo_principal'] = motivo['motivo'] if motivo else '—'
        resumen['porcentaje_motivo'] = round(motivo['costo'] / resumen['costo_mes'] * 100) if motivo and resumen['costo_mes'] else 0

        producto = consultar_uno(cursor, """
            SELECT p.nombre, SUM(m.cantidad) AS piezas FROM mermas m
            INNER JOIN productos p ON p.id_producto = m.id_item
            WHERE m.tipo = 'Producto terminado'
              AND YEAR(m.fecha) = YEAR(CURRENT_DATE) AND MONTH(m.fecha) = MONTH(CURRENT_DATE)
            GROUP BY p.id_producto, p.nombre ORDER BY piezas DESC LIMIT 1
        """)
        resumen['producto_mas_merma'] = producto['nombre'] if producto else '—'
        resumen['piezas_producto_mas_merma'] = producto['piezas'] if producto else 0

        por_motivo = consultar(cursor, """
            SELECT motivo, SUM(costo_perdido) AS costo FROM mermas
            WHERE YEAR(fecha) = YEAR(CURRENT_DATE) AND MONTH(fecha) = MONTH(CURRENT_DATE)
            GROUP BY motivo ORDER BY costo DESC
        """)
        return jsonify({'mermas': mermas, 'resumen': resumen, 'por_motivo': por_motivo, 'exito': True}), 200
    except Exception as ex:
        print('Error al consultar mermas:', ex)
        return jsonify({'mensaje': 'Error al consultar las mermas', 'exito': False}), 500
    finally:
        if cursor is not None:
            cursor.close()


# REGISTRAR MERMA (descuenta del inventario)
#   { tipo: 'Insumo'|'Producto terminado', id_item, cantidad, motivo, id_lote_producto?, observaciones, id_usuario }
@terminado_bp.route('/mermas', methods=['POST'])
def registrar_merma():
    datos = request.get_json(silent=True)
    if not isinstance(datos, dict) or campos_faltantes(datos, ['tipo', 'id_item', 'cantidad', 'motivo']):
        return jsonify({'mensaje': 'Tipo, producto, cantidad y motivo son obligatorios', 'exito': False}), 400
    if datos['tipo'] not in ('Insumo', 'Producto terminado'):
        return jsonify({'mensaje': 'Tipo no válido', 'exito': False}), 400
    try:
        cantidad = float(datos['cantidad'])
    except (TypeError, ValueError):
        return jsonify({'mensaje': 'La cantidad no es válida', 'exito': False}), 400
    if cantidad <= 0:
        return jsonify({'mensaje': 'La cantidad debe ser mayor a 0', 'exito': False}), 400

    cursor = None
    try:
        cursor = mysql.connection.cursor()
        motivo = texto(datos, 'motivo')
        id_usuario = datos.get('id_usuario')

        if datos['tipo'] == 'Insumo':
            costo = descontar_insumo(cursor, int(datos['id_item']), cantidad, tipo='merma', motivo=motivo,
                                     referencia='Merma', comentario=texto(datos, 'observaciones'),
                                     id_usuario=id_usuario)
        else:
            if cantidad != int(cantidad):
                return jsonify({'mensaje': 'Las piezas deben ser un número entero', 'exito': False}), 400
            usados = descontar_producto(cursor, int(datos['id_item']), int(cantidad), tipo='merma',
                                        motivo=motivo, referencia='Merma', id_usuario=id_usuario,
                                        id_lote_producto=datos.get('id_lote_producto') or None)
            costo = round(sum(piezas * costo_u for _, piezas, costo_u in usados), 2)

        cursor.execute("""
            INSERT INTO mermas (tipo, id_item, cantidad, motivo, costo_perdido, observaciones, id_usuario)
            VALUES (%s, %s, %s, %s, %s, %s, %s)
        """, (datos['tipo'], int(datos['id_item']), cantidad, motivo, costo,
              texto(datos, 'observaciones'), id_usuario))
        mysql.connection.commit()
        return jsonify({'mensaje': 'Merma registrada. Se descontó del inventario',
                        'costo_perdido': costo, 'exito': True}), 201

    except ValueError as ex:
        mysql.connection.rollback()
        return jsonify({'mensaje': str(ex), 'exito': False}), 400
    except Exception as ex:
        mysql.connection.rollback()
        print('Error al registrar merma:', ex)
        return jsonify({'mensaje': 'Error al registrar la merma', 'exito': False}), 500
    finally:
        if cursor is not None:
            cursor.close()
