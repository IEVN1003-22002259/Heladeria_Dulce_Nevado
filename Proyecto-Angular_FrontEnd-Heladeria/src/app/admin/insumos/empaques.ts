import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { AdminService } from '../admin.service';
import { AvisosService } from '../../core/avisos.service';
import { Insumo } from '../../core/modelos';
import { EstadoColorPipe } from '../../shared/estado.pipe';
import { Icono } from '../../shared/icono';
import { Pestanas, PESTANAS_EMPAQUES } from '../../shared/pestanas';
import { Paginacion, TablaBuscar, TablaPaginas } from '../../shared/paginacion';

@Component({
  selector: 'app-empaques',
  imports: [DecimalPipe, RouterLink, EstadoColorPipe, Icono, Pestanas, TablaBuscar, TablaPaginas],
  template: `
    <div class="flex flex-wrap items-start justify-between gap-4 mb-4">
      <div>
        <h1 class="titulo">Inventario de empaques</h1>
        <p class="subtitulo">Material no comestible: vasitos, palitos, bolsas y etiquetas</p>
      </div>
      <a routerLink="/admin/insumos/nuevo" [queryParams]="{ tipo: 'empaque' }" class="btn-rosa"><app-icono nombre="mas" [tam]="16"></app-icono> Nuevo empaque</a>
    </div>

    <app-pestanas [pestanas]="pestanas"></app-pestanas>

    <div class="flex flex-wrap gap-2 mb-5">
      @for (cat of categorias; track cat) {
        <button type="button" class="filtro !py-2" [class.filtro-activo]="categoria === cat" (click)="categoria = cat">{{ cat || 'Todos' }}</button>
      }
    </div>

    <div class="tarjeta">
      <app-tabla-buscar [tabla]="tabla" placeholder="Buscar empaque o proveedor..."></app-tabla-buscar>
      <div class="overflow-x-auto">
      <table class="tabla">
        <thead><tr><th>Empaque</th><th>Presentación</th><th class="text-right">Existencia</th><th>Estado</th><th>Proveedor</th><th></th></tr></thead>
        <tbody>
          @for (empaque of tabla.de(filtrados); track empaque.id_insumo) {
            <tr>
              <td class="font-semibold">{{ empaque.nombre }}</td>
              <td>{{ empaque.presentacion }} ({{ empaque.piezas_por_presentacion }})</td>
              <td class="text-right">
                <b>{{ empaque.existencia_presentaciones | number:'1.0-1' }}</b>
                <span class="block text-xs text-gray-500">{{ empaque.existencia | number:'1.0-0' }} piezas</span>
              </td>
              <td><span [class]="empaque.estado_stock | estadoColor">{{ empaque.estado_stock }}</span></td>
              <td>{{ empaque.proveedor || '—' }}</td>
              <td class="text-right whitespace-nowrap space-x-1">
                <a [routerLink]="['/admin/insumos/editar', empaque.id_insumo]" class="btn-blanco !py-2 !px-3" title="Editar"><app-icono nombre="lapiz" [tam]="15"></app-icono></a>
                <button type="button" class="btn-peligro !py-2 !px-3" title="Eliminar" (click)="eliminar(empaque)"><app-icono nombre="basura" [tam]="15"></app-icono></button>
              </td>
            </tr>
          } @empty {
            <tr><td colspan="6" class="text-center text-gray-500 py-10">{{ cargando ? 'Cargando…' : 'Sin empaques' }}</td></tr>
          }
        </tbody>
      </table>
      </div>
      <app-tabla-paginas [tabla]="tabla"></app-tabla-paginas>
    </div>
  `,
})
export class Empaques implements OnInit {

  tabla = new Paginacion<Insumo>(e => [e.nombre, e.presentacion, e.estado_stock, e.proveedor, e.categoria]);

  pestanas = PESTANAS_EMPAQUES;
  empaques: Insumo[] = [];
  categorias = ['', 'Vasos', 'Palitos', 'Bolsas', 'Etiquetas', 'Conos', 'Otros'];
  categoria: string = '';
  cargando: boolean = true;

  constructor(
    private admin: AdminService,
    private avisos: AvisosService,
    private cdr: ChangeDetectorRef
  ) { }

  ngOnInit(): void {
    this.cargar();
  }

  cargar(): void {
    this.admin.getInsumos({ tipo: 'empaque' }).subscribe({
      next: (respuesta) => {
        this.empaques = respuesta.insumos;
        this.cargando = false;
        this.cdr.detectChanges();
      },
      error: (error) => {
        this.cargando = false;
        this.avisos.error(error, 'No se pudieron cargar los empaques');
        this.cdr.detectChanges();
      }
    });
  }

  get filtrados(): Insumo[] {
    return this.categoria ? this.empaques.filter(e => e.categoria === this.categoria) : this.empaques;
  }

  eliminar(empaque: Insumo): void {
    if (!confirm(`¿Eliminar ${empaque.nombre}? Si ya tiene historial, solo se desactivará.`)) { return; }
    this.admin.eliminarInsumo(empaque.id_insumo!).subscribe({
      next: (respuesta) => {
        this.avisos.exito(respuesta.mensaje);
        this.cargar();
      },
      error: (error) => this.avisos.error(error)
    });
  }
}
