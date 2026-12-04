import { Injectable, signal } from '@angular/core';

export interface Aviso {
  id: number;
  texto: string;
  tipo: 'exito' | 'error' | 'info';
}

/** Mensajes flotantes (toasts) en lugar de alert() */
@Injectable({
  providedIn: 'root'
})
export class AvisosService {

  avisos = signal<Aviso[]>([]);
  private contador = 0;

  mostrar(texto: string, tipo: 'exito' | 'error' | 'info' = 'exito'): void {
    const id = ++this.contador;
    this.avisos.update(lista => [...lista, { id, texto, tipo }]);
    setTimeout(() => this.cerrar(id), tipo === 'error' ? 6000 : 3500);
  }

  exito(texto: string): void { this.mostrar(texto, 'exito'); }
  info(texto: string): void { this.mostrar(texto, 'info'); }

  /** Muestra el mensaje que manda Flask, o uno genérico si no hay conexión */
  error(error: any, porDefecto: string = 'Ocurrió un error'): void {
    let texto = porDefecto;
    if (typeof error === 'string') {
      texto = error;
    } else if (error?.error?.mensaje) {
      texto = error.error.mensaje;
    } else if (error?.status === 0) {
      texto = 'No hay conexión con el servidor. ¿Está corriendo Flask?';
    }
    this.mostrar(texto, 'error');
  }

  cerrar(id: number): void {
    this.avisos.update(lista => lista.filter(a => a.id !== id));
  }
}
