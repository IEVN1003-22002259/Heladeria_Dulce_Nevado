// URL de la API en Flask

const DESARROLLO = window.location.port === '4200';
export const API = DESARROLLO
  ? `http://${window.location.hostname}:5000/api`
  : `${window.location.origin}/api`;

export type Rol = 'admin' | 'empleado' | 'cliente';
export type TipoProducto = 'Paletas' | 'Bolis' | 'Troles' | 'Barquillos' | 'Sándwiches';
export const TIPOS_PRODUCTO: TipoProducto[] = ['Paletas', 'Bolis', 'Troles', 'Barquillos', 'Sándwiches'];

export interface Usuario {
  id_usuario: number;
  nombre: string;
  apellido: string;
  correo: string;
  telefono?: string;
  rol: Rol;
  direccion?: string;
  activo?: number;
  fecha_registro?: string;
  password?: string;
}

export interface PrecioProveedor {
  id_insumo: number;
  insumo?: string;
  unidad?: string;
  precio: number;
  fecha_actualizacion?: string;
}

export interface Proveedor {
  id_proveedor?: number;
  nombre: string;
  nit_rfc?: string;
  categoria: string;
  condiciones_pago: string;
  contacto?: string;
  telefono: string;
  correo?: string;
  direccion?: string;
  dias_entrega?: string;
  notas?: string;
  estado: 'Activo' | 'Inactivo';
  fecha_alta?: string;
  productos?: string;
  precios?: PrecioProveedor[];
  ultimas_compras?: Compra[];
  compras_mes?: number;
}

export interface Insumo {
  id_insumo?: number;
  nombre: string;
  tipo: 'ingrediente' | 'empaque';
  categoria?: string;
  unidad: string;
  presentacion: string;
  piezas_por_presentacion: number;
  stock_minimo: number;
  costo_referencia: number;
  id_proveedor?: number | null;
  proveedor?: string;
  existencia?: number;
  existencia_presentaciones?: number;
  minimo_presentaciones?: number;
  estado_stock?: 'Stock bajo' | 'Cerca del mínimo' | 'Suficiente';
}

export interface LoteInsumo {
  id_lote: number;
  codigo_lote: string;
  insumo: string;
  unidad: string;
  cantidad: number;
  fecha_caducidad: string;
  dias_restantes: number;
}

export interface DetalleCompra {
  id_detalle?: number;
  id_insumo: number;
  insumo?: string;
  unidad?: string;
  tipo?: string;
  cantidad: number;
  costo_unitario: number;
  importe?: number;
  cantidad_recibida?: number | null;
}

export interface Compra {
  id_compra: number;
  folio: string;
  id_proveedor?: number;
  proveedor?: string;
  fecha: string;
  fecha_entrega_esperada?: string;
  subtotal?: number;
  iva?: number;
  total: number;
  estado: string;
  notas?: string;
  detalle?: DetalleCompra[];
}

export interface Producto {
  id_producto?: number;
  nombre: string;
  tipo: TipoProducto;
  sabor: string;
  descripcion?: string;
  ingredientes?: string;
  precio: number;
  precio_paquete6?: number | null;
  imagen?: string | null;
  disponibles?: number;
  vendidos?: number;
  id_receta?: number | null;
  relacionados?: Producto[];
}

export interface ConceptoCosto {
  id_insumo: number | null;
  concepto: string;
  tipo: 'ingrediente' | 'empaque' | 'mano_obra';
  cantidad: number;
  unidad: string;
  costo_unitario: number;
  costo: number;
}

export interface CostoReceta {
  piezas: number;
  conceptos: ConceptoCosto[];
  costo_total: number;
  costo_pieza: number;
  precio_venta: number;
  margen_pieza: number;
  margen_porcentaje: number;
  precio_sugerido?: number;
}

export interface Receta {
  id_receta: number;
  id_producto: number;
  nombre: string;
  tipo: TipoProducto;
  sabor: string;
  precio: number;
  imagen?: string | null;
  rinde_piezas: number;
  tiempo_horas: number;
  costo_mano_obra?: number;
  preparacion?: string;
  pasos?: string[];
  costo_pieza?: number;
  insumos?: { id_insumo: number; nombre: string; unidad: string; cantidad: number }[];
  costos?: CostoReceta;
}

export interface InsumoNecesario {
  id_insumo: number;
  nombre: string;
  unidad: string;
  tipo: string;
  necesita: number;
  hay: number;
  alcanza: boolean;
  faltan: number;
}

export interface Orden {
  id_orden: number;
  codigo_lote: string;
  id_producto: number;
  producto: string;
  tipo: TipoProducto;
  imagen?: string | null;
  piezas_planeadas: number;
  responsable: string;
  etapa: string;
  estado: string;
  congelador?: string;
  id_congelador?: number;
  minutos_restantes: number;
  fecha_inicio: string;
  costo_total: number;
  fecha_caducidad_sugerida?: string;
  empaques_texto?: string;
  piezas_buenas?: number | null;
  piezas_defectuosas?: number | null;
  fecha_fin?: string | null;
}

export interface LoteProducto {
  id_lote_producto: number;
  codigo_lote: string;
  producto: string;
  id_producto: number;
  tipo: TipoProducto;
  piezas: number;
  ubicacion: string;
  fecha_caducidad: string;
  estado: string;
  costo_unitario?: number;
}

export interface Congelador {
  id_congelador: number;
  nombre: string;
  capacidad_piezas: number;
  temperatura_meta: number;
  temperatura_actual: number | null;
  temperatura_ok: boolean;
  piezas: number;
  ocupacion: number;
  contiene: string;
}

export interface Alerta {
  tipo: string;
  urgente: boolean;
  elemento: string;
  modulo: string;
  detalle: string;
  texto: string;
  accion: string;
  ruta: string;
}

export interface ItemCarrito {
  id_producto: number;
  nombre: string;
  tipo: TipoProducto;
  precio: number;
  cantidad: number;
  disponibles: number;
  imagen?: string | null;
}

export interface ResumenCarrito {
  lineas: { id_producto: number; nombre: string; tipo: TipoProducto; imagen?: string | null; cantidad: number; precio_unitario: number; subtotal: number }[];
  subtotal: number;
  descuento: number;
  envio: number;
  total: number;
  cupon: { codigo: string; descripcion: string } | null;
  mensaje_cupon: string | null;
}

export interface LimiteEfectivo {
  habilitado: boolean;
  limite: number;
  maximo: number;
  entregados: number;
  mensaje: string;
}

export interface Pedido {
  id_pedido: number;
  numero: string;
  fecha: string;
  cliente?: string;
  tipo_entrega: 'domicilio' | 'recoger';
  nombre_recibe?: string;
  telefono?: string;
  calle?: string;
  colonia?: string;
  subtotal?: number;
  descuento?: number;
  envio?: number;
  total: number;
  cupon?: string;
  metodo_pago: 'tarjeta' | 'efectivo' | 'ticket';
  estado_pago: string;
  estado: string;
  comprobante?: string;
  repartidor?: string;
  productos?: number;
  siguientes?: string[];
  detalle?: { id_producto: number; nombre: string; tipo: TipoProducto; imagen?: string | null; cantidad: number; precio_unitario: number; subtotal: number }[];
  historial?: { estado: string; fecha: string }[];
}
