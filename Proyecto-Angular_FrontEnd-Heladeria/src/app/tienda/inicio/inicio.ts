import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TiendaService } from '../tienda.service';
import { AvisosService } from '../../core/avisos.service';
import { Producto } from '../../core/modelos';
import { Logo } from '../../shared/logo';
import { IconoHelado } from '../../shared/icono-helado';
import { TarjetaProducto } from '../../shared/tarjeta-producto';

@Component({
  selector: 'app-tienda-inicio',
  imports: [RouterLink, Logo, IconoHelado, TarjetaProducto],
  templateUrl: './inicio.html',
})
export class TiendaInicio implements OnInit {

  categorias: { tipo: string; descripcion: string; productos: number }[] = [];
  masVendidos: Producto[] = [];
  cargando: boolean = true;

  constructor(
    private tienda: TiendaService,
    private avisos: AvisosService,
    private cdr: ChangeDetectorRef
  ) { }

  ngOnInit(): void {
    this.tienda.getCategorias().subscribe({
      next: (respuesta) => {
        this.categorias = respuesta.categorias;
        this.cdr.detectChanges();
      },
      error: (error) => this.avisos.error(error, 'No se pudieron cargar las categorías')
    });

    this.tienda.getMasVendidos(4).subscribe({
      next: (respuesta) => {
        this.masVendidos = respuesta.productos;
        this.cargando = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.cargando = false;
        this.cdr.detectChanges();
      }
    });
  }

  nombreTipo(tipo: string): string {
    return tipo === 'Sándwiches' ? 'Sándwiches de helado' : tipo;
  }
}
