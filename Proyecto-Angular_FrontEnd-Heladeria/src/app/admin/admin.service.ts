import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API } from '../core/modelos';

/** Convierte un objeto de filtros en parámetros de URL (?q=...&estado=...) quitando los vacíos */
function parametros(filtros: Record<string, any> = {}): HttpParams {
  let params = new HttpParams();
  Object.keys(filtros).forEach(clave => {
    const valor = filtros[clave];
    if (valor !== null && valor !== undefined && valor !== '') {
      params = params.set(clave, String(valor));
    }
  });
  return params;
}

/**
 * Servicio del panel administrativo.
 * Agrupa las llamadas a la API de Flask por módulo (M02 a M09 y M12).
 */
@Injectable({
  providedIn: 'root'
})
export class AdminService {

  constructor(private http: HttpClient) { }

  // ---------------- M02 · Panel ----------------
  getPanel(): Observable<any> { return this.http.get(API + '/dashboard/'); }
  // ---------------- Sugerencias de sabores ----------------
  getSugerencias(): Observable<any> { return this.http.get(API + '/sugerencias/'); }
  marcarSugerencia(id: number, revisada: boolean): Observable<any> { return this.http.put(API + '/sugerencias/' + id + '/revisada', { revisada }); }
  eliminarSugerencia(id: number): Observable<any> { return this.http.delete(API + '/sugerencias/' + id); }

  getAlertas(): Observable<any> { return this.http.get(API + '/dashboard/alertas'); }
  /** periodo: dia | semana | mes | anio */
  getProductosVendidos(periodo: string): Observable<any> { return this.http.get(API + '/dashboard/productos', { params: { periodo } }); }
  getVentasPeriodo(periodo: string): Observable<any> { return this.http.get(API + '/dashboard/ventas', { params: { periodo } }); }

  // ---------------- Usuarios ----------------
  getUsuarios(rol: string = ''): Observable<any> { return this.http.get(API + '/usuarios/', { params: parametros({ rol }) }); }
  getUsuario(id: number): Observable<any> { return this.http.get(API + '/usuarios/' + id); }
  agregarUsuario(datos: any): Observable<any> { return this.http.post(API + '/usuarios/', datos); }
  modificarUsuario(id: number, datos: any): Observable<any> { return this.http.put(API + '/usuarios/' + id, datos); }
  eliminarUsuario(id: number): Observable<any> { return this.http.delete(API + '/usuarios/' + id); }

  // ---------------- M03 · Proveedores ----------------
  getProveedores(filtros: any = {}): Observable<any> { return this.http.get(API + '/proveedores/', { params: parametros(filtros) }); }
  getProveedor(id: number): Observable<any> { return this.http.get(API + '/proveedores/' + id); }
  agregarProveedor(datos: any): Observable<any> { return this.http.post(API + '/proveedores/', datos); }
  modificarProveedor(id: number, datos: any): Observable<any> { return this.http.put(API + '/proveedores/' + id, datos); }
  eliminarProveedor(id: number): Observable<any> { return this.http.delete(API + '/proveedores/' + id); }

  // ---------------- M04 · Compras ----------------
  getCompras(filtros: any = {}): Observable<any> { return this.http.get(API + '/compras/', { params: parametros(filtros) }); }
  getResumenCompras(): Observable<any> { return this.http.get(API + '/compras/resumen'); }
  getCompra(id: number): Observable<any> { return this.http.get(API + '/compras/' + id); }
  agregarCompra(datos: any): Observable<any> { return this.http.post(API + '/compras/', datos); }
  modificarCompra(id: number, datos: any): Observable<any> { return this.http.put(API + '/compras/' + id, datos); }
  cambiarEstadoCompra(id: number, estado: string): Observable<any> { return this.http.put(API + '/compras/' + id + '/estado', { estado }); }
  recibirCompra(id: number, datos: any): Observable<any> { return this.http.post(API + '/compras/' + id + '/recibir', datos); }

  // ---------------- M05 / M06 · Insumos ----------------
  getInsumos(filtros: any = {}): Observable<any> { return this.http.get(API + '/insumos/', { params: parametros(filtros) }); }
  getResumenInsumos(tipo: string): Observable<any> { return this.http.get(API + '/insumos/resumen', { params: parametros({ tipo }) }); }
  getInsumo(id: number): Observable<any> { return this.http.get(API + '/insumos/' + id); }
  agregarInsumo(datos: any): Observable<any> { return this.http.post(API + '/insumos/', datos); }
  modificarInsumo(id: number, datos: any): Observable<any> { return this.http.put(API + '/insumos/' + id, datos); }
  eliminarInsumo(id: number): Observable<any> { return this.http.delete(API + '/insumos/' + id); }
  getCaducidades(filtro: string): Observable<any> { return this.http.get(API + '/insumos/caducidades', { params: parametros({ filtro }) }); }
  getAjustes(): Observable<any> { return this.http.get(API + '/insumos/ajustes'); }
  registrarAjuste(datos: any): Observable<any> { return this.http.post(API + '/insumos/ajustes', datos); }

