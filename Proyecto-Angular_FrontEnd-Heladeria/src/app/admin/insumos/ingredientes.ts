import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AdminService } from '../admin.service';
import { AvisosService } from '../../core/avisos.service';
import { Insumo } from '../../core/modelos';
import { EstadoColorPipe } from '../../shared/estado.pipe';
import { Icono } from '../../shared/icono';
import { Pestanas, PESTANAS_INGREDIENTES } from '../../shared/pestanas';
import { Paginacion, TablaBuscar, TablaPaginas } from '../../shared/paginacion';

@Component({
  selector: 'app-ingredientes',
  imports: [DecimalPipe, FormsModule, RouterLink, EstadoColorPipe, Icono, Pestanas, TablaBuscar, TablaPaginas],
  templateUrl: './ingredientes.html',
})
export class Ingredientes implements OnInit {

  tabla = new Paginacion<Insumo>(i => [i.nombre, i.unidad, i.estado_stock]);

  pestanas = PESTANAS_INGREDIENTES;
  ingredientes: Insumo[] = [];
  resumen = { total: 0, stock_bajo: 0, cerca_minimo: 0, por_caducar: 0 };
  q: string = '';
  estado: string = '';
  cargando: boolean = true;

  constructor(
    private admin: AdminService,
    private avisos: AvisosService,
    private cdr: ChangeDetectorRef
  ) { }

  ngOnInit(): void {
    this.admin.getResumenInsumos('ingrediente').subscribe({
      next: (respuesta) => {
        this.resumen = respuesta.resumen;
        this.cdr.detectChanges();
      }
    });
    this.cargar();
  }

  cargar(): void {
    this.admin.getInsumos({ tipo: 'ingrediente', q: this.q, estado: this.estado }).subscribe({
      next: (respuesta) => {
        this.ingredientes = respuesta.insumos;
        this.cargando = false;
        this.cdr.detectChanges();
      },
      error: (error) => {
        this.cargando = false;
        this.avisos.error(error, 'No se pudo cargar el inventario');
        this.cdr.detectChanges();
      }
    });
  }

  eliminar(insumo: Insumo): void {
    if (!confirm(`¿Eliminar ${insumo.nombre}? Si ya tiene historial, solo se desactivará.`)) { return; }
    this.admin.eliminarInsumo(insumo.id_insumo!).subscribe({
      next: (respuesta) => {
        this.avisos.exito(respuesta.mensaje);
        this.cargar();
      },
      error: (error) => this.avisos.error(error)
    });
  }
}
