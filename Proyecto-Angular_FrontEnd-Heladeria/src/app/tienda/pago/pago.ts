import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { TiendaService } from '../tienda.service';
import { CarritoService } from '../../core/carrito.service';
import { SesionService } from '../../core/sesion.service';
import { AvisosService } from '../../core/avisos.service';
import { LimiteEfectivo, ResumenCarrito } from '../../core/modelos';
import { Icono } from '../../shared/icono';
import { PasosCompra } from '../../shared/pasos-compra';
import { ResumenPedido } from '../resumen-pedido';

type Metodo = 'tarjeta' | 'efectivo' | 'ticket';

@Component({
  selector: 'app-pago',
  imports: [CurrencyPipe, ReactiveFormsModule, RouterLink, Icono, PasosCompra, ResumenPedido],
  templateUrl: './pago.html',
})
export class Pago implements OnInit {

  metodo: Metodo = 'tarjeta';
  resumen: ResumenCarrito | null = null;
  limite: LimiteEfectivo | null = null;
  tarjeta: FormGroup;
  comprobante: File | null = null;
  pagando: boolean = false;

  constructor(
    private fb: FormBuilder,
    public carrito: CarritoService,
    private sesion: SesionService,
    private tienda: TiendaService,
    private avisos: AvisosService,
    private router: Router,
    private cdr: ChangeDetectorRef
  ) {
    this.tarjeta = this.fb.group({
      nombre: ['', Validators.required],
      numero: ['', [Validators.required, Validators.pattern('^[0-9 ]{16,19}$')]],
      vencimiento: ['', [Validators.required, Validators.pattern('^(0[1-9]|1[0-2])/[0-9]{2}$')]],
      cvv: ['', [Validators.required, Validators.pattern('^[0-9]{3,4}$')]]
    });
  }

  ngOnInit(): void {
    if (this.carrito.items.length === 0 || !this.carrito.entrega) {
      this.router.navigate(['/carrito']);
      return;
    }
    this.tienda.calcularCarrito(this.carrito.itemsParaApi, this.carrito.cupon, this.entrega.tipo_entrega).subscribe({
      next: (respuesta) => {
        this.resumen = respuesta.resumen;
        this.cdr.detectChanges();
      },
      error: (error) => this.avisos.error(error, 'No se pudo calcular tu pedido')
    });
    this.tienda.getLimiteEfectivo(this.sesion.id).subscribe({
      next: (respuesta) => {
        this.limite = respuesta.limite;
        this.cdr.detectChanges();
      }
    });
  }

  get entrega() {
    return this.carrito.entrega!;
  }

  get textoEntrega(): string {
    const e = this.entrega;
    return e.tipo_entrega === 'domicilio'
      ? `${e.calle}, ${e.colonia} · ${e.nombre_recibe} · ${e.telefono}`
      : `Recoger en tienda · ${e.nombre_recibe} · ${e.telefono}`;
  }

  /**
   * Regla del pago en efectivo:
   *  - solo para recoger en tienda
   *  - bloqueado en la primera compra; después $100 por pedido entregado, máximo $1,000
   */
  get motivoSinEfectivo(): string {
    if (this.entrega.tipo_entrega !== 'recoger') {
      return 'Solo disponible si eliges Recoger en tienda';
    }
    if (!this.limite) {
      return 'Consultando tu historial…';
    }
    if (!this.limite.habilitado) {
      return this.limite.mensaje;
    }
    if (this.resumen && this.resumen.total > this.limite.limite) {
      return `Tu límite en efectivo es de $${this.limite.limite}`;
    }
    return '';
  }

  elegirArchivo(evento: Event): void {
    const entrada = evento.target as HTMLInputElement;
    this.comprobante = entrada.files && entrada.files.length ? entrada.files[0] : null;
  }

  invalido(campo: string): boolean {
    const control = this.tarjeta.get(campo);
    return !!control && control.invalid && control.touched;
  }

  pagar(): void {
    if (this.metodo === 'tarjeta' && this.tarjeta.invalid) {
      this.tarjeta.markAllAsTouched();
      return;
    }
    if (this.metodo === 'efectivo' && this.motivoSinEfectivo) {
      this.avisos.error(this.motivoSinEfectivo);
      return;
    }

    const pedido = {
      id_usuario: this.sesion.id,
      ...this.entrega,
      metodo_pago: this.metodo,
      tarjeta: this.metodo === 'tarjeta' ? this.tarjeta.value : null,
      cupon: this.carrito.cupon,
      items: this.carrito.itemsParaApi
    };

    this.pagando = true;
    this.tienda.crearPedido(pedido).subscribe({
      next: (respuesta) => {
        this.carrito.vaciar();
        // Si pagó con ticket y ya eligió su comprobante, se sube de una vez
        if (this.metodo === 'ticket' && this.comprobante) {
          this.tienda.subirComprobante(respuesta.id_pedido, this.sesion.id, this.comprobante).subscribe({
            next: () => this.irAConfirmacion(respuesta.id_pedido),
            error: (error) => {
              this.avisos.error(error, 'El pedido se creó, pero no se pudo subir el comprobante');
              this.irAConfirmacion(respuesta.id_pedido);
            }
          });
        } else {
          this.irAConfirmacion(respuesta.id_pedido);
        }
      },
      error: (error) => {
        this.pagando = false;
        this.avisos.error(error, 'No se pudo registrar el pedido');
        this.cdr.detectChanges();
      }
    });
  }

  private irAConfirmacion(id: number): void {
    this.router.navigate(['/checkout/confirmacion', id]);
  }
}
