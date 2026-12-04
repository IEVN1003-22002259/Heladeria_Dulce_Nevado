import { ChangeDetectorRef, Component, Input, OnInit } from '@angular/core';
import { FormArray, FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AdminService } from '../admin.service';
import { AvisosService } from '../../core/avisos.service';
import { Insumo } from '../../core/modelos';
import { Icono } from '../../shared/icono';

/** Sirve para "Nuevo proveedor" y para "Editar" (si la ruta trae :id) */
@Component({
  selector: 'app-formulario-proveedor',
  imports: [ReactiveFormsModule, RouterLink, Icono],
  templateUrl: './formulario.html',
})
export class FormularioProveedor implements OnInit {

  @Input() id: string = '';

  formulario: FormGroup;
  insumos: Insumo[] = [];
  guardando: boolean = false;

  categorias = ['Lácteos', 'Frutas', 'Endulzantes y aditivos', 'Empaques', 'Cacao y chocolate', 'Galletas y conos', 'Otros'];
  condiciones = ['Contado', 'Crédito 15 días', 'Crédito 30 días'];

  constructor(
    private fb: FormBuilder,
    private admin: AdminService,
    private avisos: AvisosService,
    private router: Router,
    private cdr: ChangeDetectorRef
  ) {
    this.formulario = this.fb.group({
      nombre: ['', Validators.required],
      nit_rfc: [''],
      categoria: ['', Validators.required],
      condiciones_pago: ['Contado'],
      contacto: [''],
      telefono: ['', Validators.required],
      correo: ['', Validators.email],
      direccion: [''],
      dias_entrega: [''],
      notas: [''],
      estado: ['Activo'],
      precios: this.fb.array([])
    });
  }

  get esEdicion(): boolean { return !!this.id; }

  get precios(): FormArray {
    return this.formulario.get('precios') as FormArray;
  }

  ngOnInit(): void {
    this.admin.getInsumos().subscribe({
      next: (respuesta) => {
        this.insumos = respuesta.insumos;
        this.cdr.detectChanges();
      }
    });

    if (this.esEdicion) {
      this.admin.getProveedor(Number(this.id)).subscribe({
        next: (respuesta) => {
          const proveedor = respuesta.proveedor;
          this.formulario.patchValue(proveedor);
          (proveedor.precios || []).forEach((p: any) => this.agregarPrecio(p.id_insumo, p.precio));
          this.cdr.detectChanges();
        },
        error: (error) => this.avisos.error(error, 'No se encontró el proveedor')
      });
    } else {
      this.agregarPrecio();
    }
  }

  agregarPrecio(id_insumo: number | null = null, precio: number | null = null): void {
    this.precios.push(this.fb.group({
      id_insumo: [id_insumo, Validators.required],
      precio: [precio, [Validators.required, Validators.min(0)]]
    }));
  }

  quitarPrecio(indice: number): void {
    this.precios.removeAt(indice);
  }

  unidadDe(id_insumo: number): string {
    const insumo = this.insumos.find(i => i.id_insumo === Number(id_insumo));
    return insumo ? insumo.presentacion : '—';
  }

  invalido(campo: string): boolean {
    const control = this.formulario.get(campo);
    return !!control && control.invalid && control.touched;
  }

  guardar(): void {
    // Se ignoran los renglones de insumo vacíos
    for (let i = this.precios.length - 1; i >= 0; i--) {
      const fila = this.precios.at(i).value;
      if (!fila.id_insumo && (fila.precio === null || fila.precio === '')) { this.quitarPrecio(i); }
    }
    if (this.formulario.invalid) {
      this.formulario.markAllAsTouched();
      this.avisos.error('Revisa los campos marcados');
      return;
    }

    this.guardando = true;
    const datos = this.formulario.value;
    const peticion = this.esEdicion
      ? this.admin.modificarProveedor(Number(this.id), datos)
      : this.admin.agregarProveedor(datos);

    peticion.subscribe({
      next: (respuesta) => {
        this.avisos.exito(respuesta.mensaje);
        this.router.navigate(['/admin/proveedores']);
      },
      error: (error) => {
        this.guardando = false;
        this.avisos.error(error, 'No se pudo guardar el proveedor');
        this.cdr.detectChanges();
      }
    });
  }
}
