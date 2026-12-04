import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../auth.service';
import { SesionService } from '../../core/sesion.service';
import { AvisosService } from '../../core/avisos.service';
import { EstadoColorPipe } from '../../shared/estado.pipe';

@Component({
  selector: 'app-perfil',
  imports: [ReactiveFormsModule, EstadoColorPipe],
  templateUrl: './perfil.html',
})
export class Perfil implements OnInit {

  formulario: FormGroup;
  formPassword: FormGroup;
  cambiandoPassword: boolean = false;
  guardando: boolean = false;

  // Tabla "Rol y permisos" de Figma
  permisos = [
    { permiso: 'Ver catálogo y comprar', admin: true, empleado: true, cliente: true },
    { permiso: 'Registrar compras e inventario', admin: true, empleado: true, cliente: false },
    { permiso: 'Producción y recetas', admin: true, empleado: true, cliente: false },
    { permiso: 'Proveedores y costos', admin: true, empleado: false, cliente: false },
    { permiso: 'Administrar usuarios', admin: true, empleado: false, cliente: false },
  ];

  constructor(
    private fb: FormBuilder,
    private auth: AuthService,
    public sesion: SesionService,
    private avisos: AvisosService,
    private router: Router,
    private cdr: ChangeDetectorRef
  ) {
    this.formulario = this.fb.group({
      nombre: ['', Validators.required],
      apellido: ['', Validators.required],
      correo: ['', [Validators.required, Validators.email]],
      telefono: [''],
      direccion: ['']
    });
    this.formPassword = this.fb.group({
      actual: ['', Validators.required],
      nueva: ['', [Validators.required, Validators.minLength(8)]]
    });
  }

  ngOnInit(): void {
    if (this.sesion.usuario) {
      this.formulario.patchValue(this.sesion.usuario);
    }
    this.auth.getPerfil(this.sesion.id).subscribe({
      next: (respuesta) => {
        this.formulario.patchValue(respuesta.usuario);
        this.cdr.detectChanges();
      },
      error: (error) => this.avisos.error(error, 'No se pudo cargar tu perfil')
    });
  }

  guardar(): void {
    if (this.formulario.invalid) {
      this.formulario.markAllAsTouched();
      return;
    }
    this.guardando = true;
    this.auth.modificarPerfil(this.sesion.id, this.formulario.value).subscribe({
      next: (respuesta) => {
        this.sesion.actualizar(respuesta.usuario);
        this.avisos.exito('Datos guardados');
        this.guardando = false;
        this.cdr.detectChanges();
      },
      error: (error) => {
        this.guardando = false;
        this.avisos.error(error, 'No se pudieron guardar los cambios');
        this.cdr.detectChanges();
      }
    });
  }

  cambiarPassword(): void {
    if (this.formPassword.invalid) {
      this.formPassword.markAllAsTouched();
      return;
    }
    const { actual, nueva } = this.formPassword.value;
    this.auth.cambiarPassword(this.sesion.id, actual, nueva).subscribe({
      next: (respuesta) => {
        this.avisos.exito(respuesta.mensaje);
        this.formPassword.reset();
        this.cambiandoPassword = false;
        this.cdr.detectChanges();
      },
      error: (error) => this.avisos.error(error, 'No se pudo cambiar la contraseña')
    });
  }

  cerrarSesion(): void {
    this.sesion.cerrar();
    this.router.navigate(['/login']);
  }
}
