import type { Permiso, Rol } from './tipos';

export const TODOS: Permiso[] = ['dashboard', 'ventas', 'entregas', 'pagos', 'clientes', 'historial', 'caja', 'materiales', 'organicos', 'usuarios', 'reportes', 'configuracion', 'medidas'];
export const ETIQUETA: Record<Permiso, string> = {
  dashboard: 'Inicio', ventas: 'Nueva venta', entregas: 'Entregas', pagos: 'Pagos', clientes: 'Clientes', historial: 'Historial', caja: 'Caja',
  materiales: 'Productos', organicos: 'Orgánicos', usuarios: 'Usuarios', reportes: 'Reportes', configuracion: 'Configuración', medidas: 'Tomar medidas',
};
const POR_ROL: Record<Rol, Permiso[]> = {
  'Spider Admin': TODOS,
  Administrador: TODOS.filter((p) => p !== 'medidas'),
  Vendedor: ['dashboard', 'ventas', 'entregas', 'pagos', 'clientes', 'historial', 'caja', 'materiales'],
  Medidor: ['medidas'],
};
export const permisosDe = (rol: Rol, concedidos: Permiso[] = [], revocados: Permiso[] = []): Permiso[] =>
  TODOS.filter((p) => ((POR_ROL[rol] || []).includes(p) || concedidos.includes(p)) && !revocados.includes(p));
export const porDefecto = (rol: Rol) => POR_ROL[rol] || [];
