import { ChangeDetectorRef, Component, OnDestroy, OnInit } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Observable, of, switchMap } from 'rxjs';
import { AdminService } from '../admin.service';
import { AvisosService } from '../../core/avisos.service';
import { Producto, TIPOS_PRODUCTO } from '../../core/modelos';
import { IconoHelado } from '../../shared/icono-helado';
import { Icono } from '../../shared/icono';
import { Paginacion, TablaBuscar, TablaPaginas } from '../../shared/paginacion';

const TIPOS_IMAGEN = ['image/png', 'image/jpeg', 'image/webp'];
const MAX_MB = 10;

/** Catálogo de helados que se venden en la tienda (CRUD en una sola pantalla) */
@Component({
  selector: 'app-productos',
  imports: [CurrencyPipe, ReactiveFormsModule, RouterLink, IconoHelado, Icono, TablaBuscar, TablaPaginas],
  templateUrl: './productos.html',
})
export class Productos implements OnInit, OnDestroy {

  tabla = new Paginacion<Producto>(p => [p.nombre, p.tipo, p.sabor, p.precio]);
  tipos = TIPOS_PRODUCTO;
  formulario: FormGroup;
  editandoId: number | null = null;
  mostrarFormulario: boolean = false;
  guardando: boolean = false;

  // Imagen del producto: la actual (de la BD), la nueva elegida y su vista previa
  imagenActual: string | null = null;
  archivoImagen: File | null = null;
  vistaPrevia: string = '';
  quitarImagen: boolean = false;
  errorImagen: string = '';

  constructor(
    private fb: FormBuilder,
    private admin: AdminService,
    private avisos: AvisosService,
    private cdr: ChangeDetectorRef
  ) {
    this.formulario = this.fb.group({
      nombre: ['', Validators.required],
      tipo: ['Paletas', Validators.required],
      sabor: ['', Validators.required],
      precio: [null, [Validators.required, Validators.min(0.5)]],
      precio_paquete6: [null],
      descripcion: [''],
      ingredientes: ['']
    });
  }

  ngOnInit(): void {
    this.cargar();
  }

  ngOnDestroy(): void {
    this.limpiarVistaPrevia();
  }

  cargar(): void {
    this.admin.getProductos().subscribe({
      next: (respuesta) => {
        this.tabla.datos = respuesta.productos;
        this.cdr.detectChanges();
      },
      error: (error) => this.avisos.error(error, 'No se pudo cargar el catálogo')
    });
  }

  nuevo(): void {
    this.editandoId = null;
    this.formulario.reset({ tipo: 'Paletas' });
    this.reiniciarImagen(null);
    this.mostrarFormulario = true;
  }

  editar(producto: Producto): void {
    this.editandoId = producto.id_producto!;
    this.formulario.reset(producto);
    this.reiniciarImagen(producto.imagen ?? null);
    this.mostrarFormulario = true;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  cancelar(): void {
    this.mostrarFormulario = false;
    this.reiniciarImagen(null);
  }

  // ---------------- Imagen ----------------

  /** Lo que se ve en el recuadro: la nueva, la actual o (si no hay) el ícono */
  get imagenMostrada(): string | null {
    if (this.vistaPrevia) { return this.vistaPrevia; }
    return this.quitarImagen ? null : this.imagenActual;
  }

  elegirImagen(evento: Event): void {
    const input = evento.target as HTMLInputElement;
    const archivo = input.files?.[0];
    input.value = '';          // para poder elegir el mismo archivo otra vez
    if (!archivo) { return; }

    if (!TIPOS_IMAGEN.includes(archivo.type)) {
      this.errorImagen = 'La imagen debe ser PNG, JPG o WEBP (de preferencia PNG sin fondo)';
      return;
    }
    if (archivo.size > MAX_MB * 1024 * 1024) {
      this.errorImagen = `La imagen pesa ${(archivo.size / 1024 / 1024).toFixed(1)} MB; el máximo es ${MAX_MB} MB`;
      return;
    }
    this.errorImagen = '';
    this.limpiarVistaPrevia();
    this.archivoImagen = archivo;
    this.vistaPrevia = URL.createObjectURL(archivo);
    this.quitarImagen = false;
  }

  borrarImagen(): void {
    this.limpiarVistaPrevia();
    this.archivoImagen = null;
    this.quitarImagen = !!this.imagenActual;
    this.errorImagen = '';
  }

  private reiniciarImagen(actual: string | null): void {
    this.limpiarVistaPrevia();
    this.imagenActual = actual;
    this.archivoImagen = null;
    this.quitarImagen = false;
    this.errorImagen = '';
  }

  private limpiarVistaPrevia(): void {
    if (this.vistaPrevia) {
      URL.revokeObjectURL(this.vistaPrevia);
      this.vistaPrevia = '';
    }
  }

  /** Después de guardar los datos: sube la imagen nueva o quita la anterior */
  private guardarImagen(id: number): Observable<any> {
    if (this.archivoImagen) {
      return this.admin.subirImagenProducto(id, this.archivoImagen);
    }
    if (this.quitarImagen) {
      return this.admin.quitarImagenProducto(id);
    }
    return of(null);
  }

  // ---------------- Guardar / eliminar ----------------

  guardar(): void {
    if (this.formulario.invalid) {
      this.formulario.markAllAsTouched();
      return;
    }
    const esNuevo = !this.editandoId;
    const peticion = esNuevo
      ? this.admin.agregarProducto(this.formulario.value)
      : this.admin.modificarProducto(this.editandoId!, this.formulario.value);

    let mensaje = '';
    this.guardando = true;
    peticion.pipe(
      switchMap((respuesta) => {
        mensaje = respuesta.mensaje;
        return this.guardarImagen(esNuevo ? respuesta.id_producto : this.editandoId!);
      })
    ).subscribe({
      next: () => {
        this.guardando = false;
        this.avisos.exito(mensaje + (esNuevo ? '. Ahora créale su receta.' : ''));
        this.mostrarFormulario = false;
        this.reiniciarImagen(null);
        this.cargar();
      },
      error: (error) => {
        this.guardando = false;
        this.avisos.error(error, 'No se pudo guardar el producto');
        if (mensaje) {           // los datos sí se guardaron, falló la imagen
          this.cargar();
        }
        this.cdr.detectChanges();
      }
    });
  }

  eliminar(producto: Producto): void {
    if (!confirm(`¿Eliminar ${producto.nombre}? Si ya se vendió, solo se ocultará de la tienda.`)) { return; }
    this.admin.eliminarProducto(producto.id_producto!).subscribe({
      next: (respuesta) => {
        this.avisos.exito(respuesta.mensaje);
        this.cargar();
      },
      error: (error) => this.avisos.error(error)
    });
  }
}
