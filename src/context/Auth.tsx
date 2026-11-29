import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import { auth } from '../lib/api';
import { borrar, guardar, guardarToken, leer, leerToken } from '../lib/almacen';
import { activarSegundoPlano, avisar, configurar, leerAjustes, limpiarAvisos, pedirPermiso, sincronizar } from '../lib/avisos';
import { bs } from '../lib/formato';
import { ApiError, getToken, setAlExpirar, setToken } from '../lib/http';
import { permisosDe } from '../lib/permisos';
import { conectar, desconectar, escuchar } from '../lib/tiempoReal';
import type { Permiso, Usuario } from '../lib/tipos';
import { useToast } from './Toast';

interface Ctx {
  usuario: Usuario | null;
  cargando: boolean;
  entrar: (usuario: string, clave: string) => Promise<void>;
  salir: () => Promise<void>;
  recargar: () => Promise<void>;
  puede: (p: Permiso) => boolean;
  /** 'todas' o el id de una tienda */
  tienda: string;
  setTienda: (id: string) => void;
  tiendaNombre: string;
  puedeCambiarTienda: boolean;
  negocioId: string;
}

const Contexto = createContext<Ctx | null>(null);

const mapear = (u: any, stores: any[]): Usuario => ({
  id: String(u.id_usuario), username: u.username, nombre: u.name, apellido: u.lastname || '', rol: u.role,
  permisos: permisosDe(u.role, u.grantedPermissions, u.revokedPermissions),
  // El logo no se guarda: pesa y se pide solo al generar documentos.
  tiendas: (stores || []).map((s) => ({ id: String(s.id_tienda), nombre: s.nombre_tienda, negocioId: String(s.id_negocio), fechaPago: s.fecha_pago || null })),
});

const varias = (u: Usuario) => u.tiendas.length > 1 && (u.rol === 'Administrador' || u.rol === 'Medidor');

export function AuthProvider({ children }: { children: ReactNode }) {
  const toast = useToast();
  const [usuario, setUsuario] = useState<Usuario | null>(null);
  const [cargando, setCargando] = useState(true);
  const [tienda, setTiendaEstado] = useState('todas');
  const actual = useRef<Usuario | null>(null);

  const aplicar = useCallback(async (u: Usuario) => {
    actual.current = u;
    const guardada = await leer<string>(`tienda_${u.id}`, 'todas');
    const valida = guardada === 'todas' || u.tiendas.some((t) => t.id === guardada);
    setTiendaEstado(varias(u) ? (valida ? guardada : 'todas') : u.tiendas[0]?.id ?? 'todas');
    setUsuario(u);
    await guardar('usuario', u);
  }, []);

  const limpiar = useCallback(async () => {
    const id = actual.current?.id;
    actual.current = null;
    setToken(null);
    desconectar();
    setUsuario(null);
    setTiendaEstado('todas');
    await Promise.allSettled([guardarToken(null), borrar('usuario'), limpiarAvisos(id)]);
  }, []);

  const recargar = useCallback(async () => {
    const token = getToken();
    const r = await auth.verificar();
    // Si mientras tanto se cerró sesión, no revivir la anterior.
    if (token && token === getToken()) await aplicar(mapear(r.user, r.stores));
  }, [aplicar]);

  useEffect(() => {
    setAlExpirar(() => {
      void limpiar();
      toast('Tu sesión venció. Ingresa de nuevo.', 'error');
    });
    return () => setAlExpirar(null);
  }, [limpiar, toast]);

  // Arranque: entra al instante con lo guardado y verifica en segundo plano.
  useEffect(() => {
    void (async () => {
      try {
        await configurar().catch(() => undefined);
        const token = await leerToken();
        const guardado = await leer<Usuario | null>('usuario', null);
        if (token && guardado) {
          setToken(token);
          await aplicar(guardado);
          recargar().catch((e) => {
            if (!(e instanceof ApiError && e.status === 401)) toast(e.message, 'error');
          });
        }
      } finally {
        setCargando(false);
      }
    })();
  }, [aplicar, recargar, toast]);

  const id = usuario?.id;
  useEffect(() => {
    if (!id) return;
    const token = getToken();
    const sincronizarYa = () => {
      if (actual.current) sincronizar(actual.current).catch(() => undefined);
    };
    if (token) conectar(token);
    void pedirPermiso().then((ok) => {
      if (!ok || actual.current?.id !== id) return;
      sincronizarYa();
      return activarSegundoPlano();
    }).catch(() => undefined);

    const estado = AppState.addEventListener('change', (s) => {
      if (s !== 'active') return;
      const t = getToken();
      if (t) conectar(t);
      sincronizarYa();
    });
    const quitar = escuchar(async (e, datos) => {
      const u = actual.current;
      if (e !== 'nueva-venta' || !u || datos?.usuario === u.username || !u.permisos.includes('historial')) return;
      const t = u.tiendas.find((x) => x.id === String(datos?.tiendaId));
      if (!t || !(await leerAjustes(u.id)).ventas) return;
      await avisar('Nueva venta', `${datos.codigoVenta} · ${bs(datos.total)} en ${t.nombre}`, 'Historial');
    });
    return () => { estado.remove(); quitar(); desconectar(); };
  }, [id]);

  const valor = useMemo<Ctx>(() => ({
    usuario, cargando, recargar,
    entrar: async (u, clave) => {
      const r = await auth.login(u.trim().toLowerCase(), clave);
      setToken(r.token);
      await guardarToken(r.token);
      await aplicar(mapear(r.user, r.stores));
    },
    salir: limpiar,
    puede: (p) => !!usuario?.permisos.includes(p),
    tienda,
    setTienda: (t) => {
      if (!usuario || !varias(usuario)) return;
      setTiendaEstado(t);
      void guardar(`tienda_${usuario.id}`, t);
    },
    tiendaNombre: usuario?.tiendas.find((t) => t.id === tienda)?.nombre ?? 'Todas las tiendas',
    puedeCambiarTienda: !!usuario && varias(usuario),
    negocioId: (usuario?.tiendas.find((t) => t.id === tienda) ?? usuario?.tiendas[0])?.negocioId ?? '',
  }), [usuario, cargando, tienda, recargar, aplicar, limpiar]);

  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export const useAuth = () => {
  const c = useContext(Contexto);
  if (!c) throw new Error('useAuth fuera de AuthProvider');
  return c;
};
