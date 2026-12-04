import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { TiendaService } from '../tienda.service';
import { CarritoService } from '../../core/carrito.service';
import { SesionService } from '../../core/sesion.service';
import { AvisosService } from '../../core/avisos.service';
import { ResumenCarrito } from '../../core/modelos';
import { Icono } from '../../shared/icono';
import { PasosCompra } from '../../shared/pasos-compra';
import { ResumenPedido } from '../resumen-pedido';

@Component({
  selector: 'app-entrega',
  imports: [ReactiveFormsModule, RouterLink, Icono, PasosCompra, ResumenPedido],
  templateUrl: './entrega.html',
})
export class Entrega implements OnInit {

  formulario: FormGroup;
  resumen: ResumenCarrito | null = null;

  constructor(
    private fb: FormBuilder,
    private carrito: CarritoService,
    private sesion: SesionService,
    private tienda: TiendaService,
    private avisos: AvisosService,
    private router: Router,
    private cdr: ChangeDetectorRef
  ) {
    const usuario = this.sesion.usuario;
    const anterior = this.carrito.entrega;
    this.formulario = this.fb.group({
      tipo_entrega: [anterior?.tipo_entrega || 'domicilio'],
      nombre_recibe: [anterior?.nombre_recibe || (usuario ? usuario.nombre + ' ' + usuario.apellido : ''), Validators.required],
      telefono: [anterior?.telefono || usuario?.telefono || '', Validators.required],
      calle: [anterior?.calle || usuario?.direccion || ''],
      colonia: [anterior?.colonia || ''],
      referencias: [anterior?.referencias || ''],
      horario: [anterior?.horario || 'Lo antes posible'],
      instrucciones: [anterior?.instrucciones || ''],
      guardar_direccion: [anterior?.guardar_direccion ?? true]
    });
  }

  ngOnInit(): void {
    if (this.carrito.items.length === 0) {
      this.router.navigate(['/carrito']);
      return;
    }
    this.aplicarValidaciones();
    this.calcular();
  }

  get esDomicilio(): boolean {
    return this.formulario.value.tipo_entrega === 'domicilio';
  }

  elegir(tipo: 'domicilio' | 'recoger'): void {
    this.formulario.patchValue({ tipo_entrega: tipo });
    this.aplicarValidaciones();
    this.calcular();
  }

  /** Calle y colonia solo son obligatorias si es a domicilio */
  aplicarValidaciones(): void {
    ['calle', 'colonia'].forEach(campo => {
      const control = this.formulario.get(campo)!;
      control.setValidators(this.esDomicilio ? Validators.required : null);
      control.updateValueAndValidity();
    });
  }

  calcular(): void {
    this.tienda.calcularCarrito(this.carrito.itemsParaApi, this.carrito.cupon, this.formulario.value.tipo_entrega).subscribe({
      next: (respuesta) => {
        this.resumen = respuesta.resumen;
        this.cdr.detectChanges();
      },
      error: (error) => this.avisos.error(error, 'No se pudo calcular tu pedido')
    });
  }

  invalido(campo: string): boolean {
    const control = this.formulario.get(campo);
    return !!control && control.invalid && control.touched;
  }

  continuar(): void {
    if (this.formulario.invalid) {
      this.formulario.markAllAsTouched();
      return;
    }
    this.carrito.guardarEntrega(this.formulario.value);
    this.router.navigate(['/checkout/pago']);
  }
}
