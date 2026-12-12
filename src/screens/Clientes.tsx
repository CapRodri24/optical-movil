import { useLayoutEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { filtrarClientes, nombreDe, VerMedidas } from '../components/negocio';
import { Boton, BotonIco, Buscador, Campo, Cargando, Chip, confirmar, Dato, ErrorCaja, Fecha, Fila, Hoja, Ico, Lista, Pantalla, Segmentos, Selector, Tarjeta, tonoPago, Txt, Vacio } from '../components/ui';
import { C } from '../config';
import { useAuth } from '../context/Auth';
import { clientes, materiales, medidas } from '../lib/api';
import { pdfMedidas } from '../lib/documentos';
import { bs, diaLegible, fechaHora } from '../lib/formato';
import { useAccion, useCargar, useSalidaSegura } from '../lib/hooks';
import { PAISES, errorCelular, llamar, separar, whatsapp } from '../lib/telefono';
import type { Cliente, ClienteSimilar, MotivoSimilar } from '../lib/tipos';
import { navRef, type P } from '../navigation/rutas';

const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];

export function Clientes() {
  const { negocioId } = useAuth();
  const [q, setQ] = useState('');
  const [mes, setMes] = useState('');
  const { datos, cargando, error, cargar } = useCargar(() => clientes.lista(negocioId), [negocioId]);
  const lista = filtrarClientes(datos ?? [], q).filter((c) => !mes || c.fecha_nacimiento?.slice(5, 7) === mes);
  return (
    <Lista datos={lista} id={(c) => c.id} cargando={cargando} error={error} onRefrescar={cargar} vacio="No hay clientes"
      cabecera={
        <>
          <Boton titulo="Nuevo cliente" icono="account-plus" onPress={() => navRef.navigate('ClienteForm', {})} />
          <Buscador valor={q} onChange={setQ} placeholder="Nombre, carnet o celular" />
          <Selector label="Cumpleaños" valor={mes} opciones={[{ v: '', t: 'Todos los meses' }, ...MESES.map((t, i) => ({ v: String(i + 1).padStart(2, '0'), t }))]} onChange={setMes} />
          <Fila><Boton chico tipo="borde" titulo="Tipos" style={{ flex: 1 }} onPress={() => navRef.navigate('Catalogo', { cual: 'tipos' })} /><Boton chico tipo="borde" titulo="Zonas" style={{ flex: 1 }} onPress={() => navRef.navigate('Catalogo', { cual: 'zonas' })} /></Fila>
          <Txt t={13} c={C.suave}>{lista.length} clientes</Txt>
        </>
      }
      render={(c) => (
        <Tarjeta onPress={() => navRef.navigate('Cliente', { id: c.id })}>
          <Txt b>{nombreDe(c)}</Txt><Txt t={13} c={C.suave}>CI {c.carnet} · {c.celular || 'sin celular'}</Txt>
          {(!!c.tipo_cliente || !!c.zona_cliente) && <Fila>{!!c.tipo_cliente && <Chip texto={c.tipo_cliente} tono="azul" />}{!!c.zona_cliente && <Chip texto={c.zona_cliente} />}</Fila>}
        </Tarjeta>
      )} />
  );
}

