import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AdminService } from '../admin.service';
import { AvisosService } from '../../core/avisos.service';
import { Orden } from '../../core/modelos';
import { IconoHelado } from '../../shared/icono-helado';
import { Icono } from '../../shared/icono';
import { Pestanas, PESTANAS_PRODUCCION } from '../../shared/pestanas';
import { Paginacion, TablaBuscar, TablaPaginas } from '../../shared/paginacion';

@Component({
  selector: 'app-en-proceso',
  imports: [CurrencyPipe, DatePipe, FormsModule, RouterLink, IconoHelado, Icono, Pestanas, TablaBuscar, TablaPaginas],
  templateUrl: './en-proceso.html',
})
export class EnProceso implements OnInit {

  tablaTerminadas = new Paginacion<Orden>(o => [o.codigo_lote, o.producto, o.responsable]);

  pestanas = PESTANAS_PRODUCCION;
  ordenes: Orden[] = [];
  terminadas: Orden[] = [];
  etapas = ['Mezcla', 'Llenado', 'Congelando', 'Desmoldando'];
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
    this.admin.getOrdenes('En proceso').subscribe({
      next: (respuesta) => {
        this.ordenes = respuesta.ordenes;
        this.cargando = false;
        this.cdr.detectChanges();
      },
      error: (error) => {
        this.cargando = false;
        this.avisos.error(error, 'No se pudieron cargar las órdenes');
        this.cdr.detectChanges();
      }
    });
    this.admin.getOrdenes('Terminada').subscribe({
      next: (respuesta) => {
        this.terminadas = respuesta.ordenes.slice(0, 8);
        this.cdr.detectChanges();
      }
    });
  }

  tiempo(orden: Orden): string {
    const m = orden.minutos_restantes;
    if (m <= 0) { return 'listo para terminar'; }
    if (m < 60) { return `faltan ${m} min`; }
    return `faltan ${Math.floor(m / 60)} h${m % 60 ? ' ' + (m % 60) + ' min' : ''}`;
  }

  cambiarEtapa(orden: Orden): void {
    this.admin.cambiarEtapa(orden.id_orden, orden.etapa).subscribe({
      next: () => this.avisos.exito(`${orden.codigo_lote}: ${orden.etapa}`),
      error: (error) => this.avisos.error(error)
    });
  }
}
