import { ChangeDetectorRef, Component } from '@angular/core';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../auth.service';
import { AvisosService } from '../../core/avisos.service';
import { Icono } from '../../shared/icono';
import { passwordsIguales } from '../registro/registro';

/** Recuperar contraseña en 3 pasos: 1. Correo → 2. Código → 3. Nueva contraseña */
@Component({
  selector: 'app-recuperar',
  imports: [ReactiveFormsModule, RouterLink, Icono],
  templateUrl: './recuperar.html',
})
export class Recuperar {

  paso: number = 1;
  enviando: boolean = false;

  formCorreo: FormGroup;
  formCodigo: FormGroup;
  formPassword: FormGroup;

  pasos = ['1. Correo', '2. Código', '3. Nueva contraseña'];

  constructor(
    private fb: FormBuilder,
    private auth: AuthService,
    private avisos: AvisosService,
    private router: Router,
    private cdr: ChangeDetectorRef
  ) {
    this.formCorreo = this.fb.group({ correo: ['', [Validators.required, Validators.email]] });
    this.formCodigo = this.fb.group({ codigo: ['', [Validators.required, Validators.pattern('^[0-9]{6}$')]] });
    this.formPassword = this.fb.group({
      password: ['', [Validators.required, Validators.minLength(8)]],
      confirmar: ['', Validators.required]
    }, { validators: passwordsIguales });
  }

  get correo(): string { return this.formCorreo.value.correo; }
  get codigo(): string { return this.formCodigo.value.codigo; }

  enviarCodigo(): void {
    if (this.formCorreo.invalid) { this.formCorreo.markAllAsTouched(); return; }
    this.enviando = true;
    this.auth.enviarCodigo(this.correo).subscribe({
      next: (respuesta) => {
        this.avisos.exito(respuesta.mensaje);
        this.paso = 2;
        this.enviando = false;
        this.cdr.detectChanges();
      },
      error: (error) => {
        this.enviando = false;
        this.avisos.error(error, 'No se pudo enviar el código');
        this.cdr.detectChanges();
      }
    });
  }

  verificarCodigo(): void {
    if (this.formCodigo.invalid) { this.formCodigo.markAllAsTouched(); return; }
    this.enviando = true;
    this.auth.verificarCodigo(this.correo, this.codigo).subscribe({
      next: () => {
        this.paso = 3;
        this.enviando = false;
        this.cdr.detectChanges();
      },
      error: (error) => {
        this.enviando = false;
        this.avisos.error(error, 'El código no es correcto');
        this.cdr.detectChanges();
      }
    });
  }

  guardarPassword(): void {
    if (this.formPassword.invalid) { this.formPassword.markAllAsTouched(); return; }
    this.enviando = true;
    this.auth.cambiarConCodigo(this.correo, this.codigo, this.formPassword.value.password).subscribe({
      next: (respuesta) => {
        this.avisos.exito(respuesta.mensaje);
        this.router.navigate(['/login']);
      },
      error: (error) => {
        this.enviando = false;
        this.avisos.error(error, 'No se pudo guardar la contraseña');
        this.cdr.detectChanges();
      }
    });
  }
}