export function ClienteDetalle({ route, navigation }: P<'Cliente'>) {
  const { id } = route.params;
  const { negocioId, usuario, puede } = useAuth();
  const { ocupado, ejecutar } = useAccion();
  const [ver, setVer] = useState<'medidas' | 'pedidos'>('medidas');
  const { datos, cargando, error, cargar } = useCargar(async () => {
    const [c, m, p] = await Promise.all([clientes.ver(id, negocioId), medidas.historial(id, negocioId), clientes.pedidos(id, negocioId)]);
    return { c, m, p };
  }, [id, negocioId]);
  useLayoutEffect(() => navigation.setOptions({ title: datos ? nombreDe(datos.c) : 'Cliente' }), [datos, navigation]);
  if (!datos) return <Pantalla>{error ? <ErrorCaja texto={error} onReintentar={cargar} /> : <Cargando />}</Pantalla>;
  const { c, m, p } = datos;
  const borrar = async () => {
    if (!(await confirmar('Eliminar cliente', `Se eliminará a ${nombreDe(c)} de la lista.`, 'Eliminar', true))) return;
    if (await ejecutar(() => clientes.borrar(id, negocioId), 'Cliente eliminado')) navigation.goBack();
  };
  return (
    <Pantalla refrescando={cargando} onRefrescar={cargar}>
      <Tarjeta>
        <Dato k="Carnet" v={c.carnet} /><Dato k="Celular" v={c.celular || '—'} /><Dato k="Nacimiento" v={diaLegible(c.fecha_nacimiento) || '—'} /><Dato k="Tipo" v={c.tipo_cliente || 'CLIENTE'} /><Dato k="Zona" v={c.zona_cliente || '—'} />
        {!!c.celular && <Fila><Boton chico tipo="borde" titulo="Llamar" icono="phone" style={{ flex: 1 }} onPress={() => llamar(c.celular)} /><Boton chico tipo="borde" titulo="WhatsApp" icono="whatsapp" style={{ flex: 1 }} onPress={() => whatsapp(c.celular)} /></Fila>}
        <Fila><Boton chico tipo="borde" titulo="Editar" icono="pencil" style={{ flex: 1 }} onPress={() => navigation.navigate('ClienteForm', { cliente: c })} />
          {puede('clientes') && <Boton chico tipo="peligro" titulo="Eliminar" icono="delete" style={{ flex: 1 }} onPress={borrar} off={ocupado} />}</Fila>
      </Tarjeta>
      <Segmentos opciones={[{ v: 'medidas', t: `Medidas (${m.length})` }, { v: 'pedidos', t: `Pedidos (${p.length})` }]} valor={ver} onChange={setVer} />
      {ver === 'medidas' && (
        <>
          <Boton titulo="Nueva medida" icono="plus" onPress={() => navigation.navigate('MedidaForm', { clienteId: id, nombre: nombreDe(c) })} />
          {m.map((x) => (
            <Tarjeta key={x.id}>
              <Txt b>{fechaHora(x.fecha)}</Txt><VerMedidas m={x} />{!!x.nota && <Txt t={14} c={C.suave}>Nota: {x.nota}</Txt>}
              <Fila style={{ justifyContent: 'flex-end' }}>
                <BotonIco n="file-pdf-box" etiqueta="PDF de la medida" onPress={() => void ejecutar(() => pdfMedidas(x, nombreDe(c), x.fecha, usuario?.tiendas[0], x.nota))} />
                <BotonIco n="pencil" etiqueta="Editar medida" onPress={() => navigation.navigate('MedidaForm', { clienteId: id, nombre: nombreDe(c), medida: x })} />
                <BotonIco n="delete" etiqueta="Eliminar medida" c={C.rojo} onPress={async () => {
                  if (await confirmar('Eliminar medida', `Medida del ${fechaHora(x.fecha)}. No se puede deshacer.`, 'Eliminar', true)) if (await ejecutar(() => medidas.borrar(id, x.id), 'Medida eliminada')) void cargar();
                }} />
              </Fila>
            </Tarjeta>
          ))}
          {m.length === 0 && <Vacio texto="Sin medidas registradas" />}
        </>
      )}
      {ver === 'pedidos' && p.map((x) => (
        <Tarjeta key={x.id}>
          <Fila style={{ justifyContent: 'space-between' }}><Txt b>{x.codigo}</Txt><Chip texto={x.estadoPago} tono={tonoPago(x.estadoPago)} /></Fila><Txt t={13} c={C.suave}>{fechaHora(x.fecha)} · {x.tiendaNombre}</Txt>
          {x.lentes.map((l) => <Dato key={l.id} k={`Lente ${l.tipo}`} v={[l.materialNombre, l.frameNombre].filter(Boolean).join(' · ')} />)}
          {x.productos.map((y) => <Dato key={y.id} k={`${y.cantidad} × ${y.nombre}`} v={bs(y.total)} />)}
          <Dato k="Total" v={bs(x.total)} b />{x.total > x.montoPagado && <Dato k="Saldo" v={bs(x.total - x.montoPagado)} c={C.rojo} b />}
        </Tarjeta>
      ))}
      {ver === 'pedidos' && p.length === 0 && <Vacio texto="Sin pedidos" />}
    </Pantalla>
  );
}

type DatosCliente = { nombre: string; apellidos: string; carnet: string; celular: string; fecha_nacimiento: string | null; tipoClienteId: string | null; zonaClienteId: string | null };

