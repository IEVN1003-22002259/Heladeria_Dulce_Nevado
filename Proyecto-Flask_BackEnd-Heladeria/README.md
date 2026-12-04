# Dulce Nevado · API en Flask

API REST del sistema de la heladería. Usa la misma estructura que vimos en clase:
`config.py`, `database/` y un **blueprint por módulo**, conectados a MySQL con **Flask-MySQLdb**.

## 1. Base de datos (Laragon + phpMyAdmin)

1. Abre Laragon y presiona **Iniciar todo**.
2. Entra a phpMyAdmin → pestaña **Importar** → elige `BD/heladeria.sql` → **Continuar**.
3. Se crea la base `heladeria` con datos de ejemplo (los mismos de Figma).

> El script hace `DROP DATABASE IF EXISTS heladeria`. Si lo vuelves a importar, se borra todo y queda como nueva.

Usuarios de prueba:

| Rol | Correo | Contraseña |
|---|---|---|
| Administrador | admin@dulcenevado.com | Admin123! |
| Empleado | carlos@dulcenevado.com | Empleado123! |
| Cliente (con historial) | ana.lopez@ejemplo.com | Cliente123! |
| Cliente (sin compras) | jose.ruiz@ejemplo.com | Cliente123! |

## 2. Instalar y correr la API

```bash
cd Proyecto-Flask_BackEnd-Heladeria
python -m venv .env
.env\Scripts\activate          # en Windows
pip install -r requirements.txt
cd src
python app.py
```

La API queda en `http://127.0.0.1:5000`. Si abres esa dirección debe decir *"API Dulce Nevado funcionando"*.

Si tu MySQL tiene otro usuario o contraseña, cámbialos en `src/config.py`.

## 3. Correo para "Recuperar contraseña"

En `src/config.py` llena `MAIL_USERNAME`, `MAIL_PASSWORD` y `MAIL_DEFAULT_SENDER`
con una cuenta de Gmail del proyecto:

1. Activa la **verificación en 2 pasos** en la cuenta de Google.
2. Ve a *Cuenta de Google → Seguridad → Contraseñas de aplicaciones* y genera una.
3. Pega esa contraseña de 16 letras en `MAIL_PASSWORD`.

**Plan B:** si dejas `MAIL_USERNAME` vacío, el código se imprime en la consola de Flask y el flujo funciona igual.

## 4. Estructura

```
src/
├── app.py                 ← registra todos los blueprints
├── config.py              ← MySQL, correo y reglas del negocio
├── database/
│   ├── __init__.py        ← mysql = MySQL()
│   ├── utils.py           ← fila_a_diccionario, consultar, consultar_uno
│   ├── inventario.py      ← ⭐ lógica de inventario vinculado (lotes, PEPS, kardex)
│   ├── ventas.py          ← carrito, cupones y límite de pago en efectivo
│   └── correo.py          ← envío del código de recuperación
└── blueprints/
    ├── auth/        M01  login, registro, recuperar contraseña, perfil
    ├── usuarios/         CRUD de usuarios (admin)
    ├── dashboard/   M02  indicadores, gráficas (/productos y /ventas ?periodo=dia|semana|mes|anio) y alertas
    ├── proveedores/ M03  CRUD + lista de precios
    ├── compras/     M04  nueva compra, historial, recibir mercancía
    ├── insumos/     M05/M06 ingredientes, empaques, caducidades, ajustes
    ├── productos/        catálogo de helados + imagen (POST/DELETE /<id>/imagen, GET /imagenes/<archivo>)
    ├── recetas/     M07  recetas, costos, calculadora, reglas de empaque
    ├── produccion/  M08  órdenes de producción por lote
    ├── terminado/   M09  producto terminado, congeladores, mermas
    ├── tienda/      M10  catálogo para clientes, carrito, cupón
    └── pedidos/     M11/M12 compra, pagos, comprobantes, estados
```

## 5. Cómo se vincula el inventario

Las existencias **nunca se escriben a mano**: se guardan por **lotes** y cada entrada o salida
queda en la tabla `movimientos_inventario`.

| Acción | Efecto en inventario |
|---|---|
| Recibir mercancía (M04) | **+** crea lotes de ingrediente / empaque con su caducidad |
| Iniciar orden de producción (M08) | **−** descuenta ingredientes de la receta y empaques de la regla (PEPS) |
| Terminar lote (M08) | **+** suma piezas buenas al producto terminado; las defectuosas van a mermas |
| Pedido de la tienda (M11) | **−** aparta piezas del producto terminado (PEPS) |
| Pedido cancelado / no recogido | **+** las piezas regresan al lote |
| Merma o ajuste (M05/M09) | **−/+** según el caso |

**PEPS** = primero en entrar, primero en salir: siempre se usa primero el lote que caduca antes.
Si algo no alcanza, la operación completa se cancela con `rollback()` y el inventario no cambia.

## 6. Reglas de pago

| Método | Regla |
|---|---|
| Tarjeta | Pago **simulado** (solo se valida el formato; no se guarda la tarjeta). Pedido → *Recibido*. |
| Ticket | El cliente sube su **comprobante** (JPG, PNG o PDF). El admin lo **aprueba o rechaza**. |
| Efectivo | Solo para **recoger en tienda**. Se bloquea en la primera compra; luego **$100 por cada pedido entregado**, con tope de **$1,000**. Cada pedido *no recogido* resta 2 compras. |

Estos valores se cambian en `config.py`.
