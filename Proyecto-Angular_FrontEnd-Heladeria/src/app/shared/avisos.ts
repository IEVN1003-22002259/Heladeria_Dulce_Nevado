import { Component } from '@angular/core';
import { AvisosService } from '../core/avisos.service';
import { Icono } from './icono';

@Component({
  selector: 'app-avisos',
  imports: [Icono],
  template: `
    <div class="fixed top-4 right-4 z-[100] flex flex-col gap-2 w-[calc(100%-2rem)] max-w-sm">
      @for (aviso of avisos.avisos(); track aviso.id) {
        <div class="flex items-start gap-3 p-4 rounded-xl shadow-lg border text-sm font-medium bg-white"
             [class.border-menta-400]="aviso.tipo === 'exito'"
             [class.border-red-300]="aviso.tipo === 'error'"
             [class.border-rosa-300]="aviso.tipo === 'info'" role="alert">
          <span class="mt-0.5 rounded-full p-1"
                [class.bg-menta-100]="aviso.tipo === 'exito'" [class.text-menta-700]="aviso.tipo === 'exito'"
                [class.bg-red-100]="aviso.tipo === 'error'" [class.text-red-600]="aviso.tipo === 'error'"
                [class.bg-rosa-100]="aviso.tipo === 'info'" [class.text-rosa-700]="aviso.tipo === 'info'">
            <app-icono [nombre]="aviso.tipo === 'error' ? 'alerta' : 'check'" [tam]="14" [grosor]="2.5"></app-icono>
          </span>
          <p class="flex-1">{{ aviso.texto }}</p>
          <button type="button" class="text-gray-400 hover:text-gray-700" (click)="avisos.cerrar(aviso.id)" aria-label="Cerrar">
            <app-icono nombre="x" [tam]="16"></app-icono>
          </button>
        </div>
      }
    </div>
  `,
})
export class Avisos {
  constructor(public avisos: AvisosService) { }
}
