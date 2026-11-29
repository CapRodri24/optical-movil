import { useEffect, useState } from 'react';
import { Linking } from 'react-native';
import { Boton, confirmar, Dato, Fila, Ico, Interruptor, Nota, Pantalla, Selector, Tarjeta, Txt, type Icono } from '../components/ui';
import { C } from '../config';
import { useAuth } from '../context/Auth';
import { auth } from '../lib/api';
import { AJUSTES, avisar, guardarAjustes, leerAjustes, nativo, pedirPermiso, sincronizar, tienePermiso, type Ajustes } from '../lib/avisos';
import { useAccion, useSalidaSegura } from '../lib/hooks';
import { ETIQUETA } from '../lib/permisos';
import type { Permiso } from '../lib/tipos';
import { navRef, type Rutas } from '../navigation/rutas';
import { Clave as CampoClave } from './Acceso';

const MENU: [keyof Rutas, Permiso, Icono][] = [
  ['NuevaVenta', 'ventas', 'cart-plus'], ['Historial', 'historial', 'history'], ['Caja', 'caja', 'cash-register'], ['Medidas', 'medidas', 'ruler'], ['Materiales', 'materiales', 'glasses'],
  ['Organicos', 'organicos', 'circle-double'], ['Usuarios', 'usuarios', 'account-cog'], ['Reportes', 'reportes', 'chart-bar'], ['Configuracion', 'configuracion', 'cog'],
];

export function Mas() {
  const { usuario, salir, puede } = useAuth();
  const fila = (i: Icono, t: string, fn: () => void, c = C.texto) => (
    <Tarjeta key={t} onPress={fn}><Fila><Ico n={i} c={c === C.texto ? C.primario : c} /><Txt c={c} style={{ flex: 1 }}>{t}</Txt><Ico n="chevron-right" /></Fila></Tarjeta>
  );
  return (
    <Pantalla>
      <Tarjeta><Txt b t={18}>{usuario?.nombre} {usuario?.apellido}</Txt><Txt c={C.suave}>@{usuario?.username} · {usuario?.rol}</Txt></Tarjeta>
      {(usuario?.rol === 'Administrador' || usuario?.rol === 'Vendedor') && MENU.filter(([, p]) => puede(p)).map(([r, p, i]) => fila(i, ETIQUETA[p], () => navRef.navigate(r as any)))}
      {fila('bell', 'Notificaciones', () => navRef.navigate('Avisos'))}
      {fila('lock-reset', 'Cambiar contraseña', () => navRef.navigate('Clave'))}
      {fila('logout', 'Cerrar sesión', async () => { if (await confirmar('Cerrar sesión', '¿Quieres salir de tu cuenta?', 'Salir', true)) await salir(); }, C.rojo)}
    </Pantalla>
  );
}

export function Clave() {
  const { usuario } = useAuth();
  const { ocupado, ejecutar } = useAccion();
  const [a, setA] = useState('');
  const [n, setN] = useState('');
  const [r, setR] = useState('');
  const salir = useSalidaSegura(!!(a || n || r));
  const err = !a ? 'Escribe tu contraseña actual' : n.length < 6 || !/[a-zA-Z]/.test(n) || !/\d/.test(n) ? 'La nueva debe tener 6 caracteres o más, con letras y números' : n !== r ? 'Las contraseñas no coinciden' : n === a ? 'Debe ser distinta a la actual' : null;
  return (
    <Pantalla pie={<><Txt t={13} c={C.suave}>{err ?? ' '}</Txt><Boton titulo="Cambiar contraseña" off={!!err} cargando={ocupado} onPress={() => void ejecutar(() => auth.cambiarClave(usuario!.id, a, n), 'Contraseña cambiada').then((ok) => ok && salir())} /></>}>
      <CampoClave label="Contraseña actual" valor={a} onChange={setA} /><CampoClave label="Nueva contraseña" valor={n} onChange={setN} /><CampoClave label="Repetir nueva contraseña" valor={r} onChange={setR} />
    </Pantalla>
  );
}

const HORAS = Array.from({ length: 24 }, (_, h) => ({ v: String(h), t: `${String(h).padStart(2, '0')}:00` }));

export function Avisos() {
  const { usuario, puede } = useAuth();
  const { ejecutar } = useAccion();
  const [a, setA] = useState<Ajustes>(AJUSTES);
  const [ok, setOk] = useState(true);
  const id = usuario?.id ?? '';
  useEffect(() => { void leerAjustes(id).then(setA); void tienePermiso().then(setOk); }, [id]);
  const set = (x: Partial<Ajustes>) => {
    const n = { ...a, ...x };
    setA(n);
    void ejecutar(async () => { await guardarAjustes(id, n); if (usuario) await sincronizar(usuario).catch(() => undefined); });
  };
  const spider = usuario?.rol === 'Spider Admin';
  const op = (k: 'resumen' | 'ventas' | 'stock' | 'caja' | 'pagoSistema' | 'solicitudes', label: string, ayuda: string) => <Interruptor label={label} ayuda={ayuda} valor={a[k]} onChange={(v) => set({ [k]: v })} />;
  if (!nativo) return <Pantalla><Nota>Las notificaciones solo funcionan en la app de Android o iOS.</Nota></Pantalla>;
  return (
    <Pantalla>
      {!ok && <><Nota tono="rojo">Las notificaciones están desactivadas en el teléfono.</Nota><Boton titulo="Activar notificaciones" icono="bell" onPress={async () => { const r = await pedirPermiso(); setOk(r); if (!r) await Linking.openSettings(); else if (usuario) sincronizar(usuario).catch(() => undefined); }} /></>}
      {spider ? <Tarjeta>{op('solicitudes', 'Solicitudes', 'Nuevas tiendas o más usuarios')}</Tarjeta> : (
        <>
          {(puede('entregas') || puede('pagos')) && <Tarjeta style={{ gap: 12 }}>{op('resumen', 'Resumen diario', 'Entregas pendientes y saldos por cobrar')}{a.resumen && <Selector label="Hora" valor={String(a.horaResumen)} opciones={HORAS} onChange={(v) => set({ horaResumen: Number(v) })} />}</Tarjeta>}
          {puede('historial') && <Tarjeta>{op('ventas', 'Ventas nuevas', 'De otros usuarios, mientras la app está abierta')}</Tarjeta>}
          {puede('materiales') && <Tarjeta>{op('stock', 'Stock bajo', 'Cuando un producto baja de su mínimo')}</Tarjeta>}
          {puede('caja') && <Tarjeta style={{ gap: 12 }}>{op('caja', 'Caja abierta', 'Recordatorio para cerrarla')}{a.caja && <Selector label="Hora" valor={String(a.horaCaja)} opciones={HORAS} onChange={(v) => set({ horaCaja: Number(v) })} />}</Tarjeta>}
          {usuario?.rol === 'Administrador' && <Tarjeta>{op('pagoSistema', 'Pago del sistema', 'Desde 5 días antes del vencimiento')}</Tarjeta>}
        </>
      )}
      <Dato k="Los datos se revisan al abrir la app y, cada cierto tiempo, en segundo plano." v="" />
      <Boton tipo="borde" titulo="Enviar notificación de prueba" icono="bell-ring" off={!ok} onPress={() => void ejecutar(() => avisar('OptiSystem', 'Las notificaciones funcionan correctamente.', ''))} />
    </Pantalla>
  );
}
