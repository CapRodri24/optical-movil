import { MaterialCommunityIcons } from '@expo/vector-icons';
import { BottomTabBarHeightContext } from '@react-navigation/bottom-tabs';
import { useContext, useState, type ComponentProps, type ReactNode } from 'react';
import {
  ActivityIndicator, Alert, FlatList, KeyboardAvoidingView, Modal, Platform, Pressable, RefreshControl, ScrollView, StyleSheet,
  Switch, Text, TextInput, View, type TextInputProps,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C } from '../config';
import { diaLegible, isoDia, normalizar } from '../lib/formato';
import type { FiltroFecha } from '../lib/api';

export type Icono = ComponentProps<typeof MaterialCommunityIcons>['name'];
export const Ico = ({ n, c = C.suave, t = 20 }: { n: Icono; c?: string; t?: number }) => <MaterialCommunityIcons name={n} size={t} color={c} />;

/** Confirmación nativa. Devuelve true si se acepta; el botón atrás cancela. */
export const confirmar = (titulo: string, texto: string, aceptar = 'Aceptar', peligro = false): Promise<boolean> =>
  Platform.OS === 'web'
    ? Promise.resolve(globalThis.confirm(`${titulo}\n\n${texto}`))
    : new Promise((ok) =>
        Alert.alert(titulo, texto, [
          { text: 'Cancelar', style: 'cancel', onPress: () => ok(false) },
          { text: aceptar, style: peligro ? 'destructive' : 'default', onPress: () => ok(true) },
        ], { cancelable: true, onDismiss: () => ok(false) }));

export const Txt = ({ children, t = 15, c = C.texto, b, style, numberOfLines }: { children: ReactNode; t?: number; c?: string; b?: boolean; style?: object; numberOfLines?: number }) => (
  <Text style={[{ fontSize: t, color: c, fontWeight: b ? '700' : '400' }, style]} numberOfLines={numberOfLines}>{children}</Text>
);

export function Boton({ titulo, onPress, icono, tipo = 'primario', cargando, off, chico, style }: {
  titulo: string; onPress: () => void; icono?: Icono; tipo?: 'primario' | 'borde' | 'peligro'; cargando?: boolean; off?: boolean; chico?: boolean; style?: object;
}) {
  const color = tipo === 'primario' ? C.blanco : tipo === 'peligro' ? C.rojo : C.texto;
  return (
    <Pressable
      accessibilityRole="button" accessibilityState={{ disabled: !!(off || cargando), busy: !!cargando }} disabled={off || cargando} onPress={onPress}
      style={({ pressed }) => [s.boton, chico && s.chico, tipo === 'primario' ? s.prim : s.borde, (off || cargando) && { opacity: 0.45 }, pressed && { opacity: 0.75 }, style]}>
      {cargando ? <ActivityIndicator color={color} /> : icono ? <Ico n={icono} c={color} t={chico ? 18 : 20} /> : null}
      <Text style={{ color, fontWeight: '600', fontSize: chico ? 14 : 16 }} numberOfLines={1}>{titulo}</Text>
    </Pressable>
  );
}

export const BotonIco = ({ n, onPress, etiqueta, c = C.primario }: { n: Icono; onPress: () => void; etiqueta: string; c?: string }) => (
  <Pressable accessibilityRole="button" accessibilityLabel={etiqueta} onPress={onPress} style={({ pressed }) => [s.ico, pressed && { opacity: 0.5 }]}>
    <Ico n={n} c={c} t={24} />
  </Pressable>
);

export const Tarjeta = ({ children, onPress, style }: { children: ReactNode; onPress?: () => void; style?: object }) =>
  onPress ? (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [s.tarjeta, pressed && { backgroundColor: C.primarioSuave }, style]}>{children}</Pressable>
  ) : <View style={[s.tarjeta, style]}>{children}</View>;

export const Fila = ({ children, style }: { children: ReactNode; style?: object }) => <View style={[s.fila, style]}>{children}</View>;
export const Dato = ({ k, v, c, b }: { k: string; v: ReactNode; c?: string; b?: boolean }) => (
  <View style={s.dato}><Txt c={C.suave} t={14}>{k}</Txt><Txt t={14} c={c} b={b} style={{ flexShrink: 1, textAlign: 'right' }}>{v}</Txt></View>
);

