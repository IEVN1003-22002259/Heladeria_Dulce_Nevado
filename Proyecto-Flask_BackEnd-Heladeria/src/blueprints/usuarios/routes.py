"""Usuarios: el administrador crea y administra cuentas de empleados, admins y clientes."""
from flask import Blueprint, jsonify, request
from werkzeug.security import generate_password_hash

from database import mysql
from database.utils import consultar, consultar_uno, campos_faltantes, texto

usuarios_bp = Blueprint('usuarios', __name__, url_prefix='/api/usuarios')

CAMPOS = "id_usuario, nombre, apellido, correo, telefono, rol, direccion, activo, fecha_registro"
ROLES = ('admin', 'empleado', 'cliente')


# CONSULTAR TODOS (filtro opcional ?rol=empleado)
@usuarios_bp.route('/', methods=['GET'])
def lista_usuarios():
    cursor = None
    try:
        cursor = mysql.connection.cursor()
        rol = request.args.get('rol')
        if rol in ROLES:
            usuarios = consultar(cursor, f"SELECT {CAMPOS} FROM usuarios WHERE rol = %s ORDER BY nombre", (rol,))
        else:
            usuarios = consultar(cursor, f"SELECT {CAMPOS} FROM usuarios ORDER BY FIELD(rol,'admin','empleado','cliente'), nombre")
        return jsonify({'usuarios': usuarios, 'mensaje': 'Lista de usuarios', 'exito': True}), 200
    except Exception as ex:
        print('Error al consultar usuarios:', ex)
        return jsonify({'mensaje': 'Error al consultar los usuarios', 'exito': False}), 500
    finally:
        if cursor is not None:
            cursor.close()


# CONSULTAR UNO
@usuarios_bp.route('/<int:id_usuario>', methods=['GET'])
def leer_usuario(id_usuario):
    cursor = None
    try:
        cursor = mysql.connection.cursor()
        usuario = consultar_uno(cursor, f"SELECT {CAMPOS} FROM usuarios WHERE id_usuario = %s", (id_usuario,))
        if usuario is None:
            return jsonify({'mensaje': 'Usuario no encontrado', 'exito': False}), 404
        return jsonify({'usuario': usuario, 'exito': True}), 200
    except Exception as ex:
        print('Error al consultar usuario:', ex)
        return jsonify({'mensaje': 'Error al consultar el usuario', 'exito': False}), 500
    finally:
        if cursor is not None:
            cursor.close()


# REGISTRAR (el admin puede crear cualquier rol)
@usuarios_bp.route('/', methods=['POST'])
def registrar_usuario():
    datos = request.get_json(silent=True)
    if not isinstance(datos, dict):
        return jsonify({'mensaje': 'Se requiere un objeto JSON', 'exito': False}), 400

    faltan = campos_faltantes(datos, ['nombre', 'apellido', 'correo', 'password', 'rol'])
    if faltan:
        return jsonify({'mensaje': 'Faltan campos obligatorios: ' + ', '.join(faltan), 'exito': False}), 400
    if datos['rol'] not in ROLES:
        return jsonify({'mensaje': 'Rol no válido', 'exito': False}), 400
    if len(datos['password']) < 8:
        return jsonify({'mensaje': 'La contraseña debe tener mínimo 8 caracteres', 'exito': False}), 400

    correo = texto(datos, 'correo').lower()
    cursor = None
    try:
        cursor = mysql.connection.cursor()
        cursor.execute("SELECT id_usuario FROM usuarios WHERE correo = %s", (correo,))
        if cursor.fetchone() is not None:
            return jsonify({'mensaje': 'Ya existe una cuenta con ese correo', 'exito': False}), 409

        cursor.execute("""
            INSERT INTO usuarios (nombre, apellido, correo, telefono, password, rol, direccion)
            VALUES (%s, %s, %s, %s, %s, %s, %s)
        """, (texto(datos, 'nombre'), texto(datos, 'apellido'), correo, texto(datos, 'telefono'),
              generate_password_hash(datos['password']), datos['rol'], texto(datos, 'direccion')))
        mysql.connection.commit()
        return jsonify({'mensaje': 'Usuario registrado correctamente', 'id_usuario': cursor.lastrowid, 'exito': True}), 201
    except Exception as ex:
        mysql.connection.rollback()
        print('Error al registrar usuario:', ex)
        return jsonify({'mensaje': 'Error al registrar el usuario', 'exito': False}), 500
    finally:
        if cursor is not None:
            cursor.close()


