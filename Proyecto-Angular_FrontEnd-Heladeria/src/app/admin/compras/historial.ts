import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AdminService } from '../admin.service';
import { AvisosService } from '../../core/avisos.service';
import { Compra } from '../../core/modelos';
import { EstadoColorPipe } from '../../shared/estado.pipe';
import { Icono } from '../../shared/icono';
import { fechaLocal, inicioDeMes } from '../../core/fechas';
import { Paginacion, TablaBuscar, TablaPaginas } from '../../shared/paginacion';

@Component({
  selector: 'app-historial-compras',
  imports: [CurrencyPipe, DatePipe, FormsModule, RouterLink, EstadoColorPipe, Icono, TablaBuscar, TablaPaginas],
  templateUrl: './historial.html',
})
export class HistorialCompras implements OnInit {

  tabla = new Paginacion<Compra>(c => [c.folio, c.proveedor, c.estado, c.total]);

  compras: Compra[] = [];
  resumen: any = null;
  filtros = { q: '', desde: '', hasta: '', estado: '' };
  abierta: Compra | null = null;
  cargando: boolean = true;
  estados = ['Borrador', 'En camino', 'Recibida', 'Recibida parcial', 'Cancelada'];

  constructor(
    private admin: AdminService,
    private avisos: AvisosService,
    private cdr: ChangeDetectorRef
  ) {
    this.filtros.desde = inicioDeMes();
    this.filtros.hasta = fechaLocal();
  }

  ngOnInit(): void {
    this.admin.getResumenCompras().subscribe({
      next: (respuesta) => {
        this.resumen = respuesta.resumen;
        this.cdr.detectChanges();
      }
    });
    this.cargar();
  }

  cargar(): void {
    this.admin.getCompras(this.filtros).subscribe({
      next: (respuesta) => {
        this.compras = respuesta.compras;
        this.cargando = false;
        this.cdr.detectChanges();
      },
      error: (error) => {
        this.cargando = false;
        this.avisos.error(error, 'No se pudieron cargar las compras');
        this.cdr.detectChanges();
      }
    });
  }

  ver(compra: Compra): void {
    if (this.abierta?.id_compra === compra.id_compra) {
      this.abierta = null;
      return;
    }
    this.admin.getCompra(compra.id_compra).subscribe({
      next: (respuesta) => {
        this.abierta = respuesta.compra;
        this.cdr.detectChanges();
      }
    });
  }

  cancelar(compra: Compra): void {
    if (!confirm(`¿Cancelar la compra ${compra.folio}?`)) { return; }
    this.admin.cambiarEstadoCompra(compra.id_compra, 'Cancelada').subscribe({
      next: (respuesta) => {
        this.avisos.exito(respuesta.mensaje);
        this.cargar();
      },
      error: (error) => this.avisos.error(error)
    });
  }
}
