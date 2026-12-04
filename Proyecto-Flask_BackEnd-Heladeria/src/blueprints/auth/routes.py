"""M01 · Acceso: login, registro, recuperar contraseña y perfil."""
import random
from datetime import datetime, timedelta

from flask import Blueprint, jsonify, request, current_app
from werkzeug.security import generate_password_hash, check_password_hash

from database import mysql
from database.utils import consultar_uno, campos_faltantes, texto
from database.correo import enviar_codigo_recuperacion

auth_bp = Blueprint('auth', __name__, url_prefix='/api/auth')

CAMPOS_USUARIO = "id_usuario, nombre, apellido, correo, telefono, rol, direccion, activo, fecha_registro"


def correo_valido(correo):
    return correo and '@' in correo and '.' in correo.split('@')[-1]


# INICIAR SESIÓN
@auth_bp.route('/login', methods=['POST'])
def login():
    datos = request.get_json(silent=True)
    if not isinstance(datos, dict) or campos_faltantes(datos, ['correo', 'password']):
        return jsonify({'mensaje': 'Escribe tu correo y contraseña', 'exito': False}), 400

    cursor = None
    try:
        cursor = mysql.connection.cursor()
        cursor.execute(
            f"SELECT {CAMPOS_USUARIO}, password FROM usuarios WHERE correo = %s",
            (texto(datos, 'correo').lower(),)
        )
        fila = cursor.fetchone()

        if fila is None or not check_password_hash(fila[-1], datos['password']):
            return jsonify({'mensaje': 'Correo o contraseña incorrectos', 'exito': False}), 401

        usuario = consultar_uno(cursor, f"SELECT {CAMPOS_USUARIO} FROM usuarios WHERE id_usuario = %s", (fila[0],))

        if not usuario['activo']:
            return jsonify({'mensaje': 'Tu cuenta está desactivada. Contacta al administrador', 'exito': False}), 403

        # La pestaña elegida en el login (Cliente / Empleado / Admin) debe coincidir con el rol real
        rol_elegido = texto(datos, 'rol')
        if rol_elegido and rol_elegido != usuario['rol']:
            nombres = {'cliente': 'Cliente', 'empleado': 'Empleado', 'admin': 'Administrador'}
            return jsonify({
                'mensaje': f"Esta cuenta es de tipo {nombres[usuario['rol']]}. Selecciona esa pestaña",
                'exito': False
            }), 403

        return jsonify({'usuario': usuario, 'mensaje': 'Bienvenido', 'exito': True}), 200

    except Exception as ex:
        print('Error en login:', ex)
        return jsonify({'mensaje': 'Error al iniciar sesión', 'exito': False}), 500
    finally:
        if cursor is not None:
            cursor.close()


# REGISTRO (solo clientes)
@auth_bp.route('/registro', methods=['POST'])
def registro():
    datos = request.get_json(silent=True)
    if not isinstance(datos, dict):
        return jsonify({'mensaje': 'Se requiere un objeto JSON', 'exito': False}), 400

    faltan = campos_faltantes(datos, ['nombre', 'apellido', 'correo', 'telefono', 'password'])
    if faltan:
        return jsonify({'mensaje': 'Faltan campos obligatorios: ' + ', '.join(faltan), 'exito': False}), 400

    correo = texto(datos, 'correo').lower()
    if not correo_valido(correo):
        return jsonify({'mensaje': 'El correo no es válido', 'exito': False}), 400
    if len(datos['password']) < 8:
        return jsonify({'mensaje': 'La contraseña debe tener mínimo 8 caracteres', 'exito': False}), 400

    cursor = None
    try:
        cursor = mysql.connection.cursor()
        cursor.execute("SELECT id_usuario FROM usuarios WHERE correo = %s", (correo,))
        if cursor.fetchone() is not None:
            return jsonify({'mensaje': 'Ya existe una cuenta con ese correo', 'exito': False}), 409

        cursor.execute("""
            INSERT INTO usuarios (nombre, apellido, correo, telefono, password, rol)
            VALUES (%s, %s, %s, %s, %s, 'cliente')
        """, (
            texto(datos, 'nombre'), texto(datos, 'apellido'), correo,
            texto(datos, 'telefono'), generate_password_hash(datos['password'])
        ))
        mysql.connection.commit()

        return jsonify({'mensaje': 'Cuenta creada correctamente. Ya puedes iniciar sesión',
                        'id_usuario': cursor.lastrowid, 'exito': True}), 201

    except Exception as ex:
        mysql.connection.rollback()
        print('Error en registro:', ex)
        return jsonify({'mensaje': 'Error al crear la cuenta', 'exito': False}), 500
    finally:
        if cursor is not None:
            cursor.close()


