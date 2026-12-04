"""Catálogo de productos (helados que se venden). Lo usan Recetas, Producción y la Tienda."""
import os
from datetime import datetime

from flask import Blueprint, jsonify, request, current_app, send_from_directory
from werkzeug.utils import secure_filename

from database import mysql
from database.utils import consultar, consultar_uno, campos_faltantes, texto

productos_bp = Blueprint('productos', __name__, url_prefix='/api/productos')

TIPOS = ('Paletas', 'Bolis', 'Troles', 'Barquillos', 'Sándwiches')


# CONSULTAR TODOS (?tipo=Paletas) con piezas disponibles y si tiene receta
@productos_bp.route('/', methods=['GET'])
def lista_productos():
    cursor = None
    try:
        cursor = mysql.connection.cursor()
        sql = """
            SELECT v.*, r.id_receta
            FROM v_stock_productos v LEFT JOIN recetas r ON r.id_producto = v.id_producto
            WHERE v.activo = 1
        """
        parametros = []
        if request.args.get('tipo') in TIPOS:
            sql += " AND v.tipo = %s"
            parametros.append(request.args['tipo'])
        sql += " ORDER BY FIELD(v.tipo,'Paletas','Bolis','Troles','Barquillos','Sándwiches'), v.nombre"
        productos = consultar(cursor, sql, parametros)
        return jsonify({'productos': productos, 'tipos': list(TIPOS), 'exito': True}), 200
    except Exception as ex:
        print('Error al consultar productos:', ex)
        return jsonify({'mensaje': 'Error al consultar los productos', 'exito': False}), 500
    finally:
        if cursor is not None:
            cursor.close()


@productos_bp.route('/<int:id_producto>', methods=['GET'])
def leer_producto(id_producto):
    cursor = None
    try:
        cursor = mysql.connection.cursor()
        producto = consultar_uno(cursor, "SELECT * FROM v_stock_productos WHERE id_producto = %s", (id_producto,))
        if producto is None:
            return jsonify({'mensaje': 'Producto no encontrado', 'exito': False}), 404
        return jsonify({'producto': producto, 'exito': True}), 200
    except Exception as ex:
        print('Error al consultar producto:', ex)
        return jsonify({'mensaje': 'Error al consultar el producto', 'exito': False}), 500
    finally:
        if cursor is not None:
            cursor.close()


def leer_datos(datos):
    return (texto(datos, 'nombre'), datos['tipo'], texto(datos, 'sabor'), texto(datos, 'descripcion'),
            texto(datos, 'ingredientes'), float(datos['precio']),
            float(datos['precio_paquete6']) if datos.get('precio_paquete6') not in (None, '') else None)


def validar(datos):
    if not isinstance(datos, dict) or campos_faltantes(datos, ['nombre', 'tipo', 'sabor', 'precio']):
        return 'Nombre, tipo, sabor y precio son obligatorios'
    if datos['tipo'] not in TIPOS:
        return 'Tipo de producto no válido'
    try:
        if float(datos['precio']) <= 0:
            return 'El precio debe ser mayor a 0'
    except (TypeError, ValueError):
        return 'El precio no es válido'
    return None


@productos_bp.route('/', methods=['POST'])
def registrar_producto():
    datos = request.get_json(silent=True)
    error = validar(datos)
    if error:
        return jsonify({'mensaje': error, 'exito': False}), 400

    cursor = None
    try:
        cursor = mysql.connection.cursor()
        cursor.execute("""
            INSERT INTO productos (nombre, tipo, sabor, descripcion, ingredientes, precio, precio_paquete6)
            VALUES (%s, %s, %s, %s, %s, %s, %s)
        """, leer_datos(datos))
        mysql.connection.commit()
        return jsonify({'mensaje': 'Producto registrado correctamente', 'id_producto': cursor.lastrowid, 'exito': True}), 201
    except Exception as ex:
        mysql.connection.rollback()
        print('Error al registrar producto:', ex)
        return jsonify({'mensaje': 'Error al registrar el producto', 'exito': False}), 500
    finally:
        if cursor is not None:
            cursor.close()


