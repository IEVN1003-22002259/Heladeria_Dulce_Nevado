import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AdminService } from '../admin.service';
import { AvisosService } from '../../core/avisos.service';
import { Proveedor } from '../../core/modelos';
import { EstadoColorPipe } from '../../shared/estado.pipe';
import { Icono } from '../../shared/icono';
import { Paginacion, TablaBuscar, TablaPaginas } from '../../shared/paginacion';

@Component({
  selector: 'app-lista-proveedores',
  imports: [FormsModule, RouterLink, EstadoColorPipe, Icono, TablaBuscar, TablaPaginas],
  templateUrl: './lista.html',
})
export class ListaProveedores implements OnInit {

  tabla = new Paginacion<Proveedor>(p => [p.nombre, p.productos, p.telefono, p.estado, p.categoria]);

  proveedores: Proveedor[] = [];
  categorias: string[] = [];
  filtros = { q: '', categoria: '', estado: '' };
  cargando: boolean = true;
  private espera: any = null;

  constructor(
    private admin: AdminService,
    private avisos: AvisosService,
    private cdr: ChangeDetectorRef
  ) { }

  ngOnInit(): void {
    this.cargar();
  }

  cargar(): void {
    this.admin.getProveedores(this.filtros).subscribe({
      next: (respuesta) => {
        this.proveedores = respuesta.proveedores;
        this.categorias = respuesta.categorias;
        this.cargando = false;
        this.cdr.detectChanges();
      },
      error: (error) => {
        this.cargando = false;
        this.avisos.error(error, 'No se pudieron cargar los proveedores');
        this.cdr.detectChanges();
      }
    });
  }

  /** Busca medio segundo después de que se deja de escribir */
  buscar(): void {
    clearTimeout(this.espera);
    this.espera = setTimeout(() => this.cargar(), 400);
  }

  eliminar(proveedor: Proveedor): void {
    if (!confirm(`¿Eliminar a ${proveedor.nombre}? Si ya tiene compras, solo se marcará como Inactivo.`)) { return; }
    this.admin.eliminarProveedor(proveedor.id_proveedor!).subscribe({
      next: (respuesta) => {
        this.avisos.exito(respuesta.mensaje);
        this.cargar();
      },
      error: (error) => this.avisos.error(error, 'No se pudo eliminar')
    });
  }
}
