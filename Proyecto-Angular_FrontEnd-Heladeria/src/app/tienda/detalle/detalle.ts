import { ChangeDetectorRef, Component, Input, OnChanges } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { TiendaService } from '../tienda.service';
import { CarritoService } from '../../core/carrito.service';
import { AvisosService } from '../../core/avisos.service';
import { Producto } from '../../core/modelos';
import { IconoHelado } from '../../shared/icono-helado';
import { Icono } from '../../shared/icono';
import { TarjetaProducto } from '../../shared/tarjeta-producto';

@Component({
  selector: 'app-detalle-helado',
  imports: [CurrencyPipe, RouterLink, IconoHelado, Icono, TarjetaProducto],
  templateUrl: './detalle.html',
})
export class DetalleHelado implements OnChanges {

  /** Viene de la ruta /tienda/producto/:id */
  @Input() id: string = '';

  producto: Producto | null = null;
  cantidad: number = 1;
  presentacion: 'individual' | 'paquete' = 'individual';

  constructor(
    private tienda: TiendaService,
    private carrito: CarritoService,
    private avisos: AvisosService,
    private cdr: ChangeDetectorRef
  ) { }

  ngOnChanges(): void {
    this.producto = null;
    this.cantidad = 1;
    this.presentacion = 'individual';
    this.tienda.getProducto(Number(this.id)).subscribe({
      next: (respuesta) => {
        this.producto = respuesta.producto;
        this.cdr.detectChanges();
      },
      error: (error) => this.avisos.error(error, 'No se encontró el helado')
    });
  }

  /** Piezas que se agregan: el paquete son 6 piezas */
  get piezas(): number {
    return this.presentacion === 'paquete' ? this.cantidad * 6 : this.cantidad;
  }

  cambiar(delta: number): void {
    this.cantidad = Math.max(1, this.cantidad + delta);
  }

  agregar(): void {
    if (!this.producto) { return; }
    const error = this.carrito.agregar(this.producto, this.piezas);
    if (error) {
      this.avisos.error(error);
    } else {
      this.avisos.exito(`${this.piezas} × ${this.producto.nombre} en tu carrito`);
    }
  }
}