@productos_bp.route('/<int:id_producto>', methods=['PUT'])
def modificar_producto(id_producto):
    datos = request.get_json(silent=True)
    error = validar(datos)
    if error:
        return jsonify({'mensaje': error, 'exito': False}), 400

    cursor = None
    try:
        cursor = mysql.connection.cursor()
        cursor.execute("SELECT id_producto FROM productos WHERE id_producto = %s", (id_producto,))
        if cursor.fetchone() is None:
            return jsonify({'mensaje': 'No existe un producto con ese ID', 'exito': False}), 404
        cursor.execute("""
            UPDATE productos SET nombre = %s, tipo = %s, sabor = %s, descripcion = %s, ingredientes = %s,
                   precio = %s, precio_paquete6 = %s
            WHERE id_producto = %s
        """, leer_datos(datos) + (id_producto,))
        mysql.connection.commit()
        return jsonify({'mensaje': 'Producto modificado correctamente', 'exito': True}), 200
    except Exception as ex:
        mysql.connection.rollback()
        print('Error al modificar producto:', ex)
        return jsonify({'mensaje': 'Error al modificar el producto', 'exito': False}), 500
    finally:
        if cursor is not None:
            cursor.close()


# CAMBIAR SOLO EL PRECIO (lo usa la Calculadora de costo)
@productos_bp.route('/<int:id_producto>/precio', methods=['PUT'])
def cambiar_precio(id_producto):
    datos = request.get_json(silent=True) or {}
    try:
        precio = round(float(datos.get('precio')), 2)
    except (TypeError, ValueError):
        return jsonify({'mensaje': 'El precio no es válido', 'exito': False}), 400
    if precio <= 0:
        return jsonify({'mensaje': 'El precio debe ser mayor a 0', 'exito': False}), 400

    cursor = None
    try:
        cursor = mysql.connection.cursor()
        cursor.execute("SELECT id_producto FROM productos WHERE id_producto = %s", (id_producto,))
        if cursor.fetchone() is None:
            return jsonify({'mensaje': 'No existe un producto con ese ID', 'exito': False}), 404
        cursor.execute("UPDATE productos SET precio = %s WHERE id_producto = %s", (precio, id_producto))
        mysql.connection.commit()
        return jsonify({'mensaje': 'Precio de venta actualizado', 'exito': True}), 200
    except Exception as ex:
        mysql.connection.rollback()
        print('Error al cambiar precio:', ex)
        return jsonify({'mensaje': 'Error al cambiar el precio', 'exito': False}), 500
    finally:
        if cursor is not None:
            cursor.close()


# ---------------- IMAGEN DEL PRODUCTO ----------------
# Se guarda el archivo en uploads/productos y en la tabla solo el nombre.
# Si el producto no tiene imagen, Angular muestra el ícono de siempre.

def borrar_archivo_imagen(nombre):
    if nombre:
        ruta = os.path.join(current_app.config['UPLOAD_PRODUCTOS'], secure_filename(nombre))
        if os.path.exists(ruta):
            os.remove(ruta)


