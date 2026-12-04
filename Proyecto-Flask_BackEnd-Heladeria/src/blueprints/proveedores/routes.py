"""M03 · Proveedores: quién nos vende, sus precios y contactos."""
from flask import Blueprint, jsonify, request

from database import mysql
from database.utils import consultar, consultar_uno, campos_faltantes, texto

proveedores_bp = Blueprint('proveedores', __name__, url_prefix='/api/proveedores')


# CONSULTAR TODOS (filtros: ?q=texto&categoria=&estado=)
@proveedores_bp.route('/', methods=['GET'])
def lista_proveedores():
    cursor = None
    try:
        cursor = mysql.connection.cursor()
        sql = """
            SELECT p.*,
                   COALESCE(GROUP_CONCAT(i.nombre ORDER BY i.nombre SEPARATOR ', '), '') AS productos
            FROM proveedores p
            LEFT JOIN proveedor_precios pp ON pp.id_proveedor = p.id_proveedor
            LEFT JOIN insumos i ON i.id_insumo = pp.id_insumo
            WHERE 1 = 1
        """
        parametros = []
        if request.args.get('categoria'):
            sql += " AND p.categoria = %s"
            parametros.append(request.args['categoria'])
        if request.args.get('estado'):
            sql += " AND p.estado = %s"
            parametros.append(request.args['estado'])
        sql += " GROUP BY p.id_proveedor"
        if request.args.get('q'):
            sql += " HAVING p.nombre LIKE %s OR productos LIKE %s"
            parametros += ['%' + request.args['q'] + '%'] * 2
        sql += " ORDER BY p.estado, p.nombre"

        proveedores = consultar(cursor, sql, parametros)
        categorias = [fila['categoria'] for fila in consultar(cursor, "SELECT DISTINCT categoria FROM proveedores ORDER BY categoria")]

        return jsonify({'proveedores': proveedores, 'categorias': categorias,
                        'mensaje': 'Lista de proveedores', 'exito': True}), 200
    except Exception as ex:
        print('Error al consultar proveedores:', ex)
        return jsonify({'mensaje': 'Error al consultar los proveedores', 'exito': False}), 500
    finally:
        if cursor is not None:
            cursor.close()


# CONSULTAR UNO (con lista de precios y últimas compras)
@proveedores_bp.route('/<int:id_proveedor>', methods=['GET'])
def leer_proveedor(id_proveedor):
    cursor = None
    try:
        cursor = mysql.connection.cursor()
        proveedor = consultar_uno(cursor, "SELECT * FROM proveedores WHERE id_proveedor = %s", (id_proveedor,))
        if proveedor is None:
            return jsonify({'mensaje': 'Proveedor no encontrado', 'exito': False}), 404

        proveedor['precios'] = consultar(cursor, """
            SELECT pp.id_precio, pp.id_insumo, i.nombre AS insumo, i.presentacion AS unidad,
                   i.tipo, pp.precio, pp.fecha_actualizacion
            FROM proveedor_precios pp INNER JOIN insumos i ON i.id_insumo = pp.id_insumo
            WHERE pp.id_proveedor = %s ORDER BY i.nombre
        """, (id_proveedor,))

        proveedor['ultimas_compras'] = consultar(cursor, """
            SELECT id_compra, CONCAT('C-', LPAD(id_compra, 3, '0')) AS folio, fecha, total, estado
            FROM compras WHERE id_proveedor = %s ORDER BY fecha DESC, id_compra DESC LIMIT 5
        """, (id_proveedor,))

        cursor.execute("""
            SELECT COALESCE(SUM(total), 0) FROM compras
            WHERE id_proveedor = %s AND estado <> 'Cancelada'
              AND YEAR(fecha) = YEAR(CURRENT_DATE) AND MONTH(fecha) = MONTH(CURRENT_DATE)
        """, (id_proveedor,))
        proveedor['compras_mes'] = float(cursor.fetchone()[0])

        return jsonify({'proveedor': proveedor, 'exito': True}), 200
    except Exception as ex:
        print('Error al consultar proveedor:', ex)
        return jsonify({'mensaje': 'Error al consultar el proveedor', 'exito': False}), 500
    finally:
        if cursor is not None:
            cursor.close()


def guardar_precios(cursor, id_proveedor, precios):
    """Reemplaza la lista de precios del proveedor. precios = [{id_insumo, precio}]"""
    cursor.execute("DELETE FROM proveedor_precios WHERE id_proveedor = %s", (id_proveedor,))
    for item in precios or []:
        if not item.get('id_insumo') or item.get('precio') in (None, ''):
            continue
        cursor.execute("""
            INSERT INTO proveedor_precios (id_proveedor, id_insumo, precio)
            VALUES (%s, %s, %s)
            ON DUPLICATE KEY UPDATE precio = VALUES(precio), fecha_actualizacion = CURRENT_DATE
        """, (id_proveedor, int(item['id_insumo']), float(item['precio'])))


