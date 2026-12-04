import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AvisosService } from '../../core/avisos.service';
import { Icono } from '../../shared/icono';
import { ACCESOS, Acceso, accesosElegidos, guardarAccesos } from './accesos-datos';

@Component({
  selector: 'app-accesos',
  imports: [RouterLink, Icono],
  template: `
    <div class="mb-6">
      <h1 class="titulo">Accesos rápidos</h1>
      <p class="subtitulo">Las tareas que más se repiten, a un clic</p>
    </div>

    <div class="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
      @for (acceso of elegidos; track acceso.id; let i = $index) {
        <a [routerLink]="acceso.ruta" class="rounded-2xl p-6 min-h-36 flex flex-col justify-between font-bold text-lg transition hover:brightness-95"
           [class.bg-rosa-100]="i % 2 === 0" [class.bg-menta-100]="i % 2 === 1">
          <app-icono [nombre]="acceso.icono" [tam]="30"></app-icono>
          {{ acceso.texto }}
        </a>
      }
    </div>

    <div class="tarjeta p-6 mt-6">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 class="text-xl font-bold">Personaliza tus accesos</h2>
          <p class="text-gray-500 text-sm">Elige hasta 6 atajos. Los primeros 4 aparecen en el Panel principal.</p>
        </div>
        <button type="button" class="btn-rosa" (click)="editando = !editando">
          <app-icono nombre="lapiz" [tam]="16"></app-icono> {{ editando ? 'Listo' : 'Editar accesos' }}
        </button>
      </div>

      @if (editando) {
        <div class="grid sm:grid-cols-2 lg:grid-cols-3 gap-2 mt-5">
          @for (acceso of todos; track acceso.id) {
            <label class="flex items-center gap-3 rounded-xl border border-gray-200 p-3 cursor-pointer hover:bg-gray-50"
                   [class.border-rosa-400]="seleccion.includes(acceso.id)">
              <input type="checkbox" class="rounded accent-rosa-500" [checked]="seleccion.includes(acceso.id)" (change)="alternar(acceso.id)">
              <app-icono [nombre]="acceso.icono" [tam]="18"></app-icono> {{ acceso.texto }}
            </label>
          }
        </div>
      }
    </div>
  `,
})
export class Accesos {

  todos: Acceso[] = ACCESOS;
  elegidos: Acceso[] = accesosElegidos();
  seleccion: string[] = this.elegidos.map(a => a.id);
  editando: boolean = false;

  constructor(private avisos: AvisosService) { }

  alternar(id: string): void {
    if (this.seleccion.includes(id)) {
      this.seleccion = this.seleccion.filter(s => s !== id);
    } else if (this.seleccion.length >= 6) {
      this.avisos.error('Puedes elegir máximo 6 accesos');
      return;
    } else {
      this.seleccion = [...this.seleccion, id];
    }
    guardarAccesos(this.seleccion);
    this.elegidos = accesosElegidos();
  }
}
