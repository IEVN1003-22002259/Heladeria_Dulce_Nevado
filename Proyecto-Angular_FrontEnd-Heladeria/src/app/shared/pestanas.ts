import { Component, Input } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';

/** Pestañas para moverse entre las pantallas de un mismo módulo */
@Component({
  selector: 'app-pestanas',
  imports: [RouterLink, RouterLinkActive],
  template: `
    <nav class="flex flex-wrap gap-2 mb-6">
      @for (pestana of pestanas; track pestana.ruta) {
        <a [routerLink]="pestana.ruta" routerLinkActive="filtro-activo" [routerLinkActiveOptions]="{ exact: true }" class="filtro">
          {{ pestana.texto }}
        </a>
      }
    </nav>
  `,
})
export class Pestanas {
  @Input() pestanas: { texto: string; ruta: string }[] = [];
}

export const PESTANAS_INGREDIENTES = [
  { texto: 'Inventario', ruta: '/admin/ingredientes' },
  { texto: 'Caducidades', ruta: '/admin/ingredientes/caducidades' },
  { texto: 'Ajuste de stock', ruta: '/admin/ingredientes/ajuste' },
];

export const PESTANAS_EMPAQUES = [
  { texto: 'Lista de empaques', ruta: '/admin/empaques' },
  { texto: 'Stock', ruta: '/admin/empaques/stock' },
  { texto: 'Consumo por lote', ruta: '/admin/empaques/consumo' },
];

export const PESTANAS_RECETAS = [
  { texto: 'Recetas', ruta: '/admin/recetas' },
  { texto: 'Calculadora de costo', ruta: '/admin/recetas/calculadora' },
];

export const PESTANAS_PRODUCCION = [
  { texto: 'En proceso', ruta: '/admin/produccion' },
  { texto: 'Nueva orden', ruta: '/admin/produccion/nueva' },
];

export const PESTANAS_TERMINADO = [
  { texto: 'Stock listo', ruta: '/admin/producto-terminado' },
  { texto: 'Congeladores', ruta: '/admin/congeladores' },
  { texto: 'Mermas', ruta: '/admin/mermas' },
];
