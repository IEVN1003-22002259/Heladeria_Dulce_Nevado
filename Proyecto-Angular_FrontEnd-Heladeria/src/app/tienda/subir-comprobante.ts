import { ChangeDetectorRef, Component, EventEmitter, Input, Output } from '@angular/core';
import { TiendaService } from './tienda.service';
import { SesionService } from '../core/sesion.service';
import { AvisosService } from '../core/avisos.service';

/** Caja para subir el comprobante de pago (método Ticket) */
@Component({
  selector: 'app-subir-comprobante',
  template: `
    <div class="rounded-2xl bg-amber-50 border border-amber-200 p-5">
      <h3 class="font-bold text-amber-900">{{ rechazado ? 'Tu comprobante fue rechazado' : 'Falta tu comprobante de pago' }}</h3>
      <p class="text-sm text-amber-900/80 mt-1">
        Deposita a <b>Banco Ejemplo · 0123 4567 8901 · Dulce Nevado</b> y sube la foto o PDF del comprobante.
      </p>
      <div class="flex flex-col sm:flex-row gap-3 mt-4">
        <input type="file" accept=".jpg,.jpeg,.png,.pdf" (change)="elegir($event)"
               class="flex-1 text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-white file:px-4 file:py-2 file:font-semibold">
        <button type="button" class="btn-rosa" [disabled]="!archivo || subiendo" (click)="subir()">
          {{ subiendo ? 'Subiendo…' : 'Subir comprobante' }}
        </button>
      </div>
    </div>
  `,
})
export class SubirComprobante {
  @Input({ required: true }) idPedido!: number;
  @Input() rechazado: boolean = false;
  @Output() subido = new EventEmitter<void>();

  archivo: File | null = null;
  subiendo: boolean = false;

  constructor(
    private tienda: TiendaService,
    private sesion: SesionService,
    private avisos: AvisosService,
    private cdr: ChangeDetectorRef
  ) { }

  elegir(evento: Event): void {
    const entrada = evento.target as HTMLInputElement;
    this.archivo = entrada.files && entrada.files.length ? entrada.files[0] : null;
  }

  subir(): void {
    if (!this.archivo) { return; }
    this.subiendo = true;
    this.tienda.subirComprobante(this.idPedido, this.sesion.id, this.archivo).subscribe({
      next: (respuesta) => {
        this.subiendo = false;
        this.avisos.exito(respuesta.mensaje);
        this.cdr.detectChanges();
        this.subido.emit();
      },
      error: (error) => {
        this.subiendo = false;
        this.avisos.error(error, 'No se pudo subir el comprobante');
        this.cdr.detectChanges();
      }
    });
  }
}
