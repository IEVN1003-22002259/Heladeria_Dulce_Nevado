import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { AdminService } from '../admin.service';
import { AvisosService } from '../../core/avisos.service';
import { LoteProducto } from '../../core/modelos';
import { EstadoColorPipe } from '../../shared/estado.pipe';
import { IconoHelado } from '../../shared/icono-helado';
import { Icono } from '../../shared/icono';
import { Pestanas, PESTANAS_TERMINADO } from '../../shared/pestanas';
import { Paginacion, TablaBuscar, TablaPaginas } from '../../shared/paginacion';

@Component({
  selector: 'app-stock-listo',
  imports: [DatePipe, RouterLink, EstadoColorPipe, IconoHelado, Icono, Pestanas, TablaBuscar, TablaPaginas],
  template: `
    <div class="flex flex-wrap items-start justify-between gap-4 mb-4">
      <div>
        <h1 class="titulo">Producto terminado</h1>
        <p class="subtitulo">Helados listos en congelador</p>
      </div>
      <a routerLink="/admin/mermas" class="btn-rosa"><app-icono nombre="basura" [tam]="16"></app-icono> Registrar merma</a>
    </div>

    <app-pestanas [pestanas]="pestanas"></app-pestanas>

    <div class="grid grid-cols-2 md:grid-cols-5 gap-3 mb-6">
      @for (t of porTipo; track t.tipo; let i = $index) {
        <button type="button" class="tarjeta p-4 text-left hover:shadow-md transition" [class.ring-2]="tipo === t.tipo" [class.ring-rosa-300]="tipo === t.tipo"
                (click)="filtrar(t.tipo)">
          <div class="flex items-center gap-3">
            <app-icono-helado [tipo]="t.tipo" [indice]="i" [tam]="20" class="w-10 h-10"></app-icono-helado>
            <div><p class="text-sm font-semibold">{{ t.tipo }}</p><p class="text-2xl font-extrabold">{{ t.piezas }}</p></div>
          </div>
        </button>
      }
    </div>

    <div class="tarjeta">
      <app-tabla-buscar [tabla]="tabla" placeholder="Buscar producto, lote o congelador..."></app-tabla-buscar>
      <div class="overflow-x-auto">
      <table class="tabla">
        <thead><tr><th>Producto</th><th>Lote</th><th class="text-right">Piezas</th><th>Ubicación</th><th>Caduca</th><th>Estado</th></tr></thead>
        <tbody>
          @for (lote of tabla.de(lotes); track lote.id_lote_producto) {
            <tr>
              <td class="font-semibold">{{ lote.producto }}</td>
              <td>{{ lote.codigo_lote }}</td>
              <td class="text-right font-bold">{{ lote.piezas }}</td>
              <td>{{ lote.ubicacion || '—' }}</td>
              <td>{{ lote.fecha_caducidad | date:'dd/MM/yyyy' }}</td>
              <td><span [class]="lote.estado | estadoColor">{{ lote.estado }}</span></td>
            </tr>
          } @empty {
            <tr><td colspan="6" class="text-center text-gray-500 py-10">No hay piezas en congelador</td></tr>
          }
        </tbody>
      </table>
      </div>
      <app-tabla-paginas [tabla]="tabla"></app-tabla-paginas>
    </div>
  `,
})
export class StockListo implements OnInit {

  tabla = new Paginacion<LoteProducto>(l => [l.producto, l.codigo_lote, l.ubicacion, l.estado, l.tipo]);

  pestanas = PESTANAS_TERMINADO;
  lotes: LoteProducto[] = [];
  porTipo: { tipo: string; piezas: number }[] = [];
  tipo: string = '';

  constructor(
    private admin: AdminService,
    private avisos: AvisosService,
    private cdr: ChangeDetectorRef
  ) { }

  ngOnInit(): void {
    this.cargar();
  }

  cargar(): void {
    this.admin.getProductoTerminado(this.tipo).subscribe({
      next: (respuesta) => {
        this.lotes = respuesta.lotes;
        this.porTipo = respuesta.por_tipo;
        this.cdr.detectChanges();
      },
      error: (error) => this.avisos.error(error, 'No se pudo cargar el producto terminado')
    });
  }

  filtrar(tipo: string): void {
    this.tipo = this.tipo === tipo ? '' : tipo;
    this.cargar();
  }
}
