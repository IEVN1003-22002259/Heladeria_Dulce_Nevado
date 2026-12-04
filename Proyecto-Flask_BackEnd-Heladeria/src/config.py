import os


class DevelopmentConfig():
    DEBUG = True

    # ---------------- MySQL (Laragon) ----------------
    # Laragon trae por defecto el usuario root SIN contraseña.
    MYSQL_HOST = 'localhost'
    MYSQL_USER = 'root'
    MYSQL_PASSWORD = ''
    MYSQL_DB = 'heladeria'
    MYSQL_CURSORCLASS = 'Cursor'
    MYSQL_CHARSET = 'utf8mb4'

    # ---------------- Correo (Recuperar contraseña) ----------------
    # Usa una cuenta de Gmail del proyecto con verificación en 2 pasos
    # y una "contraseña de aplicación". Si MAIL_USERNAME se deja vacío,
    # el código de recuperación se muestra en la consola de Flask (plan B).
    MAIL_SERVER = 'smtp.gmail.com'
    MAIL_PORT = 587
    MAIL_USE_TLS = True
    MAIL_USERNAME = ''          # ej. 'dulcenevado.proyecto@gmail.com'
    MAIL_PASSWORD = ''          # contraseña de aplicación de 16 letras
    MAIL_DEFAULT_SENDER = ''    # normalmente el mismo correo

    # ---------------- Archivos (comprobantes de pago e imágenes de productos) ----------------
    UPLOAD_FOLDER = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'uploads', 'comprobantes')
    UPLOAD_PRODUCTOS = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'uploads', 'productos')
    MAX_CONTENT_LENGTH = 10 * 1024 * 1024   # 10 MB por archivo
    EXTENSIONES_COMPROBANTE = {'png', 'jpg', 'jpeg', 'pdf'}
    EXTENSIONES_IMAGEN = {'png', 'jpg', 'jpeg', 'webp'}   # PNG sin fondo se ve mejor

    # ---------------- Reglas del negocio ----------------
    COSTO_ENVIO = 20.00                 # envío a domicilio
    IVA_COMPRAS = 0.16                  # IVA de las compras a proveedores (como en Figma)
    LIMITE_EFECTIVO_POR_COMPRA = 100    # cada compra entregada suma $100 al límite en efectivo
    LIMITE_EFECTIVO_MAXIMO = 1000       # tope del pago en efectivo
    PENALIZACION_NO_RECOGIDO = 2        # cada pedido no recogido resta 2 compras
    MINUTOS_CODIGO_RECUPERACION = 15
    DIAS_CADUCIDAD_PRODUCTO = 30        # caducidad sugerida al terminar un lote


config = {
    'development': DevelopmentConfig
}
