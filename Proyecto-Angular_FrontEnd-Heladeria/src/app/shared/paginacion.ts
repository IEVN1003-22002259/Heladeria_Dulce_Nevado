import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Icono } from './icono';

/** Quita acentos y pasa a minúsculas para que "limon" encuentre "Limón" */
export function normalizar(valor: unknown): string {
  return String(valor ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

/**
 * Búsqueda y paginación de una tabla (como DataTables, pero hecho a mano).
 *
 * Uso en el componente:
 *   tabla = new Paginacion<Proveedor>(p => [p.nombre, p.categoria]);
 *   ...al recibir los datos:  this.tabla.datos = respuesta.proveedores;
 * En el HTML se recorre  tabla.visibles  (o  tabla.de(lista) ) y se ponen
 *   <app-tabla-buscar [tabla]="tabla">  y  <app-tabla-paginas [tabla]="tabla">
 */
export class Paginacion<T> {

  static readonly OPCIONES = [5, 10, 25, 50];

  busqueda: string = '';
  porPagina: number = 5;
  pagina: number = 1;

  filtrados: T[] = [];
  visibles: T[] = [];

  private lista: T[] = [];

  /** campos: de cada fila, los valores donde se busca el texto */
  constructor(private campos: (fila: T) => unknown[], porPagina: number = 5) {
    this.porPagina = porPagina;
  }

  get datos(): T[] { return this.lista; }

  set datos(valor: T[]) {
    this.lista = valor || [];
    this.actualizar();
  }

  /**
   * Para usar directo en el HTML con listas que ya vienen filtradas por otra cosa
   * (pestañas, chips...):  @for (x of tabla.de(filtrados); ...)
   * Solo recalcula si la lista cambió de verdad.
   */
  de(lista: T[] | null | undefined): T[] {
    const nueva = lista || [];
    const igual = nueva === this.lista ||
      (nueva.length === this.lista.length && nueva.every((fila, i) => fila === this.lista[i]));
    if (!igual) {
      this.datos = nueva;
    }
    return this.visibles;
  }

  buscar(texto: string): void {
    this.busqueda = texto;
    this.pagina = 1;
    this.actualizar();
  }

  cambiarPorPagina(cantidad: number): void {
    this.porPagina = Number(cantidad) || 5;
    this.pagina = 1;
    this.actualizar();
  }

  ir(pagina: number): void {
    this.pagina = Math.min(Math.max(pagina, 1), this.totalPaginas);
    this.actualizar();
  }

  get total(): number { return this.filtrados.length; }
  get totalPaginas(): number { return Math.max(1, Math.ceil(this.total / this.porPagina)); }
  get desde(): number { return this.total === 0 ? 0 : (this.pagina - 1) * this.porPagina + 1; }
  get hasta(): number { return Math.min(this.pagina * this.porPagina, this.total); }

  /** Números de página a mostrar; 0 significa "…" */
  get paginas(): number[] {
    const total = this.totalPaginas;
    if (total <= 7) {
      return Array.from({ length: total }, (_, i) => i + 1);
    }
    const lista: number[] = [1];
    const inicio = Math.max(2, this.pagina - 1);
    const fin = Math.min(total - 1, this.pagina + 1);
    if (inicio > 2) { lista.push(0); }
    for (let i = inicio; i <= fin; i++) { lista.push(i); }
    if (fin < total - 1) { lista.push(0); }
    lista.push(total);
    return lista;
  }

  private actualizar(): void {
    const texto = normalizar(this.busqueda.trim());
    this.filtrados = texto
      ? this.lista.filter(fila => this.campos(fila).some(valor => normalizar(valor).includes(texto)))
      : this.lista;
    if (this.pagina > this.totalPaginas) {
      this.pagina = this.totalPaginas;
    }
    const inicio = (this.pagina - 1) * this.porPagina;
    this.visibles = this.filtrados.slice(inicio, inicio + this.porPagina);
  }
}

/** Parte de arriba de la tabla: "Mostrar [5] registros" y el buscador */
// "Eager": el objeto Paginacion cambia por dentro (misma referencia), así que se revisa siempre
@Component({
  selector: 'app-tabla-buscar',
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [FormsModule, Icono],
  template: `
    <div class="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3 p-4 border-b border-gray-100">
      <label class="flex items-center gap-2 text-sm text-gray-600">
        Mostrar
        <select class="input !w-auto !py-1.5 !pl-3 !pr-8" [ngModel]="tabla.porPagina" (ngModelChange)="tabla.cambiarPorPagina($event)">
          @for (opcion of opciones; track opcion) { <option [ngValue]="opcion">{{ opcion }}</option> }
        </select>
        registros
      </label>
      <div class="relative w-full sm:w-72">
        <span class="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"><app-icono nombre="buscar" [tam]="16"></app-icono></span>
        <input type="search" class="input !pl-9 !py-2" [placeholder]="placeholder"
               [ngModel]="tabla.busqueda" (ngModelChange)="tabla.buscar($event)" aria-label="Buscar en la tabla">
      </div>
    </div>
  `,
  host: { class: 'block' }
})
export class TablaBuscar {
  @Input({ required: true }) tabla!: Paginacion<any>;
  @Input() placeholder: string = 'Buscar...';
  opciones = Paginacion.OPCIONES;
}

/** Parte de abajo: "Mostrando 1–5 de 20" y los botones de páginas */
@Component({
  selector: 'app-tabla-paginas',
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [Icono],
  template: `
    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 border-t border-gray-100 text-sm">
      <p class="text-gray-500">
        @if (tabla.total === 0) {
          {{ tabla.busqueda ? 'No hay resultados para "' + tabla.busqueda + '"' : 'No hay registros' }}
        } @else {
          Mostrando <b class="text-tinta">{{ tabla.desde }}–{{ tabla.hasta }}</b> de <b class="text-tinta">{{ tabla.total }}</b>
          {{ tabla.total === 1 ? 'registro' : 'registros' }}
          @if (tabla.busqueda) { <span class="text-gray-400">(filtrado de {{ tabla.datos.length }})</span> }
        }
      </p>
      <nav class="flex items-center gap-1 flex-wrap" aria-label="Páginas">
        <button type="button" class="pagina-btn" [disabled]="tabla.pagina === 1" (click)="tabla.ir(tabla.pagina - 1)" aria-label="Página anterior">
          <app-icono nombre="flecha-izq" [tam]="14"></app-icono>
        </button>
        @for (numero of tabla.paginas; track $index) {
          @if (numero === 0) {
            <span class="px-1 text-gray-400">…</span>
          } @else {
            <button type="button" class="pagina-btn" [class.pagina-activa]="numero === tabla.pagina" (click)="tabla.ir(numero)"
                    [attr.aria-current]="numero === tabla.pagina ? 'page' : null">{{ numero }}</button>
          }
        }
        <button type="button" class="pagina-btn" [disabled]="tabla.pagina === tabla.totalPaginas" (click)="tabla.ir(tabla.pagina + 1)" aria-label="Página siguiente">
          <app-icono nombre="flecha-der" [tam]="14"></app-icono>
        </button>
      </nav>
    </div>
  `,
  host: { class: 'block' }
})
export class TablaPaginas {
  @Input({ required: true }) tabla!: Paginacion<any>;
}
