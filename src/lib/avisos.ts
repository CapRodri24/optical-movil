// Notificaciones locales. No requieren cambios en el backend.
import * as BackgroundTask from 'expo-background-task';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { caja, entregas, materiales, pagos, spider } from './api';
import { borrar, guardar, leer } from './almacen';
import { isoDia } from './formato';
import type { Permiso, Usuario } from './tipos';

export const TAREA = 'optisystem-avisos';
const CANAL = 'general';
export const nativo = Platform.OS !== 'web';

export interface Ajustes {
  resumen: boolean; horaResumen: number; ventas: boolean; stock: boolean; caja: boolean; horaCaja: number; pagoSistema: boolean; solicitudes: boolean;
}
export const AJUSTES: Ajustes = {
  resumen: true, horaResumen: 9, ventas: true, stock: true, caja: true, horaCaja: 20, pagoSistema: true, solicitudes: true,
};

const claveAjustes = (id: string) => `avisos_ajustes_${id}`;
const claveEstado = (id: string) => `avisos_estado_${id}`;
export const leerAjustes = async (id: string): Promise<Ajustes> => ({ ...AJUSTES, ...(await leer<Partial<Ajustes>>(claveAjustes(id), {})) });
export const guardarAjustes = (id: string, a: Ajustes) => guardar(claveAjustes(id), a);

interface Estado { stock: string[]; solicitudes: string[]; pagoSistema?: string }

export const configurar = async () => {
  if (!nativo) return;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
  });
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CANAL, { name: 'Avisos de la óptica', importance: Notifications.AndroidImportance.HIGH });
  }
};

const concedido = (p: Notifications.NotificationPermissionsStatus) =>
  p.granted || p.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL;
export const tienePermiso = async () => nativo && concedido(await Notifications.getPermissionsAsync());
export const pedirPermiso = async () => {
  if (!nativo) return false;
  if (await tienePermiso()) return true;
  return concedido(await Notifications.requestPermissionsAsync());
};

/** Aviso inmediato. `pantalla` es a dónde lleva al tocarlo. */
export const avisar = async (title: string, body: string, pantalla: string) => {
  if (!(await tienePermiso())) return;
  await Notifications.scheduleNotificationAsync({
    content: { title, body, data: { pantalla } },
    trigger: Platform.OS === 'android' ? { channelId: CANAL } : null,
  });
};

const programar = async (identifier: string, title: string, body: string, pantalla: string, trigger: Notifications.SchedulableNotificationTriggerInput) => {
  await Notifications.cancelScheduledNotificationAsync(identifier);
  await Notifications.scheduleNotificationAsync({ identifier, content: { title, body, data: { pantalla } }, trigger });
};
const cancelar = (id: string) => Notifications.cancelScheduledNotificationAsync(id);

const puede = (u: Usuario, p: Permiso) => u.rol !== 'Spider Admin' && u.permisos.includes(p);

/** Admin: todo su negocio. Los demás: solo su tienda. */
const ambito = (u: Usuario) => (u.rol === 'Administrador' && u.tiendas.length > 1 ? 'todas' : u.tiendas[0]?.id);

// Cada cierre de sesión invalida las sincronizaciones en curso, para que una
// respuesta tardía no vuelva a programar avisos de la cuenta anterior.
let generacion = 0;
let cola: Promise<unknown> = Promise.resolve();

export const sincronizar = (u: Usuario): Promise<void> => {
  const g = generacion;
  const p = cola.then(() => (g === generacion ? sincronizarAhora(u, g) : undefined));
  cola = p.catch(() => undefined);
  return p;
};

