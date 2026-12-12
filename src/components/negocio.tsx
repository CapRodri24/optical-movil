// Piezas propias de la óptica compartidas entre pantallas.
import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { C } from '../config';
import { useAuth } from '../context/Auth';
import { caja, clientes, medidas as apiMedidas } from '../lib/api';
import { bs, fechaHora, mensaje, normalizar } from '../lib/formato';
import { useCargar, useRetraso } from '../lib/hooks';
import { addPositivo, calcularCerca, formatear, intermedioDe, tieneLejos } from '../lib/optica';
import { pagoInicial, type FormPago } from '../lib/pago';
import type { Articulo, Cliente, Entrega, MedidaGuardada, Medidas, Metodo, Ojo, OrganicoVenta } from '../lib/tipos';
import { Boton, Buscador, Campo, Cargando, Chip, Dato, ErrorCaja, Fila, Hoja, Nota, Segmentos, Selector, Tarjeta, tonoPago, Txt, Vacio } from './ui';

export const saldoDe = (e: Entrega) => Math.round((e.total - e.montoPagado) * 100) / 100;

export function FormularioPago({ valor, onChange, saldo, error }: { valor: FormPago; onChange: (f: FormPago) => void; saldo: number; error?: string | null }) {
  const set = (x: Partial<FormPago>) => onChange({ ...valor, ...x });
  return (
    <View style={{ gap: 12 }}>
      <Segmentos<Metodo | ''> opciones={[{ v: 'Efectivo', t: 'Efectivo' }, { v: 'QR', t: 'QR' }, { v: 'Mixto', t: 'Mixto' }]} valor={valor.metodo} onChange={(metodo) => set({ metodo })} />
      {!valor.metodo ? null : valor.metodo === 'Mixto' ? (
        <Fila>
          <Campo label="QR (Bs)" style={{ flex: 1 }} keyboardType="decimal-pad" value={valor.qr} onChangeText={(qr) => set({ qr })} />
          <Campo label="Efectivo (Bs)" style={{ flex: 1 }} keyboardType="decimal-pad" value={valor.efectivo} onChangeText={(efectivo) => set({ efectivo })} />
        </Fila>
      ) : (
        <>
          <Campo label="Monto (Bs)" keyboardType="decimal-pad" value={valor.monto} onChangeText={(monto) => set({ monto })} />
          <Boton chico tipo="borde" titulo={`Todo: ${bs(saldo)}`} onPress={() => set({ monto: saldo.toFixed(2) })} />
        </>
      )}
      {!!error && <Txt t={13} c={C.rojo}>{error}</Txt>}
    </View>
  );
}

/** Estado de la caja de una tienda: null mientras consulta o si no se pudo. */
export function useCajaAbierta(tiendaId?: string) {
  const [r, setR] = useState<{ id?: string; abierta: boolean | null; error?: string }>({ abierta: null });
  // Al volver a la pantalla se consulta de nuevo: pudo abrirse mientras tanto.
  useFocusEffect(useCallback(() => {
    if (!tiendaId || tiendaId === 'todas') return;
    let vivo = true;
    setR({ id: tiendaId, abierta: null });
    caja.estado(tiendaId)
      .then((x) => vivo && setR({ id: tiendaId, abierta: x.estado === 'abierta' }))
      .catch((e) => vivo && setR({ id: tiendaId, abierta: null, error: mensaje(e) }));
    return () => { vivo = false; };
  }, [tiendaId]));
  return r.id === tiendaId ? r : { abierta: null as boolean | null };
}

export function HojaCobro({ entrega, onCerrar, onCobrar, ocupado, validar }: {
  entrega: Entrega | null; onCerrar: () => void; ocupado: boolean; onCobrar: (f: FormPago) => void; validar: (f: FormPago, saldo: number) => string | null;
}) {
  const [f, setF] = useState(pagoInicial());
  const { abierta, error: errorCaja } = useCajaAbierta(entrega?.tiendaId);
  const id = entrega?.id;
  useEffect(() => setF(pagoInicial()), [id]);
  if (!entrega) return null;
  const saldo = saldoDe(entrega);
  const error = validar(f, saldo);
  return (
    <Hoja visible titulo="Registrar pago" onCerrar={onCerrar} ocupado={ocupado} pie={<Boton titulo="Registrar pago" icono="cash-check" cargando={ocupado} off={!!error || !abierta} onPress={() => onCobrar(f)} />}>
      <Txt b>{entrega.clientName} · {entrega.ventaId}</Txt>
      <ResumenSaldo e={entrega} />
      {abierta === false && <Nota tono="rojo">La caja está cerrada. Ábrela para registrar pagos.</Nota>}
      {!!errorCaja && <Nota tono="rojo">No se pudo consultar la caja: {errorCaja}</Nota>}
      <FormularioPago valor={f} onChange={setF} saldo={saldo} error={error} />
    </Hoja>
  );
}

