"""
M11 · Compra en la tienda  y  M12 · Pedidos.

Métodos de pago:
  tarjeta  → pago simulado; el pedido entra directo como "Recibido".
  ticket   → el cliente paga por fuera y SUBE SU COMPROBANTE; el admin lo aprueba o rechaza.
  efectivo → solo para RECOGER EN TIENDA y con límite según su historial de compras.

Al crear el pedido, las piezas se APARTAN (se descuentan del producto terminado).
Si el pedido se cancela o no se recoge, las piezas regresan al inventario.
"""
import os
import re
from datetime import datetime

from flask import Blueprint, jsonify, request, current_app, send_from_directory
from werkzeug.utils import secure_filename

from database import mysql
from database.utils import consultar, consultar_uno, campos_faltantes, texto
from database.inventario import descontar_producto, regresar_piezas_pedido
from database.ventas import calcular_carrito, limite_efectivo

pedidos_bp = Blueprint('pedidos', __name__, url_prefix='/api/pedidos')

ACTIVOS = ('Pago por verificar', 'Recibido', 'En preparación', 'En camino', 'Listo para recoger')


def siguientes_estados(estado, tipo_entrega):
    """A qué estados puede pasar un pedido (para el selector "Cambiar estado")."""
    if estado == 'Recibido':
        return ['En preparación', 'Cancelado']
    if estado == 'En preparación':
        return ['En camino' if tipo_entrega == 'domicilio' else 'Listo para recoger', 'Cancelado']
    if estado == 'En camino':
        return ['Entregado']
    if estado == 'Listo para recoger':
        return ['Entregado', 'No recogido']
    if estado in ('Pendiente de pago', 'Pago por verificar'):
        return ['Cancelado']
    return []


def numero(id_pedido):
    return '#' + str(id_pedido).zfill(3)


def agregar_historial(cursor, id_pedido, estado):
    cursor.execute("INSERT INTO historial_pedido (id_pedido, estado) VALUES (%s, %s)", (id_pedido, estado))


def validar_tarjeta(tarjeta):
    """Pago SIMULADO: solo se valida el formato. Los datos de la tarjeta NO se guardan."""
    if not isinstance(tarjeta, dict):
        return 'Escribe los datos de la tarjeta'
    numero_tarjeta = re.sub(r'\D', '', str(tarjeta.get('numero', '')))
    if len(numero_tarjeta) != 16:
        return 'El número de tarjeta debe tener 16 dígitos'
    if not texto(tarjeta, 'nombre'):
        return 'Escribe el nombre como aparece en la tarjeta'
    vencimiento = str(tarjeta.get('vencimiento', ''))
    coincide = re.fullmatch(r'(0[1-9]|1[0-2])/(\d{2})', vencimiento)
    if not coincide:
        return 'El vencimiento debe tener el formato MM/AA'
    mes, anio = int(coincide.group(1)), 2000 + int(coincide.group(2))
    hoy = datetime.now()
    if (anio, mes) < (hoy.year, hoy.month):
        return 'La tarjeta está vencida'
    if not re.fullmatch(r'\d{3,4}', str(tarjeta.get('cvv', ''))):
        return 'El CVV debe tener 3 o 4 dígitos'
    return None


