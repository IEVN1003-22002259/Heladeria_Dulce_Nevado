"""
M04 · Compras de materias primas y empaques.
Flujo: Nueva compra (Borrador / En camino) → Recibir mercancía → suma al inventario.
"""
from flask import Blueprint, jsonify, request, current_app

from database import mysql
from database.utils import consultar, consultar_uno, campos_faltantes, texto
from database.inventario import agregar_lote_insumo

compras_bp = Blueprint('compras', __name__, url_prefix='/api/compras')

FOLIO = "CONCAT('C-', LPAD(c.id_compra, 3, '0'))"


def folio(id_compra):
    return 'C-' + str(id_compra).zfill(3)


# CONSULTAR TODAS (filtros: ?q=folio o proveedor &desde=&hasta=&estado=)
@compras_bp.route('/', methods=['GET'])
def lista_compras():
    cursor = None
    try:
        cursor = mysql.connection.cursor()
        sql = f"""
            SELECT c.id_compra, {FOLIO} AS folio, c.id_proveedor, p.nombre AS proveedor, c.fecha,
                   c.fecha_entrega_esperada, c.subtotal, c.iva, c.total, c.estado
            FROM compras c INNER JOIN proveedores p ON p.id_proveedor = c.id_proveedor
            WHERE 1 = 1
        """
        parametros = []
        if request.args.get('q'):
            sql += f" AND ({FOLIO} LIKE %s OR p.nombre LIKE %s)"
            parametros += ['%' + request.args['q'] + '%'] * 2
        if request.args.get('desde'):
            sql += " AND c.fecha >= %s"
            parametros.append(request.args['desde'])
        if request.args.get('hasta'):
            sql += " AND c.fecha <= %s"
            parametros.append(request.args['hasta'])
        if request.args.get('estado'):
            sql += " AND c.estado = %s"
            parametros.append(request.args['estado'])
        sql += " ORDER BY c.fecha DESC, c.id_compra DESC"

        compras = consultar(cursor, sql, parametros)
        return jsonify({'compras': compras, 'mensaje': 'Lista de compras', 'exito': True}), 200
    except Exception as ex:
        print('Error al consultar compras:', ex)
        return jsonify({'mensaje': 'Error al consultar las compras', 'exito': False}), 500
    finally:
        if cursor is not None:
            cursor.close()


# RESUMEN (tarjetas del Historial de compras)
@compras_bp.route('/resumen', methods=['GET'])
def resumen_compras():
    cursor = None
    try:
        cursor = mysql.connection.cursor()
        resumen = consultar_uno(cursor, """
            SELECT COALESCE(SUM(total), 0) AS compras_mes, COUNT(*) AS ordenes_mes
            FROM compras
            WHERE estado NOT IN ('Cancelada', 'Borrador')
              AND YEAR(fecha) = YEAR(CURRENT_DATE) AND MONTH(fecha) = MONTH(CURRENT_DATE)
        """)
        pendientes = consultar_uno(cursor, """
            SELECT COUNT(*) AS pendientes,
                   COALESCE(SUM(fecha_entrega_esperada <= CURRENT_DATE), 0) AS llegan_hoy
            FROM compras WHERE estado = 'En camino'
        """)
        principal = consultar_uno(cursor, """
            SELECT p.nombre AS proveedor, SUM(c.total) AS gasto
            FROM compras c INNER JOIN proveedores p ON p.id_proveedor = c.id_proveedor
            WHERE c.estado NOT IN ('Cancelada', 'Borrador')
              AND YEAR(c.fecha) = YEAR(CURRENT_DATE) AND MONTH(c.fecha) = MONTH(CURRENT_DATE)
            GROUP BY c.id_proveedor, p.nombre ORDER BY gasto DESC LIMIT 1
        """)
        resumen.update(pendientes)
        resumen['proveedor_principal'] = principal['proveedor'] if principal else '—'
        resumen['porcentaje_principal'] = (
            round(principal['gasto'] / resumen['compras_mes'] * 100) if principal and resumen['compras_mes'] else 0
        )
        return jsonify({'resumen': resumen, 'exito': True}), 200
    except Exception as ex:
        print('Error en resumen de compras:', ex)
        return jsonify({'mensaje': 'Error al consultar el resumen', 'exito': False}), 500
    finally:
        if cursor is not None:
            cursor.close()


