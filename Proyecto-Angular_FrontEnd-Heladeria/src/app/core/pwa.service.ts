import { Injectable, signal } from '@angular/core';

/**
 * Funciones de PWA (app instalable):
 * - Guarda el aviso del navegador "beforeinstallprompt" para mostrar nuestro botón "Instalar app".
 * - Avisa cuando no hay internet.
 * Usa signals para que las pantallas se actualicen solas.
 */
@Injectable({
  providedIn: 'root'
})
export class PwaService {

  /** true cuando el navegador permite instalar la app (y todavía no está instalada) */
  readonly puedeInstalar = signal(false);
  /** true cuando se perdió la conexión a internet */
  readonly sinConexion = signal(typeof navigator !== 'undefined' && !navigator.onLine);

  private aviso: any = null;

  constructor() {
    window.addEventListener('beforeinstallprompt', (evento: Event) => {
      evento.preventDefault();          // el navegador no muestra su propio aviso; usamos nuestro botón
      this.aviso = evento;
      this.puedeInstalar.set(true);
    });
    window.addEventListener('appinstalled', () => {
      this.aviso = null;
      this.puedeInstalar.set(false);
    });
    window.addEventListener('online', () => this.sinConexion.set(false));
    window.addEventListener('offline', () => this.sinConexion.set(true));
  }

  /** ¿Ya se está usando como app instalada (sin barra del navegador)? */
  get instalada(): boolean {
    return window.matchMedia('(display-mode: standalone)').matches;
  }

  async instalar(): Promise<void> {
    if (!this.aviso) { return; }
    this.aviso.prompt();
    await this.aviso.userChoice;
    this.aviso = null;
    this.puedeInstalar.set(false);
  }
}
