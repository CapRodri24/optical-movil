import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { DefaultTheme, NavigationContainer, useFocusEffect } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import * as Notifications from 'expo-notifications';
import { useCallback, useEffect, useRef, useState, type ComponentType } from 'react';
import { BackHandler, Platform, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BotonIco, Cargando, Hoja, Ico, Txt, type Icono } from '../components/ui';
import { C } from '../config';
import { useAuth } from '../context/Auth';
import { useToast } from '../context/Toast';
import { nativo } from '../lib/avisos';
import type { Permiso } from '../lib/tipos';
import { CrearTienda, Login } from '../screens/Acceso';
import { Avisos, Clave, Mas } from '../screens/Cuenta';
import { Caja } from '../screens/Caja';
import { Catalogo, ClienteDetalle, ClienteForm, Clientes } from '../screens/Clientes';
import { Configuracion } from '../screens/Configuracion';
import { Entregas } from '../screens/Entregas';
import { Historial, VentaDetalle } from '../screens/Historial';
import { Inicio } from '../screens/Inicio';
import { MaterialForm, Materiales, Stock } from '../screens/Materiales';
import { MedidaForm, Medidas } from '../screens/Medidas';
import { NuevaVenta } from '../screens/NuevaVenta';
import { OrganicoForm, Organicos } from '../screens/Organicos';
import { Pagos } from '../screens/Pagos';
import { Reportes } from '../screens/Reportes';
import { Negocios, ResumenSpider, Solicitudes } from '../screens/Spider';
import { PermisosUsuario, UsuarioForm, Usuarios } from '../screens/Usuarios';
import { DESTINOS, inicio, irInicio, navRef, type Rutas } from './rutas';

const Stack = createNativeStackNavigator<Rutas>();
const Tab = createBottomTabNavigator();

const BotonInicio = ({ margen = 0 }: { margen?: number }) => (
  <View style={{ marginLeft: margen }}><BotonIco n="home-variant" etiqueta="Ir al inicio" onPress={irInicio} /></View>
);

function TiendaActual() {
  const { tienda, setTienda, tiendaNombre, usuario, puedeCambiarTienda } = useAuth();
  const [abierto, setAbierto] = useState(false);
  if (!usuario || usuario.rol === 'Spider Admin') return null;
  if (!puedeCambiarTienda) return <Txt t={13} c={C.suave} style={{ marginRight: 14, maxWidth: 150 }}>{tiendaNombre}</Txt>;
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel={`Tienda: ${tiendaNombre}. Cambiar`} onPress={() => setAbierto(true)}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginRight: 12, minHeight: 44, maxWidth: 170 }}>
        <Ico n="store" c={C.primario} t={18} /><Txt t={13} c={C.primario} b style={{ flexShrink: 1 }}>{tiendaNombre}</Txt><Ico n="chevron-down" c={C.primario} t={18} />
      </Pressable>
      <Hoja visible={abierto} titulo="Tienda" onCerrar={() => setAbierto(false)}>
        {[{ id: 'todas', nombre: 'Todas las tiendas' }, ...usuario.tiendas].map((t) => (
          <Pressable key={t.id} accessibilityRole="button" accessibilityState={{ selected: t.id === tienda }} onPress={() => { setTienda(t.id); setAbierto(false); }}
            style={{ minHeight: 50, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Txt b={t.id === tienda}>{t.nombre}</Txt>{t.id === tienda && <Ico n="check" c={C.primario} />}
          </Pressable>
        ))}
      </Hoja>
    </>
  );
}

type DefTab = { n: string; t: string; i: Icono; c: ComponentType<any>; p?: Permiso };
const TABS: DefTab[] = [
  { n: 'TabVenta', t: 'Nueva venta', i: 'cart-plus', c: NuevaVenta, p: 'ventas' },
  { n: 'TabEntregas', t: 'Entregas', i: 'package-variant-closed', c: Entregas, p: 'entregas' },
  { n: 'TabPagos', t: 'Pagos', i: 'cash-multiple', c: Pagos, p: 'pagos' },
  { n: 'TabHistorial', t: 'Historial', i: 'history', c: Historial, p: 'historial' },
];
// Se abre desde la casita de la cabecera: no ocupa sitio en la barra.
const INICIO: DefTab = { n: 'TabInicio', t: 'Inicio', i: 'home-variant', c: Inicio, p: 'dashboard' };
const MAS: DefTab = { n: 'TabMas', t: 'Más', i: 'menu', c: Mas };