# SUBIR O CAMBIAR IMAGEN → multipart/form-data con 'imagen'
@productos_bp.route('/<int:id_producto>/imagen', methods=['POST'])
def subir_imagen(id_producto):
    archivo = request.files.get('imagen')
    if archivo is None or archivo.filename == '':
        return jsonify({'mensaje': 'Selecciona una imagen', 'exito': False}), 400

    extension = archivo.filename.rsplit('.', 1)[-1].lower() if '.' in archivo.filename else ''
    if extension not in current_app.config['EXTENSIONES_IMAGEN']:
        return jsonify({'mensaje': 'La imagen debe ser PNG, JPG o WEBP', 'exito': False}), 400

    cursor = None
    try:
        cursor = mysql.connection.cursor()
        cursor.execute("SELECT imagen FROM productos WHERE id_producto = %s", (id_producto,))
        fila = cursor.fetchone()
        if fila is None:
            return jsonify({'mensaje': 'No existe un producto con ese ID', 'exito': False}), 404

        carpeta = current_app.config['UPLOAD_PRODUCTOS']
        os.makedirs(carpeta, exist_ok=True)
        nombre = secure_filename(f"producto_{id_producto}_{datetime.now().strftime('%Y%m%d%H%M%S')}.{extension}")
        archivo.save(os.path.join(carpeta, nombre))

        cursor.execute("UPDATE productos SET imagen = %s WHERE id_producto = %s", (nombre, id_producto))
        mysql.connection.commit()
        borrar_archivo_imagen(fila[0])     # la imagen anterior ya no se usa
        return jsonify({'mensaje': 'Imagen guardada', 'imagen': nombre, 'exito': True}), 200
    except Exception as ex:
        mysql.connection.rollback()
        print('Error al subir imagen:', ex)
        return jsonify({'mensaje': 'Error al guardar la imagen', 'exito': False}), 500
    finally:
        if cursor is not None:
            cursor.close()


# QUITAR IMAGEN (vuelve a mostrarse el ícono)
@productos_bp.route('/<int:id_producto>/imagen', methods=['DELETE'])
def quitar_imagen(id_producto):
    cursor = None
    try:
        cursor = mysql.connection.cursor()
        cursor.execute("SELECT imagen FROM productos WHERE id_producto = %s", (id_producto,))
        fila = cursor.fetchone()
        if fila is None:
            return jsonify({'mensaje': 'No existe un producto con ese ID', 'exito': False}), 404
        cursor.execute("UPDATE productos SET imagen = NULL WHERE id_producto = %s", (id_producto,))
        mysql.connection.commit()
        borrar_archivo_imagen(fila[0])
        return jsonify({'mensaje': 'Imagen quitada', 'exito': True}), 200
    except Exception as ex:
        mysql.connection.rollback()
        print('Error al quitar imagen:', ex)
        return jsonify({'mensaje': 'Error al quitar la imagen', 'exito': False}), 500
    finally:
        if cursor is not None:
            cursor.close()


# VER ARCHIVO DE LA IMAGEN
@productos_bp.route('/imagenes/<path:nombre>', methods=['GET'])
def ver_imagen(nombre):
    return send_from_directory(current_app.config['UPLOAD_PRODUCTOS'], secure_filename(nombre))


@productos_bp.route('/<int:id_producto>', methods=['DELETE'])
def eliminar_producto(id_producto):
    cursor = None
    try:
        cursor = mysql.connection.cursor()
        cursor.execute("SELECT id_producto FROM productos WHERE id_producto = %s", (id_producto,))
        if cursor.fetchone() is None:
            return jsonify({'mensaje': 'No existe un producto con ese ID', 'exito': False}), 404

        cursor.execute("""
            SELECT (SELECT COUNT(*) FROM detalle_pedido WHERE id_producto = %s)
                 + (SELECT COUNT(*) FROM lotes_producto WHERE id_producto = %s)
        """, (id_producto, id_producto))
        if cursor.fetchone()[0] > 0:
            cursor.execute("UPDATE productos SET activo = 0 WHERE id_producto = %s", (id_producto,))
            mensaje = 'El producto tiene ventas o lotes, así que se ocultó de la tienda'
        else:
            cursor.execute("SELECT imagen FROM productos WHERE id_producto = %s", (id_producto,))
            imagen = cursor.fetchone()[0]
            cursor.execute("DELETE FROM productos WHERE id_producto = %s", (id_producto,))
            mensaje = 'Producto eliminado correctamente'
            borrar_archivo_imagen(imagen)
        mysql.connection.commit()
        return jsonify({'mensaje': mensaje, 'exito': True}), 200
    except Exception as ex:
        mysql.connection.rollback()
        print('Error al eliminar producto:', ex)
        return jsonify({'mensaje': 'Error al eliminar el producto', 'error': str(ex), 'exito': False}), 500
    finally:
        if cursor is not None:
            cursor.close()