const TONOS = { verde: [C.verdeSuave, C.verde], rojo: [C.rojoSuave, C.rojo], ambar: [C.ambarSuave, C.ambar], azul: [C.azulSuave, C.azul], gris: ['#E8ECF0', C.suave] } as const;
export type Tono = keyof typeof TONOS;
export const Chip = ({ texto, tono = 'gris' }: { texto: string; tono?: Tono }) => (
  <View style={{ backgroundColor: TONOS[tono][0], paddingHorizontal: 9, paddingVertical: 3, borderRadius: 20, alignSelf: 'flex-start' }}>
    <Text style={{ color: TONOS[tono][1], fontSize: 12, fontWeight: '700' }}>{texto}</Text>
  </View>
);
export const tonoPago = (e: string): Tono => (e === 'Completo' ? 'verde' : e === 'Parcial' ? 'ambar' : 'rojo');

export function Campo({ label, error, style, derecha, ...p }: TextInputProps & { label: string; error?: string | null; style?: object; derecha?: ReactNode }) {
  return (
    <View style={[{ gap: 5 }, style]}>
      {!!label && <Txt t={14} b>{label}</Txt>}
      <View>
      <TextInput accessibilityLabel={label || p.placeholder} placeholderTextColor="#8893A1" {...p}
        style={[s.input, p.multiline && { minHeight: 80, textAlignVertical: 'top' }, !!error && { borderColor: C.rojo }, p.editable === false && { backgroundColor: '#EEF1F4' }, !!derecha && { paddingRight: 52 }]} />
        {!!derecha && <View pointerEvents="box-none" style={{ position: 'absolute', right: 2, top: 0, bottom: 0, justifyContent: 'center' }}>{derecha}</View>}
      </View>
      {!!error && <Txt t={13} c={C.rojo}>{error}</Txt>}
    </View>
  );
}

export const Interruptor = ({ label, valor, onChange, off, ayuda }: { label: string; valor: boolean; onChange: (v: boolean) => void; off?: boolean; ayuda?: string }) => (
  <View style={s.dato}>
    <View style={{ flex: 1 }}><Txt>{label}</Txt>{!!ayuda && <Txt t={13} c={C.suave}>{ayuda}</Txt>}</View>
    <Switch accessibilityLabel={label} value={valor} onValueChange={onChange} disabled={off} trackColor={{ true: C.primario, false: '#C3CBD4' }} thumbColor={C.blanco} />
  </View>
);

export function Segmentos<V extends string>({ opciones, valor, onChange }: { opciones: { v: V; t: string }[]; valor: V; onChange: (v: V) => void }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 8 }}>
      {opciones.map((o) => (
        <Pressable key={o.v} accessibilityRole="button" accessibilityState={{ selected: o.v === valor }} onPress={() => onChange(o.v)}
          style={[s.seg, o.v === valor && { backgroundColor: C.primario, borderColor: C.primario }]}>
          <Text style={{ color: o.v === valor ? C.blanco : C.texto, fontWeight: '600' }}>{o.t}</Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

/** Pantalla con scroll, teclado y deslizar para refrescar. */
export function Pantalla({ children, refrescando, onRefrescar, pie }: { children: ReactNode; refrescando?: boolean; onRefrescar?: () => void; pie?: ReactNode }) {
  const insets = useSafeAreaInsets();
  // Dentro de una pestaña, la barra inferior ya cubre ese margen.
  const bottom = useContext(BottomTabBarHeightContext) === undefined ? insets.bottom : 0;
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: C.fondo }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={Platform.OS === 'ios' ? 96 : 0}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 24 + (pie ? 0 : bottom) }}
        refreshControl={onRefrescar ? <RefreshControl refreshing={!!refrescando} onRefresh={onRefrescar} colors={[C.primario]} tintColor={C.primario} /> : undefined}>
        {children}
      </ScrollView>
      {pie && <View style={[s.pie, { paddingBottom: 12 + bottom }]}>{pie}</View>}
    </KeyboardAvoidingView>
  );
}

export function Lista<X>({ datos, render, id, cargando, error, onRefrescar, cabecera, vacio }: {
  datos: X[]; render: (x: X) => ReactNode; id: (x: X) => string; cargando: boolean; error?: string | null; onRefrescar: () => void; cabecera?: ReactNode; vacio: string;
}) {
  return (
    <FlatList style={{ backgroundColor: C.fondo }} contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 32 }} data={datos} keyExtractor={id}
      renderItem={({ item }) => <>{render(item)}</>} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
      ListHeaderComponent={<View style={{ gap: 10 }}>{cabecera}{!!error && <ErrorCaja texto={error} onReintentar={onRefrescar} />}</View>}
      ListEmptyComponent={cargando ? <Cargando /> : error ? undefined : <Vacio texto={vacio} />}
      refreshControl={<RefreshControl refreshing={cargando && datos.length > 0} onRefresh={onRefrescar} colors={[C.primario]} tintColor={C.primario} />} />
  );
}

