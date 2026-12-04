"""
M08 · Producción por lote.

  1. Nueva orden  → valida y DESCUENTA ingredientes + empaques (PEPS).
  2. En proceso   → se va cambiando la etapa (Mezcla, Llenado, Congelando, Desmoldando).
  3. Terminar lote→ SUMA las piezas buenas al producto terminado y registra
                    las defectuosas como merma.
"""
from datetime import date, timedelta

from flask import Blueprint, jsonify, request, current_app

from database import mysql
from database.utils import consultar, consultar_uno, campos_faltantes, texto
from database.inventario import insumos_necesarios, descontar_insumo, registrar_movimiento

produccion_bp = Blueprint('produccion', __name__, url_prefix='/api/produccion')

ETAPAS = ('Mezcla', 'Llenado', 'Congelando', 'Desmoldando')

SELECT_ORDEN = """
    SELECT o.*, CONCAT('L-', o.id_orden) AS codigo_lote, p.id_producto, p.nombre AS producto, p.tipo, p.imagen,
           r.tiempo_horas, c.nombre AS congelador,
           GREATEST(ROUND(r.tiempo_horas * 60 - TIMESTAMPDIFF(MINUTE, o.fecha_inicio, NOW())), 0) AS minutos_restantes
    FROM ordenes_produccion o
    INNER JOIN recetas r ON r.id_receta = o.id_receta
    INNER JOIN productos p ON p.id_producto = r.id_producto
    LEFT JOIN congeladores c ON c.id_congelador = o.id_congelador
"""


# VERIFICAR INSUMOS antes de crear la orden (?id_receta=1&piezas=50)
@produccion_bp.route('/verificar', methods=['GET'])
def verificar_insumos():
    try:
        id_receta = int(request.args.get('id_receta', 0))
        piezas = int(request.args.get('piezas', 0))
    except ValueError:
        return jsonify({'mensaje': 'Datos no válidos', 'exito': False}), 400
    if id_receta <= 0 or piezas <= 0:
        return jsonify({'mensaje': 'Selecciona una receta y una cantidad mayor a 0', 'exito': False}), 400

    cursor = None
    try:
        cursor = mysql.connection.cursor()
        insumos = insumos_necesarios(cursor, id_receta, piezas)
        if insumos is None:
            return jsonify({'mensaje': 'Receta no encontrada', 'exito': False}), 404
        faltantes = [i for i in insumos if not i['alcanza']]
        return jsonify({'insumos': insumos, 'alcanza': len(faltantes) == 0,
                        'faltantes': faltantes, 'exito': True}), 200
    except Exception as ex:
        print('Error al verificar insumos:', ex)
        return jsonify({'mensaje': 'Error al verificar los insumos', 'exito': False}), 500
    finally:
        if cursor is not None:
            cursor.close()


# CREAR ORDEN (descuenta insumos)
#   { id_receta, piezas, responsable, id_congelador, notas, id_usuario }
@produccion_bp.route('/', methods=['POST'])
def crear_orden():
    datos = request.get_json(silent=True)
    if not isinstance(datos, dict) or campos_faltantes(datos, ['id_receta', 'piezas', 'responsable']):
        return jsonify({'mensaje': 'Receta, cantidad de piezas y responsable son obligatorios', 'exito': False}), 400
    try:
        piezas = int(datos['piezas'])
        id_receta = int(datos['id_receta'])
    except (TypeError, ValueError):
        return jsonify({'mensaje': 'La cantidad de piezas no es válida', 'exito': False}), 400
    if piezas <= 0:
        return jsonify({'mensaje': 'La cantidad de piezas debe ser mayor a 0', 'exito': False}), 400

    cursor = None
    try:
        cursor = mysql.connection.cursor()
        cursor.execute("SELECT rinde_piezas, costo_mano_obra FROM recetas WHERE id_receta = %s", (id_receta,))
        receta = cursor.fetchone()
        if receta is None:
            return jsonify({'mensaje': 'Receta no encontrada', 'exito': False}), 404

        necesarios = insumos_necesarios(cursor, id_receta, piezas)
        faltantes = [i for i in necesarios if not i['alcanza']]
        if faltantes:
            detalle = ', '.join(f"{f['nombre']} (faltan {f['faltan']:g} {f['unidad']})" for f in faltantes)
            return jsonify({'mensaje': 'No alcanzan los insumos: ' + detalle,
                            'faltantes': faltantes, 'exito': False}), 400

        cursor.execute("""
            INSERT INTO ordenes_produccion (id_receta, piezas_planeadas, responsable, id_congelador, notas)
            VALUES (%s, %s, %s, %s, %s)
        """, (id_receta, piezas, texto(datos, 'responsable'), datos.get('id_congelador') or None, texto(datos, 'notas')))
        id_orden = cursor.lastrowid
        referencia = 'Orden L-' + str(id_orden)

        costo = 0.0
        for insumo in necesarios:
            costo += descontar_insumo(cursor, insumo['id_insumo'], insumo['necesita'], tipo='salida',
                                      motivo='Producción', referencia=referencia,
                                      id_usuario=datos.get('id_usuario'), solo_vigentes=True)
        costo += float(receta[1]) * piezas / float(receta[0])      # mano de obra proporcional

        cursor.execute("UPDATE ordenes_produccion SET costo_total = %s WHERE id_orden = %s", (round(costo, 2), id_orden))
        mysql.connection.commit()

        return jsonify({'mensaje': 'Producción iniciada. Los insumos se descontaron del inventario',
                        'id_orden': id_orden, 'codigo_lote': 'L-' + str(id_orden),
                        'costo_total': round(costo, 2), 'exito': True}), 201

    except ValueError as ex:             # no alcanzó algún lote (otra orden lo usó)
        mysql.connection.rollback()
        return jsonify({'mensaje': str(ex), 'exito': False}), 400
    except Exception as ex:
        mysql.connection.rollback()
        print('Error al crear orden:', ex)
        return jsonify({'mensaje': 'Error al crear la orden de producción', 'exito': False}), 500
    finally:
        if cursor is not None:
            cursor.close()


