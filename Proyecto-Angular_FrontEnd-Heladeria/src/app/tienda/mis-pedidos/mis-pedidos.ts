import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { TiendaService } from '../tienda.service';
import { SesionService } from '../../core/sesion.service';
import { CarritoService } from '../../core/carrito.service';
import { AvisosService } from '../../core/avisos.service';
import { LimiteEfectivo, Pedido } from '../../core/modelos';
import { EstadoColorPipe } from '../../shared/estado.pipe';
import { Paginacion, TablaBuscar, TablaPaginas } from '../../shared/paginacion';

@Component({
  selector: 'app-mis-pedidos',
  imports: [CurrencyPipe, DatePipe, FormsModule, RouterLink, EstadoColorPipe, TablaBuscar, TablaPaginas],
  templateUrl: './mis-pedidos.html',
})
export class MisPedidos implements OnInit {

  tabla = new Paginacion<Pedido>(p => [p.numero, p.productos, p.estado, p.total, p.fecha]);

  pedidos: Pedido[] = [];
  estadisticas: { pedidos_realizados: number; total_gastado: number; sabor_favorito: string; efectivo: LimiteEfectivo } | null = null;
  busqueda: string = '';
  meses: number = 3;
  cargando: boolean = true;

  constructor(
    private tienda: TiendaService,
    public sesion: SesionService,
    private carrito: CarritoService,
    private avisos: AvisosService,
    private router: Router,
    private cdr: ChangeDetectorRef
  ) { }

  ngOnInit(): void {
    this.cargar();
  }

  cargar(): void {
    this.cargando = true;
    this.tienda.getMisPedidos(this.sesion.id, this.meses).subscribe({
      next: (respuesta) => {
        this.pedidos = respuesta.pedidos;
        this.estadisticas = respuesta.estadisticas;
        this.cargando = false;
        this.cdr.detectChanges();
      },
      error: (error) => {
        this.cargando = false;
        this.avisos.error(error, 'No se pudieron cargar tus pedidos');
        this.cdr.detectChanges();
      }
    });
  }

  get filtrados(): Pedido[] {
    const texto = this.busqueda.replace('#', '').trim();
    return texto ? this.pedidos.filter(p => p.numero.includes(texto)) : this.pedidos;
  }

  get efectivo(): LimiteEfectivo | null {
    return this.estadisticas ? this.estadisticas.efectivo : null;
  }

  /** Agrega otra vez al carrito los mismos helados de un pedido anterior */
  volverAPedir(pedido: Pedido): void {
    this.tienda.getPedido(pedido.id_pedido).subscribe({
      next: (respuesta) => {
        const detalle: Pedido['detalle'] = respuesta.pedido.detalle || [];
        forkJoin(detalle!.map(linea => this.tienda.getProducto(linea.id_producto))).subscribe({
          next: (productos) => {
            const sinStock: string[] = [];
            productos.forEach((r: any, i: number) => {
              const error = this.carrito.agregar(r.producto, detalle![i].cantidad);
              if (error) { sinStock.push(r.producto.nombre); }
            });
            if (sinStock.length) {
              this.avisos.info('No hay suficientes piezas de: ' + sinStock.join(', '));
            }
            this.router.navigate(['/carrito']);
          },
          error: (error) => this.avisos.error(error, 'Algún helado ya no está disponible')
        });
      },
      error: (error) => this.avisos.error(error)
    });
  }
}
