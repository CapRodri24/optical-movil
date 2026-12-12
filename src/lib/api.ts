import { http } from './http';
import type * as T from './tipos';
import type { ArqueoMovil } from './documentos';

const d = <X,>(p: Promise<any>): Promise<X> => p.then((r) => r.data as X);
const t = (tienda?: string) => (tienda && tienda !== 'todas' ? tienda : undefined);

export interface FiltroFecha { dateFilterType: string; specificDate?: string; startDate?: string; endDate?: string }

export const auth = {
  login: (username: string, password: string) => http.post('/login/auth/login', { username, password }),
  verificar: () => http.get('/login/auth/verify'),
  cambiarClave: (id: string, currentPassword: string, newPassword: string) =>
    http.post(`/usuariosRoutes/${id}/change-password`, { currentPassword, newPassword }),
  carnetExiste: (carnet: string): Promise<boolean> => http.post('/crearTienda/validar-carnet', { carnet }).then((r) => !!r.existe),
  usuarioLibre: (usuario: string): Promise<boolean> => http.post('/crearTienda/validar-usuario', { usuario }).then((r) => !!r.disponible),
  crearTienda: (datos: unknown) => http.post('/crearTienda/crear', datos),
};
export const inicio = {
  stats: () => d<any[]>(http.get('/dashboard/stats-by-store')),
  variacion: () => d<any[]>(http.get('/dashboard/sales-variation-by-store')),
  meta: () => d<any[]>(http.get('/dashboard/daily-goal-by-store')),
};
export const entregas = {
  lista: (tienda: string, f: FiltroFecha) =>
    d<{ pendientes: T.Entrega[]; entregadas: T.Entrega[] }>(http.get('/entregas-pendientes', { ...f, tiendaId: t(tienda), includeHistoricalPending: true })),
  stats: (tienda: string) => d<{ pendientes: number }>(http.get('/entregas-pendientes/estadisticas', { tiendaId: t(tienda) })),
  /** Franela y estuche de cada lente se eligen al entregar (se descuentan del stock en ese momento). */
  entregar: (id: string, pago?: T.PagoNuevo, accesorios: { idLente: string; franelaId: string; estucheId: string }[] = []) =>
    d<T.Entrega>(http.patch(`/entregas-pendientes/${id}/entregar`, { pago, accesorios })),
};
export const pagos = {
  lista: (tienda: string, f: FiltroFecha) =>
    d<{ conSaldo: T.Entrega[]; completos: T.Entrega[] }>(http.get('/pagos-pendientes', { ...f, tiendaId: t(tienda), includeHistoricalPending: true })),
  stats: (tienda: string) =>
    d<{ pendientes: number; parciales: number; saldoTotal: number }>(http.get('/pagos-pendientes/estadisticas', { tiendaId: t(tienda) })),
  registrar: (id: string, pago: T.PagoNuevo) => d<T.Entrega>(http.post(`/pagos-pendientes/${id}/pagos`, pago)),
};
type Cat = 'tipos' | 'zonas';
export const clientes = {
  lista: (negocioId: string) => d<T.Cliente[]>(http.get('/clientes', { negocioId })),
  ver: (id: string, negocioId: string) => d<T.Cliente>(http.get(`/clientes/${id}`, { negocioId })),
  crear: (c: object, negocioId: string) => d<T.Cliente>(http.post('/clientes', { ...c, negocioId })),
  /** Personas parecidas por nombre, carnet o celular, para no duplicar. */
  similares: (c: object, negocioId: string) => d<T.ClienteSimilar[]>(http.post('/clientes/similares', { ...c, negocioId })),
  editar: (id: string, c: object, negocioId: string) => d<T.Cliente>(http.put(`/clientes/${id}`, { ...c, negocioId })),
  borrar: (id: string, negocioId: string) => http.del(`/clientes/${id}`, { negocioId }),
  pedidos: (id: string, negocioId: string) => d<T.Pedido[]>(http.get(`/clientes/${id}/pedidos`, { negocioId })),
  catalogo: (cual: Cat, negocioId: string) => d<T.Catalogo[]>(http.get(`/clientes/${cual}`, { negocioId })),
  crearCat: (cual: Cat, nombre: string, negocioId: string) => http.post(`/clientes/${cual}`, { nombre, negocioId }),
  editarCat: (cual: Cat, id: number, nombre: string, negocioId: string) => http.put(`/clientes/${cual}/${id}`, { nombre, negocioId }),
  borrarCat: (cual: Cat, id: number, negocioId: string) => http.del(`/clientes/${cual}/${id}`, { negocioId }),
};
export const medidas = {
  ultima: (clienteId: string, negocioId: string) => d<T.MedidaGuardada | null>(http.get(`/clientes/${clienteId}/medidas`, { negocioId })),
  historial: (clienteId: string, negocioId: string) => d<T.MedidaGuardada[]>(http.get(`/clientes/${clienteId}/medidas/historial`, { negocioId })),
  guardar: (clientId: string, m: T.Medidas, nota: string, medidaId?: string) => http.post('/medidas-oftalmicas', { ...m, clientId, medidaId, nota }),
  borrar: (clientId: string, medidaId: string) => http.del(`/medidas-oftalmicas/${clientId}`, { medidaId }),
};
export const venta = {
  /** Cuántos orgánicos, monturas, franelas y estuches hay (guía antes de vender). */
  catalogo: (negocioId: string) => d<{ organicos: number; montura: number; franela: number; estuche: number }>(http.get('/nueva-venta/catalogo', { negocioId })),
  organicos: (term: string, tipo: string, grado: number, negocioId: string) =>
    d<T.OrganicoVenta[]>(http.get('/nueva-venta/organicos/search', { term, tipo, grado, negocioId })),
  materiales: (tipo: string, term: string, negocioId: string, tiendaId: string) =>
    d<any[]>(http.get('/nueva-venta/materiales/search', { tipo, term, negocioId, tiendaId }))
      .then((r): T.Articulo[] => r.map((m) => ({ ...m, precio: m.precioVenta }))),
  productos: (term: string, negocioId: string, tiendaId: string) =>
    d<T.Articulo[]>(http.get('/nueva-venta/productos/search', { term, negocioId, tiendaId })),
  registrar: (v: object) =>
    d<{ codigoVenta: string; estadoPago: string; total: number; tiendaCelular: string }>(http.post('/nueva-venta/registrar', v)),
};
export const historial = {
  lista: (p: { negocioId: string; tienda: string; filtro: FiltroFecha; metodo?: string; busqueda?: string }) =>
    d<T.Venta[]>(http.get('/historial-ventas', {
      negocioId: p.negocioId, tiendaId: t(p.tienda), ...p.filtro,
      dateFilterType: p.filtro.dateFilterType === 'all' ? undefined : p.filtro.dateFilterType,
      selectedMetodoPago: p.metodo, searchTerm: p.busqueda, sortDirection: 'desc',
    })),
  anular: (id: string, negocioId: string) => http.del(`/historial-ventas/${id}/anular`, { negocioId }),
};
export const caja = {
  estado: (tiendaId: string) => http.get<{ total: number; estado: 'abierta' | 'cerrada' }>('/caja/estado', { tiendaId }),
  movimientos: (tiendaId: string, filterType: string, extra: object = {}) =>
    http.get<{ movimientos: T.Movimiento[]; totales: { ingresos: number; egresos: number } }>('/caja/movimientos', { tiendaId, filterType, sortOrder: 'desc', ...extra }),
  mover: (tiendaId: string, tipo: 'ingreso' | 'egreso', monto: number, descripcion: string) =>
    http.post('/caja/movimiento', { tiendaId, tipo, monto, descripcion }),
  abrir: (tiendaId: string, monto: number) => http.post('/caja/abrir', { tiendaId, monto }),
  cerrar: (tiendaId: string, monto: number) => http.post('/caja/cerrar', { tiendaId, monto }),
  /** Resumen del día para el arqueo (y si ya se hizo). */
  arqueo: (tiendaId: string) => d<{ hecho: boolean; arqueo: ArqueoMovil }>(http.get('/caja/arqueo', { tiendaId })),
  /** Cierre del día: guarda el arqueo con el efectivo que entrega el cajero. */
  cerrarDelDia: (tiendaId: string, efectivoEntregado: number, motivoDiferencia: string) =>
    http.post<{ arqueo?: ArqueoMovil }>('/caja/cerrar', { tiendaId, monto: efectivoEntregado, cierreDelDia: true, efectivoEntregado, motivoDiferencia }),
};
export const materiales = {
  lista: (negocioId: string) => d<T.Material[]>(http.get('/materiales', { negocioId })),
  alertas: (negocioId: string) => d<T.AlertaStock[]>(http.get('/materiales/low-stock', { negocioId })),
  guardar: (id: number | undefined, m: object, negocioId: string) =>
    id ? http.put(`/materiales/${id}`, { ...m, negocioId }) : http.post('/materiales', { ...m, negocioId }),
  borrar: (id: number, negocioId: string) => http.del(`/materiales/${id}`, { negocioId }),
  sumar: (materialId: number, tiendaId: string, cantidad: number, negocioId: string) =>
    http.post('/materiales/add-stock', { materialId, tiendaId, cantidad, negocioId }),
  transferir: (materialId: number, tiendaOrigen: string, tiendaDestino: string, cantidad: number, negocioId: string) =>
    http.post('/materiales/transfer-stock', { materialId, tiendaOrigen, tiendaDestino, cantidad, negocioId }),
  tipos: (negocioId: string) =>
    d<any[]>(http.get('/materiales/types', { negocioId })).then((r) => r.map((x) => ({ nombre: String(x.nombre_tipo_material), sistema: !!x.es_sistema }))),
  crearTipo: (nombre: string, negocioId: string) => http.post('/materiales/types', { nombre, negocioId }),
  editarTipo: (viejo: string, nombre: string, negocioId: string) => http.put(`/materiales/types/${encodeURIComponent(viejo)}`, { nombre, negocioId }),
  borrarTipo: (nombre: string, negocioId: string) => http.del(`/materiales/types/${encodeURIComponent(nombre)}`, { negocioId }),
};
export const organicos = {
  lista: (negocioId: string) => d<T.Organico[]>(http.get('/organico', { negocioId })),
  guardar: (id: string | undefined, o: object) => (id ? http.put(`/organico/${id}`, o) : http.post('/organico', o)),
  borrar: (id: string) => http.del(`/organico/${id}`),
};
export const usuarios = {
  lista: (negocioId: string, tienda: string): Promise<T.UsuarioFila[]> =>
    http.get('/usuariosRoutes', { negocioId, tiendaId: t(tienda) }).then((r) => r.users),
  cupo: (tiendaId: string): Promise<boolean> => http.get(`/formulario-usuario/tiendas/${tiendaId}/can-add`).then((r) => !!r.canAdd),
  crear: (u: object) => http.post('/formulario-usuario', u),
  editar: (id: number, u: object) => http.put(`/formulario-usuario/${id}`, u),
  estado: (id: number) => http.patch(`/usuariosRoutes/${id}/status`),
  permisos: (id: number, granted: T.Permiso[], revoked: T.Permiso[]) => http.patch(`/usuariosRoutes/${id}/permissions`, { granted, revoked }),
  borrar: (id: number) => http.del(`/usuariosRoutes/${id}`),
  quitarDeTienda: (id: number, tiendaId: string | number) => http.del(`/usuariosRoutes/${id}/tienda/${tiendaId}`),
};
export const reportes = {
  completo: (tienda: string, f: object) => http.get('/reportes/completo', { tiendaId: t(tienda), ...f }),
  stock: (tienda: string, f: object) => http.get('/reportes/movimientos-stock', { tiendaId: t(tienda), producto: 'todos', usuario: 'todos', ...f }),
};
export const config = {
  tiendas: () => d<T.TiendaConfig[]>(http.get('/configuracion/tiendas')),
  editar: (id: string, telefono: string, ubicacion: string, countryCode: string) => http.put(`/configuracion/tienda/${id}`, { telefono, ubicacion, countryCode }),
  logo: (id: string) => d<{ logo: string | null }>(http.get(`/configuracion/tienda/${id}/logo`)).then((r) => r.logo),
  subirLogo: (id: string, f: FormData) => http.post(`/configuracion/tienda/${id}/logo`, f),
  solicitudes: () => d<T.Solicitud[]>(http.get('/configuracion/solicitudes')),
  solicitar: (s: object) => http.post('/configuracion/solicitudes', s),
};
export const spider = {
  stats: () => d<any>(http.get('/spider-admin/dashboard/stats')),
  ingresos: () => d<{ mes: string; total: number }[]>(http.get('/spider-admin/dashboard/ingresos-mensuales')),
  negocios: () => d<T.Negocio[]>(http.get('/spider-admin/negocios')),
  crearTienda: (x: object) => http.post('/spider-admin/tiendas', x),
  limite: (id: string, newLimit: number) => http.put(`/spider-admin/tienda/${id}/limite`, { newLimit }),
  precio: (id: string, price: number) => http.put(`/spider-admin/tienda/${id}/precio`, { price }),
  pagos: (id: string) => d<any[]>(http.get(`/spider-admin/pagos/${id}`)),
  pagar: (x: object) => http.post('/spider-admin/pagos', x),
  solicitudes: () => d<T.Solicitud[]>(http.get('/spider-admin/solicitudes')),
  aprobar: (id: string, adminId: string) => http.put(`/spider-admin/solicitudes/${id}/aprobar`, { adminId }),
  rechazar: (id: string) => http.put(`/spider-admin/solicitudes/${id}/rechazar`),
};
