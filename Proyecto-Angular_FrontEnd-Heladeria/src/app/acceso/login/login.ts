import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../auth.service';
import { SesionService } from '../../core/sesion.service';
import { AvisosService } from '../../core/avisos.service';
import { Icono } from '../../shared/icono';

@Component({
  selector: 'app-login',
  imports: [ReactiveFormsModule, RouterLink, Icono],
  templateUrl: './login.html',
})
export class Login implements OnInit {

  formulario: FormGroup;
  rol: 'cliente' | 'empleado' | 'admin' = 'cliente';
  enviando: boolean = false;
  verPassword: boolean = false;

  roles = [
    { valor: 'cliente', texto: 'Cliente' },
    { valor: 'empleado', texto: 'Empleado' },
    { valor: 'admin', texto: 'Admin' },
  ];

  constructor(
    private fb: FormBuilder,
    private auth: AuthService,
    private sesion: SesionService,
    private avisos: AvisosService,
    private route: ActivatedRoute,
    private router: Router,
    private cdr: ChangeDetectorRef
  ) {
    this.formulario = this.fb.group({
      correo: ['', [Validators.required, Validators.email]],
      password: ['', Validators.required],
      recordarme: [true]
    });
  }

  ngOnInit(): void {
    const rol = this.route.snapshot.queryParamMap.get('rol');
    if (rol === 'empleado' || rol === 'admin' || rol === 'cliente') {
      this.rol = rol;
    }
  }

  invalido(campo: string): boolean {
    const control = this.formulario.get(campo);
    return !!control && control.invalid && control.touched;
  }

  entrar(): void {
    if (this.formulario.invalid) {
      this.formulario.markAllAsTouched();
      return;
    }

    const { correo, password, recordarme } = this.formulario.value;
    this.enviando = true;

    this.auth.login(correo, password, this.rol).subscribe({
      next: (respuesta) => {
        this.sesion.iniciar(respuesta.usuario, recordarme);
        this.avisos.exito('¡Hola, ' + respuesta.usuario.nombre + '!');

        const volver = this.route.snapshot.queryParamMap.get('volver');
        if (volver) {
          this.router.navigateByUrl(volver);
        } else {
          this.router.navigate([this.sesion.esStaff ? '/admin' : '/tienda']);
        }
      },
      error: (error) => {
        this.enviando = false;
        this.cdr.detectChanges();
        this.avisos.error(error, 'No se pudo iniciar sesión');
      }
    });
  }
}
