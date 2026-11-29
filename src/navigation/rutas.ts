import { createNavigationContainerRef } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { Cliente, Material, MedidaGuardada, Organico, Permiso, UsuarioFila, Venta } from '../lib/tipos';

export type Rutas = {
  Login: undefined; CrearTienda: undefined;
  Tabs: undefined;
  Entregas: { buscar?: string } | undefined; Pagos: { buscar?: string } | undefined; Historial: { buscar?: string } | undefined;
  NuevaVenta: undefined; Clientes: undefined; Caja: undefined; Materiales: undefined; Organicos: undefined; Usuarios: undefined;
  Reportes: undefined; Configuracion: undefined; Medidas: undefined; Avisos: undefined; Clave: undefined; Solicitudes: undefined;
  Cliente: { id: string }; ClienteForm: { cliente?: Cliente }; Catalogo: { cual: 'tipos' | 'zonas' | 'materiales' };
  MedidaForm: { clienteId: string; nombre: string; medida?: MedidaGuardada };
  VentaDetalle: { venta: Venta }; MaterialForm: { material?: Material }; Stock: { material: Material };
  OrganicoForm: { organico?: Organico }; UsuarioForm: { usuario?: UsuarioFila }; PermisosUsuario: { usuario: UsuarioFila };
};
export type P<K extends keyof Rutas> = NativeStackScreenProps<Rutas, K>;

declare global {
  namespace ReactNavigation {
    interface RootParamList extends Rutas {}
  }
}

export const navRef = createNavigationContainerRef<Rutas>();

/** Destinos de una notificación y el permiso que exige cada uno. */
export const DESTINOS: Partial<Record<keyof Rutas, Permiso>> = {
  Entregas: 'entregas', Pagos: 'pagos', Historial: 'historial', Caja: 'caja', Materiales: 'materiales', Configuracion: 'configuracion',
};