# CREAR PEDIDO
#   { id_usuario, tipo_entrega, nombre_recibe, telefono, calle, colonia, referencias, horario, instrucciones,
#     guardar_direccion, metodo_pago, tarjeta: {nombre, numero, vencimiento, cvv}, cupon, items: [{id_producto, cantidad}] }
@pedidos_bp.route('/', methods=['POST'])
def crear_pedido():
    datos = request.get_json(silent=True)
    if not isinstance(datos, dict):
        return jsonify({'mensaje': 'Se requiere un objeto JSON', 'exito': False}), 400

    if campos_faltantes(datos, ['id_usuario', 'tipo_entrega', 'nombre_recibe', 'telefono', 'metodo_pago']):
        return jsonify({'mensaje': 'Faltan datos de entrega o de pago', 'exito': False}), 400

    tipo_entrega = datos['tipo_entrega']
    metodo = datos['metodo_pago']
    if tipo_entrega not in ('domicilio', 'recoger'):
        return jsonify({'mensaje': 'Tipo de entrega no válido', 'exito': False}), 400
    if metodo not in ('tarjeta', 'efectivo', 'ticket'):
        return jsonify({'mensaje': 'Método de pago no válido', 'exito': False}), 400
    if tipo_entrega == 'domicilio' and campos_faltantes(datos, ['calle', 'colonia']):
        return jsonify({'mensaje': 'Escribe la calle y la colonia de entrega', 'exito': False}), 400
    if metodo == 'efectivo' and tipo_entrega != 'recoger':
        return jsonify({'mensaje': 'El pago en efectivo solo aplica para recoger en tienda', 'exito': False}), 400
    if metodo == 'tarjeta':
        error = validar_tarjeta(datos.get('tarjeta'))
        if error:
            return jsonify({'mensaje': error, 'exito': False}), 400

    config = current_app.config
    cursor = None
    try:
        cursor = mysql.connection.cursor()
        cursor.execute("SELECT rol, activo FROM usuarios WHERE id_usuario = %s", (datos['id_usuario'],))
        usuario = cursor.fetchone()
        if usuario is None or not usuario[1]:
            return jsonify({'mensaje': 'Inicia sesión para hacer tu pedido', 'exito': False}), 401

        carrito = calcular_carrito(cursor, datos.get('items'), datos.get('cupon'), tipo_entrega, config['COSTO_ENVIO'])

        # Regla del pago en efectivo (historial del cliente)
        if metodo == 'efectivo':
            limite = limite_efectivo(cursor, datos['id_usuario'], config)
            if not limite['habilitado']:
                return jsonify({'mensaje': limite['mensaje'], 'exito': False}), 400
            if carrito['total'] > limite['limite']:
                return jsonify({'mensaje': f"Tu límite para pagar en efectivo es ${limite['limite']:,.0f}. "
                                           "Paga con tarjeta o ticket, o reduce tu pedido", 'exito': False}), 400

        if metodo == 'tarjeta':
            estado_pago, estado = 'Pagado', 'Recibido'
        elif metodo == 'efectivo':
            estado_pago, estado = 'Pendiente', 'Recibido'
        else:
            estado_pago, estado = 'Pendiente', 'Pendiente de pago'

        domicilio = tipo_entrega == 'domicilio'
        cursor.execute("""
            INSERT INTO pedidos (id_usuario, tipo_entrega, nombre_recibe, telefono, calle, colonia, referencias,
                                 horario, instrucciones, subtotal, descuento, envio, total, id_cupon,
                                 metodo_pago, estado_pago, estado)
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
        """, (
            datos['id_usuario'], tipo_entrega, texto(datos, 'nombre_recibe'), texto(datos, 'telefono'),
            texto(datos, 'calle') if domicilio else None, texto(datos, 'colonia') if domicilio else None,
            texto(datos, 'referencias') if domicilio else None, texto(datos, 'horario', 'Lo antes posible'),
            texto(datos, 'instrucciones'), carrito['subtotal'], carrito['descuento'], carrito['envio'],
            carrito['total'], carrito['cupon']['id_cupon'] if carrito['cupon'] else None,
            metodo, estado_pago, estado
        ))
        id_pedido = cursor.lastrowid

        # Detalle + apartar piezas del producto terminado (PEPS)
        for linea in carrito['lineas']:
            cursor.execute("""
                INSERT INTO detalle_pedido (id_pedido, id_producto, cantidad, precio_unitario, subtotal)
                VALUES (%s, %s, %s, %s, %s)
            """, (id_pedido, linea['id_producto'], linea['cantidad'], linea['precio_unitario'], linea['subtotal']))
            id_detalle = cursor.lastrowid
            usados = descontar_producto(cursor, linea['id_producto'], linea['cantidad'], tipo='salida',
                                        motivo='Venta', referencia='Pedido ' + numero(id_pedido),
                                        id_usuario=datos['id_usuario'])
            for id_lote, piezas, _ in usados:
                cursor.execute("INSERT INTO pedido_lotes (id_detalle, id_lote_producto, piezas) VALUES (%s, %s, %s)",
                               (id_detalle, id_lote, piezas))

        agregar_historial(cursor, id_pedido, estado)

        if domicilio and datos.get('guardar_direccion'):
            direccion = ', '.join(filter(None, [texto(datos, 'calle'), texto(datos, 'colonia')]))
            cursor.execute("UPDATE usuarios SET direccion = %s WHERE id_usuario = %s", (direccion, datos['id_usuario']))

        mysql.connection.commit()
        return jsonify({
            'mensaje': '¡Pedido confirmado!' if metodo != 'ticket' else 'Pedido creado. Sube tu comprobante de pago',
            'id_pedido': id_pedido, 'numero': numero(id_pedido), 'total': carrito['total'],
            'estado': estado, 'exito': True
        }), 201

    except ValueError as ex:
        mysql.connection.rollback()
        return jsonify({'mensaje': str(ex), 'exito': False}), 400
    except Exception as ex:
        mysql.connection.rollback()
        print('Error al crear pedido:', ex)
        return jsonify({'mensaje': 'Error al registrar el pedido', 'exito': False}), 500
    finally:
        if cursor is not None:
            cursor.close()


