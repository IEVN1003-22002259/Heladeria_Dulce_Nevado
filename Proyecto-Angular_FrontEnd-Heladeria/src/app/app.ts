import { Component, OnInit } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { initFlowbite } from 'flowbite';
import { Avisos } from './shared/avisos';

import { Icono } from './shared/icono';
import { PwaService } from './core/pwa.service';

@Component({
  imports: [RouterOutlet, Avisos, Icono],
  selector: 'app-root',
  template: `
   @if (pwa.sinConexion()) {
      <div class="print:hidden fixed bottom-4 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 rounded-full bg-tinta text-white text-sm font-semibold px-4 py-2.5 shadow-lg" role="status">
        <app-icono nombre="sin-wifi" [tam]="16"></app-icono> Sin conexión a internet · mostrando lo guardado
      </div>
    }
    <router-outlet></router-outlet>
    <app-avisos></app-avisos>
  `,
})
export class App implements OnInit {

  constructor(public pwa: PwaService) { }

  ngOnInit(): void {
    initFlowbite();
  }

}
