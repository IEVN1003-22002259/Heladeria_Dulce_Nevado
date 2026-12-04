/** Atajos disponibles para "Accesos rápidos" (se eligen hasta 6 y se guardan en el navegador) */
export interface Acceso {
  id: string;
  texto: string;
  ruta: string;
  icono: string;
}

export const ACCESOS: Acceso[] = [
  { id: 'venta', texto: 'Nueva venta', ruta: '/tienda', icono: 'carrito' },
  { id: 'compra', texto: 'Nueva compra', ruta: '/admin/compras/nueva', icono: 'camion' },
  { id: 'produccion', texto: 'Nueva orden de producción', ruta: '/admin/produccion/nueva', icono: 'reloj' },
  { id: 'ajuste', texto: 'Ajustar inventario', ruta: '/admin/ingredientes/ajuste', icono: 'matraz' },
  { id: 'merma', texto: 'Registrar merma', ruta: '/admin/mermas', icono: 'basura' },
  { id: 'pedidos', texto: 'Ver pedidos', ruta: '/admin/pedidos', icono: 'lista' },
  { id: 'recibir', texto: 'Recibir mercancía', ruta: '/admin/compras', icono: 'caja' },
  { id: 'temperatura', texto: 'Registrar temperatura', ruta: '/admin/congeladores', icono: 'termometro' },
  { id: 'caducidades', texto: 'Ver caducidades', ruta: '/admin/ingredientes/caducidades', icono: 'alerta' },
];

const CLAVE = 'dulce_nevado_accesos';
const PREDETERMINADOS = ['venta', 'compra', 'produccion', 'ajuste', 'merma', 'pedidos'];

export function accesosElegidos(): Acceso[] {
  let ids = PREDETERMINADOS;
  try {
    const guardado = JSON.parse(localStorage.getItem(CLAVE) || 'null');
    if (Array.isArray(guardado) && guardado.length) { ids = guardado; }
  } catch { }
  return ids.map(id => ACCESOS.find(a => a.id === id)).filter((a): a is Acceso => !!a);
}

export function guardarAccesos(ids: string[]): void {
  try { localStorage.setItem(CLAVE, JSON.stringify(ids.slice(0, 6))); } catch { }
}
