import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API } from '../core/modelos';

/** Servicio de la tienda (M10), la compra (M11) y los pedidos del cliente (M12). */
@Injectable({
  providedIn: 'root'
})
export class TiendaService {

  url = API + '/tienda';

  constructor(private http: HttpClient) { }

  getCatalogo(filtros: { tipo?: string; sabor?: string; min?: number | null; max?: number | null; q?: string; orden?: string } = {}): Observable<any> {
    let params = new HttpParams();
    Object.entries(filtros).forEach(([clave, valor]) => {
      if (valor !== null && valor !== undefined && valor !== '') {
        params = params.set(clave, String(valor));
      }
    });
    return this.http.get(this.url + '/productos', { params });
  }

  getMasVendidos(limite: number = 4): Observable<any> {
    return this.http.get(this.url + '/mas-vendidos', { params: { limite } });
  }

  getCategorias(): Observable<any> {
    return this.http.get(this.url + '/categorias');
  }

  getProducto(id: number): Observable<any> {
    return this.http.get(this.url + '/productos/' + id);
  }

  calcularCarrito(items: any[], cupon: string, tipo_entrega: string): Observable<any> {
    return this.http.post(this.url + '/carrito', { items, cupon, tipo_entrega });
  }

  getLimiteEfectivo(id_usuario: number): Observable<any> {
    return this.http.get(this.url + '/limite-efectivo/' + id_usuario);
  }

  // ---------------- Pedidos del cliente ----------------
  crearPedido(datos: any): Observable<any> {
    return this.http.post(API + '/pedidos/', datos);
  }

  subirComprobante(id_pedido: number, id_usuario: number, archivo: File): Observable<any> {
    const formulario = new FormData();
    formulario.append('archivo', archivo);
    formulario.append('id_usuario', String(id_usuario));
    return this.http.post(API + '/pedidos/' + id_pedido + '/comprobante', formulario);
  }

  /** Sugerir un sabor nuevo desde el buscador */
  enviarSugerencia(datos: { sabor: string; tipo_producto: string; comentario: string; id_usuario: number | null }): Observable<any> {
    return this.http.post(API + '/sugerencias/', datos);
  }

  getPedido(id: number): Observable<any> {
    return this.http.get(API + '/pedidos/' + id);
  }

  getMisPedidos(id_usuario: number, meses: number): Observable<any> {
    return this.http.get(API + '/pedidos/usuario/' + id_usuario, { params: { meses } });
  }

  cancelarPedido(id_pedido: number, id_usuario: number): Observable<any> {
    return this.http.put(API + '/pedidos/' + id_pedido + '/cancelar', { id_usuario });
  }
}
