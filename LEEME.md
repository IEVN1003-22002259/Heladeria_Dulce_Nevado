# Dulce Nevado · Sistema de gestión para heladería

Proyecto completo basado en la maquetación de Figma (12 módulos).

```
Heladeria_DulceNevado/
├── BD/heladeria.sql                     ← base de datos MySQL con datos de ejemplo
├── Proyecto-Flask_BackEnd-Heladeria/    ← API REST en Python + Flask (README adentro)
└── Proyecto-Angular_FrontEnd-Heladeria/ ← pantallas en Angular + Tailwind + Flowbite (README adentro)
```

## Arrancar todo (en este orden)

1. **Base de datos:** Laragon → Iniciar todo → phpMyAdmin → Importar → `BD/heladeria.sql`.
2. **API:**
   ```bash
   cd Proyecto-Flask_BackEnd-Heladeria
   python -m venv .env
   .env\Scripts\activate
   pip install -r requirements.txt
   cd src
   python app.py
   ```
3. **Frontend** (en otra terminal):
   ```bash
   cd Proyecto-Angular_FrontEnd-Heladeria
   npm install
   ng serve
   ```
4. Abre `http://localhost:4200` y entra con `admin@dulcenevado.com` / `Admin123!`.

## Prueba rápida del flujo completo (para la presentación)

1. **Admin → Compras → C-031 → Recibir:** el inventario de leche sube (se crea un lote).
2. **Admin → Producción → Nueva orden** (Paleta de fresa, 50 piezas): se descuentan fresa, azúcar,
   palitos, bolsas y etiquetas. Si pides 500 piezas, el sistema avisa qué falta.
3. **Finalizar lote** con 48 buenas: 48 piezas pasan a Producto terminado y 2 a Mermas.
4. **Cliente (ana.lopez@ejemplo.com) → Tienda:** agrega 2 paletas de fresa + cupón `FRESA2X1`.
5. **Pago:** con tarjeta (simulado), con ticket (sube comprobante) o con efectivo
   (solo al recoger; Ana tiene límite de $300, José está bloqueado).
6. **Admin → Pedidos:** aprueba el comprobante y avanza el estado; el cliente lo ve en Seguimiento.

## Decisiones tomadas sobre Figma

| Tema | Qué se hizo |
|---|---|
| Insumos de producción | Se descuentan al **iniciar** la orden (así otra orden no los usa); al terminar se suma el producto terminado. |
| Pantalla "Usuarios" | Figma la menciona pero no la diseña: se agregó (CRUD del admin). |
| Catálogo de productos | No estaba en Figma y es necesario para la tienda y las recetas: se agregó. |
| "Nueva venta" | No hay punto de venta en Figma: el acceso lleva a la tienda. |
| Pago con ticket | El cliente sube su comprobante; el admin lo aprueba o rechaza. |
| Pago en efectivo | Solo al recoger en tienda; bloqueado en la 1.ª compra, +$100 por compra entregada, máximo $1,000; cada pedido no recogido resta. |
| Recuperar contraseña | Código de 6 dígitos por correo (Flask-Mail); si no se configura, el código sale en la consola de Flask. |
| Paquete de 6 | Cada 6 piezas del mismo helado se cobran a precio de paquete. |
| Servilletas | Se agregaron al inventario de empaques (la regla del barquillo las usa). |

## Novedades de la versión 2

| Cambio | Dónde se ve |
|---|---|
| **Recetas del recetario**: las 16 recetas (bolis, sándwiches, paletas, troles y barquillos) con sus ingredientes, rendimiento, tiempo y pasos. Se agregaron los insumos que faltaban (jugo de limón, leche evaporada, leche condensada, fécula, etc.), el proveedor *Abarrotes La Esperanza* y 5 productos nuevos. | Admin → Recetas y costos |
| **Imagen de cada producto**: subir, cambiar o quitar (PNG sin fondo recomendado, también JPG/WEBP, máx. 10 MB). Sin imagen se muestra el ícono de siempre. Los archivos se guardan en `src/uploads/productos`. | Admin → Catálogo → Editar |
| **Carrito y datos de entrega por cuenta**: cada usuario tiene su carrito; al cerrar sesión se guarda y al volver a entrar se recupera. Lo que se agrega sin sesión se junta con el carrito de la cuenta al iniciar sesión. | Tienda |
| **Tablas con buscador y páginas** (Mostrar 5/10/25/50, "Mostrando 1–5 de n", ← 1 2 3 →) en todas las tablas de consulta. | Todo el admin y Mis pedidos |
| **Gráficas del panel**: productos más vendidos (barras o pastel) y ventas en barras apiladas por tipo de helado (o línea del total con promedio), con filtro Día / Semana / Mes / Año y leyenda para ocultar o mostrar cada elemento (Todos / Ninguno). | Admin → Panel principal |
| **Términos y aviso de privacidad** en ventana emergente: la casilla del registro solo se marca con "Acepto". | Registro |
| **Sugerir sabor**: el botón del buscador abre una ventana para escribir el sabor, la presentación y un comentario; se guarda en la tabla `sugerencias`. El personal las ve, marca como revisadas o elimina. | Tienda → Buscar · Admin → Sugerencias |
| **Menú lateral ocultable** también en computadora (botón ☰, se recuerda) y revisión responsiva en celular, tablet y computadora. | Admin |

Notas:
- El **Trol de chocolate** no viene en el recetario, por eso aparece "Sin receta" (se puede crear desde Recetas → Nueva).
- Para que las gráficas tengan datos se agregaron 4 clientes (`sofia.torres`, `diego.navarro`, `valeria.cruz`, `andres.morales` @ejemplo.com, contraseña `Cliente123!`) con ventas entregadas del último año.
- Volver a importar `BD/heladeria.sql` **borra la base anterior** (pedidos de prueba incluidos).
