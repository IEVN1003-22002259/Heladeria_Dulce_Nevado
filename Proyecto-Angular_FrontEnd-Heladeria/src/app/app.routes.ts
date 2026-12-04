import { Routes } from '@angular/router';
import { adminGuard, invitadoGuard, sesionGuard, staffGuard } from './core/guards';

export const routes: Routes = [

  // ================= TIENDA Y ACCESO (barra superior) =================
  {
    path: '',
    loadComponent: () => import('./layout/tienda-layout').then(c => c.TiendaLayout),
    children: [
      // M01 · Acceso
      { path: '', loadComponent: () => import('./acceso/inicio/inicio').then(c => c.Inicio) },
      { path: 'login', canActivate: [invitadoGuard], loadComponent: () => import('./acceso/login/login').then(c => c.Login) },
      { path: 'registro', canActivate: [invitadoGuard], loadComponent: () => import('./acceso/registro/registro').then(c => c.Registro) },
      { path: 'recuperar', loadComponent: () => import('./acceso/recuperar/recuperar').then(c => c.Recuperar) },
      { path: 'perfil', canActivate: [sesionGuard], loadComponent: () => import('./acceso/perfil/perfil').then(c => c.Perfil) },

      // M10 · Tienda
      { path: 'tienda', loadComponent: () => import('./tienda/inicio/inicio').then(c => c.TiendaInicio) },
      { path: 'tienda/categoria/:tipo', loadComponent: () => import('./tienda/categorias/categorias').then(c => c.Categorias) },
      { path: 'tienda/producto/:id', loadComponent: () => import('./tienda/detalle/detalle').then(c => c.DetalleHelado) },
      { path: 'tienda/buscar', loadComponent: () => import('./tienda/buscador/buscador').then(c => c.Buscador) },

      // M11 · Compra
      { path: 'carrito', loadComponent: () => import('./tienda/carrito/carrito').then(c => c.Carrito) },
      { path: 'checkout/entrega', canActivate: [sesionGuard], loadComponent: () => import('./tienda/entrega/entrega').then(c => c.Entrega) },
      { path: 'checkout/pago', canActivate: [sesionGuard], loadComponent: () => import('./tienda/pago/pago').then(c => c.Pago) },
      { path: 'checkout/confirmacion/:id', canActivate: [sesionGuard], loadComponent: () => import('./tienda/confirmacion/confirmacion').then(c => c.Confirmacion) },

      // M12 · Pedidos del cliente
      { path: 'mis-pedidos', canActivate: [sesionGuard], loadComponent: () => import('./tienda/mis-pedidos/mis-pedidos').then(c => c.MisPedidos) },
      { path: 'mis-pedidos/:id', canActivate: [sesionGuard], loadComponent: () => import('./tienda/seguimiento/seguimiento').then(c => c.Seguimiento) },
    ]
  },

  // ================= PANEL ADMINISTRATIVO (barra lateral) =================
  {
    path: 'admin',
    canActivate: [staffGuard],
    loadComponent: () => import('./layout/admin-layout').then(c => c.AdminLayout),
    children: [
      // M02 · Panel
      { path: '', loadComponent: () => import('./admin/panel/panel').then(c => c.Panel) },
      { path: 'alertas', loadComponent: () => import('./admin/panel/alertas').then(c => c.Alertas) },
      { path: 'accesos', loadComponent: () => import('./admin/panel/accesos').then(c => c.Accesos) },
      { path: 'perfil', loadComponent: () => import('./acceso/perfil/perfil').then(c => c.Perfil) },

      // M03 · Proveedores (solo admin)
      { path: 'proveedores', canActivate: [adminGuard], loadComponent: () => import('./admin/proveedores/lista').then(c => c.ListaProveedores) },
      { path: 'proveedores/nuevo', canActivate: [adminGuard], loadComponent: () => import('./admin/proveedores/formulario').then(c => c.FormularioProveedor) },
      { path: 'proveedores/editar/:id', canActivate: [adminGuard], loadComponent: () => import('./admin/proveedores/formulario').then(c => c.FormularioProveedor) },
      { path: 'proveedores/:id', canActivate: [adminGuard], loadComponent: () => import('./admin/proveedores/detalle').then(c => c.DetalleProveedor) },

      // M04 · Compras
      { path: 'compras', loadComponent: () => import('./admin/compras/historial').then(c => c.HistorialCompras) },
      { path: 'compras/nueva', loadComponent: () => import('./admin/compras/nueva').then(c => c.NuevaCompra) },
      { path: 'compras/editar/:id', loadComponent: () => import('./admin/compras/nueva').then(c => c.NuevaCompra) },
      { path: 'compras/recibir/:id', loadComponent: () => import('./admin/compras/recibir').then(c => c.RecibirCompra) },

      // M05 · Ingredientes
      { path: 'ingredientes', loadComponent: () => import('./admin/insumos/ingredientes').then(c => c.Ingredientes) },
      { path: 'ingredientes/caducidades', loadComponent: () => import('./admin/insumos/caducidades').then(c => c.Caducidades) },
      { path: 'ingredientes/ajuste', loadComponent: () => import('./admin/insumos/ajuste').then(c => c.AjusteStock) },

      // M06 · Empaques
      { path: 'empaques', loadComponent: () => import('./admin/insumos/empaques').then(c => c.Empaques) },
      { path: 'empaques/stock', loadComponent: () => import('./admin/insumos/empaques-stock').then(c => c.StockEmpaques) },
      { path: 'empaques/consumo', loadComponent: () => import('./admin/insumos/consumo').then(c => c.ConsumoEmpaques) },

      // Alta y edición de ingredientes / empaques
      { path: 'insumos/nuevo', loadComponent: () => import('./admin/insumos/formulario').then(c => c.FormularioInsumo) },
      { path: 'insumos/editar/:id', loadComponent: () => import('./admin/insumos/formulario').then(c => c.FormularioInsumo) },

      // M07 · Recetas y costos
      { path: 'recetas', loadComponent: () => import('./admin/recetas/lista').then(c => c.ListaRecetas) },
      { path: 'recetas/nueva', canActivate: [adminGuard], loadComponent: () => import('./admin/recetas/formulario').then(c => c.FormularioReceta) },
      { path: 'recetas/editar/:id', canActivate: [adminGuard], loadComponent: () => import('./admin/recetas/formulario').then(c => c.FormularioReceta) },
      { path: 'recetas/calculadora', canActivate: [adminGuard], loadComponent: () => import('./admin/recetas/calculadora').then(c => c.Calculadora) },
      { path: 'recetas/:id', loadComponent: () => import('./admin/recetas/detalle').then(c => c.DetalleReceta) },

      // Catálogo de productos (solo admin)
      { path: 'productos', canActivate: [adminGuard], loadComponent: () => import('./admin/productos/productos').then(c => c.Productos) },

      // M08 · Producción
      { path: 'produccion', loadComponent: () => import('./admin/produccion/en-proceso').then(c => c.EnProceso) },
      { path: 'produccion/nueva', loadComponent: () => import('./admin/produccion/nueva').then(c => c.NuevaOrden) },
      { path: 'produccion/terminar/:id', loadComponent: () => import('./admin/produccion/terminar').then(c => c.TerminarLote) },

      // M09 · Producto terminado
      { path: 'producto-terminado', loadComponent: () => import('./admin/terminado/stock').then(c => c.StockListo) },
      { path: 'congeladores', loadComponent: () => import('./admin/terminado/congeladores').then(c => c.Congeladores) },
      { path: 'mermas', loadComponent: () => import('./admin/terminado/mermas').then(c => c.Mermas) },

      // M12 · Pedidos
      { path: 'pedidos', loadComponent: () => import('./admin/pedidos/pedidos').then(c => c.PedidosAdmin) },

      // Usuarios (solo admin)
      { path: 'sugerencias', loadComponent: () => import('./admin/sugerencias/sugerencias').then(c => c.Sugerencias) },
      { path: 'usuarios', canActivate: [adminGuard], loadComponent: () => import('./admin/usuarios/usuarios').then(c => c.Usuarios) },
    ]
  },

  { path: '**', redirectTo: '' }
];
