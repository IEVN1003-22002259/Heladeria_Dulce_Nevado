import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { AdminService } from '../admin.service';
import { AvisosService } from '../../core/avisos.service';
import { Insumo } from '../../core/modelos';
import { EstadoColorPipe } from '../../shared/estado.pipe';
import { Pestanas, PESTANAS_EMPAQUES } from '../../shared/pestanas';

@Component({
  selector: 'app-stock-empaques',
  imports: [DecimalPipe, RouterLink, EstadoColorPipe, Pestanas],
  template: `
    <div class="mb-4">
      <h1 class="titulo">Stock de empaques</h1>
      <p class="subtitulo">Nivel actual contra el mínimo de cada material</p>
    </div>

    <app-pestanas [pestanas]="pestanas"></app-pestanas>

    <div class="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
      @for (empaque of empaques; track empaque.id_insumo) {
        <div class="tarjeta p-5">
          <div class="flex items-start justify-between gap-2">
            <h3 class="font-bold text-lg">{{ empaque.nombre }}</h3>
            <span [class]="empaque.estado_stock | estadoColor">{{ empaque.estado_stock }}</span>
          </div>
          <p class="mt-3"><span class="text-3xl font-extrabold">{{ empaque.existencia_presentaciones | number:'1.0-1' }}</span>
            <span class="text-sm text-gray-500"> {{ empaque.presentacion }} ({{ empaque.piezas_por_presentacion }})</span></p>

          <!-- Barra: existencia contra 2 veces el mínimo -->
          <div class="h-2.5 rounded-full bg-gray-100 mt-3 overflow-hidden">
            <div class="h-full rounded-full transition-all" [style.width.%]="porcentaje(empaque)"
                 [class.bg-rosa-400]="empaque.estado_stock === 'Stock bajo'"
                 [class.bg-amber-400]="empaque.estado_stock === 'Cerca del mínimo'"
                 [class.bg-menta-400]="empaque.estado_stock === 'Suficiente'"></div>
          </div>

          <div class="flex items-center justify-between mt-4">
            <span class="text-sm text-gray-500">Mínimo: {{ empaque.minimo_presentaciones | number:'1.0-1' }}</span>
            <a routerLink="/admin/compras/nueva" [queryParams]="{ proveedor: empaque.id_proveedor }" class="btn-blanco !py-2">Pedir</a>
          </div>
        </div>
      }
    </div>
  `,
})
export class StockEmpaques implements OnInit {

  pestanas = PESTANAS_EMPAQUES;
  empaques: Insumo[] = [];

  constructor(
    private admin: AdminService,
    private avisos: AvisosService,
    private cdr: ChangeDetectorRef
  ) { }

  ngOnInit(): void {
    this.admin.getInsumos({ tipo: 'empaque' }).subscribe({
      next: (respuesta) => {
        this.empaques = respuesta.insumos;
        this.cdr.detectChanges();
      },
      error: (error) => this.avisos.error(error, 'No se pudo cargar el stock')
    });
  }

  porcentaje(empaque: Insumo): number {
    const tope = (empaque.stock_minimo || 1) * 2;
    return Math.min(100, Math.round(((empaque.existencia || 0) / tope) * 100));
  }
}
