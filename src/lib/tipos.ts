export type Rol = 'Spider Admin' | 'Administrador' | 'Vendedor' | 'Medidor';
export type Permiso = 'dashboard' | 'ventas' | 'medidas' | 'entregas' | 'pagos' | 'clientes' | 'historial' | 'caja'
  | 'materiales' | 'organicos' | 'usuarios' | 'reportes' | 'configuracion';
export type Metodo = 'Efectivo' | 'QR' | 'Mixto';
export type TipoLente = 'Lejos' | 'Intermedio' | 'Cerca' | 'Bifocal' | 'Multifocal';

export interface Tienda { id: string; nombre: string; negocioId: string; fechaPago: string | null }
export interface Usuario {
  id: string; username: string; nombre: string; apellido: string; rol: Rol; permisos: Permiso[]; tiendas: Tienda[];
}
export interface Ojo { esfera: string; cilindro: string; eje: string; av: string }
export interface Medidas {
  lejosDerecho: Ojo; lejosIzquierdo: Ojo; cercaDerecho: Ojo; cercaIzquierdo: Ojo; dip: string; add: string;
}
export interface MedidaGuardada extends Medidas { id: string; fecha: string | null; nota: string }
export interface Cliente {
  id: string; nombre: string; apellidos: string; carnet: string; celular: string; fecha_nacimiento: string | null;
  tipo_cliente: string; tipo_cliente_id: number | null; zona_cliente: string; zona_cliente_id: number | null;
}
export type MotivoSimilar = 'nombre' | 'carnet' | 'carnet igual' | 'celular' | 'celular igual';
export interface ClienteSimilar extends Cliente { motivos: MotivoSimilar[] }
export interface Catalogo { id: number; nombre: string }
export interface Pago { monto: number; metodo: Metodo; fecha: string; registradoPor: string; detalleMixto?: { qr: number; efectivo: number } }
export interface Entrega {
  id: string; ventaId: string; clientName: string; clientPhone: string; sistemaLente: string; materialName: string; frameName: string;
  total: number; montoPagado: number; estadoEntrega: string; estadoPago: 'Pendiente' | 'Parcial' | 'Completo';
  fechaVenta: string; fechaVentaRaw: string; registradoPor: string; pagos: Pago[]; tiendaId: string; tiendaNombre: string;
  tiendaCelular: string; medidas: Medidas; accesorios: { franela: string; estuche: string };
  /** Se imprime con intermedio (lentes Intermedio o Multifocal). */
  intermedio?: boolean;
  /** Todos los lentes del pedido (franela y estuche se eligen al entregar). */
  lentes?: { id: string; tipo: string; organico: string; montura: string; franelaId: string; estucheId: string; franela: string; estuche: string; total: number }[];
}
export interface PagoNuevo { monto: number; metodo: Metodo; detalleMixto?: { qr: number; efectivo: number } }
export interface Venta {
  id: string; codigoVenta: string; fecha: string; usuario: string; metodoPago: string; subtotal: number; descuento: number;
  motivoDescuento: string; total: number; clientName: string; clienteCelular?: string; tiendaCelular?: string; tiendaId: string;
  pagoEfectivo: number; pagoQR: number;
  lentes: { id: string; tipo: string; organico: string; frame: string; franela: string; estuche: string; total: number }[];
  productosAdicionales: { nombre: string; cantidad: number; total: number }[];
}
export interface Pedido {
  id: string; codigo: string; fecha: string; total: number; estadoPago: string; montoPagado: number; tiendaNombre: string;
  lentes: { id: string; tipo: string; materialNombre: string; frameNombre: string; total: number }[];
  productos: { id: string; nombre: string; cantidad: number; total: number }[];
}
export interface Material {
  id: number; nombre: string; tipo: string; codigo: string | null; precioCompra: number | string; precioVenta: number | string;
  stockPorTienda: Record<string, number | null>; stockMinimo: Record<string, number | null>;
}
export interface Articulo { id: number; nombre: string; codigo?: string; precio: number; stock: number | null }
export interface RangoOrg { id?: string; esferaInicio: number; esferaFin: number; precioCompra: number; precioVenta: number }
export interface Organico { id: string; nombre: string; tipo: 'Monofocal' | 'Bifocal' | 'Multifocal'; rangos: RangoOrg[] }
export interface OrganicoVenta { id_organico: number; nombre_organico: string; rangos: { precio_venta: number; inicio: number; fin: number }[] }
export interface Movimiento {
  idmovimiento_caja: string; tipo: 'ingreso' | 'egreso' | 'apertura' | 'cierre'; monto: number; descripcion: string; fecha: string;
  usuario_username: string; codigo_pedido: string | null;
}
export interface UsuarioFila {
  id: number; username: string; name: string; lastname: string; role: Rol; status: 'active' | 'inactive'; phoneNumber: string; carnet: string;
  tiendaIds: number[]; grantedPermissions: Permiso[]; revokedPermissions: Permiso[];
}
export interface AlertaStock { materialId: number; nombre: string; tiendaId: number; tiendaNombre: string; stockActual: number; stockMinimo: number }
export interface TiendaConfig {
  id: string; nombre: string; telefono: string; ubicacion: string; logo?: string; maxUsuarios: number; usuariosActuales: number;
  fechaPago?: string; precio?: number;
}
export interface Solicitud {
  id: string; adminId: string; adminName: string; tiendaNombre: string; ubicacion: string; telefono: string; estado: string;
  fechaSolicitud: string; tipo?: string; tipoLabel?: string; cantidadUsuarios?: number; cantidadSolicitada?: number;
}
export interface TiendaSpider {
  id: string; nombre: string; ubicacion: string; telefono: string; usuarios: number; limiteUsuarios: number; proximoPago: string;
  montoPago: number; estado?: string;
}
export interface Negocio { id: string; nombreNegocio: string; responsable: string; telefono: string; usuarioId: string | null; tiendas: TiendaSpider[] }
