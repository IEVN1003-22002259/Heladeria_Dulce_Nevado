import { Injectable } from '@angular/core';
import { ItemCarrito, Producto } from './modelos';
import { SesionService } from './sesion.service';

export interface DatosEntrega {
  tipo_entrega: 'domicilio' | 'recoger';
  nombre_recibe: string;
  telefono: string;
  calle: string;
  colonia: string;
  referencias: string;
  horario: string;
  instrucciones: string;
  guardar_direccion: boolean;
}

interface DatosCarrito {
  items: ItemCarrito[];
  cupon: string;
  entrega: DatosEntrega | null;
}

/**
 * Carrito de compras guardado en localStorage, uno por cada cuenta.
 *
 * - Cada usuario tiene su propio carrito y sus propios datos de entrega
 *   (clave dulce_nevado_carrito_<id_usuario>).
 * - Al cerrar sesión el carrito NO se borra, solo se deja de mostrar;
 *   cuando la persona vuelve a entrar lo recupera tal cual.
 * - Si alguien agrega helados sin iniciar sesión (carrito "invitado"),
 *   al entrar a su cuenta esos helados se juntan con los de su carrito.
 */
@Injectable({
  providedIn: 'root'
})
export class CarritoService {

  private prefijo = 'dulce_nevado_carrito';
  private claveCargada = '';
  private datos: DatosCarrito = { items: [], cupon: '', entrega: null };

  constructor(private sesion: SesionService) {
    try {
      // La versión anterior guardaba un solo carrito para todos; se elimina para no mezclar datos
      localStorage.removeItem(this.prefijo);
    } catch { }
    this.revisarCuenta();
  }

  // ---------- Lo que usan las pantallas ----------

  get items(): ItemCarrito[] {
    this.revisarCuenta();
    return this.datos.items;
  }

  get cupon(): string {
    this.revisarCuenta();
    return this.datos.cupon;
  }

  get entrega(): DatosEntrega | null {
    this.revisarCuenta();
    return this.datos.entrega;
  }

  get piezas(): number {
    return this.items.reduce((suma, item) => suma + item.cantidad, 0);
  }

  agregar(producto: Producto, cantidad: number = 1): string {
    const disponibles = producto.disponibles ?? 0;
    const existente = this.items.find(i => i.id_producto === producto.id_producto);
    const actual = existente ? existente.cantidad : 0;

    if (disponibles <= 0) {
      return 'Este helado está agotado por ahora';
    }
    if (actual + cantidad > disponibles) {
      return `Solo quedan ${disponibles} piezas de ${producto.nombre}`;
    }

    if (existente) {
      existente.cantidad += cantidad;
      existente.disponibles = disponibles;
      existente.imagen = producto.imagen ?? null;
    } else {
      this.datos.items.push({
        id_producto: producto.id_producto!,
        nombre: producto.nombre,
        tipo: producto.tipo,
        precio: Number(producto.precio),
        cantidad: cantidad,
        disponibles: disponibles,
        imagen: producto.imagen ?? null
      });
    }
    this.guardar();
    return '';
  }

  cambiarCantidad(id_producto: number, cantidad: number): void {
    const item = this.items.find(i => i.id_producto === id_producto);
    if (!item) { return; }
    if (cantidad <= 0) {
      this.quitar(id_producto);
      return;
    }
    item.cantidad = Math.min(cantidad, item.disponibles);
    this.guardar();
  }

  quitar(id_producto: number): void {
    this.datos.items = this.items.filter(i => i.id_producto !== id_producto);
    this.guardar();
  }

  aplicarCupon(codigo: string): void {
    this.revisarCuenta();
    this.datos.cupon = codigo.trim().toUpperCase();
    this.guardar();
  }

  guardarEntrega(datos: DatosEntrega): void {
    this.revisarCuenta();
    this.datos.entrega = datos;
    this.guardar();
  }

  /** Lo que se manda a Flask (solo id y cantidad; los precios los pone el servidor) */
  get itemsParaApi(): { id_producto: number; cantidad: number }[] {
    return this.items.map(i => ({ id_producto: i.id_producto, cantidad: i.cantidad }));
  }

  /** Después de comprar se vacían los helados; los datos de entrega se quedan si pidió guardarlos */
  vaciar(): void {
    this.revisarCuenta();
    this.datos.items = [];
    this.datos.cupon = '';
    if (this.datos.entrega && !this.datos.entrega.guardar_direccion) {
      this.datos.entrega = null;
    }
    this.guardar();
  }

  // ---------- Un carrito por cuenta ----------

  private claveDe(id: number): string {
    return `${this.prefijo}_${id || 'invitado'}`;
  }

  private leer(clave: string): DatosCarrito {
    try {
      const guardado = JSON.parse(localStorage.getItem(clave) || '{}');
      return { items: guardado.items || [], cupon: guardado.cupon || '', entrega: guardado.entrega || null };
    } catch {
      return { items: [], cupon: '', entrega: null };
    }
  }

  private guardar(): void {
    try {
      localStorage.setItem(this.claveCargada, JSON.stringify(this.datos));
    } catch { }
  }

  /** Si cambió la sesión (entró, salió o cambió de cuenta) se carga el carrito de esa cuenta */
  private revisarCuenta(): void {
    const clave = this.claveDe(this.sesion.id);
    if (clave === this.claveCargada) { return; }

    this.datos = this.leer(clave);
    this.claveCargada = clave;

    // Al iniciar sesión, lo que agregó como invitado se pasa a su carrito
    const invitado = this.claveDe(0);
    if (clave !== invitado) {
      const deInvitado = this.leer(invitado);
      if (deInvitado.items.length > 0) {
        for (const item of deInvitado.items) {
          const existente = this.datos.items.find(i => i.id_producto === item.id_producto);
          if (existente) {
            existente.cantidad = Math.min(existente.cantidad + item.cantidad, item.disponibles);
            existente.disponibles = item.disponibles;
          } else {
            this.datos.items.push(item);
          }
        }
        if (!this.datos.cupon) {
          this.datos.cupon = deInvitado.cupon;
        }
        try { localStorage.removeItem(invitado); } catch { }
        this.guardar();
      }
    }
  }
}