def leer_datos(datos):
    return (
        texto(datos, 'nombre'), texto(datos, 'nit_rfc'), texto(datos, 'categoria'),
        texto(datos, 'condiciones_pago', 'Contado'), texto(datos, 'contacto'),
        texto(datos, 'telefono'), texto(datos, 'correo'), texto(datos, 'direccion'),
        texto(datos, 'dias_entrega'), texto(datos, 'notas'),
        datos.get('estado') if datos.get('estado') in ('Activo', 'Inactivo') else 'Activo'
    )


# REGISTRAR
@proveedores_bp.route('/', methods=['POST'])
def registrar_proveedor():
    datos = request.get_json(silent=True)
    if not isinstance(datos, dict):
        return jsonify({'mensaje': 'Se requiere un objeto JSON', 'exito': False}), 400
    if campos_faltantes(datos, ['nombre', 'categoria', 'telefono']):
        return jsonify({'mensaje': 'Nombre, categoría y teléfono son obligatorios', 'exito': False}), 400

    cursor = None
    try:
        cursor = mysql.connection.cursor()
        cursor.execute("""
            INSERT INTO proveedores
            (nombre, nit_rfc, categoria, condiciones_pago, contacto, telefono, correo, direccion, dias_entrega, notas, estado)
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
        """, leer_datos(datos))
        id_proveedor = cursor.lastrowid
        guardar_precios(cursor, id_proveedor, datos.get('precios'))
        mysql.connection.commit()
        return jsonify({'mensaje': 'Proveedor registrado correctamente', 'id_proveedor': id_proveedor, 'exito': True}), 201
    except Exception as ex:
        mysql.connection.rollback()
        print('Error al registrar proveedor:', ex)
        return jsonify({'mensaje': 'Error al registrar el proveedor', 'exito': False}), 500
    finally:
        if cursor is not None:
            cursor.close()


# MODIFICAR
@proveedores_bp.route('/<int:id_proveedor>', methods=['PUT'])
def modificar_proveedor(id_proveedor):
    datos = request.get_json(silent=True)
    if not isinstance(datos, dict):
        return jsonify({'mensaje': 'Se requiere un objeto JSON', 'exito': False}), 400
    if campos_faltantes(datos, ['nombre', 'categoria', 'telefono']):
        return jsonify({'mensaje': 'Nombre, categoría y teléfono son obligatorios', 'exito': False}), 400

    cursor = None
    try:
        cursor = mysql.connection.cursor()
        cursor.execute("SELECT id_proveedor FROM proveedores WHERE id_proveedor = %s", (id_proveedor,))
        if cursor.fetchone() is None:
            return jsonify({'mensaje': 'No existe un proveedor con ese ID', 'exito': False}), 404

        cursor.execute("""
            UPDATE proveedores
            SET nombre = %s, nit_rfc = %s, categoria = %s, condiciones_pago = %s, contacto = %s,
                telefono = %s, correo = %s, direccion = %s, dias_entrega = %s, notas = %s, estado = %s
            WHERE id_proveedor = %s
        """, leer_datos(datos) + (id_proveedor,))

        if 'precios' in datos:
            guardar_precios(cursor, id_proveedor, datos['precios'])

        mysql.connection.commit()
        return jsonify({'mensaje': 'Proveedor modificado correctamente', 'exito': True}), 200
    except Exception as ex:
        mysql.connection.rollback()
        print('Error al modificar proveedor:', ex)
        return jsonify({'mensaje': 'Error al modificar el proveedor', 'exito': False}), 500
    finally:
        if cursor is not None:
            cursor.close()


# ELIMINAR (si ya tiene compras, solo se marca como Inactivo)
@proveedores_bp.route('/<int:id_proveedor>', methods=['DELETE'])
def eliminar_proveedor(id_proveedor):
    cursor = None
    try:
        cursor = mysql.connection.cursor()
        cursor.execute("SELECT id_proveedor FROM proveedores WHERE id_proveedor = %s", (id_proveedor,))
        if cursor.fetchone() is None:
            return jsonify({'mensaje': 'No existe un proveedor con ese ID', 'exito': False}), 404

        cursor.execute("SELECT COUNT(*) FROM compras WHERE id_proveedor = %s", (id_proveedor,))
        if cursor.fetchone()[0] > 0:
            cursor.execute("UPDATE proveedores SET estado = 'Inactivo' WHERE id_proveedor = %s", (id_proveedor,))
            mensaje = 'El proveedor tiene compras registradas, así que se marcó como Inactivo'
        else:
            cursor.execute("DELETE FROM proveedores WHERE id_proveedor = %s", (id_proveedor,))
            mensaje = 'Proveedor eliminado correctamente'

        mysql.connection.commit()
        return jsonify({'mensaje': mensaje, 'exito': True}), 200
    except Exception as ex:
        mysql.connection.rollback()
        print('Error al eliminar proveedor:', ex)
        return jsonify({'mensaje': 'Error al eliminar el proveedor', 'error': str(ex), 'exito': False}), 500
    finally:
        if cursor is not None:
            cursor.close()
