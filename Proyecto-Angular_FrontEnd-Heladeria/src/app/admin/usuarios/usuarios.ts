import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { AdminService } from '../admin.service';
import { SesionService } from '../../core/sesion.service';
import { AvisosService } from '../../core/avisos.service';
import { Usuario } from '../../core/modelos';
import { EstadoColorPipe } from '../../shared/estado.pipe';
import { Icono } from '../../shared/icono';
import { Paginacion, TablaBuscar, TablaPaginas } from '../../shared/paginacion';

/** Usuarios: el administrador crea cuentas de empleados y admins (CRUD en una pantalla) */
@Component({
  selector: 'app-usuarios',
  imports: [DatePipe, ReactiveFormsModule, EstadoColorPipe, Icono, TablaBuscar, TablaPaginas],
  templateUrl: './usuarios.html',
})
export class Usuarios implements OnInit {

  tabla = new Paginacion<Usuario>(u => [u.nombre + ' ' + u.apellido, u.correo, u.telefono, u.rol]);

  usuarios: Usuario[] = [];
  rol: string = '';
  formulario: FormGroup;
  editandoId: number | null = null;
  mostrarFormulario: boolean = false;

  roles = [
    { valor: '', texto: 'Todos' },
    { valor: 'admin', texto: 'Administradores' },
    { valor: 'empleado', texto: 'Empleados' },
    { valor: 'cliente', texto: 'Clientes' },
  ];
  nombresRol: Record<string, string> = { admin: 'Administrador', empleado: 'Empleado', cliente: 'Cliente' };

  constructor(
    private fb: FormBuilder,
    private admin: AdminService,
    public sesion: SesionService,
    private avisos: AvisosService,
    private cdr: ChangeDetectorRef
  ) {
    this.formulario = this.fb.group({
      nombre: ['', Validators.required],
      apellido: ['', Validators.required],
      correo: ['', [Validators.required, Validators.email]],
      telefono: [''],
      rol: ['empleado', Validators.required],
      password: [''],
      activo: [true]
    });
  }

  ngOnInit(): void {
    this.cargar();
  }

  cargar(): void {
    this.admin.getUsuarios(this.rol).subscribe({
      next: (respuesta) => {
        this.usuarios = respuesta.usuarios;
        this.cdr.detectChanges();
      },
      error: (error) => this.avisos.error(error, 'No se pudieron cargar los usuarios')
    });
  }

  filtrar(rol: string): void {
    this.rol = rol;
    this.cargar();
  }

  nuevo(): void {
    this.editandoId = null;
    this.formulario.reset({ rol: 'empleado', activo: true });
    this.formulario.get('password')!.setValidators([Validators.required, Validators.minLength(8)]);
    this.formulario.get('password')!.updateValueAndValidity();
    this.mostrarFormulario = true;
  }

  editar(usuario: Usuario): void {
    this.editandoId = usuario.id_usuario;
    this.formulario.reset({ ...usuario, password: '', activo: !!usuario.activo });
    // Al editar, la contraseña es opcional (solo si se quiere cambiar)
    this.formulario.get('password')!.setValidators([Validators.minLength(8)]);
    this.formulario.get('password')!.updateValueAndValidity();
    this.mostrarFormulario = true;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  guardar(): void {
    if (this.formulario.invalid) {
      this.formulario.markAllAsTouched();
      return;
    }
    const peticion = this.editandoId
      ? this.admin.modificarUsuario(this.editandoId, this.formulario.value)
      : this.admin.agregarUsuario(this.formulario.value);
    peticion.subscribe({
      next: (respuesta) => {
        this.avisos.exito(respuesta.mensaje);
        this.mostrarFormulario = false;
        this.cargar();
      },
      error: (error) => this.avisos.error(error, 'No se pudo guardar el usuario')
    });
  }

  eliminar(usuario: Usuario): void {
    if (usuario.id_usuario === this.sesion.id) {
      this.avisos.error('No puedes eliminar tu propia cuenta');
      return;
    }
    if (!confirm(`¿Eliminar a ${usuario.nombre} ${usuario.apellido}? Si tiene historial, solo se desactivará.`)) { return; }
    this.admin.eliminarUsuario(usuario.id_usuario).subscribe({
      next: (respuesta) => {
        this.avisos.exito(respuesta.mensaje);
        this.cargar();
      },
      error: (error) => this.avisos.error(error)
    });
  }
}
