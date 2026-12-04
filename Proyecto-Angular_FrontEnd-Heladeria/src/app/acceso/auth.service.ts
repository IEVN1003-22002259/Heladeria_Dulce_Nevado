import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API, Usuario } from '../core/modelos';

@Injectable({
  providedIn: 'root'
})
export class AuthService {

  url = API + '/auth';

  constructor(private http: HttpClient) { }

  login(correo: string, password: string, rol: string): Observable<any> {
    return this.http.post(this.url + '/login', { correo, password, rol });
  }

  registro(datos: any): Observable<any> {
    return this.http.post(this.url + '/registro', datos);
  }

  enviarCodigo(correo: string): Observable<any> {
    return this.http.post(this.url + '/recuperar/enviar', { correo });
  }

  verificarCodigo(correo: string, codigo: string): Observable<any> {
    return this.http.post(this.url + '/recuperar/verificar', { correo, codigo });
  }

  cambiarConCodigo(correo: string, codigo: string, password: string): Observable<any> {
    return this.http.post(this.url + '/recuperar/cambiar', { correo, codigo, password });
  }

  getPerfil(id: number): Observable<any> {
    return this.http.get(this.url + '/perfil/' + id);
  }

  modificarPerfil(id: number, datos: Partial<Usuario>): Observable<any> {
    return this.http.put(this.url + '/perfil/' + id, datos);
  }

  cambiarPassword(id: number, actual: string, nueva: string): Observable<any> {
    return this.http.put(this.url + '/perfil/' + id + '/password', { actual, nueva });
  }
}