# CONSULTAR UNA (con su detalle)
@compras_bp.route('/<int:id_compra>', methods=['GET'])
def leer_compra(id_compra):
    cursor = None
    try:
        cursor = mysql.connection.cursor()
        compra = consultar_uno(cursor, f"""
            SELECT c.*, {FOLIO} AS folio, p.nombre AS proveedor
            FROM compras c INNER JOIN proveedores p ON p.id_proveedor = c.id_proveedor
            WHERE c.id_compra = %s
        """, (id_compra,))
        if compra is None:
            return jsonify({'mensaje': 'Compra no encontrada', 'exito': False}), 404

        compra['detalle'] = consultar(cursor, """
            SELECT d.id_detalle, d.id_insumo, i.nombre AS insumo, i.tipo, i.presentacion AS unidad,
                   i.piezas_por_presentacion, d.cantidad, d.costo_unitario, d.importe, d.cantidad_recibida
            FROM detalle_compra d INNER JOIN insumos i ON i.id_insumo = d.id_insumo
            WHERE d.id_compra = %s ORDER BY d.id_detalle
        """, (id_compra,))
        return jsonify({'compra': compra, 'exito': True}), 200
    except Exception as ex:
        print('Error al consultar compra:', ex)
        return jsonify({'mensaje': 'Error al consultar la compra', 'exito': False}), 500
    finally:
        if cursor is not None:
            cursor.close()


def validar_detalle(detalle):
    if not isinstance(detalle, list) or len(detalle) == 0:
        return 'La compra debe incluir al menos un insumo'
    for item in detalle:
        try:
            if int(item['id_insumo']) <= 0 or float(item['cantidad']) <= 0 or float(item['costo_unitario']) < 0:
                return 'Revisa las cantidades y costos de la compra'
        except (KeyError, TypeError, ValueError):
            return 'Revisa las cantidades y costos de la compra'
    return None


def guardar_detalle(cursor, id_compra, id_proveedor, detalle):
    """Inserta el detalle, actualiza la lista de precios del proveedor y regresa (subtotal, iva, total)."""
    cursor.execute("DELETE FROM detalle_compra WHERE id_compra = %s", (id_compra,))
    subtotal = 0.0
    for item in detalle:
        cantidad = float(item['cantidad'])
        costo = float(item['costo_unitario'])
        importe = round(cantidad * costo, 2)
        subtotal += importe
        cursor.execute("""
            INSERT INTO detalle_compra (id_compra, id_insumo, cantidad, costo_unitario, importe)
            VALUES (%s, %s, %s, %s, %s)
        """, (id_compra, int(item['id_insumo']), cantidad, costo, importe))
        cursor.execute("""
            INSERT INTO proveedor_precios (id_proveedor, id_insumo, precio) VALUES (%s, %s, %s)
            ON DUPLICATE KEY UPDATE precio = VALUES(precio), fecha_actualizacion = CURRENT_DATE
        """, (id_proveedor, int(item['id_insumo']), costo))

    subtotal = round(subtotal, 2)
    iva = round(subtotal * current_app.config['IVA_COMPRAS'], 2)
    total = round(subtotal + iva, 2)
    cursor.execute("UPDATE compras SET subtotal = %s, iva = %s, total = %s WHERE id_compra = %s",
                   (subtotal, iva, total, id_compra))
    return subtotal, iva, total


# REGISTRAR (estado: 'En camino' = Enviar pedido de compra | 'Borrador' = Guardar borrador)
@compras_bp.route('/', methods=['POST'])
def registrar_compra():
    datos = request.get_json(silent=True)
    if not isinstance(datos, dict) or campos_faltantes(datos, ['id_proveedor']):
        return jsonify({'mensaje': 'Selecciona un proveedor', 'exito': False}), 400

    error = validar_detalle(datos.get('detalle'))
    if error:
        return jsonify({'mensaje': error, 'exito': False}), 400

    estado = 'Borrador' if datos.get('estado') == 'Borrador' else 'En camino'
    cursor = None
    try:
        cursor = mysql.connection.cursor()
        cursor.execute("SELECT estado FROM proveedores WHERE id_proveedor = %s", (datos['id_proveedor'],))
        proveedor = cursor.fetchone()
        if proveedor is None:
            return jsonify({'mensaje': 'Proveedor no encontrado', 'exito': False}), 404
        if proveedor[0] != 'Activo':
            return jsonify({'mensaje': 'El proveedor está inactivo', 'exito': False}), 400

        cursor.execute("""
            INSERT INTO compras (id_proveedor, fecha_entrega_esperada, estado, notas, id_usuario)
            VALUES (%s, %s, %s, %s, %s)
        """, (datos['id_proveedor'], texto(datos, 'fecha_entrega_esperada'), estado,
              texto(datos, 'notas'), datos.get('id_usuario')))
        id_compra = cursor.lastrowid
        subtotal, iva, total = guardar_detalle(cursor, id_compra, datos['id_proveedor'], datos['detalle'])
        mysql.connection.commit()

        return jsonify({
            'mensaje': 'Borrador guardado' if estado == 'Borrador' else 'Pedido de compra enviado',
            'id_compra': id_compra, 'folio': folio(id_compra),
            'subtotal': subtotal, 'iva': iva, 'total': total, 'exito': True
        }), 201
    except Exception as ex:
        mysql.connection.rollback()
        print('Error al registrar compra:', ex)
        return jsonify({'mensaje': 'Error al registrar la compra', 'exito': False}), 500
    finally:
        if cursor is not None:
            cursor.close()


