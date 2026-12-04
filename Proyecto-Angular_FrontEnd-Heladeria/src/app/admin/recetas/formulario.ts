import { ChangeDetectorRef, Component, Input, OnInit } from '@angular/core';
import { FormArray, FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AdminService } from '../admin.service';
import { AvisosService } from '../../core/avisos.service';
import { Insumo, Producto } from '../../core/modelos';
import { Icono } from '../../shared/icono';

@Component({
  selector: 'app-formulario-receta',
  imports: [ReactiveFormsModule, RouterLink, Icono],
  templateUrl: './formulario.html',
})
export class FormularioReceta implements OnInit {

  @Input() id: string = '';

  formulario: FormGroup;
  productos: Producto[] = [];
  ingredientes: Insumo[] = [];
  guardando: boolean = false;

  constructor(
    private fb: FormBuilder,
    private admin: AdminService,
    private avisos: AvisosService,
    private router: Router,
    private cdr: ChangeDetectorRef
  ) {
    this.formulario = this.fb.group({
      id_producto: [null, Validators.required],
      rinde_piezas: [50, [Validators.required, Validators.min(1)]],
      tiempo_horas: [6, [Validators.required, Validators.min(0)]],
      costo_mano_obra: [10, [Validators.required, Validators.min(0)]],
      preparacion: [''],
      insumos: this.fb.array([])
    });
  }

  get esEdicion(): boolean { return !!this.id; }
  get insumos(): FormArray { return this.formulario.get('insumos') as FormArray; }

  /** En una receta nueva solo se ofrecen productos que todavía no tienen receta */
  get productosDisponibles(): Producto[] {
    return this.productos.filter(p => !p.id_receta || p.id_receta === Number(this.id));
  }

  ngOnInit(): void {
    this.admin.getProductos().subscribe({
      next: (respuesta) => {
        this.productos = respuesta.productos;
        this.cdr.detectChanges();
      }
    });
    this.admin.getInsumos({ tipo: 'ingrediente' }).subscribe({
      next: (respuesta) => {
        this.ingredientes = respuesta.insumos;
        this.cdr.detectChanges();
      }
    });

    if (this.esEdicion) {
      this.admin.getReceta(Number(this.id)).subscribe({
        next: (respuesta) => {
          const r = respuesta.receta;
          this.formulario.patchValue(r);
          (r.insumos || []).forEach((i: any) => this.agregarIngrediente(i.id_insumo, i.cantidad));
          this.cdr.detectChanges();
        },
        error: (error) => this.avisos.error(error, 'No se encontró la receta')
      });
    } else {
      this.agregarIngrediente();
    }
  }

  agregarIngrediente(id_insumo: number | null = null, cantidad: number | null = null): void {
    this.insumos.push(this.fb.group({
      id_insumo: [id_insumo, Validators.required],
      cantidad: [cantidad, [Validators.required, Validators.min(0.001)]]
    }));
  }

  unidadDe(id: number): string {
    return this.ingredientes.find(i => i.id_insumo === Number(id))?.unidad || '';
  }

  guardar(): void {
    if (this.formulario.invalid || this.insumos.length === 0) {
      this.formulario.markAllAsTouched();
      this.avisos.error('Completa el producto, lo que rinde y al menos un ingrediente');
      return;
    }
    this.guardando = true;
    const datos = this.formulario.value;
    const peticion = this.esEdicion ? this.admin.modificarReceta(Number(this.id), datos) : this.admin.agregarReceta(datos);
    peticion.subscribe({
      next: (respuesta) => {
        this.avisos.exito(respuesta.mensaje);
        this.router.navigate(['/admin/recetas', this.esEdicion ? this.id : respuesta.id_receta]);
      },
      error: (error) => {
        this.guardando = false;
        this.avisos.error(error, 'No se pudo guardar la receta');
        this.cdr.detectChanges();
      }
    });
  }
}
