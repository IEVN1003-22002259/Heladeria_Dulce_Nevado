import { Component, Input } from '@angular/core';
import { API } from '../core/modelos';

/** Dibujo de línea de cada tipo de helado (paleta, boli, trol, barquillo, sándwich) */
const DIBUJOS: Record<string, string> = {
  Paletas: 'M12 3a5 5 0 0 0-5 5v5.5a1.5 1.5 0 0 0 1.5 1.5h7a1.5 1.5 0 0 0 1.5-1.5V8a5 5 0 0 0-5-5zM12 15v6',
  Bolis: 'M9.5 3h5v14.5a2.5 2.5 0 0 1-5 0zM9.5 7h5',
  Troles: 'M7 11a5 5 0 0 1 10 0v4H7zM7 15h10M12 15v6M7 11h10',
  Barquillos: 'M7 9a5 5 0 0 1 10 0M6.5 9h11L12 21z',
  'Sándwiches': 'M5 9a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3zM5 15h14a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3zM4.5 12h15',
};

/** Fondo rosa o menta, alternando por tipo como en Figma */
const FONDO_MENTA = ['Bolis', 'Barquillos'];

/** Dirección de la imagen que se subió desde el Catálogo (Flask la sirve desde uploads/productos) */
export function urlImagenProducto(imagen: string | null | undefined): string {
  return imagen ? `${API}/productos/imagenes/${imagen}` : '';
}

/**
 * Imagen del helado. Si el producto tiene foto (de preferencia PNG sin fondo) se muestra
 * encima del fondo rosa/menta; si no tiene o no carga, se dibuja el ícono de siempre.
 */
@Component({
  selector: 'app-icono-helado',
  template: `
    <div class="flex items-center justify-center rounded-xl h-full w-full overflow-hidden"
         [class.bg-rosa-100]="!menta" [class.bg-menta-100]="menta">
      @if (url && !fallo) {
        <img [src]="url" [alt]="alt || tipo" loading="lazy" (error)="fallo = true"
             class="w-full h-full object-contain p-[8%] drop-shadow-sm">
      } @else {
      <svg [attr.width]="tam" [attr.height]="tam" viewBox="0 0 24 24" fill="none" stroke="#3A3A3A"
           stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path [attr.d]="ruta"></path>
      </svg>
      }
    </div>
  `,
  host: { class: 'block' }
})
export class IconoHelado {
  @Input() tipo: string = 'Paletas';
  @Input() tam: number = 40;
  /** Si se manda un índice, alterna rosa/menta por posición (como las tarjetas de Figma) */
  @Input() indice: number | null = null;
  @Input() alt: string = '';

  url: string = '';
  fallo: boolean = false;

  /** Nombre del archivo guardado en la BD (productos.imagen) o una vista previa (blob:/data:) */
  @Input() set imagen(valor: string | null | undefined) {
    this.fallo = false;
    this.url = !valor ? '' : (valor.startsWith('blob:') || valor.startsWith('data:')) ? valor : urlImagenProducto(valor);
  }

  get ruta(): string {
    return DIBUJOS[this.tipo] || DIBUJOS['Paletas'];
  }

  get menta(): boolean {
    return this.indice !== null ? this.indice % 2 === 1 : FONDO_MENTA.includes(this.tipo);
  }
}
