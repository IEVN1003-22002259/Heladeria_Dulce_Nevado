import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { AdminService } from '../admin.service';
import { AvisosService } from '../../core/avisos.service';
import { LoteInsumo } from '../../core/modelos';
import { Pestanas, PESTANAS_INGREDIENTES } from '../../shared/pestanas';
import { Paginacion, TablaBuscar, TablaPaginas } from '../../shared/paginacion';

@Component({
  selector: 'app-caducidades',
  imports: [DatePipe, DecimalPipe, RouterLink, Pestanas, TablaBuscar, TablaPaginas],
  templateUrl: './caducidades.html',
})
export class Caducidades implements OnInit {

  tabla = new Paginacion<LoteInsumo>(l => [l.insumo, l.codigo_lote, l.fecha_caducidad]);

  pestanas = PESTANAS_INGREDIENTES;
  lotes: LoteInsumo[] = [];
  filtro: string = '7';
  filtros = [
    { valor: '7', texto: 'Próximos 7 días' },
    { valor: '30', texto: 'Próximos 30 días' },
    { valor: 'vencidos', texto: 'Vencidos' },
    { valor: 'todos', texto: 'Todos' },
  ];

  constructor(
    private admin: AdminService,
    private avisos: AvisosService,
    private cdr: ChangeDetectorRef
  ) { }

  ngOnInit(): void {
    this.cargar();
  }

  cargar(): void {
    this.admin.getCaducidades(this.filtro).subscribe({
      next: (respuesta) => {
        this.lotes = respuesta.lotes;
        this.cdr.detectChanges();
      },
      error: (error) => this.avisos.error(error, 'No se pudieron cargar las caducidades')
    });
  }

  elegir(valor: string): void {
    this.filtro = valor;
    this.cargar();
  }

  tiempoRestante(dias: number): string {
    if (dias < 0) { return `Venció hace ${-dias} día${dias === -1 ? '' : 's'}`; }
    if (dias === 0) { return 'Vence hoy'; }
    if (dias <= 7) { return `Vence en ${dias} día${dias === 1 ? '' : 's'}`; }
    if (dias < 60) { return `${dias} días`; }
    return `${Math.round(dias / 30)} meses`;
  }
}
