import { AfterViewInit, Component, ElementRef, EventEmitter, HostListener, OnDestroy, Output, ViewChild } from '@angular/core';
import { Icono } from './icono';

/**
 * Ventana emergente con los Términos y condiciones y el Aviso de privacidad de Dulce Nevado.
 * - "Acepto" → emite (aceptar) y el registro marca la casilla.
 * - "Cerrar", la X, la tecla Esc o tocar afuera → emite (cerrar) y la casilla se queda como estaba.
 */
@Component({
  selector: 'app-politicas',
  imports: [Icono],
  template: `
    <div class="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4" (click)="cerrar.emit()">
      <div #ventana class="bg-white w-full sm:max-w-2xl rounded-t-3xl sm:rounded-3xl shadow-xl flex flex-col max-h-[92vh] sm:max-h-[85vh] outline-none"
           role="dialog" aria-modal="true" aria-labelledby="titulo-politicas" tabindex="-1" (click)="$event.stopPropagation()">

        <!-- Encabezado -->
        <div class="flex items-start justify-between gap-3 px-6 pt-5 pb-4 border-b border-gray-100">
          <div>
            <h2 id="titulo-politicas" class="text-xl font-extrabold">Términos y aviso de privacidad</h2>
            <p class="text-xs text-gray-500 mt-0.5">Dulce Nevado · Última actualización: noviembre de 2026</p>
          </div>
          <button type="button" class="p-2 -m-2 rounded-full hover:bg-gray-100" (click)="cerrar.emit()" aria-label="Cerrar">
            <app-icono nombre="x" [tam]="20"></app-icono>
          </button>
        </div>

        <!-- Contenido con scroll -->
        <div #contenido class="overflow-y-auto px-6 py-5 text-sm text-gray-700 leading-relaxed space-y-5" (scroll)="revisarFinal()">
          <p>
            Bienvenido a <b>Dulce Nevado</b>, heladería artesanal. Al crear tu cuenta y usar nuestra tienda en línea
            aceptas estos términos y el tratamiento de tus datos que se describe en el aviso de privacidad.
            Te pedimos leerlos con calma; si tienes dudas, escríbenos antes de aceptar.
          </p>

          <section>
            <h3 class="politica-titulo">Parte 1 · Términos y condiciones de uso</h3>

            <h4 class="politica-subtitulo">1. Tu cuenta</h4>
            <ul class="politica-lista">
              <li>Los datos que registres (nombre, correo y teléfono) deben ser verdaderos y estar actualizados.</li>
              <li>Tu contraseña es personal. Eres responsable de lo que se haga con tu cuenta; si crees que alguien más la usa, cámbiala desde "Recuperar contraseña".</li>
              <li>Cada cuenta tiene su propio carrito y sus propios datos de entrega. Al cerrar sesión tu carrito se guarda para la próxima vez.</li>
              <li>Podemos suspender cuentas que se usen para hacer pedidos falsos o que incumplan estos términos.</li>
            </ul>

            <h4 class="politica-subtitulo">2. Productos y precios</h4>
            <ul class="politica-lista">
              <li>Nuestros helados se elaboran de forma artesanal; el color, tamaño y decoración pueden variar un poco respecto a las fotos.</li>
              <li>Los precios están en pesos mexicanos (MXN). El precio que se cobra es el que muestra el resumen al momento de confirmar el pedido.</li>
              <li>La existencia es limitada. Si un helado se agota mientras compras, te avisaremos antes de cobrar.</li>
              <li>Los paquetes de 6 piezas del mismo helado tienen precio especial cuando así se indique.</li>
            </ul>

            <h4 class="politica-subtitulo">3. Pagos</h4>
            <ul class="politica-lista">
              <li><b>Tarjeta:</b> el pago se procesa al confirmar el pedido. Dulce Nevado no guarda el número completo ni el código de seguridad de tu tarjeta.</li>
              <li><b>Ticket (transferencia o depósito):</b> después de confirmar debes subir la foto o PDF de tu comprobante. Preparamos el pedido cuando el personal verifica el pago; si el comprobante no es válido te pediremos otro.</li>
              <li><b>Efectivo:</b> solo para pedidos que recoges en tienda y se habilita después de tu primera compra entregada. Por cada compra entregada tu límite sube $100, hasta un máximo de $1,000 por pedido.</li>
            </ul>

            <h4 class="politica-subtitulo">4. Entregas y recolección</h4>
            <ul class="politica-lista">
              <li>El envío a domicilio tiene un costo de $20 y solo se realiza dentro de nuestra zona de reparto.</li>
              <li>Revisa que la dirección, el teléfono y las referencias sean correctos; si el repartidor no puede localizarte, el pedido podría regresar a la tienda.</li>
              <li>Los helados son productos congelados: recíbelos y guárdalos en el congelador lo antes posible. No nos hacemos responsables por productos que se derritan después de la entrega.</li>
              <li>Si eliges "Recoger en tienda", tu pedido te espera cuando su estado sea "Listo para recoger".</li>
            </ul>

            <h4 class="politica-subtitulo">5. Cancelaciones y pedidos no recogidos</h4>
            <ul class="politica-lista">
              <li>Puedes cancelar tu pedido desde "Mis pedidos" mientras no haya entrado a preparación.</li>
              <li>Si pagaste con tarjeta o ticket y tu pedido se cancela antes de prepararse, se te reembolsa el importe por el mismo medio.</li>
              <li>Un pedido que no se recoge se marca como "No recogido" y reduce tu límite para pagar en efectivo (cada uno resta el equivalente a dos compras).</li>
            </ul>

            <h4 class="politica-subtitulo">6. Cupones y promociones</h4>
            <ul class="politica-lista">
              <li>Los cupones se aplican una vez por pedido, no son canjeables por dinero y pueden tener vigencia o aplicar solo a cierto tipo de helado.</li>
              <li>Dulce Nevado puede terminar una promoción en cualquier momento; respetaremos los pedidos ya confirmados.</li>
            </ul>

            <h4 class="politica-subtitulo">7. Alergias e ingredientes</h4>
            <p>
              Nuestros helados pueden contener <b>leche</b>, <b>gluten</b> (barquillos, sándwiches y galletas) y trazas de
              otros alérgenos, ya que se elaboran en la misma cocina. Consulta los ingredientes de cada producto antes de comprar.
            </p>
          </section>

          <section>
            <h3 class="politica-titulo">Parte 2 · Aviso de privacidad</h3>
            <p>
              Dulce Nevado es responsable del tratamiento de tus datos personales, conforme a la Ley Federal de Protección de
              Datos Personales en Posesión de los Particulares.
            </p>

            <h4 class="politica-subtitulo">8. Datos que recabamos</h4>
            <ul class="politica-lista">
              <li><b>Identificación y contacto:</b> nombre, apellido, correo electrónico y teléfono.</li>
              <li><b>Entrega:</b> dirección, colonia, referencias y nombre de quien recibe.</li>
              <li><b>Compras:</b> historial de pedidos, método de pago elegido y comprobantes de pago que subas.</li>
              <li>No recabamos datos personales sensibles. La contraseña se guarda cifrada y nadie del personal puede verla.</li>
            </ul>

            <h4 class="politica-subtitulo">9. Para qué usamos tus datos</h4>
            <p class="font-semibold">Finalidades necesarias:</p>
            <ul class="politica-lista">
              <li>Crear y administrar tu cuenta.</li>
              <li>Procesar, preparar, cobrar y entregar tus pedidos.</li>
              <li>Verificar tus comprobantes de pago y calcular tu límite de pago en efectivo.</li>
              <li>Enviarte el código para recuperar tu contraseña y avisos sobre el estado de tus pedidos.</li>
            </ul>
            <p class="font-semibold mt-2">Finalidades opcionales:</p>
            <ul class="politica-lista">
              <li>Enviarte promociones, cupones y novedades. Puedes pedirnos en cualquier momento que dejemos de enviarlas.</li>
            </ul>

            <h4 class="politica-subtitulo">10. Con quién compartimos tus datos</h4>
            <p>
              No vendemos ni rentamos tus datos. Solo los compartimos con quien es necesario para cumplir tu pedido
              (por ejemplo, el repartidor recibe tu nombre, teléfono y dirección) o cuando una autoridad lo requiera conforme a la ley.
            </p>

            <h4 class="politica-subtitulo">11. Cómo protegemos tu información</h4>
            <p>
              Solo el personal autorizado de Dulce Nevado puede consultar tus datos, y cada empleado ve únicamente lo que
              necesita para su trabajo. Conservamos tus datos mientras tengas una cuenta activa y el tiempo que exijan
              las obligaciones fiscales de tus compras.
            </p>

            <h4 class="politica-subtitulo">12. Tus derechos (ARCO)</h4>
            <p>
              Tienes derecho a <b>Acceder</b> a tus datos, <b>Rectificarlos</b> si son incorrectos, <b>Cancelarlos</b> cuando
              ya no sean necesarios y <b>Oponerte</b> a su uso para fines opcionales. También puedes revocar tu consentimiento.
              Puedes actualizar tus datos desde "Mi perfil" o enviar tu solicitud a
              <b>privacidad&#64;dulcenevado.com</b> con tu nombre y el correo de tu cuenta; te responderemos en un plazo máximo de 20 días hábiles.
            </p>

            <h4 class="politica-subtitulo">13. Cookies y almacenamiento del navegador</h4>
            <p>
              Usamos el almacenamiento de tu navegador solo para recordar tu sesión (si eliges "Recordarme") y el contenido
              de tu carrito. No usamos cookies de publicidad.
            </p>

            <h4 class="politica-subtitulo">14. Cambios a este documento</h4>
            <p>
              Si cambiamos estos términos o el aviso de privacidad, publicaremos la nueva versión en la tienda y
              actualizaremos la fecha de arriba.
            </p>
          </section>

          <section class="rounded-2xl bg-menta-50 p-4">
            <h4 class="font-bold text-tinta">¿Dudas?</h4>
            <p>Escríbenos a <b>contacto&#64;dulcenevado.com</b> o pregunta en nuestra tienda. ¡Gracias por elegir Dulce Nevado! 🍦</p>
          </section>
        </div>

        <!-- Botones -->
        <div class="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3 px-6 py-4 border-t border-gray-100">
          <p class="text-xs text-gray-500">{{ leido ? 'Gracias por leer.' : 'Desliza para leer todo el documento.' }}</p>
          <div class="flex gap-3">
            <button type="button" class="btn-blanco flex-1 sm:flex-none" (click)="cerrar.emit()">Cerrar</button>
            <button type="button" class="btn-rosa flex-1 sm:flex-none" (click)="aceptar.emit()">
              <app-icono nombre="check" [tam]="16"></app-icono> Acepto
            </button>
          </div>
        </div>
      </div>
    </div>
  `
})
export class Politicas implements AfterViewInit, OnDestroy {

  @Output() aceptar = new EventEmitter<void>();
  @Output() cerrar = new EventEmitter<void>();

  @ViewChild('ventana', { static: true }) ventana!: ElementRef<HTMLDivElement>;
  @ViewChild('contenido', { static: true }) contenido!: ElementRef<HTMLDivElement>;

  leido: boolean = false;

  ngAfterViewInit(): void {
    document.body.style.overflow = 'hidden';     // que no se mueva la página de atrás
    this.ventana.nativeElement.focus();
  }

  ngOnDestroy(): void {
    document.body.style.overflow = '';
  }

  @HostListener('document:keydown.escape')
  alPresionarEsc(): void {
    this.cerrar.emit();
  }

  revisarFinal(): void {
    const el = this.contenido.nativeElement;
    if (!this.leido && el.scrollTop + el.clientHeight >= el.scrollHeight - 24) {
      this.leido = true;
    }
  }
}
