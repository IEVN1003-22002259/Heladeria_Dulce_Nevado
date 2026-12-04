import { Pipe, PipeTransform } from '@angular/core';

/**
 * Regresa las clases de color para la etiqueta de un estado.
 * Uso: <span class="chip" [class]="pedido.estado | estadoColor">{{ pedido.estado }}</span>
 */
@Pipe({
  name: 'estadoColor',
  standalone: true,
})
export class EstadoColorPipe implements PipeTransform {

  transform(estado: string | null | undefined): string {
    const base = 'chip ';
    switch (estado) {
      // verde = todo bien
      case 'Activo': case 'Suficiente': case 'Fresco': case 'Completo': case 'Recibida':
      case 'Entregado': case 'Pagado': case 'Temperatura OK': case 'Terminada':
        return base + 'bg-menta-100 text-menta-700';
      // rojo = urgente
      case 'Stock bajo': case 'Vencido': case 'Vence hoy': case 'Vence mañana': case 'Cancelada': case 'Cancelado':
      case 'No recogido': case 'Rechazado': case 'Revisar':
        return base + 'bg-rosa-100 text-rosa-700';
      // amarillo = atención
      case 'Cerca del mínimo': case 'Caducidad': case 'Vence pronto': case 'Recibida parcial': case 'Pendiente de pago':
      case 'Pago por verificar': case 'Por verificar': case 'Pendiente': case 'Borrador': case 'Faltan':
        return base + 'bg-amber-100 text-amber-800';
      // azul / morado = en movimiento
      case 'En camino': case 'Pedido': case 'Listo para recoger':
        return base + 'bg-blue-100 text-blue-800';
      case 'En preparación': case 'En proceso': case 'Recibido': case 'Compra':
        return base + 'bg-violet-100 text-violet-800';
      case 'Inactivo':
        return base + 'bg-gray-200 text-gray-700';
      default:
        return base + 'bg-gray-100 text-gray-700';
    }
  }
}