# SUBIR COMPROBANTE (pago con ticket) → multipart/form-data con 'archivo' e 'id_usuario'
@pedidos_bp.route('/<int:id_pedido>/comprobante', methods=['POST'])
def subir_comprobante(id_pedido):
    archivo = request.files.get('archivo')
    if archivo is None or archivo.filename == '':
        return jsonify({'mensaje': 'Selecciona la foto o PDF de tu comprobante', 'exito': False}), 400

    extension = archivo.filename.rsplit('.', 1)[-1].lower() if '.' in archivo.filename else ''
    if extension not in current_app.config['EXTENSIONES_COMPROBANTE']:
        return jsonify({'mensaje': 'El comprobante debe ser JPG, PNG o PDF', 'exito': False}), 400

    cursor = None
    try:
        cursor = mysql.connection.cursor()
        cursor.execute("SELECT id_usuario, metodo_pago, estado FROM pedidos WHERE id_pedido = %s", (id_pedido,))
        pedido = cursor.fetchone()
        if pedido is None:
            return jsonify({'mensaje': 'Pedido no encontrado', 'exito': False}), 404
        if str(pedido[0]) != str(request.form.get('id_usuario')):
            return jsonify({'mensaje': 'Este pedido no es tuyo', 'exito': False}), 403
        if pedido[1] != 'ticket' or pedido[2] != 'Pendiente de pago':
            return jsonify({'mensaje': 'Este pedido no está esperando un comprobante', 'exito': False}), 400

        carpeta = current_app.config['UPLOAD_FOLDER']
        os.makedirs(carpeta, exist_ok=True)
        nombre = secure_filename(f"pedido_{id_pedido}_{datetime.now().strftime('%Y%m%d%H%M%S')}.{extension}")
        archivo.save(os.path.join(carpeta, nombre))

        cursor.execute("""
            UPDATE pedidos SET comprobante = %s, estado_pago = 'Por verificar', estado = 'Pago por verificar'
            WHERE id_pedido = %s
        """, (nombre, id_pedido))
        agregar_historial(cursor, id_pedido, 'Pago por verificar')
        mysql.connection.commit()
        return jsonify({'mensaje': 'Comprobante enviado. Te avisaremos cuando se verifique tu pago', 'exito': True}), 200
    except Exception as ex:
        mysql.connection.rollback()
        print('Error al subir comprobante:', ex)
        return jsonify({'mensaje': 'Error al subir el comprobante', 'exito': False}), 500
    finally:
        if cursor is not None:
            cursor.close()


# VER ARCHIVO DEL COMPROBANTE
@pedidos_bp.route('/comprobantes/<path:nombre>', methods=['GET'])
def ver_comprobante(nombre):
    return send_from_directory(current_app.config['UPLOAD_FOLDER'], secure_filename(nombre))