export const Cargando = () => (
  <View style={{ padding: 40, alignItems: 'center', gap: 10 }}><ActivityIndicator size="large" color={C.primario} /><Txt c={C.suave} t={14}>Cargando…</Txt></View>
);
export const Vacio = ({ texto }: { texto: string }) => (
  <View style={{ padding: 32, alignItems: 'center', gap: 8 }}><Ico n="tray" t={40} /><Txt c={C.suave} style={{ textAlign: 'center' }}>{texto}</Txt></View>
);
export const ErrorCaja = ({ texto, onReintentar }: { texto: string; onReintentar?: () => void }) => (
  <View style={[s.tarjeta, { backgroundColor: C.rojoSuave, borderColor: C.rojoSuave }]}>
    <Txt c={C.rojo}>{texto}</Txt>{onReintentar && <Boton chico tipo="borde" titulo="Reintentar" icono="refresh" onPress={onReintentar} />}
  </View>
);
export const Nota = ({ children, tono = 'ambar' }: { children: ReactNode; tono?: Tono }) => (
  <View style={{ backgroundColor: TONOS[tono][0], borderRadius: 10, padding: 12 }}><Txt t={14} c={TONOS[tono][1]}>{children}</Txt></View>
);

/** Hoja inferior. El botón atrás de Android y tocar fuera la cierran, salvo que esté ocupada. */
export function Hoja({ visible, titulo, onCerrar, children, pie, ocupado }: { visible: boolean; titulo: string; onCerrar: () => void; children: ReactNode; pie?: ReactNode; ocupado?: boolean }) {
  const { bottom } = useSafeAreaInsets();
  const cerrar = () => { if (!ocupado) onCerrar(); };
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={cerrar} statusBarTranslucent navigationBarTranslucent>
      <KeyboardAvoidingView style={{ flex: 1, justifyContent: 'flex-end' }} behavior="padding">
        <Pressable accessibilityLabel="Cerrar" style={[StyleSheet.absoluteFill, { backgroundColor: '#0008' }]} onPress={cerrar} />
        <View style={[s.hoja, { paddingBottom: 14 + bottom }]}>
          <View style={s.dato}><Txt t={18} b style={{ flex: 1 }}>{titulo}</Txt><BotonIco n="close" etiqueta="Cerrar" c={C.suave} onPress={cerrar} /></View>
          <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={{ gap: 12, paddingVertical: 4 }} keyboardShouldPersistTaps="handled">{children}</ScrollView>
          {pie}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export interface Opcion { v: string; t: string; d?: string }
export function Selector({ label, valor, opciones, onChange, vacio = 'Seleccionar', off, error, sinLabel, pastilla, icono, corto, style }: {
  label: string; valor: string; opciones: Opcion[]; onChange: (v: string) => void; vacio?: string; off?: boolean; error?: string | null;
  /** Sin el título encima (el campo ya tiene uno al lado). */
  sinLabel?: boolean;
  /** Botón redondeado y compacto, para filtros. */
  pastilla?: boolean;
  icono?: Icono;
  /** Texto a mostrar en el botón en lugar del de la opción. */
  corto?: (o: Opcion) => string;
  style?: object;
}) {
  const [abierto, setAbierto] = useState(false);
  const [q, setQ] = useState('');
  const elegida = opciones.find((o) => o.v === valor);
  const texto = elegida ? (corto ? corto(elegida) : elegida.t) : vacio;
  return (
    <View style={[{ gap: 5 }, style]}>
      {!sinLabel && !pastilla && <Txt t={14} b>{label}</Txt>}
      <Pressable accessibilityRole="button" accessibilityLabel={`${label}: ${elegida?.t ?? vacio}`} disabled={off} onPress={() => { setQ(''); setAbierto(true); }}
        style={pastilla
          ? ({ pressed }) => [s.pastilla, pressed && { backgroundColor: C.primarioSuave }, off && { opacity: 0.5 }]
          : [s.input, s.dato, off && { opacity: 0.5 }, !!error && { borderColor: C.rojo }]}>
        {!!icono && <Ico n={icono} c={C.primario} t={18} />}
        <Txt t={pastilla ? 14 : 16} b={pastilla} c={elegida ? C.texto : '#6F7A89'} style={{ flex: 1 }} numberOfLines={1}>{texto}</Txt>
        <Ico n="chevron-down" t={pastilla ? 18 : 24} c={pastilla ? C.primario : undefined} />
      </Pressable>
      {!!error && <Txt t={13} c={C.rojo}>{error}</Txt>}
      <Hoja visible={abierto} titulo={label} onCerrar={() => setAbierto(false)}>
        {opciones.length > 8 && <Campo label="Buscar" value={q} onChangeText={setQ} />}
        {opciones.filter((o) => normalizar(o.t).includes(normalizar(q))).map((o) => (
          <Pressable key={o.v} accessibilityRole="button" style={s.opcion} onPress={() => { onChange(o.v); setAbierto(false); }}>
            <View style={{ flex: 1 }}><Txt b={o.v === valor}>{o.t}</Txt>{!!o.d && <Txt t={13} c={C.suave}>{o.d}</Txt>}</View>
            {o.v === valor && <Ico n="check" c={C.primario} />}
          </Pressable>
        ))}
        {opciones.length === 0 && <Vacio texto="Sin opciones" />}
      </Hoja>
    </View>
  );
}

const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const dos = (n: number) => String(n).padStart(2, '0');

/** Calendario propio: mismo aspecto en Android e iOS. Valor en AAAA-MM-DD. */
export function Fecha({ label, valor, onChange, nacimiento }: { label: string; valor: string; onChange: (v: string) => void; nacimiento?: boolean }) {
  const [abierto, setAbierto] = useState(false);
  const [ver, setVer] = useState({ a: 0, m: 0 });
  const abrir = () => {
    const [a, m] = (valor || (nacimiento ? '1990-01-01' : isoDia())).split('-').map(Number);
    setVer({ a, m: m - 1 });
    setAbierto(true);
  };
  const mover = (n: number) => setVer((x) => { const f = new Date(Date.UTC(x.a, x.m + n, 1)); return { a: f.getUTCFullYear(), m: f.getUTCMonth() }; });
  const hueco = (new Date(Date.UTC(ver.a, ver.m, 1)).getUTCDay() + 6) % 7;
  const dias = new Date(Date.UTC(ver.a, ver.m + 1, 0)).getUTCDate();
  return (
    <View style={{ gap: 5 }}>
      <Txt t={14} b>{label}</Txt>
      <Pressable accessibilityRole="button" accessibilityLabel={`${label}: ${diaLegible(valor) || 'sin fecha'}`} onPress={abrir} style={[s.input, s.dato]}>
        <Txt c={valor ? C.texto : '#6F7A89'}>{diaLegible(valor) || 'Elegir fecha'}</Txt><Ico n="calendar" />
      </Pressable>
      <Hoja visible={abierto} titulo={label} onCerrar={() => setAbierto(false)}>
        <Fila style={{ justifyContent: 'space-between' }}>
          <BotonIco n="chevron-double-left" etiqueta="Año anterior" onPress={() => mover(-12)} /><BotonIco n="chevron-left" etiqueta="Mes anterior" onPress={() => mover(-1)} />
          <Txt b style={{ flex: 1, textAlign: 'center' }}>{MESES[ver.m]} {ver.a}</Txt>
          <BotonIco n="chevron-right" etiqueta="Mes siguiente" onPress={() => mover(1)} /><BotonIco n="chevron-double-right" etiqueta="Año siguiente" onPress={() => mover(12)} />
        </Fila>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((d) => <View key={d} style={s.dia}><Txt c={C.suave} t={13}>{d}</Txt></View>)}
          {Array.from({ length: hueco }, (_, i) => <View key={`h${i}`} style={s.dia} />)}
          {Array.from({ length: dias }, (_, i) => {
            const iso = `${ver.a}-${dos(ver.m + 1)}-${dos(i + 1)}`;
            const sel = iso === valor;
            return (
              <Pressable key={iso} accessibilityRole="button" accessibilityLabel={diaLegible(iso)} style={[s.dia, sel && { backgroundColor: C.primario, borderRadius: 22 }]} onPress={() => { onChange(iso); setAbierto(false); }}>
                <Txt c={sel ? C.blanco : C.texto} b={iso === isoDia()}>{i + 1}</Txt>
              </Pressable>
            );
          })}
        </View>
        {!!valor && <Boton chico tipo="borde" titulo="Quitar fecha" onPress={() => { onChange(''); setAbierto(false); }} />}
      </Hoja>
    </View>
  );
}

