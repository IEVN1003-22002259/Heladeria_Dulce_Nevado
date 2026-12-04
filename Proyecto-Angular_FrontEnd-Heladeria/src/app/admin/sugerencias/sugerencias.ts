import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { DatePipe } from '@angular/common';
import { AdminService } from '../admin.service';
import { AvisosService } from '../../core/avisos.service';
import { Icono } from '../../shared/icono';
import { Paginacion, TablaBuscar, TablaPaginas } from '../../shared/paginacion';

interface Sugerencia {
  id_sugerencia: number;
  id_usuario: number | null;
  nombre: string;
  sabor: string;
  tipo_producto: string | null;
  comentario: string | null;
  fecha: string;
  revisada: number;
}

/** Sabores que sugieren los clientes desde el buscador de la tienda */
@Component({
  selector: 'app-sugerencias',
  imports: [DatePipe, Icono, TablaBuscar, TablaPaginas],
  templateUrl: './sugerencias.html',
})
export class Sugerencias implements OnInit {

  tabla = new Paginacion<Sugerencia>(s => [s.sabor, s.tipo_producto, s.nombre, s.comentario]);
  sugerencias: Sugerencia[] = [];
  filtro: 'todas' | 'pendientes' | 'revisadas' = 'todas';
  pendientes: number = 0;

  constructor(
    private admin: AdminService,
    private avisos: AvisosService,
    private cdr: ChangeDetectorRef
  ) { }

  ngOnInit(): void {
    this.cargar();
  }

  cargar(): void {
    this.admin.getSugerencias().subscribe({
      next: (respuesta) => {
        this.sugerencias = respuesta.sugerencias;
        this.pendientes = respuesta.pendientes;
        this.cdr.detectChanges();
      },
      error: (error) => this.avisos.error(error, 'No se pudieron cargar las sugerencias')
    });
  }

  get filtradas(): Sugerencia[] {
    if (this.filtro === 'pendientes') { return this.sugerencias.filter(s => !s.revisada); }
    if (this.filtro === 'revisadas') { return this.sugerencias.filter(s => !!s.revisada); }
    return this.sugerencias;
  }

  /** Sabores más pedidos (para decidir qué producir) */
  get masPedidos(): { sabor: string; veces: number }[] {
    const conteo = new Map<string, { sabor: string; veces: number }>();
    for (const s of this.sugerencias) {
      const clave = s.sabor.trim().toLowerCase();
      const actual = conteo.get(clave) || { sabor: s.sabor.trim(), veces: 0 };
      actual.veces++;
      conteo.set(clave, actual);
    }
    return [...conteo.values()].sort((a, b) => b.veces - a.veces).slice(0, 5);
  }

  marcar(s: Sugerencia): void {
    this.admin.marcarSugerencia(s.id_sugerencia, !s.revisada).subscribe({
      next: () => {
        this.avisos.exito(s.revisada ? 'Marcada como pendiente' : 'Marcada como revisada');
        this.cargar();
      },
      error: (error) => this.avisos.error(error)
    });
  }

  eliminar(s: Sugerencia): void {
    if (!confirm(`¿Eliminar la sugerencia "${s.sabor}"?`)) { return; }
    this.admin.eliminarSugerencia(s.id_sugerencia).subscribe({
      next: (respuesta) => {
        this.avisos.exito(respuesta.mensaje);
        this.cargar();
      },
      error: (error) => this.avisos.error(error)
    });
  }
}