function Tabs() {
  const { usuario } = useAuth();
  const toast = useToast();
  const { bottom } = useSafeAreaInsets();
  const ultimo = useRef(0);

  // Android: atrás en otra pestaña vuelve al inicio; en el inicio, dos toques para salir.
  useFocusEffect(useCallback(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      const raiz = navRef.getRootState();
      const tabs = raiz?.routes[raiz.index]?.state;
      const actual = tabs?.routes[tabs.index ?? 0]?.name;
      if (actual && actual !== inicio.tab) return false;
      if (Date.now() - ultimo.current < 2000) {
        BackHandler.exitApp();
        return true;
      }
      ultimo.current = Date.now();
      toast('Pulsa atrás otra vez para salir');
      return true;
    });
    return () => sub.remove();
  }, [toast]));

  const lista: DefTab[] =
    usuario?.rol === 'Spider Admin'
      ? [{ n: 'TabResumen', t: 'Resumen', i: 'chart-box', c: ResumenSpider }, { n: 'TabNegocios', t: 'Negocios', i: 'store', c: Negocios }, { n: 'TabSolicitudes', t: 'Solicitudes', i: 'inbox', c: Solicitudes }, MAS]
      : usuario?.rol === 'Medidor'
        ? [{ n: 'TabMedidas', t: 'Medidas', i: 'ruler', c: Medidas }, MAS]
        : [...TABS, MAS, INICIO].filter((x) => !x.p || usuario?.permisos.includes(x.p));
  const llegada = lista.some((x) => x.n === INICIO.n) ? INICIO.n : lista[0].n;
  inicio.tab = llegada;

  return (
    <Tab.Navigator initialRouteName={llegada} backBehavior="initialRoute" screenOptions={{ headerLeft: () => <BotonInicio margen={6} />, tabBarLabelStyle: { fontSize: 11 }, headerRight: () => <TiendaActual />, headerTitleAlign: 'left', tabBarActiveTintColor: C.primario, tabBarInactiveTintColor: C.suave, tabBarHideOnKeyboard: true, tabBarStyle: { height: 60 + bottom, paddingTop: 4 } }}>
      {lista.map((x) => (
        <Tab.Screen key={x.n} name={x.n} component={x.c} options={{ title: x.t, ...(x.n === INICIO.n ? { tabBarItemStyle: { display: 'none' } as const } : {}), tabBarIcon: ({ color, size }) => <Ico n={x.i} c={String(color)} t={size} /> }} />
      ))}
    </Tab.Navigator>
  );
}

// [ruta, título, componente, permiso, muestra tienda]
const PANTALLAS: [keyof Rutas, string, ComponentType<any>, Permiso?, boolean?][] = [
  ['Clientes', 'Clientes', Clientes, 'clientes'], ['Entregas', 'Entregas', Entregas, 'entregas', true], ['Pagos', 'Pagos', Pagos, 'pagos', true], ['Historial', 'Historial de ventas', Historial, 'historial', true],
  ['VentaDetalle', 'Detalle de venta', VentaDetalle, 'historial'], ['Caja', 'Caja', Caja, 'caja', true],
  ['Materiales', 'Productos', Materiales, 'materiales', true], ['MaterialForm', 'Producto', MaterialForm, 'materiales'], ['Stock', 'Stock', Stock, 'materiales'],
  ['Organicos', 'Orgánicos', Organicos, 'organicos'], ['OrganicoForm', 'Orgánico', OrganicoForm, 'organicos'],
  ['Usuarios', 'Usuarios', Usuarios, 'usuarios', true], ['UsuarioForm', 'Usuario', UsuarioForm, 'usuarios'], ['PermisosUsuario', 'Permisos', PermisosUsuario, 'usuarios'],
  ['Reportes', 'Reportes', Reportes, 'reportes', true], ['Configuracion', 'Configuración', Configuracion, 'configuracion'], ['Medidas', 'Tomar medidas', Medidas, 'medidas', true],
];