export const HOY: FiltroFecha = { dateFilterType: 'today' };
const PERIODOS = [
  { v: 'today', t: 'Hoy' }, { v: 'yesterday', t: 'Ayer' }, { v: 'thisWeek', t: 'Esta semana' }, { v: 'lastWeek', t: 'Semana pasada' }, { v: 'thisMonth', t: 'Este mes' },
  { v: 'lastMonth', t: 'Mes pasado' }, { v: 'specific', t: 'Un día' }, { v: 'range', t: 'Rango' }, { v: 'all', t: 'Todo' },
];
/** Solo emite filtros completos: un rango a medias no dispara consultas. */
export function FiltroPeriodo({ onChange, permitidos, inicial = 'today', compacto }: { onChange: (f: FiltroFecha) => void; permitidos?: string[]; inicial?: string; compacto?: boolean }) {
  const [f, setF] = useState<FiltroFecha>({ dateFilterType: inicial });
  const poner = (n: FiltroFecha) => {
    setF(n);
    if (n.dateFilterType === 'specific' && !n.specificDate) return;
    if (n.dateFilterType === 'range' && !(n.startDate && n.endDate && n.startDate <= n.endDate)) return;
    onChange(n);
  };
  return (
    <View style={{ gap: 8 }}>
      {compacto
        ? <Selector pastilla icono="calendar-month" label="Periodo" valor={f.dateFilterType} opciones={PERIODOS.filter((p) => !permitidos || permitidos.includes(p.v))} onChange={(v) => poner({ dateFilterType: v })} />
        : <Segmentos opciones={PERIODOS.filter((p) => !permitidos || permitidos.includes(p.v))} valor={f.dateFilterType} onChange={(v) => poner({ dateFilterType: v })} />}
      {f.dateFilterType === 'specific' && <Fecha label="Día" valor={f.specificDate ?? ''} onChange={(v) => poner({ ...f, specificDate: v })} />}
      {f.dateFilterType === 'range' && (
        <>
          <Fecha label="Desde" valor={f.startDate ?? ''} onChange={(v) => poner({ ...f, startDate: v })} />
          <Fecha label="Hasta" valor={f.endDate ?? ''} onChange={(v) => poner({ ...f, endDate: v })} />
          {!!f.startDate && !!f.endDate && f.startDate > f.endDate && <Txt t={13} c={C.rojo}>La fecha final debe ser igual o posterior a la inicial.</Txt>}
        </>
      )}
    </View>
  );
}

