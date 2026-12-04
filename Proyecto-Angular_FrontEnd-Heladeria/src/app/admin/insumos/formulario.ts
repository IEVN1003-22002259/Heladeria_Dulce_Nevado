import { ChangeDetectorRef, Component, Input, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AdminService } from '../admin.service';
import { AvisosService } from '../../core/avisos.service';
import { Proveedor } from '../../core/modelos';

/**
 * Alta / edición de un ingrediente o empaque.
 * Para que sea fácil de capturar, el mínimo y el costo se escriben POR PRESENTACIÓN
 * (ej. "10 paquetes" y "$45 el paquete") y aquí se convierten a la unidad base que guarda Flask.
 */
@Component({
  selector: 'app-formulario-insumo',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './formulario.html',
})
export class FormularioInsumo implements OnInit {

  @Input() id: string = '';

  formulario: FormGroup;
  proveedores: Proveedor[] = [];
  guardando: boolean = false;
  categoriasEmpaque = ['Vasos', 'Palitos', 'Bolsas', 'Etiquetas', 'Conos', 'Otros'];

  constructor(
    private fb: FormBuilder,
    private admin: AdminService,
    private avisos: AvisosService,
    private route: ActivatedRoute,
    private router: Router,
    private cdr: ChangeDetectorRef
  ) {
    const tipo = this.route.snapshot.queryParamMap.get('tipo') === 'empaque' ? 'empaque' : 'ingrediente';
    this.formulario = this.fb.group({
      nombre: ['', Validators.required],
      tipo: [tipo],
      categoria: [tipo === 'empaque' ? 'Otros' : null],
      unidad: [tipo === 'empaque' ? 'pieza' : 'kg', Validators.required],
      presentacion: [tipo === 'empaque' ? 'paquete' : 'kg', Validators.required],
      piezas_por_presentacion: [tipo === 'empaque' ? 100 : 1, [Validators.required, Validators.min(0.001)]],
      minimo_presentaciones: [0, [Validators.required, Validators.min(0)]],
      costo_presentacion: [0, [Validators.required, Validators.min(0)]],
      id_proveedor: [null]
    });
  }

  get esEdicion(): boolean { return !!this.id; }
  get esEmpaque(): boolean { return this.formulario.value.tipo === 'empaque'; }
  get unidadBase(): string { return this.formulario.value.unidad; }

  ngOnInit(): void {
    this.admin.getProveedores().subscribe({
      next: (respuesta) => {
        this.proveedores = respuesta.proveedores;
        this.cdr.detectChanges();
      }
    });

    if (this.esEdicion) {
      this.admin.getInsumo(Number(this.id)).subscribe({
        next: (respuesta) => {
          const i = respuesta.insumo;
          const piezas = i.piezas_por_presentacion || 1;
          this.formulario.patchValue({
            ...i,
            minimo_presentaciones: Math.round((i.stock_minimo / piezas) * 1000) / 1000,
            costo_presentacion: Math.round(i.costo_referencia * piezas * 100) / 100
          });
          this.cdr.detectChanges();
        },
        error: (error) => this.avisos.error(error, 'No se encontró el insumo')
      });
    }
  }

  guardar(): void {
    if (this.formulario.invalid) {
      this.formulario.markAllAsTouched();
      return;
    }
    const v = this.formulario.value;
    const piezas = Number(v.piezas_por_presentacion) || 1;
    const datos = {
      nombre: v.nombre, tipo: v.tipo, categoria: this.esEmpaque ? v.categoria : null,
      unidad: v.unidad, presentacion: v.presentacion, piezas_por_presentacion: piezas,
      stock_minimo: Number(v.minimo_presentaciones) * piezas,
      costo_referencia: Number(v.costo_presentacion) / piezas,
      id_proveedor: v.id_proveedor
    };

    this.guardando = true;
    const peticion = this.esEdicion ? this.admin.modificarInsumo(Number(this.id), datos) : this.admin.agregarInsumo(datos);
    peticion.subscribe({
      next: (respuesta) => {
        this.avisos.exito(respuesta.mensaje + (this.esEdicion ? '' : '. Su existencia entra con una compra o un ajuste.'));
        this.router.navigate([this.esEmpaque ? '/admin/empaques' : '/admin/ingredientes']);
      },
      error: (error) => {
        this.guardando = false;
        this.avisos.error(error, 'No se pudo guardar');
        this.cdr.detectChanges();
      }
    });
  }
}
