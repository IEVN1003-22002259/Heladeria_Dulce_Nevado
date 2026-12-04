import { ChangeDetectorRef, Component, ElementRef, Input, OnChanges, ViewChild } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AdminService } from '../admin.service';
import { SesionService } from '../../core/sesion.service';
import { AvisosService } from '../../core/avisos.service';
import { Compra } from '../../core/modelos';
import { EstadoColorPipe } from '../../shared/estado.pipe';
import { Icono } from '../../shared/icono';
import { fechaLocal } from '../../core/fechas';

interface RenglonRecepcion {
  id_detalle: number;
  insumo: string;
  unidad: string;
  tipo: string;
  pedido: number;
  recibido: number;
}

@Component({
  selector: 'app-recibir-compra',
  imports: [DatePipe, FormsModule, RouterLink, EstadoColorPipe, Icono],
  templateUrl: './recibir.html',
})
export class RecibirCompra implements OnChanges {

  @Input() id: string = '';
  @ViewChild('campoObservaciones') campoObservaciones?: ElementRef<HTMLTextAreaElement>;

  compra: Compra | null = null;
  renglones: RenglonRecepcion[] = [];
  lote_proveedor: string = '';
  fecha_caducidad: string = '';
  recibio: string = '';
  observaciones: string = '';
  guardando: boolean = false;

  constructor(
    private admin: AdminService,
    private sesion: SesionService,
    private avisos: AvisosService,
    private router: Router,
    private cdr: ChangeDetectorRef
  ) {
    this.recibio = `${this.sesion.usuario?.nombre} (${this.sesion.nombreRol.toLowerCase()})`;
    this.fecha_caducidad = fechaLocal(14);
  }

  ngOnChanges(): void {
    this.admin.getCompra(Number(this.id)).subscribe({
      next: (respuesta) => {
        this.compra = respuesta.compra;
        this.renglones = respuesta.compra.detalle.map((d: any) => ({
          id_detalle: d.id_detalle, insumo: d.insumo, unidad: d.unidad, tipo: d.tipo,
          pedido: d.cantidad, recibido: d.cantidad
        }));
        this.cdr.detectChanges();
      },
      error: (error) => this.avisos.error(error, 'No se encontró la compra')
    });
  }

  get hayIngredientes(): boolean {
    return this.renglones.some(r => r.tipo === 'ingrediente');
  }

  estadoRenglon(r: RenglonRecepcion): string {
    const faltan = Math.round((r.pedido - (r.recibido || 0)) * 1000) / 1000;
    return faltan <= 0 ? 'Completo' : 'Faltan ' + faltan;
  }

  reportarProblema(): void {
    this.avisos.info('Escribe el problema en Observaciones y registra solo lo que sí llegó.');
    this.campoObservaciones?.nativeElement.focus();
  }

  registrar(): void {
    if (this.renglones.some(r => r.recibido === null || r.recibido < 0 || r.recibido > r.pedido)) {
      this.avisos.error('Las cantidades recibidas deben estar entre 0 y lo pedido');
      return;
    }
    if (this.hayIngredientes && !this.fecha_caducidad) {
      this.avisos.error('Indica la fecha de caducidad de los ingredientes');
      return;
    }

    this.guardando = true;
    this.admin.recibirCompra(Number(this.id), {
      detalle: this.renglones.map(r => ({ id_detalle: r.id_detalle, cantidad_recibida: r.recibido })),
      lote_proveedor: this.lote_proveedor,
      fecha_caducidad: this.hayIngredientes ? this.fecha_caducidad : null,
      recibio: this.recibio,
      observaciones: this.observaciones,
      id_usuario: this.sesion.id
    }).subscribe({
      next: (respuesta) => {
        this.avisos.exito(respuesta.mensaje);
        this.router.navigate(['/admin/compras']);
      },
      error: (error) => {
        this.guardando = false;
        this.avisos.error(error, 'No se pudo registrar la entrada');
        this.cdr.detectChanges();
      }
    });
  }
}