# CONSULTAR ÓRDENES (?estado=En proceso | Terminada)
@produccion_bp.route('/', methods=['GET'])
def lista_ordenes():
    cursor = None
    try:
        cursor = mysql.connection.cursor()
        sql = SELECT_ORDEN
        parametros = []
        if request.args.get('estado') in ('En proceso', 'Terminada'):
            sql += " WHERE o.estado = %s"
            parametros.append(request.args['estado'])
        sql += " ORDER BY o.estado, o.fecha_inicio DESC"
        ordenes = consultar(cursor, sql, parametros)
        return jsonify({'ordenes': ordenes, 'exito': True}), 200
    except Exception as ex:
        print('Error al consultar órdenes:', ex)
        return jsonify({'mensaje': 'Error al consultar las órdenes', 'exito': False}), 500
    finally:
        if cursor is not None:
            cursor.close()


# CONSUMO DE EMPAQUES de los lotes de la última semana
@produccion_bp.route('/consumo-empaques', methods=['GET'])
def consumo_empaques():
    cursor = None
    try:
        cursor = mysql.connection.cursor()
        ordenes = consultar(cursor, SELECT_ORDEN + """
            WHERE o.fecha_inicio >= NOW() - INTERVAL 7 DAY ORDER BY o.fecha_inicio DESC
        """)
        for orden in ordenes:
            empaques = consultar(cursor, """
                SELECT i.nombre, -SUM(m.cantidad) AS cantidad
                FROM movimientos_inventario m INNER JOIN insumos i ON i.id_insumo = m.id_item
                WHERE m.tipo_item = 'insumo' AND i.tipo = 'empaque' AND m.referencia = %s
                GROUP BY i.id_insumo, i.nombre
            """, ('Orden L-' + str(orden['id_orden']),))
            orden['empaques'] = empaques
            orden['empaques_texto'] = ' · '.join(f"{e['cantidad']:g} {e['nombre'].lower()}" for e in empaques)
        return jsonify({'consumo': ordenes, 'exito': True}), 200
    except Exception as ex:
        print('Error al consultar consumo:', ex)
        return jsonify({'mensaje': 'Error al consultar el consumo de empaques', 'exito': False}), 500
    finally:
        if cursor is not None:
            cursor.close()


# CONSULTAR UNA
@produccion_bp.route('/<int:id_orden>', methods=['GET'])
def leer_orden(id_orden):
    cursor = None
    try:
        cursor = mysql.connection.cursor()
        orden = consultar_uno(cursor, SELECT_ORDEN + " WHERE o.id_orden = %s", (id_orden,))
        if orden is None:
            return jsonify({'mensaje': 'Orden no encontrada', 'exito': False}), 404
        orden['fecha_caducidad_sugerida'] = (
            date.today() + timedelta(days=current_app.config['DIAS_CADUCIDAD_PRODUCTO'])
        ).strftime('%Y-%m-%d')
        return jsonify({'orden': orden, 'exito': True}), 200
    except Exception as ex:
        print('Error al consultar orden:', ex)
        return jsonify({'mensaje': 'Error al consultar la orden', 'exito': False}), 500
    finally:
        if cursor is not None:
            cursor.close()