export function Navegacion() {
  const { usuario, cargando } = useAuth();
  const [lista, setLista] = useState(false);
  const pendiente = useRef<string | null>(null);

  const abrirPendiente = useCallback(() => {
    const d = pendiente.current as keyof Rutas | null;
    if (!d || !usuario || !navRef.isReady()) return;
    pendiente.current = null;
    if (d === 'Solicitudes' ? usuario.rol === 'Spider Admin' : DESTINOS[d] && usuario.rol !== 'Spider Admin' && usuario.permisos.includes(DESTINOS[d]!)) {
      navRef.navigate(d as any);
    }
  }, [usuario]);
  const abrirRef = useRef(abrirPendiente);
  abrirRef.current = abrirPendiente;

  // Tocar una notificación abre su pantalla, también si la app estaba cerrada.
  useEffect(() => {
    if (!nativo) return;
    const recibir = (r: Notifications.NotificationResponse | null) => {
      const p = r?.notification.request.content.data?.pantalla;
      if (typeof p !== 'string') return;
      pendiente.current = p;
      Notifications.clearLastNotificationResponse();
      abrirRef.current();
    };
    recibir(Notifications.getLastNotificationResponse());
    const s = Notifications.addNotificationResponseReceivedListener(recibir);
    return () => s.remove();
  }, []);
  useEffect(() => { if (lista) abrirPendiente(); }, [lista, abrirPendiente]);

  if (cargando) return <Cargando />;
  const puede = (p?: Permiso) => !p || !!usuario?.permisos.includes(p);
  const casa = () => <BotonInicio />;
  const tienda = () => <View style={{ flexDirection: 'row', alignItems: 'center' }}><TiendaActual /><BotonInicio /></View>;
  return (
    <NavigationContainer ref={navRef} onReady={() => setLista(true)} theme={{ ...DefaultTheme, colors: { ...DefaultTheme.colors, primary: C.primario, background: C.fondo, card: C.tarjeta, text: C.texto, border: C.borde } }}>
      <Stack.Navigator key={usuario?.id ?? 'anonimo'} screenOptions={{ headerBackButtonDisplayMode: 'minimal', headerRight: usuario ? casa : undefined, headerTintColor: C.primario, headerTitleStyle: { color: C.texto }, gestureEnabled: true }}>
        {!usuario ? (
          <>
            <Stack.Screen name="Login" component={Login} options={{ headerShown: false }} />
            <Stack.Screen name="CrearTienda" component={CrearTienda} options={{ title: 'Registrar tienda' }} />
          </>
        ) : (
          <>
            <Stack.Screen name="Tabs" component={Tabs} options={{ headerShown: false }} />
            <Stack.Screen name="Avisos" component={Avisos} options={{ title: 'Notificaciones' }} />
            <Stack.Screen name="Clave" component={Clave} options={{ title: 'Cambiar contraseña' }} />
            {usuario.rol === 'Spider Admin' ? (
              <Stack.Screen name="Solicitudes" component={Solicitudes} />
            ) : (
              <>
                {PANTALLAS.filter(([, , , p]) => puede(p)).map(([n, t, c, , st]) => (
                  <Stack.Screen key={n} name={n} component={c} options={{ title: t, headerRight: st ? tienda : casa }} />
                ))}
                {(puede('medidas') || puede('clientes') || puede('ventas')) && (
                  <>
                    <Stack.Screen name="Cliente" component={ClienteDetalle} />
                    <Stack.Screen name="ClienteForm" component={ClienteForm} options={{ title: 'Cliente' }} />
                    <Stack.Screen name="MedidaForm" component={MedidaForm} options={{ title: 'Medidas' }} />
                  </>
                )}
                <Stack.Screen name="Catalogo" component={Catalogo} />
              </>
            )}
          </>
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
}
