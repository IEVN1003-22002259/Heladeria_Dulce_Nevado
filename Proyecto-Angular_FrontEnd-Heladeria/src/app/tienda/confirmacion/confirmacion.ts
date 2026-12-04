import { ChangeDetectorRef, Component, Input, OnChanges } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { TiendaService } from '../tienda.service';
import { AvisosService } from '../../core/avisos.service';
import { Pedido } from '../../core/modelos';
import { PasosCompra } from '../../shared/pasos-compra';
import { Icono } from '../../shared/icono';
import { SubirComprobante } from '../subir-comprobante';

@Component({
  selector: 'app-confirmacion',
  imports: [CurrencyPipe, DatePipe, RouterLink, PasosCompra, Icono, SubirComprobante],
  templateUrl: './confirmacion.html',
})
export class Confirmacion implements OnChanges {

  @Input() id: string = '';
  pedido: Pedido | null = null;

  nombresMetodo: Record<string, string> = { tarjeta: 'Tarjeta', efectivo: 'Efectivo al recoger', ticket: 'Ticket (depósito)' };

  constructor(
    private tienda: TiendaService,
    private avisos: AvisosService,
    private cdr: ChangeDetectorRef
  ) { }

  ngOnChanges(): void {
    this.cargar();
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

  get descuentoYEnvio(): number {
    return this.pedido ? (this.pedido.envio || 0) - (this.pedido.descuento || 0) : 0;
  }

  descargarTicket(): void {
    window.print();
  }
}