# CAMBIAR ETAPA  { etapa: 'Congelando' }
@produccion_bp.route('/<int:id_orden>/etapa', methods=['PUT'])
def cambiar_etapa(id_orden):
    datos = request.get_json(silent=True) or {}
    if datos.get('etapa') not in ETAPAS:
        return jsonify({'mensaje': 'Etapa no válida', 'exito': False}), 400

    cursor = None
    try:
        cursor = mysql.connection.cursor()
        cursor.execute("UPDATE ordenes_produccion SET etapa = %s WHERE id_orden = %s AND estado = 'En proceso'",
                       (datos['etapa'], id_orden))
        mysql.connection.commit()
        return jsonify({'mensaje': 'Etapa actualizada', 'exito': True}), 200
    except Exception as ex:
        mysql.connection.rollback()
        print('Error al cambiar etapa:', ex)
        return jsonify({'mensaje': 'Error al cambiar la etapa', 'exito': False}), 500
    finally:
        if cursor is not None:
            cursor.close()


# TERMINAR LOTE → suma producto terminado y registra merma
#   { piezas_buenas, piezas_defectuosas, fecha_caducidad, id_congelador, observaciones, id_usuario }
@produccion_bp.route('/<int:id_orden>/terminar', methods=['POST'])
def terminar_lote(id_orden):
    datos = request.get_json(silent=True)
    if not isinstance(datos, dict) or campos_faltantes(datos, ['piezas_buenas', 'fecha_caducidad', 'id_congelador']):
        return jsonify({'mensaje': 'Piezas buenas, fecha de caducidad y congelador son obligatorios', 'exito': False}), 400

    cursor = None
    try:
        buenas = int(datos['piezas_buenas'])
        defectuosas = int(datos.get('piezas_defectuosas') or 0)

        cursor = mysql.connection.cursor()
        cursor.execute("""
            SELECT o.estado, o.piezas_planeadas, o.costo_total, r.id_producto
            FROM ordenes_produccion o INNER JOIN recetas r ON r.id_receta = o.id_receta
            WHERE o.id_orden = %s FOR UPDATE
        """, (id_orden,))
        orden = cursor.fetchone()
        if orden is None:
            return jsonify({'mensaje': 'Orden no encontrada', 'exito': False}), 404

        estado, planeadas, costo_total, id_producto = orden
        if estado != 'En proceso':
            return jsonify({'mensaje': 'Este lote ya fue terminado', 'exito': False}), 400
        if buenas < 0 or defectuosas < 0 or buenas + defectuosas > planeadas:
            return jsonify({'mensaje': f'Las piezas buenas más las defectuosas no pueden pasar de {planeadas}', 'exito': False}), 400
        if datos['fecha_caducidad'] <= date.today().strftime('%Y-%m-%d'):
            return jsonify({'mensaje': 'La fecha de caducidad debe ser posterior a hoy', 'exito': False}), 400

        codigo = 'L-' + str(id_orden)
        costo_unitario = round(float(costo_total) / planeadas, 4) if planeadas else 0

        if buenas > 0:
            cursor.execute("""
                INSERT INTO lotes_producto (id_producto, id_orden, codigo_lote, piezas_iniciales, piezas_disponibles,
                                            costo_unitario, id_congelador, fecha_caducidad)
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
            """, (id_producto, id_orden, codigo, buenas, buenas, costo_unitario,
                  datos['id_congelador'], datos['fecha_caducidad']))
            registrar_movimiento(cursor, 'entrada', 'producto', id_producto, cursor.lastrowid, buenas,
                                 'Lote terminado', 'Orden ' + codigo, id_usuario=datos.get('id_usuario'))

        if defectuosas > 0:
            cursor.execute("""
                INSERT INTO mermas (tipo, id_item, cantidad, motivo, costo_perdido, observaciones, id_usuario)
                VALUES ('Producto terminado', %s, %s, 'Defecto de producción', %s, %s, %s)
            """, (id_producto, defectuosas, round(costo_unitario * defectuosas, 2),
                  texto(datos, 'observaciones') or 'Lote ' + codigo, datos.get('id_usuario')))

        cursor.execute("""
            UPDATE ordenes_produccion
            SET estado = 'Terminada', piezas_buenas = %s, piezas_defectuosas = %s, id_congelador = %s,
                observaciones = %s, fecha_fin = NOW()
            WHERE id_orden = %s
        """, (buenas, defectuosas, datos['id_congelador'], texto(datos, 'observaciones'), id_orden))

        mysql.connection.commit()
        return jsonify({'mensaje': f'Lote {codigo} terminado: {buenas} piezas disponibles en el catálogo',
                        'exito': True}), 200

    except (TypeError, ValueError):
        if cursor is not None:
            mysql.connection.rollback()
        return jsonify({'mensaje': 'Revisa las cantidades de piezas', 'exito': False}), 400
    except Exception as ex:
        mysql.connection.rollback()
        print('Error al terminar lote:', ex)
        return jsonify({'mensaje': 'Error al terminar el lote', 'exito': False}), 500
    finally:
        if cursor is not None:
            cursor.close()
