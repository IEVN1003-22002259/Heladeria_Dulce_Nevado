/**
 * Fecha local en formato YYYY-MM-DD (para inputs type="date").
 * No se usa toISOString() porque convierte a UTC y de noche daría el día siguiente.
 */
export function fechaLocal(diasExtra: number = 0, base: Date = new Date()): string {
  const fecha = new Date(base);
  fecha.setDate(fecha.getDate() + diasExtra);
  return fecha.getFullYear() + '-' + String(fecha.getMonth() + 1).padStart(2, '0') + '-' + String(fecha.getDate()).padStart(2, '0');
}

/** Primer día del mes actual en formato YYYY-MM-DD */
export function inicioDeMes(): string {
  const hoy = new Date();
  return fechaLocal(0, new Date(hoy.getFullYear(), hoy.getMonth(), 1));
}
