import { Component, Input } from '@angular/core';

/** Indicador de pasos del checkout: 1 Carrito · 2 Entrega · 3 Pago · 4 Confirmación */
@Component({
  selector: 'app-pasos-compra',
  template: `
    <ol class="grid grid-cols-4 gap-2 mb-6">
      @for (paso of pasos; track paso; let i = $index) {
        <li class="flex items-center gap-2 text-sm font-semibold" [class.text-gray-400]="i + 1 > actual">
          <span class="w-8 h-8 shrink-0 rounded-full flex items-center justify-center"
                [class.bg-rosa-400]="i + 1 === actual"
                [class.bg-menta-400]="i + 1 < actual"
                [class.bg-gray-200]="i + 1 > actual">{{ i + 1 < actual ? '✓' : i + 1 }}</span>
          <span class="hidden sm:inline">{{ paso }}</span>
        </li>
      }
    </ol>
  `,
})
export class PasosCompra {
  @Input() actual: number = 1;
  pasos = ['Carrito', 'Entrega', 'Pago', 'Confirmación'];
}