const MOTIVO: Record<MotivoSimilar, string> = { nombre: 'Nombre parecido', carnet: 'Carnet parecido', 'carnet igual': 'Mismo carnet', celular: 'Celular parecido', 'celular igual': 'Mismo celular' };

/** Aviso de personas parecidas: usar la existente, reemplazar sus datos o crear otra. */
function Parecidos({ datos, ocupado, onCerrar, onUsar, onReemplazar, onCrear }: {
  datos: { d: DatosCliente; lista: ClienteSimilar[] } | null; ocupado: boolean; onCerrar: () => void;
  onUsar: (x: ClienteSimilar) => void; onReemplazar: (x: ClienteSimilar) => void; onCrear: () => void;
}) {
  const n = datos?.d;
  const distinto = (a: string, b: string) => a.trim().toLowerCase() !== b.trim().toLowerCase();
  return (
    <Hoja visible={!!datos} titulo={datos?.lista.length === 1 ? 'Hay un cliente parecido' : `Hay ${datos?.lista.length ?? 0} clientes parecidos`} onCerrar={onCerrar} ocupado={ocupado}
      pie={<>
        <Tarjeta style={{ backgroundColor: '#FFF8E6', borderColor: '#F0C36A', borderWidth: 2 }}>
          <Txt t={14}>¿Ninguno es la persona que estás registrando?</Txt>
          <Pressable accessibilityRole="button" disabled={ocupado} onPress={onCrear}
            style={({ pressed }) => ({ backgroundColor: pressed ? '#A86400' : '#C77700', borderRadius: 10, minHeight: 50, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, opacity: ocupado ? 0.5 : 1 })}>
            <Ico n="account-plus" c={C.blanco} /><Txt b c={C.blanco}>Es otra persona, crear nueva</Txt>
          </Pressable>
        </Tarjeta>
        <Boton tipo="borde" titulo="Volver al formulario" onPress={onCerrar} off={ocupado} />
      </>}>
      <Txt t={14} c={C.suave}>Revisa si ya está registrado, para no duplicarlo.</Txt>
      {!!n && <Tarjeta><Txt b>Vas a registrar</Txt><Txt>{n.nombre} {n.apellidos}</Txt><Txt t={13} c={C.suave}>CI {n.carnet} · {n.celular}</Txt></Tarjeta>}
      {datos?.lista.map((x) => (
        <Tarjeta key={x.id}>
          <Txt b>{nombreDe(x)}</Txt>
          <Fila style={{ flexWrap: 'wrap' }}>{x.motivos.map((m) => <Chip key={m} texto={MOTIVO[m] ?? m} tono="ambar" />)}</Fila>
          {!!n && ([['Nombre', nombreDe(x), `${n.nombre} ${n.apellidos}`], ['Carnet', x.carnet, n.carnet], ['Celular', x.celular, n.celular]] as const).map(([k, a, b]) => (
            <Dato key={k} k={k} v={distinto(a || '', b || '') ? `${a || '—'}  →  ${b || '—'}` : a || '—'} c={distinto(a || '', b || '') ? C.ambar : undefined} />
          ))}
          <Fila>
            <Boton chico titulo="Es esta persona" style={{ flex: 1 }} onPress={() => onUsar(x)} off={ocupado} />
            <Boton chico tipo="borde" titulo="Reemplazar datos" style={{ flex: 1 }} onPress={() => onReemplazar(x)} off={ocupado} />
          </Fila>
        </Tarjeta>
      ))}
    </Hoja>
  );
}

