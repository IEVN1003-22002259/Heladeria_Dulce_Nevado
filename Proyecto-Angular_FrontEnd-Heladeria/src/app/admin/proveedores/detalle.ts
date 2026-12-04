import { ChangeDetectorRef, Component, Input, OnChanges } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { AdminService } from '../admin.service';
import { AvisosService } from '../../core/avisos.service';
import { Proveedor } from '../../core/modelos';
import { EstadoColorPipe } from '../../shared/estado.pipe';
import { Icono } from '../../shared/icono';
import { Paginacion, TablaBuscar, TablaPaginas } from '../../shared/paginacion';

@Component({
  selector: 'app-detalle-proveedor',
  imports: [CurrencyPipe, DatePipe, RouterLink, EstadoColorPipe, Icono, TablaBuscar, TablaPaginas],
  templateUrl: './detalle.html',
})
export class DetalleProveedor implements OnChanges {

  tablaCompras = new Paginacion<any>(c => [c.folio, c.estado, c.fecha]);

  tablaPrecios = new Paginacion<any>(p => [p.insumo, p.nombre, p.unidad]);

  @Input() id: string = '';
  proveedor: Proveedor | null = null;

  constructor(
    private admin: AdminService,
    private avisos: AvisosService,
    private cdr: ChangeDetectorRef
  ) { }

  ngOnChanges(): void {
    this.admin.getProveedor(Number(this.id)).subscribe({
      next: (respuesta) => {
        this.proveedor = respuesta.proveedor;
        this.cdr.detectChanges();
      },
      error: (error) => this.avisos.error(error, 'No se encontró el proveedor')
    });
  }
}