export const ResumenSaldo = ({ e }: { e: Entrega }) => (
  <Tarjeta><Dato k="Total" v={bs(e.total)} /><Dato k="Pagado" v={bs(e.montoPagado)} c={C.verde} /><Dato k="Saldo" v={bs(saldoDe(e))} c={saldoDe(e) > 0 ? C.rojo : C.verde} b /></Tarjeta>
);

export const CabeceraEntrega = ({ e, dias }: { e: Entrega; dias?: number }) => (
  <>
    <Fila style={{ justifyContent: 'space-between' }}><Txt b t={16} style={{ flex: 1 }}>{e.clientName}</Txt><Chip texto={e.estadoPago} tono={tonoPago(e.estadoPago)} /></Fila>
    <Txt t={13} c={C.suave}>{e.ventaId} · {e.fechaVenta}{e.tiendaNombre ? ` · ${e.tiendaNombre}` : ''}</Txt>
    {!!dias && dias > 7 && <Chip texto={`Hace ${dias} días`} tono="ambar" />}
  </>
);

const coincide = (c: Cliente, q: string) => {
  const n = normalizar(`${c.nombre} ${c.apellidos}`);
  const dig = q.replace(/\D/g, '');
  return normalizar(q).split(/\s+/).every((p) => n.split(/\s+/).some((w) => w.startsWith(p))) ||
    normalizar(c.carnet).startsWith(normalizar(q)) || (dig.length >= 3 && (c.celular || '').replace(/\D/g, '').includes(dig));
};
export const filtrarClientes = (l: Cliente[], q: string) => (q.trim() ? l.filter((c) => coincide(c, q.trim())) : l);
export const nombreDe = (c: Cliente) => `${c.nombre} ${c.apellidos}`.trim();

export function ElegirCliente({ visible, onCerrar, onElegir, onNuevo }: { visible: boolean; onCerrar: () => void; onElegir: (c: Cliente) => void; onNuevo?: () => void }) {
  const { negocioId } = useAuth();
  const [q, setQ] = useState('');
  const { datos, cargando, error, cargar } = useCargar(() => clientes.lista(negocioId), [negocioId]);
  const lista = filtrarClientes(datos ?? [], q);
  return (
    <Hoja visible={visible} titulo="Elegir cliente" onCerrar={onCerrar}>
      <Buscador valor={q} onChange={setQ} placeholder="Nombre, carnet o celular" />
      {onNuevo && <Boton chico tipo="borde" icono="account-plus" titulo="Nuevo cliente" onPress={onNuevo} />}
      {!!error && <ErrorCaja texto={error} onReintentar={cargar} />}
      {cargando && !datos && <Cargando />}
      {lista.slice(0, 40).map((c) => (
        <Tarjeta key={c.id} onPress={() => onElegir(c)}><Txt b>{nombreDe(c)}</Txt><Txt t={13} c={C.suave}>CI {c.carnet} · {c.celular}</Txt></Tarjeta>
      ))}
      {lista.length > 40 && <Txt t={13} c={C.suave}>Escribe más para acotar ({lista.length} resultados).</Txt>}
      {!!datos && lista.length === 0 && <Vacio texto="No hay clientes con esa búsqueda" />}
    </Hoja>
  );
}