export const Buscador = ({ valor, onChange, placeholder }: { valor: string; onChange: (v: string) => void; placeholder: string }) => (
  <View style={[s.input, s.dato, { paddingVertical: 0 }]}>
    <Ico n="magnify" />
    <TextInput accessibilityLabel={placeholder} value={valor} onChangeText={onChange} placeholder={placeholder} placeholderTextColor="#6F7A89" autoCorrect={false} returnKeyType="search" style={{ flex: 1, fontSize: 16, minHeight: 46, color: C.texto }} />
    {!!valor && <BotonIco n="close-circle" etiqueta="Limpiar búsqueda" c={C.suave} onPress={() => onChange('')} />}
  </View>
);

const s = StyleSheet.create({
  boton: { minHeight: 48, borderRadius: 12, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  chico: { minHeight: 44, paddingHorizontal: 12 },
  prim: { backgroundColor: C.primario },
  borde: { backgroundColor: C.tarjeta, borderWidth: 1, borderColor: C.borde },
  ico: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  tarjeta: { backgroundColor: C.tarjeta, borderRadius: 14, borderWidth: 1, borderColor: C.borde, padding: 14, gap: 8 },
  fila: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dato: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  pastilla: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingHorizontal: 14, borderRadius: 22, backgroundColor: C.tarjeta, borderWidth: 1, borderColor: C.borde },
  input: { backgroundColor: C.tarjeta, borderWidth: 1, borderColor: C.borde, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 11, fontSize: 16, color: C.texto, minHeight: 48 },
  seg: { minHeight: 40, paddingHorizontal: 14, borderRadius: 20, borderWidth: 1, borderColor: C.borde, backgroundColor: C.tarjeta, justifyContent: 'center' },
  pie: { padding: 12, gap: 8, backgroundColor: C.tarjeta, borderTopWidth: 1, borderColor: C.borde },
  hoja: { backgroundColor: C.fondo, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 16, gap: 10, maxHeight: '90%' },
  opcion: { minHeight: 50, flexDirection: 'row', alignItems: 'center', gap: 10, borderBottomWidth: 1, borderColor: C.borde, paddingVertical: 8 },
  dia: { width: `${100 / 7}%`, height: 44, alignItems: 'center', justifyContent: 'center' },
});