async function sincronizarAhora(u: Usuario, g: number) {
  if (!(await tienePermiso())) return;
  const a = await leerAjustes(u.id);
  const previo = await leer<Estado>(claveEstado(u.id), { stock: [], solicitudes: [] });
  const estado: Estado = { ...previo };
  const vigente = () => g === generacion;
  let fallo: unknown = null;
  // Un módulo que falla no debe impedir los demás avisos.
  const paso = async (fn: () => Promise<void>) => {
    try {
      if (vigente()) await fn();
    } catch (e) {
      fallo = e;
    }
  };

  if (u.rol === 'Spider Admin') {
    await paso(async () => {
      if (!a.solicitudes) return;
      const abiertas = (await spider.solicitudes()).filter((s) => s.estado === 'pendiente');
      if (!vigente()) return;
      const nuevas = abiertas.filter((s) => !previo.solicitudes.includes(s.id));
      if (nuevas.length) await avisar('Solicitudes pendientes', nuevas.length === 1 ? `${nuevas[0].adminName}: ${nuevas[0].tiendaNombre}` : `Tienes ${nuevas.length} solicitudes nuevas`, 'Solicitudes');
      estado.solicitudes = abiertas.map((s) => s.id);
    });
    if (vigente()) await guardar(claveEstado(u.id), estado);
    if (fallo) throw fallo;
    return;
  }

  const tienda = ambito(u);
  const negocioId = u.tiendas[0]?.negocioId;
  if (!tienda || !negocioId) return;

  await paso(async () => {
    const verE = a.resumen && puede(u, 'entregas');
    const verP = a.resumen && puede(u, 'pagos');
    const e = verE ? (await entregas.stats(tienda)).pendientes : 0;
    const p = verP ? await pagos.stats(tienda) : null;
    if (!vigente()) return;
    const deudas = p ? p.pendientes + p.parciales : 0;
    const textos: string[] = [];
    if (e) textos.push(`${e} ${e === 1 ? 'entrega pendiente' : 'entregas pendientes'}`);
    if (deudas) textos.push(`${deudas} ${deudas === 1 ? 'cobro' : 'cobros'} por Bs ${p!.saldoTotal.toFixed(2)}`);
    // Local: se calcula en la última sincronización y se repite cada día.
    if (textos.length) {
      await programar('resumen', 'Pendientes de la óptica', textos.join(' · '), e ? 'Entregas' : 'Pagos', {
        type: Notifications.SchedulableTriggerInputTypes.DAILY, hour: a.horaResumen, minute: 0, channelId: CANAL,
      });
    } else await cancelar('resumen');
    await Notifications.setBadgeCountAsync(e).catch(() => false);
  });

  await paso(async () => {
    if (!a.stock || !puede(u, 'materiales')) return;
    const propias = u.tiendas.map((x) => x.id);
    const bajos = (await materiales.alertas(negocioId)).filter((x) => propias.includes(String(x.tiendaId)));
    if (!vigente()) return;
    const clave = (x: (typeof bajos)[number]) => `${x.materialId}-${x.tiendaId}`;
    const nuevos = bajos.filter((x) => !previo.stock.includes(clave(x)));
    if (nuevos.length) {
      await avisar('Stock bajo', nuevos.length === 1 ? `${nuevos[0].nombre}: quedan ${nuevos[0].stockActual} en ${nuevos[0].tiendaNombre}` : `${nuevos.length} productos bajaron del mínimo: ${nuevos.slice(0, 3).map((x) => x.nombre).join(', ')}`, 'Materiales');
    }
    estado.stock = bajos.map(clave);
  });

  await paso(async () => {
    if (!a.caja || !puede(u, 'caja')) {
      await cancelar('caja');
      return;
    }
    const abiertas: string[] = [];
    for (const x of u.tiendas) if ((await caja.estado(x.id)).estado === 'abierta') abiertas.push(x.nombre);
    if (!vigente()) return;
    const cuando = new Date();
    cuando.setHours(a.horaCaja, 0, 0, 0);
    if (cuando.getTime() <= Date.now()) cuando.setDate(cuando.getDate() + 1);
    if (abiertas.length) await programar('caja', 'Caja abierta', `No olvides cerrar la caja de ${abiertas.join(', ')}`, 'Caja', { type: Notifications.SchedulableTriggerInputTypes.DATE, date: cuando, channelId: CANAL });
    else await cancelar('caja');
  });

  await paso(async () => {
    if (!a.pagoSistema || u.rol !== 'Administrador' || previo.pagoSistema === isoDia()) return;
    const porVencer = u.tiendas.filter((x) => x.fechaPago && new Date(x.fechaPago).getTime() - Date.now() < 5 * 86_400_000);
    if (!porVencer.length) return;
    const vencida = porVencer.some((x) => new Date(x.fechaPago!).getTime() < Date.now());
    await avisar('Pago del sistema', `${vencida ? 'Suscripción vencida' : 'Vence en menos de 5 días'}: ${porVencer.map((x) => x.nombre).join(', ')}`, 'Configuracion');
    estado.pagoSistema = isoDia();
  });

  if (vigente()) await guardar(claveEstado(u.id), estado);
  if (fallo) throw fallo;
}

export const activarSegundoPlano = async () => {
  if (!nativo) return;
  if ((await BackgroundTask.getStatusAsync()) === BackgroundTask.BackgroundTaskStatus.Available) {
    // Mínimo orientativo: Android e iOS deciden el momento exacto.
    await BackgroundTask.registerTaskAsync(TAREA, { minimumInterval: 30 });
  }
};

/** Al cerrar sesión no debe quedar ningún aviso de esa cuenta en el teléfono. */
export const limpiarAvisos = async (id?: string) => {
  generacion++;
  if (id) await borrar(claveEstado(id));
  if (!nativo) return;
  await Promise.allSettled([
    BackgroundTask.unregisterTaskAsync(TAREA),
    Notifications.cancelAllScheduledNotificationsAsync(),
    Notifications.dismissAllNotificationsAsync(),
    Notifications.setBadgeCountAsync(0),
  ]);
};
