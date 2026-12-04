import { ChangeDetectorRef, Component, Input, OnChanges } from '@angular/core';
import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { AdminService } from '../admin.service';
import { SesionService } from '../../core/sesion.service';
import { AvisosService } from '../../core/avisos.service';
import { Receta } from '../../core/modelos';
import { Grafica, opcionesDona } from '../../shared/grafica';
import { Icono } from '../../shared/icono';

@Component({
  selector: 'app-detalle-receta',
  imports: [CurrencyPipe, DecimalPipe, RouterLink, Grafica, Icono],
  templateUrl: './detalle.html',
})
export class DetalleReceta implements OnChanges {

  @Input() id: string = '';
  receta: Receta | null = null;
  graficaCostos: any = {};

  constructor(
    private admin: AdminService,
    public sesion: SesionService,
    private avisos: AvisosService,
    private router: Router,
    private cdr: ChangeDetectorRef
  ) { }

  ngOnChanges(): void {
    this.admin.getReceta(Number(this.id)).subscribe({
      next: (respuesta) => {
        this.receta = respuesta.receta;
        const costos = this.receta!.costos!;
        // Dona: cuánto pesa cada parte en el costo del lote
        const suma = (tipo: string) => costos.conceptos.filter(c => c.tipo === tipo).reduce((s, c) => s + c.costo, 0);
        this.graficaCostos = opcionesDona([
          { name: 'Ingredientes', value: Math.round(suma('ingrediente') * 100) / 100 },
          { name: 'Empaques', value: Math.round(suma('empaque') * 100) / 100 },
          { name: 'Mano de obra', value: Math.round(suma('mano_obra') * 100) / 100 },
        ]);
        this.cdr.detectChanges();
      },
      error: (error) => this.avisos.error(error, 'No se encontró la receta')
    });
  }

  eliminar(): void {
    if (!this.receta || !confirm(`¿Eliminar la receta de ${this.receta.nombre}?`)) { return; }
    this.admin.eliminarReceta(this.receta.id_receta).subscribe({
      next: (respuesta) => {
        this.avisos.exito(respuesta.mensaje);
        this.router.navigate(['/admin/recetas']);
      },
      error: (error) => this.avisos.error(error)
    });
  }
}
