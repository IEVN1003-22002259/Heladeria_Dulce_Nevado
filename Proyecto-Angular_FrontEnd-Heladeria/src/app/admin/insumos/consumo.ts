import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AdminService } from '../admin.service';
import { SesionService } from '../../core/sesion.service';
import { AvisosService } from '../../core/avisos.service';
import { Insumo, Orden } from '../../core/modelos';
import { Icono } from '../../shared/icono';
import { Pestanas, PESTANAS_EMPAQUES } from '../../shared/pestanas';
import { Paginacion, TablaBuscar, TablaPaginas } from '../../shared/paginacion';

interface Regla {
  tipo_producto: string;
  descripcion: string;
  empaques: { id_insumo: number; empaque: string; cantidad_por_pieza: number }[];
}

@Component({
  selector: 'app-consumo-empaques',
  imports: [DatePipe, FormsModule, Icono, Pestanas, TablaBuscar, TablaPaginas],
  templateUrl: './consumo.html',
})
export class ConsumoEmpaques implements OnInit {

  tablaConsumo = new Paginacion<Orden>(o => [o.codigo_lote, o.producto, (o as any).empaques_texto]);

  pestanas = PESTANAS_EMPAQUES;
  reglas: Regla[] = [];
  consumo: Orden[] = [];
  empaquesDisponibles: Insumo[] = [];

  editando: Regla | null = null;
  borrador: { id_insumo: number | null; cantidad_por_pieza: number }[] = [];

  constructor(
    private admin: AdminService,
    public sesion: SesionService,
    private avisos: AvisosService,
    private cdr: ChangeDetectorRef
  ) { }

  ngOnInit(): void {
    this.cargarReglas();
    this.admin.getConsumoEmpaques().subscribe({
      next: (respuesta) => {
        this.consumo = respuesta.consumo;
        this.cdr.detectChanges();
      }
    });
    this.admin.getInsumos({ tipo: 'empaque' }).subscribe({
      next: (respuesta) => {
        this.empaquesDisponibles = respuesta.insumos;
        this.cdr.detectChanges();
      }
    });
  }

  cargarReglas(): void {
    this.admin.getReglasEmpaque().subscribe({
      next: (respuesta) => {
        this.reglas = respuesta.reglas;
        this.cdr.detectChanges();
      },
      error: (error) => this.avisos.error(error, 'No se pudieron cargar las reglas')
    });
  }

  editar(regla: Regla): void {
    this.editando = regla;
    this.borrador = regla.empaques.map(e => ({ id_insumo: e.id_insumo, cantidad_por_pieza: e.cantidad_por_pieza }));
  }

  agregarFila(): void {
    this.borrador.push({ id_insumo: null, cantidad_por_pieza: 1 });
  }

  guardar(): void {
    if (!this.editando) { return; }
    const empaques = this.borrador.filter(b => b.id_insumo && b.cantidad_por_pieza > 0);
    this.admin.guardarReglasEmpaque(this.editando.tipo_producto, empaques).subscribe({
      next: (respuesta) => {
        this.avisos.exito(respuesta.mensaje);
        this.editando = null;
        this.cargarReglas();
      },
      error: (error) => this.avisos.error(error)
    });
  }
}