# MODIFICAR (password opcional: si viene, se cambia)
@usuarios_bp.route('/<int:id_usuario>', methods=['PUT'])
def modificar_usuario(id_usuario):
    datos = request.get_json(silent=True)
    if not isinstance(datos, dict):
        return jsonify({'mensaje': 'Se requiere un objeto JSON', 'exito': False}), 400

    if campos_faltantes(datos, ['nombre', 'apellido', 'correo', 'rol']):
        return jsonify({'mensaje': 'Nombre, apellido, correo y rol son obligatorios', 'exito': False}), 400
    if datos['rol'] not in ROLES:
        return jsonify({'mensaje': 'Rol no válido', 'exito': False}), 400

    correo = texto(datos, 'correo').lower()
    cursor = None
    try:
        cursor = mysql.connection.cursor()
        cursor.execute("SELECT id_usuario FROM usuarios WHERE id_usuario = %s", (id_usuario,))
        if cursor.fetchone() is None:
            return jsonify({'mensaje': 'No existe un usuario con ese ID', 'exito': False}), 404

        cursor.execute("SELECT id_usuario FROM usuarios WHERE correo = %s AND id_usuario <> %s", (correo, id_usuario))
        if cursor.fetchone() is not None:
            return jsonify({'mensaje': 'Ese correo ya lo usa otra cuenta', 'exito': False}), 409

        cursor.execute("""
            UPDATE usuarios
            SET nombre = %s, apellido = %s, correo = %s, telefono = %s, rol = %s, direccion = %s, activo = %s
            WHERE id_usuario = %s
        """, (texto(datos, 'nombre'), texto(datos, 'apellido'), correo, texto(datos, 'telefono'),
              datos['rol'], texto(datos, 'direccion'), 1 if datos.get('activo', True) else 0, id_usuario))

        if texto(datos, 'password'):
            if len(datos['password']) < 8:
                mysql.connection.rollback()
                return jsonify({'mensaje': 'La contraseña debe tener mínimo 8 caracteres', 'exito': False}), 400
            cursor.execute("UPDATE usuarios SET password = %s WHERE id_usuario = %s",
                           (generate_password_hash(datos['password']), id_usuario))

        mysql.connection.commit()
        return jsonify({'mensaje': 'Usuario modificado correctamente', 'exito': True}), 200
    except Exception as ex:
        mysql.connection.rollback()
        print('Error al modificar usuario:', ex)
        return jsonify({'mensaje': 'Error al modificar el usuario', 'exito': False}), 500
    finally:
        if cursor is not None:
            cursor.close()


# ELIMINAR (si ya tiene pedidos o movimientos, solo se desactiva)
@usuarios_bp.route('/<int:id_usuario>', methods=['DELETE'])
def eliminar_usuario(id_usuario):
    cursor = None
    try:
        cursor = mysql.connection.cursor()
        cursor.execute("SELECT rol FROM usuarios WHERE id_usuario = %s", (id_usuario,))
        fila = cursor.fetchone()
        if fila is None:
            return jsonify({'mensaje': 'No existe un usuario con ese ID', 'exito': False}), 404

        if fila[0] == 'admin':
            cursor.execute("SELECT COUNT(*) FROM usuarios WHERE rol = 'admin' AND activo = 1 AND id_usuario <> %s", (id_usuario,))
            if cursor.fetchone()[0] == 0:
                return jsonify({'mensaje': 'No puedes eliminar al único administrador', 'exito': False}), 400

        cursor.execute("SELECT COUNT(*) FROM pedidos WHERE id_usuario = %s", (id_usuario,))
        tiene_pedidos = cursor.fetchone()[0] > 0
        cursor.execute("SELECT COUNT(*) FROM compras WHERE id_usuario = %s", (id_usuario,))
        tiene_compras = cursor.fetchone()[0] > 0

        if tiene_pedidos or tiene_compras:
            cursor.execute("UPDATE usuarios SET activo = 0 WHERE id_usuario = %s", (id_usuario,))
            mensaje = 'El usuario tiene historial, así que se desactivó en lugar de eliminarse'
        else:
            cursor.execute("DELETE FROM usuarios WHERE id_usuario = %s", (id_usuario,))
            mensaje = 'Usuario eliminado correctamente'

        mysql.connection.commit()
        return jsonify({'mensaje': mensaje, 'exito': True}), 200
    except Exception as ex:
        mysql.connection.rollback()
        print('Error al eliminar usuario:', ex)
        return jsonify({'mensaje': 'Error al eliminar el usuario', 'error': str(ex), 'exito': False}), 500
    finally:
        if cursor is not None:
            cursor.close()