# RECUPERAR CONTRASEÑA · Paso 1: enviar código al correo
@auth_bp.route('/recuperar/enviar', methods=['POST'])
def enviar_codigo():
    datos = request.get_json(silent=True) or {}
    correo = (texto(datos, 'correo') or '').lower()
    if not correo_valido(correo):
        return jsonify({'mensaje': 'Escribe un correo válido', 'exito': False}), 400

    minutos = current_app.config['MINUTOS_CODIGO_RECUPERACION']
    cursor = None
    try:
        cursor = mysql.connection.cursor()
        cursor.execute("SELECT id_usuario, nombre FROM usuarios WHERE correo = %s AND activo = 1", (correo,))
        usuario = cursor.fetchone()

        if usuario is None:
            return jsonify({'mensaje': 'No hay una cuenta registrada con ese correo', 'exito': False}), 404

        codigo = str(random.randint(0, 999999)).zfill(6)
        expira = datetime.now() + timedelta(minutes=minutos)

        # Se invalidan los códigos anteriores
        cursor.execute("UPDATE recuperacion_password SET usado = 1 WHERE id_usuario = %s", (usuario[0],))
        cursor.execute("""
            INSERT INTO recuperacion_password (id_usuario, codigo, expira) VALUES (%s, %s, %s)
        """, (usuario[0], codigo, expira))
        mysql.connection.commit()

        por_correo = enviar_codigo_recuperacion(correo, usuario[1], codigo, minutos)

        return jsonify({
            'mensaje': 'Te enviamos un código a tu correo' if por_correo
                       else 'Código generado (revisa la consola de Flask)',
            'exito': True
        }), 200

    except Exception as ex:
        mysql.connection.rollback()
        print('Error al enviar código:', ex)
        return jsonify({'mensaje': 'No se pudo enviar el código. Intenta de nuevo', 'exito': False}), 500
    finally:
        if cursor is not None:
            cursor.close()


def buscar_codigo_valido(cursor, correo, codigo):
    cursor.execute("""
        SELECT rp.id_recuperacion, rp.id_usuario
        FROM recuperacion_password rp
        INNER JOIN usuarios u ON u.id_usuario = rp.id_usuario
        WHERE u.correo = %s AND rp.codigo = %s AND rp.usado = 0 AND rp.expira >= NOW()
        ORDER BY rp.id_recuperacion DESC LIMIT 1
    """, (correo, codigo))
    return cursor.fetchone()


# RECUPERAR CONTRASEÑA · Paso 2: verificar código
@auth_bp.route('/recuperar/verificar', methods=['POST'])
def verificar_codigo():
    datos = request.get_json(silent=True) or {}
    if campos_faltantes(datos, ['correo', 'codigo']):
        return jsonify({'mensaje': 'Escribe el código de 6 dígitos', 'exito': False}), 400

    cursor = None
    try:
        cursor = mysql.connection.cursor()
        if buscar_codigo_valido(cursor, texto(datos, 'correo').lower(), texto(datos, 'codigo')) is None:
            return jsonify({'mensaje': 'El código es incorrecto o ya venció', 'exito': False}), 400
        return jsonify({'mensaje': 'Código correcto', 'exito': True}), 200
    except Exception as ex:
        print('Error al verificar código:', ex)
        return jsonify({'mensaje': 'Error al verificar el código', 'exito': False}), 500
    finally:
        if cursor is not None:
            cursor.close()


# RECUPERAR CONTRASEÑA · Paso 3: guardar nueva contraseña
@auth_bp.route('/recuperar/cambiar', methods=['POST'])
def cambiar_con_codigo():
    datos = request.get_json(silent=True) or {}
    if campos_faltantes(datos, ['correo', 'codigo', 'password']):
        return jsonify({'mensaje': 'Faltan datos', 'exito': False}), 400
    if len(datos['password']) < 8:
        return jsonify({'mensaje': 'La contraseña debe tener mínimo 8 caracteres', 'exito': False}), 400

    cursor = None
    try:
        cursor = mysql.connection.cursor()
        registro = buscar_codigo_valido(cursor, texto(datos, 'correo').lower(), texto(datos, 'codigo'))
        if registro is None:
            return jsonify({'mensaje': 'El código es incorrecto o ya venció', 'exito': False}), 400

        id_recuperacion, id_usuario = registro
        cursor.execute("UPDATE usuarios SET password = %s WHERE id_usuario = %s",
                       (generate_password_hash(datos['password']), id_usuario))
        cursor.execute("UPDATE recuperacion_password SET usado = 1 WHERE id_recuperacion = %s", (id_recuperacion,))
        mysql.connection.commit()

        return jsonify({'mensaje': 'Contraseña actualizada. Ya puedes iniciar sesión', 'exito': True}), 200
    except Exception as ex:
        mysql.connection.rollback()
        print('Error al cambiar contraseña:', ex)
        return jsonify({'mensaje': 'Error al guardar la contraseña', 'exito': False}), 500
    finally:
        if cursor is not None:
            cursor.close()


