# Dulce Nevado · Frontend en Angular

Pantallas de la maquetación de Figma (M01 a M12) hechas con **Angular 22**, **Tailwind CSS 4**,
**Flowbite 4** y **Apache ECharts**. Consume la API de Flask (`http://127.0.0.1:5000/api`).

## Cómo correrlo

```bash
cd Proyecto-Angular_FrontEnd-Heladeria
npm install
ng serve
```

Abre `http://localhost:4200`. La API de Flask debe estar corriendo al mismo tiempo.

Si Flask corre en otra dirección, cámbiala en `src/app/core/modelos.ts` (constante `API`).

## Usuarios de prueba

| Rol | Correo | Contraseña |
|---|---|---|
| Administrador | admin@dulcenevado.com | Admin123! |
| Empleado | carlos@dulcenevado.com | Empleado123! |
| Cliente con historial (efectivo desbloqueado, límite $300) | ana.lopez@ejemplo.com | Cliente123! |
| Cliente nuevo (efectivo bloqueado) | jose.ruiz@ejemplo.com | Cliente123! |

## Estructura

```
src/app/
├── app.routes.ts          ← todas las rutas (loadComponent) con guards por rol
├── core/
│   ├── modelos.ts         ← interfaces y URL de la API
│   ├── sesion.service.ts  ← usuario que inició sesión (localStorage)
│   ├── carrito.service.ts ← carrito de compras (localStorage)
│   ├── guards.ts          ← staffGuard, adminGuard, sesionGuard, invitadoGuard
│   ├── avisos.service.ts  ← mensajes flotantes (en lugar de alert)
│   └── fechas.ts          ← fecha local para los inputs de fecha
├── shared/                ← logo, íconos, gráfica ECharts, pestañas, tarjeta de producto, pipe de colores
├── layout/                ← barra superior de la tienda y barra lateral del panel
├── acceso/     M01        inicio, login, registro, recuperar contraseña, perfil
├── tienda/     M10–M12    tienda, categorías, detalle, buscador, carrito, entrega, pago,
│                          confirmación, mis pedidos, seguimiento
└── admin/
    ├── admin.service.ts   ← todas las llamadas del panel a Flask
    ├── panel/      M02    dashboard, alertas, accesos rápidos
    ├── proveedores/ M03   lista, detalle, nuevo / editar
    ├── compras/    M04    nueva compra, historial, recibir mercancía
    ├── insumos/    M05/M06 ingredientes, caducidades, ajuste, empaques, stock, consumo
    ├── recetas/    M07    lista, detalle, nueva / editar, calculadora de costo
    ├── productos/         catálogo de helados (extra, necesario para la tienda)
    ├── produccion/ M08    en proceso, nueva orden, terminar lote
    ├── terminado/  M09    stock listo, congeladores, mermas
    ├── pedidos/    M12    pedidos activos y verificación de comprobantes
    └── usuarios/          administración de cuentas (extra, Figma lo menciona)
```

## Permisos por rol

| Pantallas | Admin | Empleado | Cliente |
|---|---|---|---|
| Tienda, carrito, mis pedidos, perfil | ✓ | ✓ | ✓ |
| Panel, compras, ingredientes, empaques, recetas (ver), producción, producto terminado, pedidos | ✓ | ✓ | — |
| Proveedores, catálogo, calculadora de costo, editar recetas, usuarios | ✓ | — | — |

## Notas técnicas

- **Angular 22 sin zone.js** (igual que el proyecto de la pizzería). Por eso, después de cada
  respuesta de la API se llama `this.cdr.detectChanges()` para que la pantalla se actualice.
- Se usa la sintaxis nueva de plantillas: `@if`, `@for` y `@empty` (reemplazan a `*ngIf` y `*ngFor`).
- Las rutas con `:id` reciben el parámetro como `@Input() id` gracias a `withComponentInputBinding()`.
- **ECharts** se usa con el componente `shared/grafica.ts` (sin librerías extra).
  Gráficas: dashboard (barras y línea), detalle de receta (dona) y mermas (dona).
- Los colores de Figma están en `src/styles.css` (`@theme`): `rosa-*`, `menta-*`, `crema`, `tinta`.
  Ahí también están las clases reutilizables: `.btn-rosa`, `.btn-menta`, `.input`, `.tarjeta`, `.tabla`, etc.
- Formato de moneda de México (`es-MX`): `$3,480.00`.
