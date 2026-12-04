import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { SesionService } from './sesion.service';

/** Panel administrativo: solo administradores y empleados */
export const staffGuard: CanActivateFn = () => {
  const sesion = inject(SesionService);
  const router = inject(Router);
  if (sesion.esStaff) { return true; }
  return router.createUrlTree(['/login'], { queryParams: { rol: 'empleado' } });
};

/** Proveedores, costos y usuarios: solo administradores */
export const adminGuard: CanActivateFn = () => {
  const sesion = inject(SesionService);
  const router = inject(Router);
  if (sesion.esAdmin) { return true; }
  return sesion.esStaff ? router.createUrlTree(['/admin']) : router.createUrlTree(['/login']);
};

/** Pantallas que requieren haber iniciado sesión (checkout, mis pedidos, perfil) */
export const sesionGuard: CanActivateFn = (route, state) => {
  const sesion = inject(SesionService);
  const router = inject(Router);
  if (sesion.activo) { return true; }
  return router.createUrlTree(['/login'], { queryParams: { volver: state.url } });
};

/** Login y registro: si ya inició sesión, lo manda a su inicio */
export const invitadoGuard: CanActivateFn = () => {
  const sesion = inject(SesionService);
  const router = inject(Router);
  if (!sesion.activo) { return true; }
  return router.createUrlTree([sesion.esStaff ? '/admin' : '/tienda']);
};
