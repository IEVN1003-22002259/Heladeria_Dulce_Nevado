import { ChangeDetectorRef, Component, Input, OnChanges } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { TiendaService } from '../tienda.service';
import { AvisosService } from '../../core/avisos.service';
import { Producto, TIPOS_PRODUCTO } from '../../core/modelos';
import { TarjetaProducto } from '../../shared/tarjeta-producto';

@Component({
  selector: 'app-categorias',
  imports: [FormsModule, TarjetaProducto],
  templateUrl: './categorias.html',
})
export class Categorias implements OnChanges {

  /** Viene de la ruta /tienda/categoria/:tipo */
  @Input() tipo: string = 'Paletas';

  tipos = TIPOS_PRODUCTO;
  sabores: string[] = [];
  saboresElegidos: string[] = [];
  precioMin: number | null = null;
  precioMax: number | null = null;
  orden: string = 'vendidos';

  productos: Producto[] = [];
  cargando: boolean = true;

  descripciones: Record<string, string> = {
    'Paletas': 'Refrescantes y deliciosas',
    'Bolis': 'El sabor en cada momento',
    'Troles': 'Perfectos para compartir',
    'Barquillos': 'Crujientes y únicos',
    'Sándwiches': 'Dos sabores, una sonrisa',
  };

  constructor(
    private tienda: TiendaService,
    private avisos: AvisosService,
    private router: Router,
    private cdr: ChangeDetectorRef
  ) { }

  ngOnChanges(): void {
    if (this.sabores.length === 0) {
      this.tienda.getCategorias().subscribe({
        next: (respuesta) => {
          this.sabores = respuesta.sabores;
          this.cdr.detectChanges();
        }
      });
    }
    this.cargar();
  }

  cargar(): void {
    this.cargando = true;
    this.tienda.getCatalogo({
      tipo: this.tipo,
      sabor: this.saboresElegidos.join(','),
      min: this.precioMin,
      max: this.precioMax,
      orden: this.orden
    }).subscribe({
      next: (respuesta) => {
        this.productos = respuesta.productos;
        this.cargando = false;
        this.cdr.detectChanges();
      },
      error: (error) => {
        this.cargando = false;
        this.avisos.error(error, 'No se pudo cargar el catálogo');
        this.cdr.detectChanges();
      }
    });
  }

  cambiarTipo(tipo: string): void {
    this.router.navigate(['/tienda/categoria', tipo]);
  }

  alternarSabor(sabor: string): void {
    this.saboresElegidos = this.saboresElegidos.includes(sabor)
      ? this.saboresElegidos.filter(s => s !== sabor)
      : [...this.saboresElegidos, sabor];
    this.cargar();
  }

  limpiar(): void {
    this.saboresElegidos = [];
    this.precioMin = null;
    this.precioMax = null;
    this.orden = 'vendidos';
    this.cargar();
  }

  nombreTipo(tipo: string): string {
    return tipo === 'Sándwiches' ? 'Sándwiches de helado' : tipo;
  }
}