# LISTA PARA EL ADMIN (?estado=&tipo_entrega=&activos=1)
@pedidos_bp.route('/', methods=['GET'])
def lista_pedidos():
    cursor = None
    try:
        cursor = mysql.connection.cursor()
        sql = """
            SELECT p.id_pedido, LPAD(p.id_pedido, 3, '0') AS numero, p.fecha, p.tipo_entrega, p.total,
                   p.metodo_pago, p.estado_pago, p.estado, p.comprobante, p.repartidor, p.nombre_recibe,
                   CONCAT(u.nombre, ' ', LEFT(u.apellido, 1), '.') AS cliente
            FROM pedidos p INNER JOIN usuarios u ON u.id_usuario = p.id_usuario
            WHERE 1 = 1
        """
        parametros = []
        if request.args.get('estado'):
            sql += " AND p.estado = %s"
            parametros.append(request.args['estado'])
        if request.args.get('tipo_entrega') in ('domicilio', 'recoger'):
            sql += " AND p.tipo_entrega = %s"
            parametros.append(request.args['tipo_entrega'])
        if request.args.get('activos') == '1':
            sql += " AND (p.estado IN ('Pago por verificar','Recibido','En preparación','En camino','Listo para recoger')" \
                   " OR DATE(p.fecha) = CURRENT_DATE)"
        sql += " ORDER BY FIELD(p.estado,'Pago por verificar','Recibido','En preparación','Listo para recoger'," \
               "'En camino','Pendiente de pago','Entregado','No recogido','Cancelado'), p.fecha DESC"

        pedidos = consultar(cursor, sql, parametros)
        for pedido in pedidos:
            pedido['siguientes'] = siguientes_estados(pedido['estado'], pedido['tipo_entrega'])
        return jsonify({'pedidos': pedidos, 'exito': True}), 200
    except Exception as ex:
        print('Error al consultar pedidos:', ex)
        return jsonify({'mensaje': 'Error al consultar los pedidos', 'exito': False}), 500
    finally:
        if cursor is not None:
            cursor.close()


# RESUMEN (tarjetas de Pedidos activos)
@pedidos_bp.route('/resumen', methods=['GET'])
def resumen_pedidos():
    cursor = None
    try:
        cursor = mysql.connection.cursor()
        resumen = consultar_uno(cursor, """
            SELECT COALESCE(SUM(estado = 'Recibido'), 0) AS recibidos,
                   COALESCE(SUM(estado = 'En preparación'), 0) AS en_preparacion,
                   COALESCE(SUM(estado IN ('En camino', 'Listo para recoger')), 0) AS en_camino,
                   COALESCE(SUM(estado = 'Pago por verificar'), 0) AS por_verificar,
                   COALESCE(SUM(estado = 'Entregado' AND DATE(fecha) = CURRENT_DATE), 0) AS entregados_hoy
            FROM pedidos
        """)
        return jsonify({'resumen': resumen, 'exito': True}), 200
    except Exception as ex:
        print('Error en resumen de pedidos:', ex)
        return jsonify({'mensaje': 'Error al consultar el resumen', 'exito': False}), 500
    finally:
        if cursor is not None:
            cursor.close()


# HISTORIAL DEL CLIENTE (Mis pedidos) ?meses=3
@pedidos_bp.route('/usuario/<int:id_usuario>', methods=['GET'])
def pedidos_usuario(id_usuario):
    cursor = None
    try:
        meses = int(request.args.get('meses', 3))
        cursor = mysql.connection.cursor()
        pedidos = consultar(cursor, """
            SELECT p.id_pedido, LPAD(p.id_pedido, 3, '0') AS numero, p.fecha, p.total, p.estado,
                   p.metodo_pago, p.tipo_entrega,
                   (SELECT COALESCE(SUM(d.cantidad), 0) FROM detalle_pedido d WHERE d.id_pedido = p.id_pedido) AS productos
            FROM pedidos p
            WHERE p.id_usuario = %s AND p.fecha >= NOW() - INTERVAL %s MONTH
            ORDER BY p.fecha DESC
        """, (id_usuario, meses))

        estadisticas = consultar_uno(cursor, """
            SELECT COUNT(*) AS pedidos_realizados,
                   COALESCE(SUM(IF(estado = 'Entregado', total, 0)), 0) AS total_gastado
            FROM pedidos WHERE id_usuario = %s AND estado NOT IN ('Cancelado', 'No recogido')
        """, (id_usuario,))
        favorito = consultar_uno(cursor, """
            SELECT pr.sabor, SUM(d.cantidad) AS piezas
            FROM detalle_pedido d
            INNER JOIN pedidos p ON p.id_pedido = d.id_pedido
            INNER JOIN productos pr ON pr.id_producto = d.id_producto
            WHERE p.id_usuario = %s AND p.estado NOT IN ('Cancelado', 'No recogido')
            GROUP BY pr.sabor ORDER BY piezas DESC LIMIT 1
        """, (id_usuario,))
        estadisticas['sabor_favorito'] = favorito['sabor'] if favorito else '—'
        estadisticas['efectivo'] = limite_efectivo(cursor, id_usuario, current_app.config)

        return jsonify({'pedidos': pedidos, 'estadisticas': estadisticas, 'exito': True}), 200
    except Exception as ex:
        print('Error al consultar historial:', ex)
        return jsonify({'mensaje': 'Error al consultar tus pedidos', 'exito': False}), 500
    finally:
        if cursor is not None:
            cursor.close()


