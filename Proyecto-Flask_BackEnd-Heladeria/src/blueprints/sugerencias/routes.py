"""Sugerencias de sabores: el cliente propone un sabor desde la tienda y el personal las revisa."""
from flask import Blueprint, jsonify, request

from database import mysql
from database.utils import consultar, texto

sugerencias_bp = Blueprint('sugerencias', __name__, url_prefix='/api/sugerencias')

TIPOS = ('Paletas', 'Bolis', 'Troles', 'Barquillos', 'Sándwiches')


# ENVIAR SUGERENCIA (tienda)  { sabor, tipo_producto?, comentario?, id_usuario?, nombre? }
@sugerencias_bp.route('/', methods=['POST'])
def registrar_sugerencia():
    datos = request.get_json(silent=True) or {}
    sabor = texto(datos, 'sabor')
    if not sabor:
        return jsonify({'mensaje': 'Escribe el sabor que te gustaría', 'exito': False}), 400
    if len(sabor) > 60:
        return jsonify({'mensaje': 'El sabor es muy largo (máximo 60 letras)', 'exito': False}), 400
    tipo = datos.get('tipo_producto') if datos.get('tipo_producto') in TIPOS else None
    comentario = (texto(datos, 'comentario') or '')[:300] or None
    id_usuario = datos.get('id_usuario') or None

    cursor = None
    try:
        cursor = mysql.connection.cursor()
        nombre = texto(datos, 'nombre') or 'Invitado'
        if id_usuario:
            cursor.execute("SELECT CONCAT(nombre, ' ', apellido) FROM usuarios WHERE id_usuario = %s", (id_usuario,))
            fila = cursor.fetchone()
            if fila is None:
                id_usuario = None
            else:
                nombre = fila[0]
        cursor.execute("""
            INSERT INTO sugerencias (id_usuario, nombre, sabor, tipo_producto, comentario)
            VALUES (%s, %s, %s, %s, %s)
        """, (id_usuario, nombre, sabor, tipo, comentario))
        mysql.connection.commit()
        return jsonify({'mensaje': '¡Gracias! Anotamos tu idea para la próxima producción 🍦', 'exito': True}), 201
    except Exception as ex:
        mysql.connection.rollback()
        print('Error al registrar sugerencia:', ex)
        return jsonify({'mensaje': 'No se pudo enviar tu sugerencia', 'exito': False}), 500
    finally:
        if cursor is not None:
            cursor.close()


# CONSULTAR TODAS (admin), las nuevas primero
@sugerencias_bp.route('/', methods=['GET'])
def lista_sugerencias():
    cursor = None
    try:
        cursor = mysql.connection.cursor()
        sugerencias = consultar(cursor, """
            SELECT id_sugerencia, id_usuario, nombre, sabor, tipo_producto, comentario, fecha, revisada
            FROM sugerencias ORDER BY revisada, fecha DESC
        """)
        pendientes = sum(1 for s in sugerencias if not s['revisada'])
        return jsonify({'sugerencias': sugerencias, 'pendientes': pendientes, 'exito': True}), 200
    except Exception as ex:
        print('Error al consultar sugerencias:', ex)
        return jsonify({'mensaje': 'Error al consultar las sugerencias', 'exito': False}), 500
    finally:
        if cursor is not None:
            cursor.close()


# MARCAR COMO REVISADA / PENDIENTE  { revisada: true|false }
@sugerencias_bp.route('/<int:id_sugerencia>/revisada', methods=['PUT'])
def marcar_revisada(id_sugerencia):
    datos = request.get_json(silent=True) or {}
    cursor = None
    try:
        cursor = mysql.connection.cursor()
        cursor.execute("UPDATE sugerencias SET revisada = %s WHERE id_sugerencia = %s",
                       (1 if datos.get('revisada', True) else 0, id_sugerencia))
        if cursor.rowcount == 0:
            cursor.execute("SELECT id_sugerencia FROM sugerencias WHERE id_sugerencia = %s", (id_sugerencia,))
            if cursor.fetchone() is None:
                return jsonify({'mensaje': 'Sugerencia no encontrada', 'exito': False}), 404
        mysql.connection.commit()
        return jsonify({'mensaje': 'Sugerencia actualizada', 'exito': True}), 200
    except Exception as ex:
        mysql.connection.rollback()
        print('Error al actualizar sugerencia:', ex)
        return jsonify({'mensaje': 'Error al actualizar la sugerencia', 'exito': False}), 500
    finally:
        if cursor is not None:
            cursor.close()


@sugerencias_bp.route('/<int:id_sugerencia>', methods=['DELETE'])
def eliminar_sugerencia(id_sugerencia):
    cursor = None
    try:
        cursor = mysql.connection.cursor()
        cursor.execute("DELETE FROM sugerencias WHERE id_sugerencia = %s", (id_sugerencia,))
        if cursor.rowcount == 0:
            return jsonify({'mensaje': 'Sugerencia no encontrada', 'exito': False}), 404
        mysql.connection.commit()
        return jsonify({'mensaje': 'Sugerencia eliminada', 'exito': True}), 200
    except Exception as ex:
        mysql.connection.rollback()
        print('Error al eliminar sugerencia:', ex)
        return jsonify({'mensaje': 'Error al eliminar la sugerencia', 'exito': False}), 500
    finally:
        if cursor is not None:
            cursor.close()