# MODIFICAR (solo compras en Borrador)
@compras_bp.route('/<int:id_compra>', methods=['PUT'])
def modificar_compra(id_compra):
    datos = request.get_json(silent=True)
    if not isinstance(datos, dict) or campos_faltantes(datos, ['id_proveedor']):
        return jsonify({'mensaje': 'Selecciona un proveedor', 'exito': False}), 400
    error = validar_detalle(datos.get('detalle'))
    if error:
        return jsonify({'mensaje': error, 'exito': False}), 400

    cursor = None
    try:
        cursor = mysql.connection.cursor()
        cursor.execute("SELECT estado FROM compras WHERE id_compra = %s", (id_compra,))
        fila = cursor.fetchone()
        if fila is None:
            return jsonify({'mensaje': 'Compra no encontrada', 'exito': False}), 404
        if fila[0] != 'Borrador':
            return jsonify({'mensaje': 'Solo se pueden editar compras en borrador', 'exito': False}), 400

        estado = 'Borrador' if datos.get('estado') == 'Borrador' else 'En camino'
        cursor.execute("""
            UPDATE compras SET id_proveedor = %s, fecha_entrega_esperada = %s, notas = %s, estado = %s, fecha = CURRENT_DATE
            WHERE id_compra = %s
        """, (datos['id_proveedor'], texto(datos, 'fecha_entrega_esperada'), texto(datos, 'notas'), estado, id_compra))
        guardar_detalle(cursor, id_compra, datos['id_proveedor'], datos['detalle'])
        mysql.connection.commit()
        return jsonify({'mensaje': 'Compra modificada correctamente', 'exito': True}), 200
    except Exception as ex:
        mysql.connection.rollback()
        print('Error al modificar compra:', ex)
        return jsonify({'mensaje': 'Error al modificar la compra', 'exito': False}), 500
    finally:
        if cursor is not None:
            cursor.close()


# CAMBIAR ESTADO: enviar un borrador o cancelar  { estado: 'En camino' | 'Cancelada' }
@compras_bp.route('/<int:id_compra>/estado', methods=['PUT'])
def cambiar_estado(id_compra):
    datos = request.get_json(silent=True) or {}
    nuevo = datos.get('estado')
    if nuevo not in ('En camino', 'Cancelada'):
        return jsonify({'mensaje': 'Estado no válido', 'exito': False}), 400

    cursor = None
    try:
        cursor = mysql.connection.cursor()
        cursor.execute("SELECT estado FROM compras WHERE id_compra = %s", (id_compra,))
        fila = cursor.fetchone()
        if fila is None:
            return jsonify({'mensaje': 'Compra no encontrada', 'exito': False}), 404
        if fila[0] not in ('Borrador', 'En camino'):
            return jsonify({'mensaje': 'Esta compra ya fue recibida o cancelada', 'exito': False}), 400

        cursor.execute("UPDATE compras SET estado = %s WHERE id_compra = %s", (nuevo, id_compra))
        mysql.connection.commit()
        return jsonify({'mensaje': 'Compra ' + ('cancelada' if nuevo == 'Cancelada' else 'enviada'), 'exito': True}), 200
    except Exception as ex:
        mysql.connection.rollback()
        print('Error al cambiar estado de compra:', ex)
        return jsonify({'mensaje': 'Error al cambiar el estado', 'exito': False}), 500
    finally:
        if cursor is not None:
            cursor.close()


