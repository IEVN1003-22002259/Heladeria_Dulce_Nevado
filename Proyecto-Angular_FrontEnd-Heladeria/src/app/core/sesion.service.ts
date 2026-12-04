import { Injectable } from '@angular/core';
import { Usuario } from './modelos';

/**
 * Guarda quién inició sesión (en localStorage) para saber su rol
 * y mostrar u ocultar pantallas.
 */
@Injectable({
  providedIn: 'root'
})
export class SesionService {

  private clave = 'dulce_nevado_usuario';

  usuario: Usuario | null = this.leer();

  private leer(): Usuario | null {
    try {
      const guardado = localStorage.getItem(this.clave) || sessionStorage.getItem(this.clave);
      return guardado ? JSON.parse(guardado) : null;
    } catch {
      return null;
    }
  }

  iniciar(usuario: Usuario, recordar: boolean = true): void {
    this.usuario = usuario;
    try {
      (recordar ? localStorage : sessionStorage).setItem(this.clave, JSON.stringify(usuario));
    } catch { }
  }

  actualizar(usuario: Usuario): void {
    this.iniciar(usuario);
  }

  cerrar(): void {
    this.usuario = null;
    try {
      localStorage.removeItem(this.clave);
      sessionStorage.removeItem(this.clave);
    } catch { }
  }

  get activo(): boolean { return this.usuario !== null; }
  get esAdmin(): boolean { return this.usuario?.rol === 'admin'; }
  get esEmpleado(): boolean { return this.usuario?.rol === 'empleado'; }
  get esStaff(): boolean { return this.esAdmin || this.esEmpleado; }
  get esCliente(): boolean { return this.usuario?.rol === 'cliente'; }
  get id(): number { return this.usuario?.id_usuario ?? 0; }

  get iniciales(): string {
    if (!this.usuario) { return ''; }
    return (this.usuario.nombre.charAt(0) + this.usuario.apellido.charAt(0)).toUpperCase();
  }

  get nombreRol(): string {
    const nombres = { admin: 'Administrador', empleado: 'Empleado', cliente: 'Cliente' };
    return this.usuario ? nombres[this.usuario.rol] : '';
  }
}
