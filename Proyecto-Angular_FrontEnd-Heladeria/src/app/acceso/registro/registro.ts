import { ChangeDetectorRef, Component } from '@angular/core';
import { AbstractControl, FormBuilder, FormGroup, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../auth.service';
import { AvisosService } from '../../core/avisos.service';
import { Icono } from '../../shared/icono';
import { Politicas } from '../../shared/politicas';

/** Valida que "Contraseña" y "Confirmar contraseña" sean iguales */
export function passwordsIguales(grupo: AbstractControl): ValidationErrors | null {
  const password = grupo.get('password')?.value;
  const confirmar = grupo.get('confirmar')?.value;
  return password && confirmar && password !== confirmar ? { noCoinciden: true } : null;
}

@Component({
  selector: 'app-registro',
  imports: [ReactiveFormsModule, RouterLink, Icono, Politicas],
  templateUrl: './registro.html',
})
export class Registro {

  formulario: FormGroup;
  enviando: boolean = false;
  verPoliticas: boolean = false;

  constructor(
    private fb: FormBuilder,
    private auth: AuthService,
    private avisos: AvisosService,
    private router: Router,
    private cdr: ChangeDetectorRef
  ) {
    this.formulario = this.fb.group({
      nombre: ['', Validators.required],
      apellido: ['', Validators.required],
      correo: ['', [Validators.required, Validators.email]],
      telefono: ['', [Validators.required, Validators.pattern('^[0-9 -]{8,15}$')]],
      password: ['', [Validators.required, Validators.minLength(8)]],
      confirmar: ['', Validators.required],
      terminos: [false, Validators.requiredTrue]
    }, { validators: passwordsIguales });
  }

  // ---- Términos: la casilla solo se marca con "Acepto" dentro de la ventana ----
  abrirPoliticas(evento?: Event): void {
    evento?.preventDefault();          // el clic no marca la casilla
    this.verPoliticas = true;
  }

  aceptarPoliticas(): void {
    this.formulario.patchValue({ terminos: true });
    this.formulario.get('terminos')!.markAsTouched();
    this.verPoliticas = false;
  }

  cerrarPoliticas(): void {
    this.formulario.get('terminos')!.markAsTouched();
    this.verPoliticas = false;
  }

  invalido(campo: string): boolean {
    const control = this.formulario.get(campo);
    return !!control && control.invalid && control.touched;
  }

  get noCoinciden(): boolean {
    return this.formulario.hasError('noCoinciden') && !!this.formulario.get('confirmar')?.touched;
  }

  crearCuenta(): void {
    if (this.formulario.invalid) {
      this.formulario.markAllAsTouched();
      return;
    }
    this.enviando = true;
    const { terminos, confirmar, ...datos } = this.formulario.value;

    this.auth.registro(datos).subscribe({
      next: (respuesta) => {
        this.avisos.exito(respuesta.mensaje);
        this.router.navigate(['/login'], { queryParams: { rol: 'cliente' } });
      },
      error: (error) => {
        this.enviando = false;
        this.cdr.detectChanges();
        this.avisos.error(error, 'No se pudo crear la cuenta');
      }
    });
  }
}