# RECIBIR MERCANCÍA → crea lotes y suma al inventario
#   { detalle: [{id_detalle, cantidad_recibida, fecha_caducidad?}], lote_proveedor, fecha_caducidad,
#     recibio, observaciones, id_usuario }
@compras_bp.route('/<int:id_compra>/recibir', methods=['POST'])
def recibir_compra(id_compra):
    datos = request.get_json(silent=True)
    if not isinstance(datos, dict) or not isinstance(datos.get('detalle'), list):
        return jsonify({'mensaje': 'Indica las cantidades recibidas', 'exito': False}), 400
    if campos_faltantes(datos, ['recibio']):
        return jsonify({'mensaje': 'Indica quién recibió la mercancía', 'exito': False}), 400

    cursor = None
    try:
        cursor = mysql.connection.cursor()
        cursor.execute("SELECT estado FROM compras WHERE id_compra = %s FOR UPDATE", (id_compra,))
        fila = cursor.fetchone()
        if fila is None:
            return jsonify({'mensaje': 'Compra no encontrada', 'exito': False}), 404
        if fila[0] != 'En camino':
            return jsonify({'mensaje': 'Solo se pueden recibir compras que están En camino', 'exito': False}), 400

        renglones = {
            r['id_detalle']: r for r in consultar(cursor, """
                SELECT d.id_detalle, d.id_insumo, d.cantidad, d.costo_unitario,
                       i.tipo, i.piezas_por_presentacion
                FROM detalle_compra d INNER JOIN insumos i ON i.id_insumo = d.id_insumo
                WHERE d.id_compra = %s
            """, (id_compra,))
        }

        lote_proveedor = texto(datos, 'lote_proveedor') or folio(id_compra)
        caducidad_general = texto(datos, 'fecha_caducidad')
        completa = True
        algo_recibido = False

        for item in datos['detalle']:
            renglon = renglones.get(int(item.get('id_detalle', 0)))
            if renglon is None:
                continue
            recibida = float(item.get('cantidad_recibida') or 0)
            if recibida < 0:
                raise ValueError('Las cantidades recibidas no pueden ser negativas')
            if recibida > renglon['cantidad']:
                raise ValueError('No puedes recibir más de lo que se pidió')
            if recibida < renglon['cantidad']:
                completa = False

            cursor.execute("UPDATE detalle_compra SET cantidad_recibida = %s WHERE id_detalle = %s",
                           (recibida, renglon['id_detalle']))
            if recibida == 0:
                continue

            algo_recibido = True
            piezas = renglon['piezas_por_presentacion']
            cantidad_base = recibida * piezas                     # ej. 10 paquetes × 50 = 500 vasos
            costo_base = renglon['costo_unitario'] / piezas        # costo por unidad base
            caducidad = None
            if renglon['tipo'] == 'ingrediente':
                caducidad = texto(item, 'fecha_caducidad') or caducidad_general

            agregar_lote_insumo(cursor, renglon['id_insumo'], cantidad_base, costo_base, lote_proveedor,
                                fecha_caducidad=caducidad, id_compra=id_compra, tipo='entrada',
                                motivo='Compra recibida', referencia='Compra ' + folio(id_compra),
                                id_usuario=datos.get('id_usuario'))
            cursor.execute("UPDATE insumos SET costo_referencia = %s WHERE id_insumo = %s",
                           (round(costo_base, 4), renglon['id_insumo']))

        # renglones que no vinieron en la petición cuentan como no recibidos
        if len({int(i.get('id_detalle', 0)) for i in datos['detalle']} & set(renglones)) < len(renglones):
            completa = False

        if not algo_recibido:
            raise ValueError('No se registró ninguna cantidad recibida')

        estado = 'Recibida' if completa else 'Recibida parcial'
        cursor.execute("""
            UPDATE compras SET estado = %s, lote_proveedor = %s, fecha_caducidad = %s, recibio = %s,
                   observaciones = %s, fecha_recepcion = NOW()
            WHERE id_compra = %s
        """, (estado, lote_proveedor, caducidad_general, texto(datos, 'recibio'),
              texto(datos, 'observaciones'), id_compra))

        mysql.connection.commit()
        return jsonify({'mensaje': 'Entrada registrada. El inventario se actualizó', 'estado': estado, 'exito': True}), 200

    except ValueError as ex:
        mysql.connection.rollback()
        return jsonify({'mensaje': str(ex), 'exito': False}), 400
    except Exception as ex:
        mysql.connection.rollback()
        print('Error al recibir compra:', ex)
        return jsonify({'mensaje': 'Error al registrar la entrada', 'exito': False}), 500
    finally:
        if cursor is not None:
            cursor.close()
