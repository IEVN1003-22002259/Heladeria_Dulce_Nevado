"""
Envío de correos con Flask-Mail (para "Recuperar contraseña").

Si Flask-Mail no está instalado, o si MAIL_USERNAME está vacío en config.py,
el código se imprime en la consola de Flask (plan B) y el flujo sigue igual.
"""
from flask import current_app

try:
    from flask_mail import Mail, Message
    mail = Mail()
except ImportError:          # Flask-Mail no instalado
    Mail = None
    Message = None
    mail = None


def enviar_codigo_recuperacion(correo, nombre, codigo, minutos):
    """Regresa True si se envió por correo, False si se mostró en consola."""
    if mail is None or not current_app.config.get('MAIL_USERNAME'):
        print("=" * 60)
        print(f" CÓDIGO DE RECUPERACIÓN para {correo}: {codigo}")
        print(f" (Vence en {minutos} minutos. Configura MAIL_USERNAME para enviarlo por correo.)")
        print("=" * 60)
        return False

    mensaje = Message(
        subject='Dulce Nevado · Código para recuperar tu contraseña',
        recipients=[correo]
    )
    mensaje.body = (
        f"Hola {nombre}:\n\n"
        f"Tu código para recuperar la contraseña es: {codigo}\n\n"
        f"Vence en {minutos} minutos. Si tú no lo pediste, ignora este correo.\n\n"
        "Dulce Nevado"
    )
    mensaje.html = f"""
    <div style="font-family:Arial,sans-serif;max-width:420px;margin:auto;padding:24px;
                border-radius:16px;background:#FDF2F4;color:#3B3B3B">
      <h2 style="margin:0 0 8px">¿Se te derritió la clave? 🍦</h2>
      <p>Hola {nombre}, usa este código para crear una nueva contraseña:</p>
      <p style="font-size:32px;font-weight:bold;letter-spacing:8px;text-align:center;
                background:#fff;border-radius:12px;padding:12px">{codigo}</p>
      <p style="font-size:13px;color:#777">Vence en {minutos} minutos.
         Si tú no lo pediste, ignora este correo.</p>
      <p style="margin-top:24px;font-weight:bold">Dulce Nevado</p>
    </div>
    """
    mail.send(mensaje)
    return True
