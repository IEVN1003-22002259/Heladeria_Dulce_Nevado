import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { AdminService } from '../admin.service';
import { SesionService } from '../../core/sesion.service';
import { AvisosService } from '../../core/avisos.service';
import { Receta, TIPOS_PRODUCTO } from '../../core/modelos';
import { IconoHelado } from '../../shared/icono-helado';
import { Icono } from '../../shared/icono';
import { Pestanas, PESTANAS_RECETAS } from '../../shared/pestanas';

@Component({
  selector: 'app-lista-recetas',
  imports: [CurrencyPipe, RouterLink, IconoHelado, Icono, Pestanas],
  template: `
    <div class="flex flex-wrap items-start justify-between gap-4 mb-4">
      <div>
        <h1 class="titulo">Recetas y costo unitario</h1>
        <p class="subtitulo">Ingredientes por sabor y cuánto cuesta cada pieza</p>
      </div>
      @if (sesion.esAdmin) {
        <a routerLink="/admin/recetas/nueva" class="btn-rosa"><app-icono nombre="mas" [tam]="16"></app-icono> Nueva receta</a>
      }
    </div>

    @if (sesion.esAdmin) { <app-pestanas [pestanas]="pestanas"></app-pestanas> }

    <div class="flex flex-wrap gap-2 mb-5">
      @for (opcion of tipos; track opcion) {
        <button type="button" class="filtro !py-2" [class.filtro-activo]="tipo === opcion" (click)="filtrar(opcion)">{{ opcion || 'Todas' }}</button>
      }
    </div>

    <div class="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
      @for (receta of recetas; track receta.id_receta; let i = $index) {
        <div class="tarjeta p-4 flex gap-4">
          <app-icono-helado [tipo]="receta.tipo" [imagen]="receta.imagen" [indice]="i" [tam]="34" class="w-20 h-20 shrink-0"></app-icono-helado>
          <div class="flex-1 min-w-0">
            <h3 class="font-bold truncate">{{ receta.nombre }}</h3>
            <p class="text-sm text-gray-500">Rinde {{ receta.rinde_piezas }} piezas</p>
            <p class="text-sm mt-1">Costo/pieza <b class="text-lg">{{ receta.costo_pieza | currency:'MXN':'symbol-narrow' }}</b></p>
            <a [routerLink]="['/admin/recetas', receta.id_receta]" class="enlace text-sm">Ver receta</a>
          </div>
        </div>
      } @empty {
        <p class="text-gray-500 col-span-full tarjeta p-8 text-center">{{ cargando ? 'Cargando…' : 'No hay recetas de este tipo' }}</p>
      }
    </div>
  `,
})
export class ListaRecetas implements OnInit {

  pestanas = PESTANAS_RECETAS;
  recetas: Receta[] = [];
  tipos = ['', ...TIPOS_PRODUCTO];
  tipo: string = '';
  cargando: boolean = true;

  constructor(
    private admin: AdminService,
    public sesion: SesionService,
    private avisos: AvisosService,
    private cdr: ChangeDetectorRef
  ) { }

  ngOnInit(): void {
    this.cargar();
  }

  cargar(): void {
    this.admin.getRecetas(this.tipo).subscribe({
      next: (respuesta) => {
        this.recetas = respuesta.recetas;
        this.cargando = false;
        this.cdr.detectChanges();
      },
      error: (error) => {
        this.cargando = false;
        this.avisos.error(error, 'No se pudieron cargar las recetas');
        this.cdr.detectChanges();
      }
    });
  }

  filtrar(tipo: string): void {
    this.tipo = tipo;
    this.cargar();
  }
}