# PERFIL · consultar
@auth_bp.route('/perfil/<int:id_usuario>', methods=['GET'])
def ver_perfil(id_usuario):
    cursor = None
    try:
        cursor = mysql.connection.cursor()
        usuario = consultar_uno(cursor, f"SELECT {CAMPOS_USUARIO} FROM usuarios WHERE id_usuario = %s", (id_usuario,))
        if usuario is None:
            return jsonify({'mensaje': 'Usuario no encontrado', 'exito': False}), 404
        return jsonify({'usuario': usuario, 'exito': True}), 200
    except Exception as ex:
        print('Error al consultar perfil:', ex)
        return jsonify({'mensaje': 'Error al consultar el perfil', 'exito': False}), 500
    finally:
        if cursor is not None:
            cursor.close()


# PERFIL · modificar datos personales
@auth_bp.route('/perfil/<int:id_usuario>', methods=['PUT'])
def modificar_perfil(id_usuario):
    datos = request.get_json(silent=True)
    if not isinstance(datos, dict):
        return jsonify({'mensaje': 'Se requiere un objeto JSON', 'exito': False}), 400

    faltan = campos_faltantes(datos, ['nombre', 'apellido', 'correo'])
    if faltan:
        return jsonify({'mensaje': 'Nombre, apellido y correo son obligatorios', 'exito': False}), 400

    correo = texto(datos, 'correo').lower()
    if not correo_valido(correo):
        return jsonify({'mensaje': 'El correo no es válido', 'exito': False}), 400

    cursor = None
    try:
        cursor = mysql.connection.cursor()
        cursor.execute("SELECT id_usuario FROM usuarios WHERE correo = %s AND id_usuario <> %s", (correo, id_usuario))
        if cursor.fetchone() is not None:
            return jsonify({'mensaje': 'Ese correo ya lo usa otra cuenta', 'exito': False}), 409

        cursor.execute("""
            UPDATE usuarios SET nombre = %s, apellido = %s, correo = %s, telefono = %s, direccion = %s
            WHERE id_usuario = %s
        """, (texto(datos, 'nombre'), texto(datos, 'apellido'), correo,
              texto(datos, 'telefono'), texto(datos, 'direccion'), id_usuario))
        if cursor.rowcount == 0:
            cursor.execute("SELECT id_usuario FROM usuarios WHERE id_usuario = %s", (id_usuario,))
            if cursor.fetchone() is None:
                return jsonify({'mensaje': 'Usuario no encontrado', 'exito': False}), 404
        mysql.connection.commit()

        usuario = consultar_uno(cursor, f"SELECT {CAMPOS_USUARIO} FROM usuarios WHERE id_usuario = %s", (id_usuario,))
        return jsonify({'usuario': usuario, 'mensaje': 'Datos guardados', 'exito': True}), 200
    except Exception as ex:
        mysql.connection.rollback()
        print('Error al modificar perfil:', ex)
        return jsonify({'mensaje': 'Error al guardar los cambios', 'exito': False}), 500
    finally:
        if cursor is not None:
            cursor.close()


# PERFIL · cambiar contraseña (sabiendo la actual)
@auth_bp.route('/perfil/<int:id_usuario>/password', methods=['PUT'])
def cambiar_password(id_usuario):
    datos = request.get_json(silent=True) or {}
    if campos_faltantes(datos, ['actual', 'nueva']):
        return jsonify({'mensaje': 'Escribe la contraseña actual y la nueva', 'exito': False}), 400
    if len(datos['nueva']) < 8:
        return jsonify({'mensaje': 'La nueva contraseña debe tener mínimo 8 caracteres', 'exito': False}), 400

    cursor = None
    try:
        cursor = mysql.connection.cursor()
        cursor.execute("SELECT password FROM usuarios WHERE id_usuario = %s", (id_usuario,))
        fila = cursor.fetchone()
        if fila is None:
            return jsonify({'mensaje': 'Usuario no encontrado', 'exito': False}), 404
        if not check_password_hash(fila[0], datos['actual']):
            return jsonify({'mensaje': 'La contraseña actual no es correcta', 'exito': False}), 400

        cursor.execute("UPDATE usuarios SET password = %s WHERE id_usuario = %s",
                       (generate_password_hash(datos['nueva']), id_usuario))
        mysql.connection.commit()
        return jsonify({'mensaje': 'Contraseña actualizada', 'exito': True}), 200
    except Exception as ex:
        mysql.connection.rollback()
        print('Error al cambiar contraseña:', ex)
        return jsonify({'mensaje': 'Error al cambiar la contraseña', 'exito': False}), 500
    finally:
        if cursor is not None:
            cursor.close()