export function ClienteForm({ route }: P<'ClienteForm'>) {
  const c = route.params?.cliente;
  const { negocioId } = useAuth();
  const { ocupado, ejecutar } = useAccion();
  const [pais0, cel0] = separar(c?.celular);
  // Bolivia siempre elegido si no hay otro país.
  const paisIni = pais0 || '+591';
  const [ini] = useState({ nombre: c?.nombre ?? '', apellidos: c?.apellidos ?? '', carnet: c?.carnet ?? '', pais: paisIni, celular: cel0, nac: c?.fecha_nacimiento?.slice(0, 10) ?? '', tipo: c?.tipo_cliente_id ? String(c.tipo_cliente_id) : '', zona: c?.zona_cliente_id ? String(c.zona_cliente_id) : '' });
  const [f, setF] = useState(ini);
  const [ver, setVer] = useState(false);
  // Datos opcionales plegados, salvo que el cliente ya tenga alguno.
  const [mas, setMas] = useState(!!(c?.fecha_nacimiento || c?.tipo_cliente_id || c?.zona_cliente_id));
  const [revisando, setRevisando] = useState(false);
  const [parecidos, setParecidos] = useState<{ d: DatosCliente; lista: ClienteSimilar[] } | null>(null);
  const salir = useSalidaSegura(JSON.stringify(f) !== JSON.stringify(ini));
  const cat = useCargar(async () => { const [t, z] = await Promise.all([clientes.catalogo('tipos', negocioId), clientes.catalogo('zonas', negocioId)]); return { t, z }; }, [negocioId]);
  const set = (k: keyof typeof ini) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const igual = !!c && f.celular === cel0 && f.pais === pais0;
  const err = {
    nombre: f.nombre.trim() ? null : 'Requerido', apellidos: f.apellidos.trim() ? null : 'Requerido',
    carnet: (c && f.carnet === c.carnet) || /^(?=.*\d)[A-Z0-9]{5,12}$/.test(f.carnet) ? null : 'De 5 a 12 letras y números, con al menos un número',
    celular: igual ? null : errorCelular(f.pais, f.celular),
  };
  const guardar = () => {
    setVer(true);
    if (Object.values(err).some(Boolean)) return;
    const d: DatosCliente = { nombre: f.nombre.trim(), apellidos: f.apellidos.trim(), carnet: f.carnet, celular: igual ? c!.celular : `${f.pais} ${f.celular}`, fecha_nacimiento: f.nac || null, tipoClienteId: f.tipo || null, zonaClienteId: f.zona || null };
    if (c) {
      void ejecutar(() => clientes.editar(c.id, d, negocioId), 'Cliente actualizado').then((ok) => ok && salir());
      return;
    }
    // Antes de crear, avisar si ya hay alguien parecido.
    setRevisando(true);
    clientes.similares(d, negocioId)
      .catch(() => [] as ClienteSimilar[]) // si falla la revisión, no se bloquea el registro
      .then((lista) => (lista.length ? setParecidos({ d, lista }) : crear(d)))
      .finally(() => setRevisando(false));
  };
  const crear = (d: object) => void ejecutar(() => clientes.crear(d, negocioId), 'Cliente creado').then((ok) => ok && salir());
  const usar = (x: ClienteSimilar) => {
    setParecidos(null);
    salir(() => navRef.navigate('Cliente', { id: x.id }));
  };
  const reemplazar = async (x: ClienteSimilar) => {
    if (!parecidos) return;
    if (await ejecutar(() => clientes.editar(x.id, parecidos.d, negocioId), 'Datos reemplazados')) {
      setParecidos(null);
      salir(() => navRef.navigate('Cliente', { id: x.id }));
    }
  };
  const op = (l?: { id: number; nombre: string }[]) => [{ v: '', t: 'Ninguno' }, ...(l ?? []).map((x) => ({ v: String(x.id), t: x.nombre }))];
  return (
    <Pantalla pie={<Boton titulo="Guardar" icono="content-save" onPress={guardar} cargando={ocupado || revisando} />}>
      <Parecidos datos={parecidos} ocupado={ocupado} onCerrar={() => setParecidos(null)} onUsar={usar} onReemplazar={(x) => void reemplazar(x)}
        onCrear={() => { const d = parecidos?.d; setParecidos(null); if (d) crear(d); }} />
      <Campo label="Nombre" value={f.nombre} onChangeText={set('nombre')} error={ver ? err.nombre : null} maxLength={50} />
      <Campo label="Apellidos" value={f.apellidos} onChangeText={set('apellidos')} error={ver ? err.apellidos : null} maxLength={50} />
      <Campo label="Carnet" value={f.carnet} onChangeText={(v) => set('carnet')(v.toUpperCase().replace(/[^A-Z0-9]/g, ''))} autoCapitalize="characters" maxLength={12} error={ver ? err.carnet : null} />
      {/* Como en escritorio: país y número en la misma fila. */}
      <View style={{ gap: 5 }}>
        <Txt t={14} b>Celular</Txt>
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
          <Selector sinLabel label="País" valor={f.pais} opciones={PAISES} onChange={set('pais')} corto={(o) => o.v} style={{ width: 112 }} />
          <Campo label="" placeholder="Número" value={f.celular} onChangeText={(v) => set('celular')(v.replace(/\D/g, ''))} keyboardType="phone-pad" style={{ flex: 1 }} />
        </View>
        {ver && !!err.celular && <Txt t={13} c={C.rojo}>{err.celular}</Txt>}
      </View>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: mas }} onPress={() => setMas(!mas)}
        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 44, borderRadius: 10, backgroundColor: pressed ? C.primarioSuave : 'transparent' })}>
        <Ico n={mas ? 'chevron-up' : 'chevron-down'} c={C.suave} /><Txt b c={C.suave}>{mas ? 'Ver menos' : 'Ver más'}</Txt>
      </Pressable>
      {mas && (
        <>
          <Fecha label="Fecha de nacimiento" valor={f.nac} onChange={set('nac')} nacimiento />
          {!!cat.error && <ErrorCaja texto={cat.error} onReintentar={cat.cargar} />}
          <Selector label="Tipo de cliente" valor={f.tipo} opciones={op(cat.datos?.t)} onChange={set('tipo')} off={!cat.datos} />
          <Selector label="Zona" valor={f.zona} opciones={op(cat.datos?.z)} onChange={set('zona')} off={!cat.datos} />
        </>
      )}
    </Pantalla>
  );
}

