import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { AdminService } from '../admin.service';
import { SesionService } from '../../core/sesion.service';
import { AvisosService } from '../../core/avisos.service';
import { Congelador, InsumoNecesario, Receta, TIPOS_PRODUCTO } from '../../core/modelos';
import { Pestanas, PESTANAS_PRODUCCION } from '../../shared/pestanas';

@Component({
  selector: 'app-nueva-orden',
  imports: [DecimalPipe, FormsModule, Pestanas],
  templateUrl: './nueva.html',
})
export class NuevaOrden implements OnInit {

  pestanas = PESTANAS_PRODUCCION;
  tipos = TIPOS_PRODUCTO;
  tipo: string = 'Paletas';
  recetas: Receta[] = [];
  congeladores: Congelador[] = [];

  id_receta: number | null = null;
  piezas: number = 50;
  responsable: string = '';
  id_congelador: number | null = null;
  notas: string = '';

  insumos: InsumoNecesario[] = [];
  alcanza: boolean = false;
  creando: boolean = false;
  private espera: any = null;

  constructor(
    private admin: AdminService,
    private sesion: SesionService,
    private avisos: AvisosService,
    private route: ActivatedRoute,
    private router: Router,
    private cdr: ChangeDetectorRef
  ) {
    this.responsable = this.sesion.usuario?.nombre || '';
  }

  ngOnInit(): void {
    const desdeReceta = Number(this.route.snapshot.queryParamMap.get('receta'));
    this.admin.getRecetas().subscribe({
      next: (respuesta) => {
        this.recetas = respuesta.recetas;
        const receta = this.recetas.find(r => r.id_receta === desdeReceta);
        if (receta) {
          this.tipo = receta.tipo;
          this.elegirReceta(receta);
        } else {
          this.cambiarTipo(this.tipo);
        }
        this.cdr.detectChanges();
      }
    });
    this.admin.getCongeladores().subscribe({
      next: (respuesta) => {
        this.congeladores = respuesta.congeladores;
        if (this.congeladores.length) { this.id_congelador = this.congeladores[0].id_congelador; }
        this.cdr.detectChanges();
      }
    });
  }

  get recetasDelTipo(): Receta[] {
    return this.recetas.filter(r => r.tipo === this.tipo);
  }

  cambiarTipo(tipo: string): void {
    this.tipo = tipo;
    const primera = this.recetasDelTipo[0];
    if (primera) { this.elegirReceta(primera); } else { this.id_receta = null; this.insumos = []; }
  }

  elegirReceta(receta: Receta): void {
    this.id_receta = receta.id_receta;
    this.piezas = receta.rinde_piezas;
    this.verificar();
  }

  cambioReceta(): void {
    const receta = this.recetas.find(r => r.id_receta === this.id_receta);
    if (receta) { this.elegirReceta(receta); }
  }

  /** Revisa en Flask si alcanzan los insumos (con medio segundo de espera al escribir) */
  verificar(): void {
    clearTimeout(this.espera);
    this.espera = setTimeout(() => {
      if (!this.id_receta || !(this.piezas > 0)) { this.insumos = []; this.cdr.detectChanges(); return; }
      this.admin.verificarInsumos(this.id_receta, this.piezas).subscribe({
        next: (respuesta) => {
          this.insumos = respuesta.insumos;
          this.alcanza = respuesta.alcanza;
          this.cdr.detectChanges();
        },
        error: (error) => this.avisos.error(error)
      });
    }, 300);
  }

  get faltantes(): InsumoNecesario[] {
    return this.insumos.filter(i => !i.alcanza);
  }

  iniciar(): void {
    if (!this.id_receta || !(this.piezas > 0) || !this.responsable.trim()) {
      this.avisos.error('Elige la receta, la cantidad y el responsable');
      return;
    }
    this.creando = true;
    this.admin.crearOrden({
      id_receta: this.id_receta, piezas: this.piezas, responsable: this.responsable,
      id_congelador: this.id_congelador, notas: this.notas, id_usuario: this.sesion.id
    }).subscribe({
      next: (respuesta) => {
        this.avisos.exito(`Lote ${respuesta.codigo_lote} iniciado. Los insumos se descontaron del inventario`);
        this.router.navigate(['/admin/produccion']);
      },
      error: (error) => {
        this.creando = false;
        this.avisos.error(error, 'No se pudo iniciar la producción');
        this.verificar();
        this.cdr.detectChanges();
      }
    });
  }
}