  // ---------------- Productos (catálogo) ----------------
  getProductos(tipo: string = ''): Observable<any> { return this.http.get(API + '/productos/', { params: parametros({ tipo }) }); }
  getProducto(id: number): Observable<any> { return this.http.get(API + '/productos/' + id); }
  agregarProducto(datos: any): Observable<any> { return this.http.post(API + '/productos/', datos); }
  modificarProducto(id: number, datos: any): Observable<any> { return this.http.put(API + '/productos/' + id, datos); }
  cambiarPrecio(id: number, precio: number): Observable<any> { return this.http.put(API + '/productos/' + id + '/precio', { precio }); }
  eliminarProducto(id: number): Observable<any> { return this.http.delete(API + '/productos/' + id); }
  subirImagenProducto(id: number, archivo: File): Observable<any> {
    const formulario = new FormData();
    formulario.append('imagen', archivo);
    return this.http.post(API + '/productos/' + id + '/imagen', formulario);
  }
  quitarImagenProducto(id: number): Observable<any> { return this.http.delete(API + '/productos/' + id + '/imagen'); }

  // ---------------- M07 · Recetas ----------------
  getRecetas(tipo: string = ''): Observable<any> { return this.http.get(API + '/recetas/', { params: parametros({ tipo }) }); }
  getReceta(id: number): Observable<any> { return this.http.get(API + '/recetas/' + id); }
  agregarReceta(datos: any): Observable<any> { return this.http.post(API + '/recetas/', datos); }
  modificarReceta(id: number, datos: any): Observable<any> { return this.http.put(API + '/recetas/' + id, datos); }
  eliminarReceta(id: number): Observable<any> { return this.http.delete(API + '/recetas/' + id); }
  calcularCosto(datos: any): Observable<any> { return this.http.post(API + '/recetas/calcular', datos); }
  getReglasEmpaque(): Observable<any> { return this.http.get(API + '/recetas/reglas-empaque'); }
  guardarReglasEmpaque(tipo: string, empaques: any[]): Observable<any> {
    return this.http.put(API + '/recetas/reglas-empaque/' + encodeURIComponent(tipo), { empaques });
  }

  // ---------------- M08 · Producción ----------------
  verificarInsumos(id_receta: number, piezas: number): Observable<any> {
    return this.http.get(API + '/produccion/verificar', { params: parametros({ id_receta, piezas }) });
  }
  crearOrden(datos: any): Observable<any> { return this.http.post(API + '/produccion/', datos); }
  getOrdenes(estado: string = ''): Observable<any> { return this.http.get(API + '/produccion/', { params: parametros({ estado }) }); }
  getOrden(id: number): Observable<any> { return this.http.get(API + '/produccion/' + id); }
  cambiarEtapa(id: number, etapa: string): Observable<any> { return this.http.put(API + '/produccion/' + id + '/etapa', { etapa }); }
  terminarLote(id: number, datos: any): Observable<any> { return this.http.post(API + '/produccion/' + id + '/terminar', datos); }
  getConsumoEmpaques(): Observable<any> { return this.http.get(API + '/produccion/consumo-empaques'); }

  // ---------------- M09 · Producto terminado ----------------
  getProductoTerminado(tipo: string = ''): Observable<any> { return this.http.get(API + '/producto-terminado', { params: parametros({ tipo }) }); }
  getCongeladores(): Observable<any> { return this.http.get(API + '/congeladores'); }
  getContenidoCongelador(id: number): Observable<any> { return this.http.get(API + '/congeladores/' + id + '/contenido'); }
  registrarTemperatura(id: number, temperatura: number, registro: string): Observable<any> {
    return this.http.post(API + '/congeladores/' + id + '/temperatura', { temperatura, registro });
  }
  getBitacora(): Observable<any> { return this.http.get(API + '/congeladores/bitacora'); }
  getMermas(): Observable<any> { return this.http.get(API + '/mermas'); }
  registrarMerma(datos: any): Observable<any> { return this.http.post(API + '/mermas', datos); }

  // ---------------- M12 · Pedidos (admin) ----------------
  getPedidos(filtros: any = {}): Observable<any> { return this.http.get(API + '/pedidos/', { params: parametros(filtros) }); }
  getResumenPedidos(): Observable<any> { return this.http.get(API + '/pedidos/resumen'); }
  cambiarEstadoPedido(id: number, estado: string, repartidor: string = ''): Observable<any> {
    return this.http.put(API + '/pedidos/' + id + '/estado', { estado, repartidor });
  }
  verificarPago(id: number, accion: 'aprobar' | 'rechazar'): Observable<any> {
    return this.http.put(API + '/pedidos/' + id + '/pago', { accion });
  }
  urlComprobante(nombre: string): string { return API + '/pedidos/comprobantes/' + nombre; }
}
