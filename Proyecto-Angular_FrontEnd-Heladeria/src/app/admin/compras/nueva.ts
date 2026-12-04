import { ChangeDetectorRef, Component, Input, OnInit } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AdminService } from '../admin.service';
import { SesionService } from '../../core/sesion.service';
import { AvisosService } from '../../core/avisos.service';
import { DetalleCompra, Insumo, Proveedor } from '../../core/modelos';
import { Icono } from '../../shared/icono';
import { fechaLocal } from '../../core/fechas';

const IVA = 0.16;   // Iva de 16% se cambio

@Component({
  selector: 'app-nueva-compra',
  imports: [CurrencyPipe, FormsModule, RouterLink, Icono],
  templateUrl: './nueva.html',
})
export class NuevaCompra implements OnInit {

  /** Si la ruta es /compras/editar/:id se edita un borrador */
  @Input() id: string = '';

  proveedores: Proveedor[] = [];
  insumos: Insumo[] = [];
  preciosProveedor: Record<number, number> = {};

  id_proveedor: number | null = null;
  fecha_entrega_esperada: string = '';
  notas: string = '';
  detalle: DetalleCompra[] = [];

  // renglón que se está capturando
  nuevo = { id_insumo: null as number | null, cantidad: 1, costo_unitario: 0 };
  guardando: boolean = false;

  constructor(
    private admin: AdminService,
    private sesion: SesionService,
    private avisos: AvisosService,
    private route: ActivatedRoute,
    private router: Router,
    private cdr: ChangeDetectorRef
  ) { }

  ngOnInit(): void {
    this.fecha_entrega_esperada = fechaLocal(1);

    this.admin.getProveedores({ estado: 'Activo' }).subscribe({
      next: (respuesta) => {
        this.proveedores = respuesta.proveedores;
        const desdeDetalle = Number(this.route.snapshot.queryParamMap.get('proveedor'));
        if (desdeDetalle && !this.id) {
          this.id_proveedor = desdeDetalle;
          this.cambiarProveedor();
        }
        this.cdr.detectChanges();
      }
    });
    this.admin.getInsumos().subscribe({
      next: (respuesta) => {
        this.insumos = respuesta.insumos;
        this.cdr.detectChanges();
      }
    });

    if (this.id) {
      this.admin.getCompra(Number(this.id)).subscribe({
        next: (respuesta) => {
          const compra = respuesta.compra;
          if (compra.estado !== 'Borrador') {
            this.avisos.error('Solo se pueden editar compras en borrador');
            this.router.navigate(['/admin/compras']);
            return;
          }
          this.id_proveedor = compra.id_proveedor;
          this.fecha_entrega_esperada = compra.fecha_entrega_esperada || this.fecha_entrega_esperada;
          this.notas = compra.notas || '';
          this.detalle = compra.detalle;
          this.cambiarProveedor();
          this.cdr.detectChanges();
        }
      });
    }
  }

  /** Al elegir proveedor se traen sus precios para llenar el costo automáticamente */
  cambiarProveedor(): void {
    this.preciosProveedor = {};
    if (!this.id_proveedor) { return; }
    this.admin.getProveedor(this.id_proveedor).subscribe({
      next: (respuesta) => {
        (respuesta.proveedor.precios || []).forEach((p: any) => this.preciosProveedor[p.id_insumo] = p.precio);
        this.cdr.detectChanges();
      }
    });
  }

  /** Primero los insumos que vende el proveedor elegido */
  get insumosOrdenados(): Insumo[] {
    return [...this.insumos].sort((a, b) =>
      Number(b.id_insumo! in this.preciosProveedor) - Number(a.id_insumo! in this.preciosProveedor) || a.nombre.localeCompare(b.nombre));
  }

  insumo(id: number | null): Insumo | undefined {
    return this.insumos.find(i => i.id_insumo === Number(id));
  }

  cambiarInsumo(): void {
    const insumo = this.insumo(this.nuevo.id_insumo);
    if (!insumo) { return; }
    this.nuevo.costo_unitario = this.preciosProveedor[insumo.id_insumo!]
      ?? Math.round(insumo.costo_referencia * insumo.piezas_por_presentacion * 100) / 100;
  }

  agregar(): void {
    const insumo = this.insumo(this.nuevo.id_insumo);
    if (!insumo || this.nuevo.cantidad <= 0 || this.nuevo.costo_unitario < 0) {
      this.avisos.error('Elige un insumo, una cantidad y un costo válidos');
      return;
    }
    const existente = this.detalle.find(d => d.id_insumo === insumo.id_insumo);
    if (existente) {
      existente.cantidad = Number(existente.cantidad) + Number(this.nuevo.cantidad);
      existente.costo_unitario = Number(this.nuevo.costo_unitario);
    } else {
      this.detalle.push({
        id_insumo: insumo.id_insumo!, insumo: insumo.nombre, unidad: insumo.presentacion,
        cantidad: Number(this.nuevo.cantidad), costo_unitario: Number(this.nuevo.costo_unitario)
      });
    }
    this.nuevo = { id_insumo: null, cantidad: 1, costo_unitario: 0 };
  }

  quitar(indice: number): void {
    this.detalle.splice(indice, 1);
  }

  get subtotal(): number {
    return Math.round(this.detalle.reduce((s, d) => s + d.cantidad * d.costo_unitario, 0) * 100) / 100;
  }
  get iva(): number { return Math.round(this.subtotal * IVA * 100) / 100}
  get total(): number { return Math.round((this.subtotal + this.iva) * 100) / 100; }

  guardar(estado: 'En camino' | 'Borrador'): void {
    if (!this.id_proveedor) { this.avisos.error('Selecciona un proveedor'); return; }
    if (this.detalle.length === 0) { this.avisos.error('Agrega al menos un insumo a la compra'); return; }

    const datos = {
      id_proveedor: this.id_proveedor,
      fecha_entrega_esperada: this.fecha_entrega_esperada,
      notas: this.notas,
      estado,
      id_usuario: this.sesion.id,
      detalle: this.detalle.map(d => ({ id_insumo: d.id_insumo, cantidad: d.cantidad, costo_unitario: d.costo_unitario }))
    };

    this.guardando = true;
    const peticion = this.id ? this.admin.modificarCompra(Number(this.id), datos) : this.admin.agregarCompra(datos);
    peticion.subscribe({
      next: (respuesta) => {
        this.avisos.exito(respuesta.folio ? `${respuesta.mensaje} (${respuesta.folio})` : respuesta.mensaje);
        this.router.navigate(['/admin/compras']);
      },
      error: (error) => {
        this.guardando = false;
        this.avisos.error(error, 'No se pudo guardar la compra');
        this.cdr.detectChanges();
      }
    });
  }
}
