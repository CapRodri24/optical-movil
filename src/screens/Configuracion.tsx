import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';
import { Image, Platform } from 'react-native';
import { Boton, Campo, Cargando, Chip, Dato, ErrorCaja, Fila, Hoja, Pantalla, Selector, Tarjeta, Txt, Vacio } from '../components/ui';
import { C } from '../config';
import { config } from '../lib/api';
import { bs, soloFecha } from '../lib/formato';
import { useAccion, useCargar } from '../lib/hooks';
import { PAISES, celularOk, separar } from '../lib/telefono';
import type { TiendaConfig } from '../lib/tipos';

type Form = { modo: 'editar' | 'nueva' | 'mas'; t?: TiendaConfig; nombre: string; ubicacion: string; pais: string; tel: string; cant: string };

export function Configuracion() {
  const { ocupado, ejecutar } = useAccion();
  const [f, setF] = useState<Form | null>(null);
  const { datos, cargando, error, cargar } = useCargar(async () => { const [t, s] = await Promise.all([config.tiendas(), config.solicitudes()]); return { t, s }; }, []);
  const set = (x: Partial<Form>) => setF((y) => y && { ...y, ...x });

  const logo = (t: TiendaConfig) => void ejecutar(async () => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.7 });
    if (r.canceled) return;
    const a = r.assets[0];
    const tipo = a.mimeType === 'image/png' ? 'image/png' : 'image/jpeg';
    if (a.mimeType && !['image/png', 'image/jpeg', 'image/jpg'].includes(a.mimeType)) throw new Error('Usa una imagen JPG o PNG');
    if (a.fileSize && a.fileSize > 5 * 1024 * 1024) throw new Error('La imagen supera los 5 MB');
    const fd = new FormData();
    if (Platform.OS === 'web') fd.append('logo', await (await fetch(a.uri)).blob(), 'logo.jpg');
    else fd.append('logo', { uri: a.uri, name: tipo === 'image/png' ? 'logo.png' : 'logo.jpg', type: tipo } as any);
    await config.subirLogo(t.id, fd);
    await cargar();
  });

  const err = !f ? null
    : f.modo === 'mas' ? (Number(f.cant) >= 1 && Number.isInteger(Number(f.cant)) ? null : 'Cantidad inválida')
    : f.modo === 'nueva' && !f.nombre.trim() ? 'Escribe el nombre' : !f.ubicacion.trim() ? 'Escribe la ubicación' : !celularOk(f.pais, f.tel) ? 'Teléfono inválido para el país' : null;
  const guardar = async () => {
    if (!f || err) return;
    const ok = await ejecutar(() =>
      f.modo === 'editar' ? config.editar(f.t!.id, f.tel, f.ubicacion.trim(), f.pais)
        : f.modo === 'nueva' ? config.solicitar({ tipo: 'nueva_tienda', tiendaNombre: f.nombre.trim(), ubicacion: f.ubicacion.trim(), telefono: f.tel })
        : config.solicitar({ tipo: 'mas_usuarios', tiendaNombre: f.t!.nombre, ubicacion: f.t!.ubicacion || '-', telefono: f.t!.telefono || '-', tiendaId: f.t!.id, cantidadUsuarios: Number(f.cant) }),
    f.modo === 'editar' ? 'Tienda actualizada' : 'Solicitud enviada');
    if (ok) { setF(null); void cargar(); }
  };
  const abrir = (modo: Form['modo'], t?: TiendaConfig) => { const [pais, tel] = separar(t?.telefono); setF({ modo, t, nombre: t?.nombre ?? '', ubicacion: t?.ubicacion ?? '', pais, tel, cant: '1' }); };

  return (
    <>
      <Pantalla refrescando={cargando && !!datos} onRefrescar={cargar}>
        {!!error && <ErrorCaja texto={error} onReintentar={cargar} />}
        {!datos && cargando && <Cargando />}
        {datos?.t.map((t) => (
          <Tarjeta key={t.id}>
            <Fila>{!!t.logo && <Image accessibilityLabel={`Logo de ${t.nombre}`} source={{ uri: `data:image/png;base64,${t.logo}` }} style={{ width: 56, height: 56, borderRadius: 8 }} resizeMode="contain" />}<Txt b t={18} style={{ flex: 1 }}>{t.nombre}</Txt></Fila>
            <Dato k="Teléfono" v={t.telefono || '—'} /><Dato k="Ubicación" v={t.ubicacion || '—'} /><Dato k="Usuarios" v={`${t.usuariosActuales} de ${t.maxUsuarios}`} />
            <Dato k="Próximo pago" v={soloFecha(t.fechaPago)} c={t.fechaPago && new Date(t.fechaPago).getTime() < Date.now() ? C.rojo : undefined} /><Dato k="Mensualidad" v={bs(t.precio)} />
            <Fila style={{ flexWrap: 'wrap' }}><Boton chico tipo="borde" titulo="Editar" onPress={() => abrir('editar', t)} /><Boton chico tipo="borde" titulo="Logo" icono="image" off={ocupado} onPress={() => logo(t)} /><Boton chico tipo="borde" titulo="Más usuarios" onPress={() => abrir('mas', t)} /></Fila>
          </Tarjeta>
        ))}
        {datos && (
          <>
            <Boton titulo="Solicitar nueva tienda" icono="store-plus" onPress={() => abrir('nueva')} />
            <Txt b t={18}>Solicitudes</Txt>
            {datos.s.map((s) => <Tarjeta key={s.id}><Fila><Txt b style={{ flex: 1 }}>{s.tiendaNombre}</Txt><Chip texto={s.estado} tono={s.estado === 'aprobada' ? 'verde' : s.estado === 'rechazada' ? 'rojo' : 'ambar'} /></Fila><Txt t={13} c={C.suave}>{s.tipo === 'mas_usuarios' ? `+${s.cantidadUsuarios} usuarios` : 'Nueva tienda'} · {soloFecha(s.fechaSolicitud)}</Txt></Tarjeta>)}
            {datos.s.length === 0 && <Vacio texto="Sin solicitudes" />}
          </>
        )}
      </Pantalla>
      <Hoja visible={!!f} titulo={f?.modo === 'editar' ? f.nombre : f?.modo === 'mas' ? 'Solicitar más usuarios' : 'Solicitar nueva tienda'} onCerrar={() => setF(null)} ocupado={ocupado} pie={<>{!!err && <Txt t={13} c={C.suave}>{err}</Txt>}<Boton titulo="Enviar" onPress={guardar} off={!!err} cargando={ocupado} /></>}>
        {f?.modo === 'mas' ? <Campo label={`Usuarios adicionales para ${f.nombre}`} keyboardType="number-pad" value={f.cant} onChangeText={(cant) => set({ cant })} /> : f && (
          <>
            {f.modo === 'nueva' && <Campo label="Nombre" value={f.nombre} onChangeText={(nombre) => set({ nombre })} />}
            <Campo label="Ubicación" value={f.ubicacion} onChangeText={(ubicacion) => set({ ubicacion })} />
            <Selector label="País" valor={f.pais} opciones={PAISES} onChange={(pais) => set({ pais })} />
            <Campo label="Teléfono" keyboardType="phone-pad" value={f.tel} onChangeText={(v) => set({ tel: v.replace(/\D/g, '') })} />
          </>
        )}
      </Hoja>
    </>
  );
}