/** Tipos de cliente, zonas y tipos de producto comparten pantalla. */
export function Catalogo({ route, navigation }: P<'Catalogo'>) {
  const { cual } = route.params;
  const { negocioId } = useAuth();
  const { ocupado, ejecutar } = useAccion();
  const [edit, setEdit] = useState<{ id?: number; viejo?: string; nombre: string } | null>(null);
  useLayoutEffect(() => navigation.setOptions({ title: cual === 'tipos' ? 'Tipos de cliente' : cual === 'zonas' ? 'Zonas' : 'Tipos de producto' }), [cual, navigation]);
  const { datos, cargando, error, cargar } = useCargar<{ id?: number; nombre: string; sistema?: boolean }[]>(
    () => (cual === 'materiales' ? materiales.tipos(negocioId) : clientes.catalogo(cual, negocioId)), [cual, negocioId]);
  const guardar = async () => {
    const n = edit?.nombre.trim();
    if (!n || !edit) return;
    const nuevo = edit.viejo === undefined;
    if (await ejecutar(() =>
      cual === 'materiales' ? (nuevo ? materiales.crearTipo(n, negocioId) : materiales.editarTipo(edit.viejo!, n, negocioId))
        : nuevo ? clientes.crearCat(cual, n, negocioId) : clientes.editarCat(cual, edit.id!, n, negocioId), 'Guardado')) { setEdit(null); void cargar(); }
  };
  return (
    <>
      <Lista datos={datos ?? []} id={(x) => x.nombre} cargando={cargando} error={error} onRefrescar={cargar} vacio="Sin registros" cabecera={<Boton titulo="Agregar" icono="plus" onPress={() => setEdit({ nombre: '' })} />}
        render={(x) => (
          <Tarjeta><Fila><Txt style={{ flex: 1 }}>{x.nombre}</Txt>
            {x.sistema ? <Chip texto="Sistema" /> : (
              <>
                <BotonIco n="pencil" etiqueta={`Editar ${x.nombre}`} onPress={() => setEdit({ id: x.id, viejo: x.nombre, nombre: x.nombre })} />
                <BotonIco n="delete" etiqueta={`Eliminar ${x.nombre}`} c={C.rojo} onPress={async () => {
                  if (await confirmar('Eliminar', `¿Eliminar "${x.nombre}"?`, 'Eliminar', true)) if (await ejecutar(() => (cual === 'materiales' ? materiales.borrarTipo(x.nombre, negocioId) : clientes.borrarCat(cual, x.id!, negocioId)), 'Eliminado')) void cargar();
                }} />
              </>
            )}</Fila></Tarjeta>
        )} />
      <Hoja visible={!!edit} titulo={edit?.viejo === undefined ? 'Agregar' : 'Editar'} onCerrar={() => setEdit(null)} ocupado={ocupado} pie={<Boton titulo="Guardar" onPress={guardar} cargando={ocupado} off={!edit?.nombre.trim()} />}>
        <Campo label="Nombre" value={edit?.nombre ?? ''} onChangeText={(nombre) => setEdit((e) => e && { ...e, nombre })} maxLength={50} />
      </Hoja>
    </>
  );
}

export type { Cliente };