# CONSULTAR UNO (detalle + historial para Seguimiento)
@pedidos_bp.route('/<int:id_pedido>', methods=['GET'])
def leer_pedido(id_pedido):
    cursor = None
    try:
        cursor = mysql.connection.cursor()
        pedido = consultar_uno(cursor, """
            SELECT p.*, LPAD(p.id_pedido, 3, '0') AS numero, c.codigo AS cupon,
                   CONCAT(u.nombre, ' ', u.apellido) AS cliente, u.correo
            FROM pedidos p
            INNER JOIN usuarios u ON u.id_usuario = p.id_usuario
            LEFT JOIN cupones c ON c.id_cupon = p.id_cupon
            WHERE p.id_pedido = %s
        """, (id_pedido,))
        if pedido is None:
            return jsonify({'mensaje': 'Pedido no encontrado', 'exito': False}), 404

        pedido['detalle'] = consultar(cursor, """
            SELECT d.id_producto, pr.nombre, pr.tipo, pr.imagen, d.cantidad, d.precio_unitario, d.subtotal
            FROM detalle_pedido d INNER JOIN productos pr ON pr.id_producto = d.id_producto
            WHERE d.id_pedido = %s ORDER BY d.id_detalle
        """, (id_pedido,))
        pedido['historial'] = consultar(cursor, """
            SELECT estado, fecha FROM historial_pedido WHERE id_pedido = %s ORDER BY fecha, id_historial
        """, (id_pedido,))
        pedido['siguientes'] = siguientes_estados(pedido['estado'], pedido['tipo_entrega'])
        return jsonify({'pedido': pedido, 'exito': True}), 200
    except Exception as ex:
        print('Error al consultar pedido:', ex)
        return jsonify({'mensaje': 'Error al consultar el pedido', 'exito': False}), 500
    finally:
        if cursor is not None:
            cursor.close()


# CAMBIAR ESTADO (admin / empleado)  { estado, repartidor? }
@pedidos_bp.route('/<int:id_pedido>/estado', methods=['PUT'])
def cambiar_estado(id_pedido):
    datos = request.get_json(silent=True) or {}
    nuevo = datos.get('estado')

    cursor = None
    try:
        cursor = mysql.connection.cursor()
        cursor.execute("SELECT estado, tipo_entrega, metodo_pago FROM pedidos WHERE id_pedido = %s FOR UPDATE", (id_pedido,))
        fila = cursor.fetchone()
        if fila is None:
            return jsonify({'mensaje': 'Pedido no encontrado', 'exito': False}), 404

        estado, tipo_entrega, metodo = fila
        if nuevo not in siguientes_estados(estado, tipo_entrega):
            return jsonify({'mensaje': f'No se puede pasar de "{estado}" a "{nuevo}"', 'exito': False}), 400

        cursor.execute("UPDATE pedidos SET estado = %s WHERE id_pedido = %s", (nuevo, id_pedido))
        if texto(datos, 'repartidor'):
            cursor.execute("UPDATE pedidos SET repartidor = %s WHERE id_pedido = %s", (texto(datos, 'repartidor'), id_pedido))
        if nuevo == 'Entregado' and metodo == 'efectivo':
            cursor.execute("UPDATE pedidos SET estado_pago = 'Pagado' WHERE id_pedido = %s", (id_pedido,))
        if nuevo in ('Cancelado', 'No recogido'):
            regresar_piezas_pedido(cursor, id_pedido, 'Pedido ' + nuevo.lower())

        agregar_historial(cursor, id_pedido, nuevo)
        mysql.connection.commit()
        return jsonify({'mensaje': f'Pedido {numero(id_pedido)}: {nuevo}', 'exito': True}), 200
    except Exception as ex:
        mysql.connection.rollback()
        print('Error al cambiar estado:', ex)
        return jsonify({'mensaje': 'Error al cambiar el estado del pedido', 'exito': False}), 500
    finally:
        if cursor is not None:
            cursor.close()


