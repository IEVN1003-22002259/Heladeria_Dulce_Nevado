import { ChangeDetectorRef, Component, Input, OnChanges } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { TiendaService } from '../tienda.service';
import { AvisosService } from '../../core/avisos.service';
import { Producto } from '../../core/modelos';
import { TarjetaProducto } from '../../shared/tarjeta-producto';
import { Icono } from '../../shared/icono';
import { SesionService } from '../../core/sesion.service';
import { TIPOS_PRODUCTO } from '../../core/modelos';

@Component({
  selector: 'app-buscador',
  imports: [FormsModule, TarjetaProducto, Icono],
  templateUrl: './buscador.html',
})
export class Buscador implements OnChanges {

  /** Viene de la URL: /tienda/buscar?q=vainilla */
  @Input() q: string = '';

  texto: string = '';
  tipo: string = '';
  productos: Producto[] = [];
  cargando: boolean = true;
  populares = ['fresa', 'chocolate', 'limón', 'vainilla'];

  constructor(
    private tienda: TiendaService,
    private avisos: AvisosService,
    private router: Router,
    private cdr: ChangeDetectorRef,
    private sesion: SesionService
  ) { }

  // ---- Ventana "Sugerir sabor" ----
  tipos = TIPOS_PRODUCTO;
  verSugerencia: boolean = false;
  enviando: boolean = false;
  sugerencia = { sabor: '', tipo_producto: '', comentario: '' };
  errorSabor: string = '';

  ngOnChanges(): void {
    this.texto = this.q || '';
    this.cargar();
  }

  cargar(): void {
    this.cargando = true;
    this.tienda.getCatalogo({ q: this.q, tipo: this.tipo }).subscribe({
      next: (respuesta) => {
        this.productos = respuesta.productos;
        this.cargando = false;
        this.cdr.detectChanges();
      },
      error: (error) => {
        this.cargando = false;
        this.avisos.error(error, 'No se pudo buscar');
        this.cdr.detectChanges();
      }
    });
  }

  buscar(texto: string = this.texto): void {
    this.router.navigate(['/tienda/buscar'], { queryParams: { q: texto.trim() || null } });
  }

  filtrarTipo(tipo: string): void {
    this.tipo = tipo;
    this.cargar();
  }

  sugerirSabor(): void {
    // Si buscó algo que no existe, se propone ese texto como sabor
    this.sugerencia = { sabor: this.productos.length === 0 ? (this.q || '') : '', tipo_producto: this.tipo || '', comentario: '' };
    this.errorSabor = '';
    this.verSugerencia = true;
  }

  cerrarSugerencia(): void {
    this.verSugerencia = false;
  }

  enviarSugerencia(): void {
    const sabor = this.sugerencia.sabor.trim();
    if (!sabor) {
      this.errorSabor = 'Escribe el sabor que te gustaría';
      return;
    }
    this.enviando = true;
    this.tienda.enviarSugerencia({ ...this.sugerencia, sabor, id_usuario: this.sesion.activo ? this.sesion.id : null }).subscribe({
      next: (respuesta) => {
        this.enviando = false;
        this.verSugerencia = false;
        this.avisos.exito(respuesta.mensaje);
        this.cdr.detectChanges();
      },
      error: (error) => {
        this.enviando = false;
        this.avisos.error(error, 'No se pudo enviar tu sugerencia');
        this.cdr.detectChanges();
      }
    });
  }
}
