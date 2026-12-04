import { ChangeDetectorRef, Component, OnDestroy, OnInit } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AdminService } from '../admin.service';
import { AvisosService } from '../../core/avisos.service';
import { Pedido } from '../../core/modelos';
import { TiendaService } from '../../tienda/tienda.service';
import { EstadoColorPipe } from '../../shared/estado.pipe';
import { Icono } from '../../shared/icono';
import { Paginacion, TablaBuscar, TablaPaginas } from '../../shared/paginacion';

@Component({
  selector: 'app-pedidos-admin',
  imports: [CurrencyPipe, DatePipe, FormsModule, EstadoColorPipe, Icono, TablaBuscar, TablaPaginas],
  templateUrl: './pedidos.html',
})
export class PedidosAdmin implements OnInit, OnDestroy {

  tabla = new Paginacion<Pedido>(p => [p.numero, p.cliente, p.nombre_recibe, p.tipo_entrega, p.estado, p.estado_pago, p.metodo_pago, p.total]);

  pedidos: Pedido[] = [];
  resumen = { recibidos: 0, en_preparacion: 0, en_camino: 0, por_verificar: 0, entregados_hoy: 0 };
  tipoEntrega: string = '';
  verTodos: boolean = false;
  abierto: Pedido | null = null;
  repartidor: string = '';
  private temporizador: any = null;

  nombresMetodo: Record<string, string> = { tarjeta: 'Tarjeta', efectivo: 'Efectivo', ticket: 'Ticket' };

  constructor(
    private admin: AdminService,
    private tienda: TiendaService,
    private avisos: AvisosService,
    private cdr: ChangeDetectorRef
  ) { }

  ngOnInit(): void {
    this.cargar();
    // Se actualiza solo cada 30 segundos para ver pedidos nuevos
    this.temporizador = setInterval(() => this.cargar(), 30000);
  }

  ngOnDestroy(): void {
    clearInterval(this.temporizador);
  }

  cargar(): void {
    this.admin.getResumenPedidos().subscribe({
      next: (respuesta) => {
        this.resumen = respuesta.resumen;
        this.cdr.detectChanges();
      }
    });
    this.admin.getPedidos({ tipo_entrega: this.tipoEntrega, activos: this.verTodos ? '' : '1' }).subscribe({
      next: (respuesta) => {
        this.pedidos = respuesta.pedidos;
        this.cdr.detectChanges();
      },
      error: (error) => this.avisos.error(error, 'No se pudieron cargar los pedidos')
    });
  }

  filtrar(tipo: string): void {
    this.tipoEntrega = tipo;
    this.cargar();
  }

  cambiarEstado(pedido: Pedido, estado: string): void {
    if (!estado) { return; }
    if ((estado === 'Cancelado' || estado === 'No recogido') &&
      !confirm(`¿Marcar el pedido #${pedido.numero} como "${estado}"? Las piezas regresarán al inventario.`)) {
      this.cargar();
      return;
    }
    const repartidor = estado === 'En camino' ? (prompt('¿Quién lo lleva? (repartidor)', this.repartidor) || '') : '';
    if (repartidor) { this.repartidor = repartidor; }

    this.admin.cambiarEstadoPedido(pedido.id_pedido, estado, repartidor).subscribe({
      next: (respuesta) => {
        this.avisos.exito(respuesta.mensaje);
        this.cargar();
      },
      error: (error) => {
        this.avisos.error(error);
        this.cargar();
      }
    });
  }

  verificarPago(pedido: Pedido, accion: 'aprobar' | 'rechazar'): void {
    this.admin.verificarPago(pedido.id_pedido, accion).subscribe({
      next: (respuesta) => {
        this.avisos.exito(respuesta.mensaje);
        this.abierto = null;
        this.cargar();
      },
      error: (error) => this.avisos.error(error)
    });
  }

  ver(pedido: Pedido): void {
    if (this.abierto?.id_pedido === pedido.id_pedido) {
      this.abierto = null;
      return;
    }
    this.tienda.getPedido(pedido.id_pedido).subscribe({
      next: (respuesta) => {
        this.abierto = respuesta.pedido;
        this.cdr.detectChanges();
      }
    });
  }

  urlComprobante(nombre: string): string {
    return this.admin.urlComprobante(nombre);
  }

  esPdf(nombre: string | undefined): boolean {
    return !!nombre && nombre.toLowerCase().endsWith('.pdf');
  }
}
