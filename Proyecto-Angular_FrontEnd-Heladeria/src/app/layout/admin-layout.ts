import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet, NavigationEnd } from '@angular/router';
import { filter } from 'rxjs/operators';
import { SesionService } from '../core/sesion.service';
import { PwaService } from '../core/pwa.service';
import { AdminService } from '../admin/admin.service';
import { Logo } from '../shared/logo';
import { Icono } from '../shared/icono';
 
interface OpcionMenu {
  texto: string;
  ruta: string;
  icono: string;
  soloAdmin?: boolean;
  exacto?: boolean;
}
 
@Component({
  selector: 'app-admin-layout',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, Logo, Icono],
  templateUrl: './admin-layout.html',
})
export class AdminLayout implements OnInit {
 
  menuAbierto: boolean = false;      // celular: el menú se abre encima
  menuOculto: boolean = this.leerMenuOculto();   // computadora: el menú se puede esconder
  menuUsuario: boolean = false;
  totalAlertas: number = 0;
 
  // Mismo orden que la barra lateral de Figma
  opciones: OpcionMenu[] = [
    { texto: 'Panel principal', ruta: '/admin', icono: 'casa', exacto: true },
    { texto: 'Proveedores', ruta: '/admin/proveedores', icono: 'camion', soloAdmin: true },
    { texto: 'Compras', ruta: '/admin/compras', icono: 'carrito' },
    { texto: 'Ingredientes', ruta: '/admin/ingredientes', icono: 'matraz' },
    { texto: 'Empaques', ruta: '/admin/empaques', icono: 'caja' },
    { texto: 'Recetas y costos', ruta: '/admin/recetas', icono: 'calculadora' },
    { texto: 'Producción', ruta: '/admin/produccion', icono: 'reloj' },
    { texto: 'Producto terminado', ruta: '/admin/producto-terminado', icono: 'copo' },
    { texto: 'Pedidos', ruta: '/admin/pedidos', icono: 'lista' },
    { texto: 'Sugerencias', ruta: '/admin/sugerencias', icono: 'correo' },
    { texto: 'Catálogo', ruta: '/admin/productos', icono: 'tienda', soloAdmin: true },
    { texto: 'Usuarios', ruta: '/admin/usuarios', icono: 'usuario', soloAdmin: true },
  ];
 
  constructor(
    public pwa: PwaService,
    public sesion: SesionService,
    private admin: AdminService,
    private router: Router,
    private cdr: ChangeDetectorRef
  ) { }
 
  ngOnInit(): void {
    this.cargarAlertas();
    // Al cambiar de pantalla se cierra el menú del celular y se actualiza la campana
    this.router.events.pipe(filter(e => e instanceof NavigationEnd)).subscribe(() => {
      this.menuAbierto = false;
      this.menuUsuario = false;
      this.cargarAlertas();
    });
  }
 
  /** Botón ☰: en celular abre el menú; en computadora lo esconde o lo muestra (y se recuerda) */
  alternarMenu(): void {
    if (window.matchMedia('(min-width: 1024px)').matches) {
      this.menuOculto = !this.menuOculto;
      try { localStorage.setItem('dulce_nevado_menu_oculto', this.menuOculto ? '1' : '0'); } catch { }
    } else {
      this.menuAbierto = !this.menuAbierto;
    }
  }
 
  private leerMenuOculto(): boolean {
    try { return localStorage.getItem('dulce_nevado_menu_oculto') === '1'; } catch { return false; }
  }
 
  get clasesMenu(): string {
    return (this.menuAbierto ? '' : '-translate-x-full') + (this.menuOculto ? ' lg:hidden' : '');
  }
 
  get menu(): OpcionMenu[] {
    return this.opciones.filter(o => !o.soloAdmin || this.sesion.esAdmin);
  }
 
  cargarAlertas(): void {
    this.admin.getAlertas().subscribe({
      next: (respuesta) => {
        this.totalAlertas = respuesta.total;
        this.cdr.detectChanges();
      },
      error: () => { }
    });
  }
 
  cerrarSesion(): void {
    this.sesion.cerrar();
    this.router.navigate(['/login']);
  }
}