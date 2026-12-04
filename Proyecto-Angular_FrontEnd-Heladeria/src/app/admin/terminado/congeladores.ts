import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AdminService } from '../admin.service';
import { SesionService } from '../../core/sesion.service';
import { AvisosService } from '../../core/avisos.service';
import { Congelador } from '../../core/modelos';
import { EstadoColorPipe } from '../../shared/estado.pipe';
import { Icono } from '../../shared/icono';
import { Pestanas, PESTANAS_TERMINADO } from '../../shared/pestanas';
import { Paginacion, TablaBuscar, TablaPaginas } from '../../shared/paginacion';

@Component({
  selector: 'app-congeladores',
  imports: [FormsModule, EstadoColorPipe, Icono, Pestanas, TablaBuscar, TablaPaginas],
  templateUrl: './congeladores.html',
})
export class Congeladores implements OnInit {

  tablaBitacora = new Paginacion<any>(f => [f.hora, f.registro]);

  pestanas = PESTANAS_TERMINADO;
  congeladores: Congelador[] = [];
  bitacora: { hora: string; temperaturas: Record<string, number>; registro: string }[] = [];
  contenido: any[] = [];
  viendo: Congelador | null = null;
  registrando: Congelador | null = null;
  temperatura: number | null = null;

  constructor(
    private admin: AdminService,
    private sesion: SesionService,
    private avisos: AvisosService,
    private cdr: ChangeDetectorRef
  ) { }

  ngOnInit(): void {
    this.cargar();
  }

  cargar(): void {
    this.admin.getCongeladores().subscribe({
      next: (respuesta) => {
        this.congeladores = respuesta.congeladores;
        this.cdr.detectChanges();
      },
      error: (error) => this.avisos.error(error, 'No se pudieron cargar los congeladores')
    });
    this.admin.getBitacora().subscribe({
      next: (respuesta) => {
        this.bitacora = respuesta.filas;
        this.cdr.detectChanges();
      }
    });
  }

  verContenido(congelador: Congelador): void {
    if (this.viendo?.id_congelador === congelador.id_congelador) {
      this.viendo = null;
      return;
    }
    this.admin.getContenidoCongelador(congelador.id_congelador).subscribe({
      next: (respuesta) => {
        this.viendo = congelador;
        this.contenido = respuesta.lotes;
        this.cdr.detectChanges();
      }
    });
  }

  abrirRegistro(congelador: Congelador): void {
    this.registrando = congelador;
    this.temperatura = congelador.temperatura_actual;
  }

  guardarTemperatura(): void {
    if (!this.registrando || this.temperatura === null) { return; }
    this.admin.registrarTemperatura(this.registrando.id_congelador, this.temperatura, this.sesion.usuario?.nombre || '').subscribe({
      next: (respuesta) => {
        this.avisos.exito(respuesta.mensaje);
        this.registrando = null;
        this.cargar();
      },
      error: (error) => this.avisos.error(error)
    });
  }
}
