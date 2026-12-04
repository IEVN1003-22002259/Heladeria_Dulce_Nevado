import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AdminService } from '../admin.service';
import { SesionService } from '../../core/sesion.service';
import { AvisosService } from '../../core/avisos.service';
import { Insumo } from '../../core/modelos';
import { Pestanas, PESTANAS_INGREDIENTES } from '../../shared/pestanas';
import { Paginacion, TablaBuscar, TablaPaginas } from '../../shared/paginacion';

@Component({
  selector: 'app-ajuste-stock',
  imports: [DatePipe, DecimalPipe, FormsModule, Pestanas, TablaBuscar, TablaPaginas],
  templateUrl: './ajuste.html',
})
export class AjusteStock implements OnInit {

  tablaAjustes = new Paginacion<any>(a => [a.insumo, a.motivo, a.tipo, a.fecha]);

  pestanas = PESTANAS_INGREDIENTES;
  insumos: Insumo[] = [];
  ajustes: any[] = [];

  id_insumo: number | null = null;
  tipo: 'salida' | 'entrada' = 'salida';
  cantidad: number = 0;
  motivo: string = 'Conteo físico';
  comentario: string = '';
  fecha_caducidad: string = '';
  guardando: boolean = false;

  motivos = ['Conteo físico', 'Error de captura', 'Derrame o rotura', 'Uso interno', 'Devolución', 'Otro'];

  constructor(
    private admin: AdminService,
    private sesion: SesionService,
    private avisos: AvisosService,
    private cdr: ChangeDetectorRef
  ) { }

  ngOnInit(): void {
    this.cargar();
  }

  cargar(): void {
    this.admin.getInsumos().subscribe({
      next: (respuesta) => {
        this.insumos = respuesta.insumos;
        this.cdr.detectChanges();
      }
    });
    this.admin.getAjustes().subscribe({
      next: (respuesta) => {
        this.ajustes = respuesta.ajustes;
        this.cdr.detectChanges();
      }
    });
  }

  get insumo(): Insumo | undefined {
    return this.insumos.find(i => i.id_insumo === this.id_insumo);
  }

  get nuevaExistencia(): number {
    const actual = this.insumo?.existencia ?? 0;
    const cantidad = Number(this.cantidad) || 0;
    return Math.round((this.tipo === 'salida' ? actual - cantidad : actual + cantidad) * 1000) / 1000;
  }

  guardar(): void {
    if (!this.id_insumo || !(this.cantidad > 0)) {
      this.avisos.error('Elige el insumo y una cantidad mayor a 0');
      return;
    }
    if (this.nuevaExistencia < 0) {
      this.avisos.error('No puedes restar más de lo que hay en el sistema');
      return;
    }
    this.guardando = true;
    this.admin.registrarAjuste({
      id_insumo: this.id_insumo, tipo: this.tipo, cantidad: this.cantidad, motivo: this.motivo,
      comentario: this.comentario, fecha_caducidad: this.fecha_caducidad || null, id_usuario: this.sesion.id
    }).subscribe({
      next: (respuesta) => {
        this.avisos.exito(respuesta.mensaje);
        this.cantidad = 0;
        this.comentario = '';
        this.guardando = false;
        this.cargar();
      },
      error: (error) => {
        this.guardando = false;
        this.avisos.error(error, 'No se pudo guardar el ajuste');
        this.cdr.detectChanges();
      }
    });
  }
}
