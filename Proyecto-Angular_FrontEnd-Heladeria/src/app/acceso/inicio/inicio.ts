import { Component } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { SesionService } from '../../core/sesion.service';
import { TIPOS_PRODUCTO } from '../../core/modelos';
import { Logo } from '../../shared/logo';
import { Icono } from '../../shared/icono';
import { IconoHelado } from '../../shared/icono-helado';

@Component({
  selector: 'app-inicio',
  imports: [RouterLink, Logo, Icono, IconoHelado],
  templateUrl: './inicio.html',
})
export class Inicio {

  categorias = TIPOS_PRODUCTO.map(tipo => ({
    tipo,
    nombre: tipo === 'Sándwiches' ? 'Sándwiches de helado' : tipo,
    descripcion: {
      'Paletas': 'Refrescantes y deliciosas',
      'Bolis': 'El sabor en cada momento',
      'Troles': 'Perfectos para compartir',
      'Barquillos': 'Crujientes y únicos',
      'Sándwiches': 'Dos sabores, una sonrisa',
    }[tipo]
  }));

  constructor(public sesion: SesionService, private router: Router) { }

  entrar(rol: 'cliente' | 'empleado'): void {
    if (this.sesion.activo) {
      this.router.navigate([this.sesion.esStaff ? '/admin' : '/tienda']);
    } else {
      this.router.navigate(['/login'], { queryParams: { rol } });
    }
  }
}
