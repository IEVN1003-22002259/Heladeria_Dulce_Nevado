import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { TiendaService } from '../tienda.service';
import { CarritoService } from '../../core/carrito.service';
import { AvisosService } from '../../core/avisos.service';
import { ResumenCarrito } from '../../core/modelos';
import { IconoHelado } from '../../shared/icono-helado';
import { Icono } from '../../shared/icono';
import { PasosCompra } from '../../shared/pasos-compra';
import { ResumenPedido } from '../resumen-pedido';

@Component({
  selector: 'app-carrito',
  imports: [CurrencyPipe, FormsModule, RouterLink, IconoHelado, Icono, PasosCompra, ResumenPedido],
  templateUrl: './carrito.html',
})
export class Carrito implements OnInit {

  resumen: ResumenCarrito | null = null;
  codigoCupon: string = '';
  mensajeCupon: string = '';
  cuponValido: boolean = false;

  constructor(
    public carrito: CarritoService,
    private tienda: TiendaService,
    private avisos: AvisosService,
    private router: Router,
    private cdr: ChangeDetectorRef
  ) { }

  ngOnInit(): void {
    this.codigoCupon = this.carrito.cupon;
    this.calcular();
  }

  /** Los totales los calcula Flask (precios reales, cupón y envío) */
  calcular(): void {
    if (this.carrito.items.length === 0) {
      this.resumen = null;
      return;
    }
    const tipoEntrega = this.carrito.entrega?.tipo_entrega || 'domicilio';
    this.tienda.calcularCarrito(this.carrito.itemsParaApi, this.carrito.cupon, tipoEntrega).subscribe({
      next: (respuesta) => {
        this.resumen = respuesta.resumen;
        this.mensajeCupon = respuesta.resumen.mensaje_cupon || '';
        this.cuponValido = respuesta.resumen.descuento > 0;
        this.cdr.detectChanges();
      },
      error: (error) => {
        // Si el cupón no sirve, se quita y se vuelve a calcular sin él
        if (this.carrito.cupon) {
          this.mensajeCupon = error?.error?.mensaje || 'El cupón no es válido';
          this.cuponValido = false;
          this.carrito.aplicarCupon('');
          this.calcular();
        } else {
          this.avisos.error(error, 'No se pudo calcular tu carrito');
        }
        this.cdr.detectChanges();
      }
    });
  }

  cambiar(id_producto: number, cantidad: number): void {
    const item = this.carrito.items.find(i => i.id_producto === id_producto);
    if (item && cantidad > item.disponibles) {
      this.avisos.error(`Solo quedan ${item.disponibles} piezas de ${item.nombre}`);
      return;
    }
    this.carrito.cambiarCantidad(id_producto, cantidad);
    this.calcular();
  }

  quitar(id_producto: number): void {
    this.carrito.quitar(id_producto);
    this.calcular();
  }

  aplicarCupon(): void {
    this.carrito.aplicarCupon(this.codigoCupon);
    this.calcular();
  }

  continuar(): void {
    this.router.navigate(['/checkout/entrega']);
  }
}
