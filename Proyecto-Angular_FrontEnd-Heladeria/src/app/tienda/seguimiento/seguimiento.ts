import { ChangeDetectorRef, Component, Input, OnChanges, OnDestroy } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { TiendaService } from '../tienda.service';
import { SesionService } from '../../core/sesion.service';
import { AvisosService } from '../../core/avisos.service';
import { Pedido } from '../../core/modelos';
import { EstadoColorPipe } from '../../shared/estado.pipe';
import { Icono } from '../../shared/icono';
import { SubirComprobante } from '../subir-comprobante';

@Component({
  selector: 'app-seguimiento',
  imports: [CurrencyPipe, DatePipe, RouterLink, EstadoColorPipe, Icono, SubirComprobante],
  templateUrl: './seguimiento.html',
})
export class Seguimiento implements OnChanges, OnDestroy {

  @Input() id: string = '';
  pedido: Pedido | null = null;
  private temporizador: any = null;

  constructor(
    private tienda: TiendaService,
    private sesion: SesionService,
    private avisos: AvisosService,
    private cdr: ChangeDetectorRef
  ) { }

  ngOnChanges(): void {
    this.cargar();
    // Se actualiza solo cada 30 segundos mientras la pantalla está abierta
    clearInterval(this.temporizador);
    this.temporizador = setInterval(() => this.cargar(), 30000);
  }

  ngOnDestroy(): void {
    clearInterval(this.temporizador);
  }

  cargar(): void {
    this.tienda.getPedido(Number(this.id)).subscribe({
      next: (respuesta) => {
        this.pedido = respuesta.pedido;
        this.cdr.detectChanges();
      },
      error: (error) => this.avisos.error(error, 'No se encontró el pedido')
    });
  }

  /** Los 4 pasos de la barra de seguimiento */
  get pasos(): { estado: string; texto: string; hora: string | null }[] {
    if (!this.pedido) { return []; }
    const tercero = this.pedido.tipo_entrega === 'domicilio' ? 'En camino' : 'Listo para recoger';
    return ['Recibido', 'En preparación', tercero, 'Entregado'].map(estado => {
      const registro = this.pedido!.historial?.find(h => h.estado === estado);
      return { estado, texto: estado, hora: registro ? registro.fecha : null };
    });
  }

  get pasoActual(): number {
    if (!this.pedido) { return 0; }
    return this.pasos.reduce((ultimo, paso, i) => paso.hora ? i + 1 : ultimo, 0);
  }

  get puedeCancelar(): boolean {
    return !!this.pedido && ['Pendiente de pago', 'Pago por verificar', 'Recibido'].includes(this.pedido.estado);
  }

  cancelar(): void {
    if (!this.pedido || !confirm('¿Seguro que quieres cancelar el pedido #' + this.pedido.numero + '?')) { return; }
    this.tienda.cancelarPedido(this.pedido.id_pedido, this.sesion.id).subscribe({
      next: (respuesta) => {
        this.avisos.exito(respuesta.mensaje);
        this.cargar();
      },
      error: (error) => this.avisos.error(error, 'No se pudo cancelar')
    });
  }
}
