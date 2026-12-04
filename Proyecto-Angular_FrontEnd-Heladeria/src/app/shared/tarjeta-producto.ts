import { Component, Input } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { Producto } from '../core/modelos';
import { CarritoService } from '../core/carrito.service';
import { AvisosService } from '../core/avisos.service';
import { IconoHelado } from './icono-helado';

/** Tarjeta de helado de la tienda (Más vendidos, Categorías, Buscador) */
@Component({
  selector: 'app-tarjeta-producto',
  imports: [CurrencyPipe, RouterLink, IconoHelado],
  template: `
    <div class="tarjeta p-3.5 flex flex-col h-full hover:shadow-md transition">
      <a [routerLink]="['/tienda/producto', producto.id_producto]">
        <app-icono-helado [tipo]="producto.tipo" [imagen]="producto.imagen" [alt]="producto.nombre" [indice]="indice" [tam]="44" class="h-36"></app-icono-helado>
        <h3 class="font-bold mt-3 hover:text-rosa-700">{{ producto.nombre }}</h3>
      </a>
      <p class="text-sm text-gray-500 line-clamp-1">Hecho a mano con fruta natural</p>
      <div class="flex items-center justify-between mt-2 mb-3">
        <span class="text-xl font-extrabold">{{ producto.precio | currency:'MXN':'symbol-narrow':'1.0-2' }}</span>
        @if ((producto.disponibles ?? 0) > 0) {
          <span class="chip bg-menta-100 text-menta-700">Disponible</span>
        } @else {
          <span class="chip bg-gray-100 text-gray-500">Agotado</span>
        }
      </div>
      <button type="button" class="btn-rosa w-full mt-auto" [disabled]="(producto.disponibles ?? 0) <= 0" (click)="agregar()">
        Agregar al carrito
      </button>
    </div>
  `,
  host: { class: 'block' }
})
export class TarjetaProducto {
  @Input({ required: true }) producto!: Producto;
  @Input() indice: number | null = null;

  constructor(private carrito: CarritoService, private avisos: AvisosService) { }

  agregar(): void {
    const error = this.carrito.agregar(this.producto, 1);
    if (error) {
      this.avisos.error(error);
    } else {
      this.avisos.exito(this.producto.nombre + ' se agregó al carrito');
    }
  }
}
