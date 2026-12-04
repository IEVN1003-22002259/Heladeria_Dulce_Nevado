import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AdminService } from '../admin.service';
import { AvisosService } from '../../core/avisos.service';
import { CostoReceta, Receta } from '../../core/modelos';
import { Pestanas, PESTANAS_RECETAS } from '../../shared/pestanas';

/** Simula cuánto cuesta producir y a qué precio vender (no guarda la receta) */
@Component({
  selector: 'app-calculadora',
  imports: [CurrencyPipe, DecimalPipe, FormsModule, Pestanas],
  templateUrl: './calculadora.html',
})
export class Calculadora implements OnInit {

  pestanas = PESTANAS_RECETAS;
  recetas: Receta[] = [];
  id_receta: number | null = null;
  piezas: number = 100;
  margen: number = 70;
  receta: Receta | null = null;

  /** precios editables: id_insumo → costo ; 'mano_obra' → costo por lote */
  precios: { clave: string; concepto: string; unidad: string; valor: number }[] = [];
  resultado: CostoReceta | null = null;

  constructor(
    private admin: AdminService,
    private avisos: AvisosService,
    private cdr: ChangeDetectorRef
  ) { }

  ngOnInit(): void {
    this.admin.getRecetas().subscribe({
      next: (respuesta) => {
        this.recetas = respuesta.recetas;
        if (this.recetas.length) {
          this.id_receta = this.recetas[0].id_receta;
          this.cambiarReceta();
        }
        this.cdr.detectChanges();
      }
    });
  }

  cambiarReceta(): void {
    if (!this.id_receta) { return; }
    this.admin.getReceta(this.id_receta).subscribe({
      next: (respuesta) => {
        this.receta = respuesta.receta;
        // Un precio editable por cada ingrediente/empaque distinto + mano de obra
        const vistos = new Set<string>();
        this.precios = [];
        for (const c of respuesta.receta.costos.conceptos) {
          const clave = c.id_insumo === null ? 'mano_obra' : String(c.id_insumo);
          if (vistos.has(clave)) { continue; }
          vistos.add(clave);
          this.precios.push({
            clave, concepto: c.concepto,
            unidad: c.tipo === 'mano_obra' ? '$/lote' : '$/' + c.unidad,
            valor: Math.round(c.costo_unitario * 10000) / 10000
          });
        }
        this.calcular();
      }
    });
  }

  calcular(): void {
    if (!this.id_receta || !(this.piezas > 0)) { return; }
    const precios: Record<string, number> = {};
    this.precios.forEach(p => precios[p.clave] = Number(p.valor));
    this.admin.calcularCosto({ id_receta: this.id_receta, piezas: this.piezas, margen: this.margen, precios }).subscribe({
      next: (respuesta) => {
        this.resultado = respuesta.resultado;
        this.cdr.detectChanges();
      },
      error: (error) => this.avisos.error(error, 'No se pudo calcular')
    });
  }

  aplicarPrecio(): void {
    if (!this.receta || !this.resultado?.precio_sugerido) { return; }
    if (!confirm(`¿Cambiar el precio de ${this.receta.nombre} en la tienda a $${this.resultado.precio_sugerido}?`)) { return; }
    this.admin.cambiarPrecio(this.receta.id_producto, this.resultado.precio_sugerido).subscribe({
      next: (respuesta) => {
        this.avisos.exito(respuesta.mensaje);
        this.cambiarReceta();
      },
      error: (error) => this.avisos.error(error)
    });
  }
}
