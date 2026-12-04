import { Component } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { SesionService } from '../core/sesion.service';
import { CarritoService } from '../core/carrito.service';
import { TIPOS_PRODUCTO } from '../core/modelos';
import { Logo } from '../shared/logo';
import { Icono } from '../shared/icono';
 
import { PwaService } from '../core/pwa.service';
 
@Component({
  selector: 'app-tienda-layout',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, FormsModule, Logo, Icono],
  templateUrl: './tienda-layout.html',
})
export class TiendaLayout {
 
  tipos = TIPOS_PRODUCTO;
  busqueda: string = '';
  menuAbierto: boolean = false;
  menuUsuario: boolean = false;
 
  constructor(
    public pwa: PwaService,
    public sesion: SesionService,
    public carrito: CarritoService,
    private router: Router
  ) { }
 
  nombreTipo(tipo: string): string {
    return tipo === 'Sándwiches' ? 'Sándwiches de helado' : tipo;
  }
 
  buscar(): void {
    const texto = this.busqueda.trim();
    this.menuAbierto = false;
    this.router.navigate(['/tienda/buscar'], { queryParams: { q: texto || null } });
  }
 
  cerrarSesion(): void {
    this.sesion.cerrar();
    this.menuUsuario = false;
    this.router.navigate(['/']);
  }
}