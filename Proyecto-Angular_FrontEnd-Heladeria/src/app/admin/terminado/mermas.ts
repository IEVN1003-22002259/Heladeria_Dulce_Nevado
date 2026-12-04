import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { CurrencyPipe, DatePipe, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AdminService } from '../admin.service';
import { SesionService } from '../../core/sesion.service';
import { AvisosService } from '../../core/avisos.service';
import { Insumo, LoteProducto, Producto } from '../../core/modelos';
import { Grafica, opcionesDona } from '../../shared/grafica';
import { Pestanas, PESTANAS_TERMINADO } from '../../shared/pestanas';
import { Paginacion, TablaBuscar, TablaPaginas } from '../../shared/paginacion';

@Component({
  selector: 'app-mermas',
  imports: [CurrencyPipe, DatePipe, DecimalPipe, FormsModule, Grafica, Pestanas, TablaBuscar, TablaPaginas],
  templateUrl: './mermas.html',
})
export class Mermas implements OnInit {

  tablaMermas = new Paginacion<any>(m => [m.item, m.tipo, m.motivo, m.fecha]);

  pestanas = PESTANAS_TERMINADO;
  mermas: any[] = [];
  resumen: any = null;
  graficaMotivos: any = {};

  insumos: Insumo[] = [];
  productos: Producto[] = [];
  lotes: LoteProducto[] = [];

  tipo: 'Producto terminado' | 'Insumo' = 'Producto terminado';
  id_item: number | null = null;
  id_lote_producto: number | null = null;
  cantidad: number | null = null;
  motivo: string = '';
  observaciones: string = '';
  guardando: boolean = false;

  motivos = ['Caducidad', 'Rota al desmoldar', 'Se derritió', 'Mal estado', 'Derrame', 'Contaminación', 'Otro'];

  constructor(
    private admin: AdminService,
    private sesion: SesionService,
    private avisos: AvisosService,
    private cdr: ChangeDetectorRef
  ) { }

  ngOnInit(): void {
    this.cargar();
    this.admin.getInsumos().subscribe({ next: (r) => { this.insumos = r.insumos; this.cdr.detectChanges(); } });
    this.admin.getProductos().subscribe({ next: (r) => { this.productos = r.productos; this.cdr.detectChanges(); } });
    this.admin.getProductoTerminado().subscribe({ next: (r) => { this.lotes = r.lotes; this.cdr.detectChanges(); } });
  }

  cargar(): void {
    this.admin.getMermas().subscribe({
      next: (respuesta) => {
        this.mermas = respuesta.mermas;
        this.resumen = respuesta.resumen;
        this.graficaMotivos = opcionesDona(respuesta.por_motivo.map((m: any) => ({ name: m.motivo, value: m.costo })));
        this.cdr.detectChanges();
      },
      error: (error) => this.avisos.error(error, 'No se pudieron cargar las mermas')
    });
  }

  /** Lotes del producto elegido (incluye vencidos, que son los que se tiran) */
  get lotesDelProducto(): LoteProducto[] {
    return this.lotes.filter(l => l.id_producto === this.id_item);
  }

  get unidad(): string {
    if (this.tipo === 'Producto terminado') { return 'piezas'; }
    return this.insumos.find(i => i.id_insumo === this.id_item)?.unidad || '';
  }

  /** Costo aproximado para mostrar antes de guardar (Flask calcula el real por lote) */
  get costoEstimado(): number {
    const cantidad = Number(this.cantidad) || 0;
    if (this.tipo === 'Insumo') {
      return cantidad * (this.insumos.find(i => i.id_insumo === this.id_item)?.costo_referencia || 0);
    }
    const lote = this.lotes.find(l => l.id_lote_producto === this.id_lote_producto);
    return cantidad * (lote?.costo_unitario || 0);
  }

  cambiarTipo(): void {
    this.id_item = null;
    this.id_lote_producto = null;
  }

  registrar(): void {
    if (!this.id_item || !this.cantidad || this.cantidad <= 0 || !this.motivo) {
      this.avisos.error('Completa tipo, producto, cantidad y motivo');
      return;
    }
    this.guardando = true;
    this.admin.registrarMerma({
      tipo: this.tipo, id_item: this.id_item, cantidad: this.cantidad, motivo: this.motivo,
      id_lote_producto: this.tipo === 'Producto terminado' ? this.id_lote_producto : null,
      observaciones: this.observaciones, id_usuario: this.sesion.id
    }).subscribe({
      next: (respuesta) => {
        this.avisos.exito(respuesta.mensaje);
        this.cantidad = null;
        this.observaciones = '';
        this.guardando = false;
        this.cargar();
        this.admin.getProductoTerminado().subscribe({ next: (r) => { this.lotes = r.lotes; this.cdr.detectChanges(); } });
      },
      error: (error) => {
        this.guardando = false;
        this.avisos.error(error, 'No se pudo registrar la merma');
        this.cdr.detectChanges();
      }
    });
  }
}
