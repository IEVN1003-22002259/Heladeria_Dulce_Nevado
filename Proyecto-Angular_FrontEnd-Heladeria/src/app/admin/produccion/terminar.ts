import { ChangeDetectorRef, Component, Input, OnChanges } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AdminService } from '../admin.service';
import { SesionService } from '../../core/sesion.service';
import { AvisosService } from '../../core/avisos.service';
import { Congelador, Orden } from '../../core/modelos';
import { Icono } from '../../shared/icono';

@Component({
  selector: 'app-terminar-lote',
  imports: [DatePipe, FormsModule, RouterLink, Icono],
  templateUrl: './terminar.html',
})
export class TerminarLote implements OnChanges {

  @Input() id: string = '';
  orden: Orden | null = null;
  congeladores: Congelador[] = [];

  piezas_buenas: number = 0;
  fecha_caducidad: string = '';
  id_congelador: number | null = null;
  observaciones: string = '';
  guardando: boolean = false;

  constructor(
    private admin: AdminService,
    private sesion: SesionService,
    private avisos: AvisosService,
    private router: Router,
    private cdr: ChangeDetectorRef
  ) { }

  ngOnChanges(): void {
    this.admin.getCongeladores().subscribe({
      next: (respuesta) => {
        this.congeladores = respuesta.congeladores;
        this.cdr.detectChanges();
      }
    });
    this.admin.getOrden(Number(this.id)).subscribe({
      next: (respuesta) => {
        this.orden = respuesta.orden;
        this.piezas_buenas = this.orden!.piezas_planeadas;
        this.fecha_caducidad = this.orden!.fecha_caducidad_sugerida || '';
        this.id_congelador = this.orden!.id_congelador || null;
        this.cdr.detectChanges();
      },
      error: (error) => this.avisos.error(error, 'No se encontró la orden')
    });
  }

  get defectuosas(): number {
    return this.orden ? Math.max(0, this.orden.piezas_planeadas - (Number(this.piezas_buenas) || 0)) : 0;
  }

  terminar(): void {
    if (!this.orden) { return; }
    if (this.piezas_buenas < 0 || this.piezas_buenas > this.orden.piezas_planeadas) {
      this.avisos.error(`Las piezas buenas deben estar entre 0 y ${this.orden.piezas_planeadas}`);
      return;
    }
    if (!this.id_congelador || !this.fecha_caducidad) {
      this.avisos.error('Elige el congelador y la fecha de caducidad');
      return;
    }
    this.guardando = true;
    this.admin.terminarLote(this.orden.id_orden, {
      piezas_buenas: this.piezas_buenas, piezas_defectuosas: this.defectuosas,
      fecha_caducidad: this.fecha_caducidad, id_congelador: this.id_congelador,
      observaciones: this.observaciones, id_usuario: this.sesion.id
    }).subscribe({
      next: (respuesta) => {
        this.avisos.exito(respuesta.mensaje);
        this.router.navigate(['/admin/producto-terminado']);
      },
      error: (error) => {
        this.guardando = false;
        this.avisos.error(error, 'No se pudo terminar el lote');
        this.cdr.detectChanges();
      }
    });
  }
}
