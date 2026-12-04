import { Component, Input } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { ResumenCarrito } from '../core/modelos';
import { IconoHelado } from '../shared/icono-helado';

/** Caja "Resumen del pedido" (fondo menta) que se repite en Carrito, Entrega y Pago */
@Component({
  selector: 'app-resumen-pedido',
  imports: [CurrencyPipe, IconoHelado],
  template: `
    <div class="rounded-2xl bg-menta-100 p-6">
      <h2 class="text-xl font-bold mb-4">Resumen del pedido</h2>
      @if (resumen) {
        <ul class="space-y-3">
          @for (linea of resumen.lineas; track linea.id_producto) {
            <li class="flex items-center gap-3 text-sm">
              <app-icono-helado [tipo]="linea.tipo" [imagen]="linea.imagen" [tam]="20" class="w-10 h-10 shrink-0 [&>div]:!bg-white"></app-icono-helado>
              <span class="flex-1">{{ linea.cantidad }} × {{ linea.nombre }}</span>
              <span class="font-bold">{{ linea.subtotal | currency:'MXN':'symbol-narrow' }}</span>
            </li>
          }
        </ul>
        <dl class="mt-5 pt-4 border-t border-menta-300 space-y-2 text-sm">
          <div class="flex justify-between"><dt>Subtotal</dt><dd class="font-semibold">{{ resumen.subtotal | currency:'MXN':'symbol-narrow' }}</dd></div>
          @if (resumen.cupon && resumen.descuento > 0) {
            <div class="flex justify-between"><dt>Cupón {{ resumen.cupon.codigo }}</dt><dd class="font-semibold">-{{ resumen.descuento | currency:'MXN':'symbol-narrow' }}</dd></div>
          }
          <div class="flex justify-between"><dt>Envío</dt><dd class="font-semibold">{{ resumen.envio > 0 ? (resumen.envio | currency:'MXN':'symbol-narrow') : 'Gratis' }}</dd></div>
          <div class="flex justify-between items-baseline pt-2">
            <dt class="text-lg font-bold">Total</dt>
            <dd class="text-3xl font-extrabold">{{ resumen.total | currency:'MXN':'symbol-narrow' }}</dd>
          </div>
        </dl>
      } @else {
        <div class="h-40 rounded-xl bg-white/50 animate-pulse"></div>
      }
      <ng-content></ng-content>
    </div>
  `,
})
export class ResumenPedido {
  @Input() resumen: ResumenCarrito | null = null;
}
