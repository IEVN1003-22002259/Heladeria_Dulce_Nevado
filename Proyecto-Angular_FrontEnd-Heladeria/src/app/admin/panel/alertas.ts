import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AdminService } from '../admin.service';
import { AvisosService } from '../../core/avisos.service';
import { Alerta } from '../../core/modelos';
import { EstadoColorPipe } from '../../shared/estado.pipe';
import { Icono } from '../../shared/icono';
import { Paginacion, TablaBuscar, TablaPaginas } from '../../shared/paginacion';

const CLAVE_VISTAS = 'dulce_nevado_alertas_vistas';

@Component({
  selector: 'app-alertas',
  imports: [RouterLink, EstadoColorPipe, Icono, TablaBuscar, TablaPaginas],
  templateUrl: './alertas.html',
})
export class Alertas implements OnInit {

  tabla = new Paginacion<Alerta>(a => [a.tipo, a.elemento, a.modulo, a.detalle]);

  alertas: Alerta[] = [];
  filtro: string = '';
  vistas: string[] = [];
  mostrarVistas: boolean = false;

  filtros = [
    { valor: '', texto: 'Todas' },
    { valor: 'Stock bajo', texto: 'Stock bajo' },
    { valor: 'Caducidad', texto: 'Caducidad' },
    { valor: 'Congelador', texto: 'Congelador' },
    { valor: 'Pedidos y compras', texto: 'Pedidos y compras' },
  ];

  constructor(
    private admin: AdminService,
    private avisos: AvisosService,
    private cdr: ChangeDetectorRef
  ) {
    try { this.vistas = JSON.parse(localStorage.getItem(CLAVE_VISTAS) || '[]'); } catch { }
  }

  ngOnInit(): void {
    this.admin.getAlertas().subscribe({
      next: (respuesta) => {
        this.alertas = respuesta.alertas;
        this.cdr.detectChanges();
      },
      error: (error) => this.avisos.error(error, 'No se pudieron cargar las alertas')
    });
  }

  private coincide(alerta: Alerta, filtro: string): boolean {
    if (!filtro) { return true; }
    if (filtro === 'Pedidos y compras') { return alerta.tipo === 'Pedido' || alerta.tipo === 'Compra'; }
    return alerta.tipo === filtro;
  }

  contar(filtro: string): number {
    return this.pendientes.filter(a => this.coincide(a, filtro)).length;
  }

  get pendientes(): Alerta[] {
    return this.mostrarVistas ? this.alertas : this.alertas.filter(a => !this.vistas.includes(a.texto));
  }

  get lista(): Alerta[] {
    return this.pendientes.filter(a => this.coincide(a, this.filtro));
  }

  marcarVistas(): void {
    this.vistas = this.alertas.map(a => a.texto);
    try { localStorage.setItem(CLAVE_VISTAS, JSON.stringify(this.vistas)); } catch { }
    this.avisos.info('Alertas marcadas como vistas. Volverán a aparecer si algo cambia.');
  }
}