/** Busca en el servidor montura, franela, estuche, orgánico o producto. */
export function ElegirArticulo({ titulo, buscar, onCerrar, onElegir, vacio = 'Sin resultados' }: { titulo: string | null; buscar: (q: string) => Promise<Articulo[]>; onCerrar: () => void; onElegir: (a: Articulo) => void; vacio?: string }) {
  const [q, setQ] = useState('');
  const term = useRetraso(q);
  const [r, setR] = useState<{ l: Articulo[]; cargando: boolean; error?: string }>({ l: [], cargando: false });
  useEffect(() => { setQ(''); setR({ l: [], cargando: !!titulo }); }, [titulo]);
  useEffect(() => {
    if (!titulo) return;
    if (!term.trim()) { setR({ l: [], cargando: false }); return; }
    let vivo = true;
    setR((x) => ({ ...x, cargando: true, error: undefined }));
    buscar(term).then((l) => vivo && setR({ l, cargando: false })).catch((e) => vivo && setR({ l: [], cargando: false, error: mensaje(e) }));
    return () => { vivo = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [titulo, term]);
  return (
    <Hoja visible={!!titulo} titulo={titulo ?? ''} onCerrar={onCerrar}>
      <Buscador valor={q} onChange={setQ} placeholder="Escribe el nombre o código" />
      {r.cargando && <Cargando />}
      {!!r.error && <ErrorCaja texto={r.error} />}
      {!r.cargando && r.l.map((a) => {
        const agotado = a.stock !== null && a.stock !== undefined && a.stock <= 0;
        return (
          <Tarjeta key={a.id} onPress={agotado ? undefined : () => onElegir(a)} style={agotado ? { opacity: 0.5 } : undefined}>
            <Dato k={a.nombre} v={bs(a.precio)} b />
            <Txt t={13} c={agotado ? C.rojo : C.suave}>{a.codigo ? `${a.codigo} · ` : ''}{a.stock === null || a.stock === undefined ? 'Sin control de stock' : agotado ? 'Sin stock' : `Stock: ${a.stock}`}</Txt>
          </Tarjeta>
        );
      })}
      {!r.cargando && !r.error && r.l.length === 0 && <Vacio texto={q.trim() ? `Sin resultados. ${vacio}` : 'Escribe para buscar'} />}
    </Hoja>
  );
}
export const organicoArticulo = (o: OrganicoVenta): Articulo => ({ id: o.id_organico, nombre: o.nombre_organico, precio: o.rangos[0]?.precio_venta ?? 0, stock: null, codigo: `Rango ${o.rangos[0]?.inicio} a ${o.rangos[0]?.fin}` });

function CampoOptico({ label, valor, campo, onFin }: { label: string; valor: string; campo: 'esfera' | 'cilindro' | 'eje' | 'add'; onFin: (v: string) => void }) {
  const [v, setV] = useState(valor);
  useEffect(() => setV(valor), [valor]);
  const positivo = campo === 'cilindro' || campo === 'eje' || campo === 'add';
  const cambiar = (t: string) => {
    const limpio = t.replace(',', '.').replace(campo === 'eje' ? /\D/g : /[^0-9.+-]/g, '');
    setV(limpio);
    // Se entrega al escribir: guardar con el teclado abierto no pierde el último dato.
    onFin(limpio);
  };
  const fin = () => {
    const f = formatear(v, campo);
    setV(f);
    if (f !== valor) onFin(f);
  };
  // El teclado decimal de iOS no tiene signo: se cambia con los botones.
  const signo = campo === 'esfera' ? () => onFin(formatear(String(-(parseFloat(v) || 0)), 'esfera')) : undefined;
  return (
    <View style={{ flex: 1, gap: 4 }}>
      <Campo label={label} value={v} onChangeText={cambiar} onBlur={fin} onSubmitEditing={fin} keyboardType={campo === 'eje' ? 'number-pad' : positivo ? 'decimal-pad' : 'numbers-and-punctuation'} maxLength={7} selectTextOnFocus />
      {signo && <Boton chico tipo="borde" titulo="+/−" onPress={signo} off={!v || parseFloat(v) === 0} />}
    </View>
  );
}

function FilaOjo({ nombre, o, onChange }: { nombre: string; o: Ojo; onChange: (o: Ojo) => void }) {
  return (
    <View style={{ gap: 4 }}>
      <Txt b c={C.primario}>{nombre}</Txt>
      <Fila style={{ alignItems: 'flex-start' }}>
        <CampoOptico label="Esfera" campo="esfera" valor={o.esfera} onFin={(esfera) => onChange({ ...o, esfera })} />
        <CampoOptico label="Cilindro" campo="cilindro" valor={o.cilindro} onFin={(cilindro) => onChange({ ...o, cilindro })} />
        <CampoOptico label="Eje" campo="eje" valor={o.eje} onFin={(eje) => onChange({ ...o, eje })} />
      </Fila>
    </View>
  );
}

export function EditorMedidas({ m, onChange }: { m: Medidas; onChange: (m: Medidas) => void }) {
  const poner = (x: Partial<Medidas>, recalcular = true) => { const n = { ...m, ...x }; onChange(recalcular ? calcularCerca(n) : n); };
  return (
    <View style={{ gap: 12 }}>
      <Tarjeta style={{ gap: 12 }}>
        <Txt b t={16}>Lejos</Txt>
        <FilaOjo nombre="Ojo derecho" o={m.lejosDerecho} onChange={(lejosDerecho) => poner({ lejosDerecho })} />
        <FilaOjo nombre="Ojo izquierdo" o={m.lejosIzquierdo} onChange={(lejosIzquierdo) => poner({ lejosIzquierdo })} />
        <Fila style={{ alignItems: 'flex-start' }}>
          <CampoOptico label="ADD" campo="add" valor={m.add} onFin={(add) => poner({ add })} />
          <Campo label="DIP (mm)" style={{ flex: 1 }} keyboardType="decimal-pad" maxLength={5} value={m.dip} onChangeText={(v) => poner({ dip: v.replace(/[^0-9./]/g, '') }, false)} />
        </Fila>
      </Tarjeta>
      {addPositivo(m.add) && (
        <Tarjeta style={{ gap: 12 }}>
          <Txt b t={16}>Cerca</Txt><Txt t={13} c={C.suave}>Calculada con el ADD. Puedes ajustarla.</Txt>
          <FilaOjo nombre="Ojo derecho" o={m.cercaDerecho} onChange={(cercaDerecho) => poner({ cercaDerecho }, false)} />
          <FilaOjo nombre="Ojo izquierdo" o={m.cercaIzquierdo} onChange={(cercaIzquierdo) => poner({ cercaIzquierdo }, false)} />
        </Tarjeta>
      )}
    </View>
  );
}

/** Con `intermedio`, muestra también la fila calculada (lejos + ADD/2). */
export function VerMedidas({ m, intermedio = false }: { m?: Medidas | null; intermedio?: boolean }) {
  if (!m || !tieneLejos(m)) return <Txt c={C.suave}>Sin medidas registradas</Txt>;
  const f = (n: string, o: Ojo) => (
    <Fila key={n}>{[n, o.esfera || '—', o.cilindro || '—', o.eje || '—'].map((x, i) => <Txt key={i} b={i === 0} t={14} style={{ flex: 1, textAlign: i ? 'center' : 'left' }}>{x}</Txt>)}</Fila>
  );
  const t = (n: string, d: Ojo, i: Ojo) => (
    <View style={{ gap: 3 }}>
      <Fila>{[n, 'Esfera', 'Cilindro', 'Eje'].map((x, k) => <Txt key={x} t={13} b={k === 0} c={k ? C.suave : C.primario} style={{ flex: 1, textAlign: k ? 'center' : 'left' }}>{x}</Txt>)}</Fila>
      {f('OD', d)}{f('OI', i)}
    </View>
  );
  return (
    <View style={{ gap: 8 }}>
      {t('Lejos', m.lejosDerecho, m.lejosIzquierdo)}
      {intermedio && addPositivo(m.add) && t('Intermedio', intermedioDe(m.lejosDerecho, m.add), intermedioDe(m.lejosIzquierdo, m.add))}
      {addPositivo(m.add) && t('Cerca', m.cercaDerecho, m.cercaIzquierdo)}
      <Txt t={14} c={C.suave}>{m.dip ? `DIP: ${m.dip} mm   ` : ''}{addPositivo(m.add) ? `ADD: ${m.add}` : ''}</Txt>
    </View>
  );
}

export function ElegirMedida({ clienteId, visible, onCerrar, onElegir }: { clienteId: string; visible: boolean; onCerrar: () => void; onElegir: (m: MedidaGuardada) => void }) {
  const { negocioId } = useAuth();
  const { datos, cargando, error } = useCargar(() => (clienteId ? apiMedidas.historial(clienteId, negocioId) : Promise.resolve([])), [clienteId, negocioId]);
  return (
    <Hoja visible={visible} titulo="Historial de medidas" onCerrar={onCerrar}>
      {cargando && !datos && <Cargando />}{!!error && <ErrorCaja texto={error} />}
      {datos?.map((m) => <Tarjeta key={m.id} onPress={() => onElegir(m)}><Txt b>{fechaHora(m.fecha)}</Txt><VerMedidas m={m} /></Tarjeta>)}
      {datos?.length === 0 && <Vacio texto="Sin medidas guardadas" />}
    </Hoja>
  );
}

/** Selector de tienda para pantallas que necesitan una concreta. */
export function TiendaRequerida({ label = 'Tienda' }: { label?: string }) {
  const { usuario, tienda, setTienda } = useAuth();
  return <Selector label={label} valor={tienda === 'todas' ? '' : tienda} vacio="Elige una tienda" opciones={(usuario?.tiendas ?? []).map((t) => ({ v: t.id, t: t.nombre }))} onChange={setTienda} />;
}