# APROBAR O RECHAZAR COMPROBANTE (admin)  { accion: 'aprobar' | 'rechazar' }
@pedidos_bp.route('/<int:id_pedido>/pago', methods=['PUT'])
def verificar_pago(id_pedido):
    datos = request.get_json(silent=True) or {}
    accion = datos.get('accion')
    if accion not in ('aprobar', 'rechazar'):
        return jsonify({'mensaje': 'Acción no válida', 'exito': False}), 400

    cursor = None
    try:
        cursor = mysql.connection.cursor()
        cursor.execute("SELECT estado FROM pedidos WHERE id_pedido = %s FOR UPDATE", (id_pedido,))
        fila = cursor.fetchone()
        if fila is None:
            return jsonify({'mensaje': 'Pedido no encontrado', 'exito': False}), 404
        if fila[0] != 'Pago por verificar':
            return jsonify({'mensaje': 'Este pedido no tiene un pago por verificar', 'exito': False}), 400

        if accion == 'aprobar':
            cursor.execute("UPDATE pedidos SET estado_pago = 'Pagado', estado = 'Recibido' WHERE id_pedido = %s", (id_pedido,))
            agregar_historial(cursor, id_pedido, 'Recibido')
            mensaje = 'Pago aprobado. El pedido pasó a Recibido'
        else:
            # El cliente puede subir otro comprobante; las piezas siguen apartadas
            cursor.execute("UPDATE pedidos SET estado_pago = 'Rechazado', estado = 'Pendiente de pago' WHERE id_pedido = %s",
                           (id_pedido,))
            agregar_historial(cursor, id_pedido, 'Pendiente de pago')
            mensaje = 'Pago rechazado. El cliente debe subir otro comprobante'

        mysql.connection.commit()
        return jsonify({'mensaje': mensaje, 'exito': True}), 200
    except Exception as ex:
        mysql.connection.rollback()
        print('Error al verificar pago:', ex)
        return jsonify({'mensaje': 'Error al verificar el pago', 'exito': False}), 500
    finally:
        if cursor is not None:
            cursor.close()


# CANCELAR (el cliente, mientras no se prepare)  { id_usuario }
@pedidos_bp.route('/<int:id_pedido>/cancelar', methods=['PUT'])
def cancelar_pedido(id_pedido):
    datos = request.get_json(silent=True) or {}
    cursor = None
    try:
        cursor = mysql.connection.cursor()
        cursor.execute("SELECT id_usuario, estado FROM pedidos WHERE id_pedido = %s FOR UPDATE", (id_pedido,))
        fila = cursor.fetchone()
        if fila is None:
            return jsonify({'mensaje': 'Pedido no encontrado', 'exito': False}), 404
        if str(fila[0]) != str(datos.get('id_usuario')):
            return jsonify({'mensaje': 'Este pedido no es tuyo', 'exito': False}), 403
        if fila[1] not in ('Pendiente de pago', 'Pago por verificar', 'Recibido'):
            return jsonify({'mensaje': 'Tu pedido ya se está preparando y no se puede cancelar', 'exito': False}), 400

        cursor.execute("UPDATE pedidos SET estado = 'Cancelado' WHERE id_pedido = %s", (id_pedido,))
        regresar_piezas_pedido(cursor, id_pedido, 'Pedido cancelado por el cliente')
        agregar_historial(cursor, id_pedido, 'Cancelado')
        mysql.connection.commit()
        return jsonify({'mensaje': 'Pedido cancelado', 'exito': True}), 200
    except Exception as ex:
        mysql.connection.rollback()
        print('Error al cancelar pedido:', ex)
        return jsonify({'mensaje': 'Error al cancelar el pedido', 'exito': False}), 500
    finally:
        if cursor is not None:
            cursor.close()
