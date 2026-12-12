import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { EditorMedidas, ElegirArticulo, ElegirCliente, ElegirMedida, FormularioPago, nombreDe, organicoArticulo, useCajaAbierta, VerMedidas } from '../components/negocio';
import { Boton, BotonIco, Campo, confirmar, Dato, Fila, Hoja, Ico, Nota, Pantalla, Segmentos, Tarjeta, Txt } from '../components/ui';
import { C } from '../config';
import { useAuth } from '../context/Auth';
import { useToast } from '../context/Toast';
import { medidas as apiMedidas, venta as api } from '../lib/api';
import { pdfVenta } from '../lib/documentos';
import { bs, centavos, mensaje, numero } from '../lib/formato';
import { useAccion, useCargar } from '../lib/hooks';
import { grado, llevaIntermedio, medidasVacias, medidasValidas, normalizarMedidas, tieneCerca, tieneLejos, tipoDisponible, tipoOrganico, valorAdd } from '../lib/optica';
import { calcularPago, pagoInicial } from '../lib/pago';
import type { Articulo, Cliente, Medidas, TipoLente, Venta } from '../lib/tipos';
import { irInicio, navRef } from '../navigation/rutas';

interface Lente { id: string; tipo: TipoLente; organico?: Articulo; montura?: Articulo }
interface Prod { id: number; nombre: string; precio: number; cantidad: number; stock: number | null }
type Ranura = 'organico' | 'montura';
// Franela y estuche no se piden aquí: se eligen al entregar.
const RANURAS: { k: Ranura; t: string; tipo?: string }[] = [{ k: 'organico', t: 'Orgánico' }, { k: 'montura', t: 'Montura', tipo: 'Montura' }];
// Se cobran dos cristales y la montura.
const precio = (l: Lente) => (l.organico?.precio ?? 0) * 2 + (l.montura?.precio ?? 0);
let secuencia = 0;

const PASOS = [
  { k: 'organicos', t: 'Orgánicos (lunas)', d: 'con sus rangos de grado y precios', ir: 'Organicos', p: 'organicos' },
  { k: 'montura', t: 'Montura', d: 'en Productos, tipo Montura', ir: 'Materiales', p: 'materiales' },
] as const;

/** Guía de primeros pasos: qué falta registrar antes de poder vender lentes. */
function GuiaVenta() {
  const { negocioId, puede } = useAuth();
  const { datos: c, cargar } = useCargar(() => api.catalogo(negocioId), [negocioId]);
  // Al volver de crear un producto, se actualiza la lista.
  useFocusEffect(useCallback(() => { void cargar(); }, [cargar]));
  if (!c || PASOS.every((x) => c[x.k] > 0)) return null;
  const listos = PASOS.filter((x) => c[x.k] > 0).length;
  return (
    <Tarjeta style={{ backgroundColor: '#FFF8E6', borderColor: '#F0C36A' }}>
      <Fila><Ico n="lightbulb-on-outline" c={C.ambar} /><Txt b style={{ flex: 1 }}>Antes de vender lentes, registra lo que falta ({listos} de {PASOS.length})</Txt></Fila>
      {PASOS.map((x) => {
        const ok = c[x.k] > 0;
        return (
          <Fila key={x.k}>
            <Ico n={ok ? 'check-circle' : 'circle-outline'} c={ok ? C.verde : C.ambar} t={20} />
            <Txt t={14} c={ok ? C.suave : C.texto} style={{ flex: 1, textDecorationLine: ok ? 'line-through' : 'none' }}>{x.t}{ok ? '' : ` · ${x.d}`}</Txt>
            {!ok && (puede(x.p) ? <Boton chico tipo="borde" titulo="Crear" onPress={() => navRef.navigate(x.ir)} /> : <Txt t={12} c={C.suave}>Pide al admin</Txt>)}
          </Fila>
        );
      })}
      <Txt t={13} c={C.suave}>Franelas y estuches no hacen falta aquí: se eligen al entregar.</Txt>
    </Tarjeta>
  );
}

/** Es una pestaña: se conserva el borrador al cambiar a otra y se limpia al terminar. */
export function NuevaVenta({ navigation }: { navigation: any }) {
  const [n, setN] = useState(0);
  return <Formulario key={n} navigation={navigation} onNueva={() => setN((x) => x + 1)} />;
}

function Formulario({ navigation, onNueva }: { navigation: any; onNueva: () => void }) {
  const { usuario, tienda, tiendaNombre, negocioId, puede } = useAuth();
  const toast = useToast();
  const { ocupado, ejecutar } = useAccion();
  const [cliente, setCliente] = useState<Cliente | null>(null);
  const [m, setM] = useState<Medidas>(medidasVacias());
  const [nota, setNota] = useState('');
  const [medidaId, setMedidaId] = useState<string | null>(null);
  const [tocadas, setTocadas] = useState(false);
  const [editando, setEditando] = useState(false);
  const [lentes, setLentes] = useState<Lente[]>([]);
  const [prods, setProds] = useState<Prod[]>([]);
  const [descuento, setDescuento] = useState('');
  const [motivo, setMotivo] = useState('');
  const [conDescuento, setConDescuento] = useState(false);
  const [revisando, setRevisando] = useState(false);
  const [pago, setPago] = useState(pagoInicial());
  const [observacion, setObservacion] = useState('');
  // Venta directa plegada: se abre al tocarla o si ya tiene productos.
  const [directaAbierta, setDirectaAbierta] = useState(false);
  const directaVisible = directaAbierta || prods.length > 0;
  const [elegir, setElegir] = useState<null | 'cliente' | 'medida' | 'tipo' | 'producto' | { id: string; r: Ranura }>(null);
  const [hecha, setHecha] = useState<{ venta: Venta; medidas: Medidas; tienda: string; intermedio: boolean } | null>(null);
  const { abierta, error: errorCaja } = useCajaAbierta(tienda);
  const turno = useRef(0);

  // El stock es de cada tienda: al cambiarla, los artículos elegidos dejan de valer.
  const tiendaPrevia = useRef(tienda);
  useEffect(() => {
    if (tiendaPrevia.current === tienda) return;
    tiendaPrevia.current = tienda;
    setLentes((l) => l.map(({ id, tipo, organico }) => ({ id, tipo, organico })));
    setProds([]);
    if (lentes.length || prods.length) toast('Cambió la tienda: vuelve a elegir montura, accesorios y productos', 'error');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tienda]);

  const ponerMedidas = (n: Medidas, tocada = true) => {
    setM(n);
    if (tocada) setTocadas(true);
    // El precio del orgánico depende del grado: si cambia, hay que volver a elegirlo.
    setLentes((l) => l
      .filter((x) => tipoDisponible(x.tipo, n))
      .map((x) => (x.organico && grado(x.tipo, n) !== grado(x.tipo, m) ? { ...x, organico: undefined } : x)));
  };
  const cerrarMedidas = () => { if (tocadas) ponerMedidas(normalizarMedidas(m)); setEditando(false); };
  const elegirCliente = async (c: Cliente) => {
    const n = ++turno.current;
    setCliente(c);
    setElegir(null);
    setLentes([]);
    setM(medidasVacias()); setNota(''); setMedidaId(null); setTocadas(false);
    try {
      const g = await apiMedidas.ultima(c.id, negocioId);
      if (n !== turno.current || !g) return;
      setM({ lejosDerecho: g.lejosDerecho, lejosIzquierdo: g.lejosIzquierdo, cercaDerecho: g.cercaDerecho, cercaIzquierdo: g.cercaIzquierdo, dip: g.dip, add: g.add });
      setNota(g.nota || '');
    } catch (e) {
      if (n === turno.current) toast(`No se cargaron las medidas: ${mensaje(e)}`, 'error');
    }
  };

  const subtotal = [...lentes.map(precio), ...prods.map((p) => p.precio * p.cantidad)].reduce((s, x) => s + centavos(x), 0) / 100;
  const desc = numero(descuento);
  const total = Math.max(0, (centavos(subtotal) - centavos(desc)) / 100);
  // Venta directa (sin lentes): se cobra completa y se entrega en el momento.
  const soloDirecta = lentes.length === 0 && prods.length > 0;
  useEffect(() => {
    if (soloDirecta && (pago.metodo === 'Efectivo' || pago.metodo === 'QR') && pago.monto !== total.toFixed(2)) setPago((x) => ({ ...x, monto: total.toFixed(2) }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [soloDirecta, total, pago.metodo]);
  const conIntermedio = llevaIntermedio(lentes.map((l) => l.tipo), m);
  const calculado = calcularPago(pago, total);
  const pagoFinal = calculado.pago;
  const errorPago = calculado.error ?? (soloDirecta && centavos(pagoFinal.monto) !== centavos(total) ? `La venta directa se paga completa: ${bs(total)}` : null);
  const requiereTienda = tienda === 'todas';

  const error =
    requiereTienda ? 'Elige la tienda en la cabecera' : abierta === false ? 'La caja está cerrada: ábrela para vender' : errorCaja ? `No se pudo consultar la caja: ${errorCaja}` : abierta === null ? 'Consultando caja…'
    : !lentes.length && !prods.length ? 'Agrega al menos un lente o producto'
    : lentes.length && !cliente ? 'Elige el cliente'
    : lentes.length && !medidasValidas(m) ? 'Completa las medidas: esfera, y eje si hay cilindro'
    : lentes.some((l) => !tipoDisponible(l.tipo, m)) ? 'Hay lentes que requieren medidas de cerca'
    : lentes.some((l) => !l.organico) ? 'Elige el orgánico de cada lente'
    : desc < 0 || centavos(desc) > centavos(subtotal) ? 'El descuento no puede superar el subtotal'
    : desc > 0 && !motivo.trim() ? 'Escribe el motivo del descuento'
    : total > 0 ? errorPago : 'El total debe ser mayor a 0';

  const guardar = async () => {
    if (error) return;
    const efectivo = pagoFinal.metodo === 'Efectivo' ? pagoFinal.monto : pagoFinal.detalleMixto?.efectivo ?? 0;
    const qr = pagoFinal.metodo === 'QR' ? pagoFinal.monto : pagoFinal.detalleMixto?.qr ?? 0;
    const ok = await ejecutar(async () => {
      const r = await api.registrar({
        negocioId, tiendaId: tienda, tiendaNombre, clientId: cliente?.id ?? '', clientName: cliente ? nombreDe(cliente) : 'Cliente sin registrar',
        sistemaLente: lentes[0]?.tipo ?? 'No especificado', subtotal, descuento: desc, motivoDescuento: motivo.trim(), total,
        montoPagado: pagoFinal.monto, metodoPago: pagoFinal.metodo, pagoEfectivo: efectivo, pagoQR: qr, registradoPor: usuario?.nombre,
        // Sin cambios no se reenvía la medida: evita duplicarla en el historial en cada compra.
        medidas: tocadas && cliente && tieneLejos(m) ? { ...m, add: String(valorAdd(m.add)), nota, medidaId } : undefined,
        lentes: lentes.map((l) => ({ tipo: l.tipo, materialId: l.organico!.id, frameId: l.montura?.id ?? '', precioTotal: precio(l) })),
        productos: prods.map((p) => ({ nombre: p.nombre, precio: p.precio, cantidad: p.cantidad })),
        intermedio: conIntermedio,
        observacion: soloDirecta ? observacion.trim() : '',
      });
      setHecha({
        tienda: tiendaNombre, medidas: m, intermedio: conIntermedio,
        venta: {
          id: '', codigoVenta: r.codigoVenta, fecha: new Date().toISOString(), usuario: usuario?.username ?? '', metodoPago: pagoFinal.metodo, subtotal, descuento: desc, motivoDescuento: motivo,
          total, clientName: cliente ? nombreDe(cliente) : 'Sin cliente', clienteCelular: cliente?.celular, tiendaCelular: r.tiendaCelular, tiendaId: tienda, pagoEfectivo: efectivo, pagoQR: qr,
          lentes: lentes.map((l) => ({ id: l.id, tipo: l.tipo, organico: l.organico!.nombre, frame: l.montura?.nombre ?? '', franela: '', estuche: '', total: precio(l) })),
          productosAdicionales: prods.map((p) => ({ nombre: p.nombre, cantidad: p.cantidad, total: p.precio * p.cantidad })),
        },
      });
    }, 'Venta registrada');
    if (ok) setRevisando(false);
  };

  const agregar = (p: Articulo) => {
    setElegir(null);
    setProds((l) => {
      const y = l.find((x) => x.id === p.id);
      if (!y) return [...l, { id: p.id, nombre: p.nombre, precio: p.precio, cantidad: 1, stock: p.stock ?? null }];
      return l.map((x) => (x === y ? { ...x, cantidad: Math.min(x.cantidad + 1, x.stock ?? Infinity) } : x));
    });
  };
  const ponerPieza = (a: Articulo | undefined) => {
    if (!elegir || typeof elegir === 'string') return;
    const { id, r } = elegir;
    setLentes((l) => l.map((x) => (x.id === id ? { ...x, [r]: a } : x)));
    setElegir(null);
  };
  const enLente = typeof elegir === 'object' && elegir ? lentes.find((l) => l.id === elegir.id) : undefined;
  const ranura = typeof elegir === 'object' && elegir ? RANURAS.find((r) => r.k === elegir.r) : undefined;

  if (hecha) return (
    <Pantalla>
      <Nota tono="verde">Venta {hecha.venta.codigoVenta} registrada en {hecha.tienda}.</Nota>
      <Tarjeta><Dato k="Cliente" v={hecha.venta.clientName} /><Dato k="Total" v={bs(hecha.venta.total)} b /><Dato k="Pagado" v={bs(hecha.venta.pagoEfectivo + hecha.venta.pagoQR)} /><Dato k="Saldo" v={bs(hecha.venta.total - hecha.venta.pagoEfectivo - hecha.venta.pagoQR)} /></Tarjeta>
      <Boton titulo="Compartir comprobante (PDF)" icono="file-pdf-box" onPress={() => void ejecutar(() => pdfVenta(hecha.venta, hecha.tienda, hecha.venta.lentes.length ? hecha.medidas : null, hecha.intermedio))} cargando={ocupado} />
      <Boton tipo="borde" titulo="Otra venta" icono="cart-plus" onPress={onNueva} />
      <Boton tipo="borde" titulo="Terminar" onPress={() => { onNueva(); irInicio(); }} />
    </Pantalla>
  );

  return (
    <>
      <Pantalla pie={<><Dato k="Total" v={bs(total)} b />{!!error && <Txt t={13} c={C.rojo}>{error}</Txt>}<Boton titulo="Revisar y registrar" icono="clipboard-check-outline" onPress={() => setRevisando(true)} off={!!error} /></>}>
        {(!!cliente || prods.length > 0) && <Boton chico tipo="borde" titulo="Vaciar venta" icono="delete-sweep" off={ocupado} onPress={async () => { if (await confirmar('Vaciar venta', 'Se perderá lo que llevas cargado.', 'Vaciar', true)) onNueva(); }} />}
        {requiereTienda && <Nota>Elige la tienda arriba, en la cabecera, para poder vender.</Nota>}
        {abierta === false && <Nota tono="rojo">La caja está cerrada. {puede('caja') ? 'Ábrela para vender.' : 'Pide que la abran.'}</Nota>}
        {(abierta === false || !!errorCaja) && puede('caja') && <Boton tipo="borde" titulo="Ir a Caja" icono="cash-register" onPress={() => navigation.navigate('Caja')} />}

        <GuiaVenta />

        {/* 1. Cliente */}
        <Fila style={{ marginTop: 6 }}><Ico n="account" c={C.primario} /><Txt b t={17} style={{ flex: 1 }}>Cliente</Txt></Fila>
        {cliente ? (
          <Tarjeta><Fila><Txt b style={{ flex: 1 }}>{nombreDe(cliente)}</Txt><BotonIco n="close" etiqueta="Quitar cliente" c={C.rojo} onPress={() => { turno.current++; setCliente(null); setLentes([]); setM(medidasVacias()); setNota(''); setMedidaId(null); setTocadas(false); }} /></Fila>
            <Txt t={13} c={C.suave}>CI {cliente.carnet} · {cliente.celular}</Txt></Tarjeta>
        ) : <Boton tipo="borde" titulo="Elegir cliente" icono="account-search" onPress={() => setElegir('cliente')} />}
        {!cliente && <Txt t={13} c={C.suave}>Para vender lentes elige el cliente. Para venta directa es opcional.</Txt>}

        {/* 2. Venta directa: plegada hasta tocarla (o si ya tiene productos) */}
        <Tarjeta style={{ gap: 10 }}>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: directaVisible }} style={{ minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: 8 }}
            onPress={() => { if (!prods.length) setDirectaAbierta(!directaAbierta); }}>
            <Ico n="shopping-outline" c={C.primario} />
            <Txt b t={17} style={{ flex: 1 }}>Venta directa{prods.length ? ` (${prods.length})` : ''}</Txt>
            {!prods.length && <><Txt t={13} c={C.suave}>{directaVisible ? 'Cerrar' : 'Agregar productos'}</Txt><Ico n={directaVisible ? 'chevron-up' : 'chevron-down'} c={C.suave} /></>}
          </Pressable>
          {directaVisible && (
            <>
              {prods.map((p) => (
                <View key={p.id} style={{ gap: 4, borderTopWidth: 1, borderTopColor: C.borde, paddingTop: 8 }}>
                  <Dato k={p.nombre} v={bs(p.precio * p.cantidad)} b />
                  <Fila>
                    <BotonIco n="minus-circle-outline" etiqueta="Menos" onPress={() => setProds((l) => l.map((x) => (x.id === p.id ? { ...x, cantidad: Math.max(1, x.cantidad - 1) } : x)))} />
                    <Txt b>{p.cantidad}</Txt>
                    <BotonIco n="plus-circle-outline" etiqueta="Más" onPress={() => setProds((l) => l.map((x) => (x.id === p.id ? { ...x, cantidad: Math.min(x.cantidad + 1, x.stock ?? Infinity) } : x)))} />
                    <Txt t={13} c={C.suave} style={{ flex: 1 }}>{p.stock === null ? '' : `Stock ${p.stock}`}</Txt>
                    <BotonIco n="delete" etiqueta="Quitar producto" c={C.rojo} onPress={() => setProds((l) => l.filter((x) => x.id !== p.id))} />
                  </Fila>
                </View>
              ))}
              <Boton tipo="borde" titulo="Agregar producto" icono="plus" off={requiereTienda} onPress={() => setElegir('producto')} />
              {soloDirecta && <Campo label="Observación (opcional)" placeholder="Ej: solo arreglo" value={observacion} onChangeText={setObservacion} maxLength={200} />}
            </>
          )}
        </Tarjeta>

        {/* 3. Medidas y lentes (con cliente) */}
        {cliente && (
          <>
            <Fila style={{ marginTop: 6 }}><Ico n="eye-outline" c={C.primario} /><Txt b t={17} style={{ flex: 1 }}>Medidas y lentes</Txt></Fila>
            <Tarjeta><VerMedidas m={m} intermedio={conIntermedio} />{!medidasValidas(m) && <Txt t={13} c={C.rojo}>Medidas incompletas</Txt>}</Tarjeta>
            <Fila>
              <Boton chico tipo="borde" titulo="Editar medidas" icono="pencil" style={{ flex: 1 }} onPress={() => setEditando(true)} />
              <Boton chico tipo="borde" titulo="Anteriores" icono="history" style={{ flex: 1 }} onPress={() => setElegir('medida')} />
            </Fila>
            <Boton titulo="Agregar lente con estas medidas" icono="glasses" off={!tieneLejos(m) && !tieneCerca(m)} onPress={() => setElegir('tipo')} />
            {!tieneLejos(m) ? <Txt t={13} c={C.suave}>Registra las medidas para agregar lentes.</Txt> : !tieneCerca(m) && <Txt t={13} c={C.suave}>Sin ADD solo puedes agregar Lejos. Con ADD: Intermedio, Cerca, Bifocal o Multifocal.</Txt>}
            {lentes.map((l, k) => (
              <Tarjeta key={l.id} style={{ borderColor: l.organico ? C.borde : C.ambar }}>
                <Fila><Txt b style={{ flex: 1 }}>Lente {k + 1} · {l.tipo}</Txt><Txt b>{bs(precio(l))}</Txt><BotonIco n="delete" etiqueta="Quitar lente" c={C.rojo} onPress={() => setLentes((x) => x.filter((y) => y.id !== l.id))} /></Fila>
                <Txt t={13} c={C.suave}>Grado {grado(l.tipo, m).toFixed(2)}{conIntermedio && l.tipo === 'Multifocal' ? ' · incluye intermedio' : ''}</Txt>
                {RANURAS.map((r) => (
                  <Fila key={r.k}>
                    <Boton chico tipo="borde" style={{ flex: 1, justifyContent: 'flex-start' }} off={requiereTienda} titulo={l[r.k] ? `${r.t}: ${l[r.k]!.nombre}` : `${r.t}${r.k === 'organico' ? ' (obligatorio)' : ' (opcional)'}`} onPress={() => setElegir({ id: l.id, r: r.k })} />
                    {l[r.k] && <BotonIco n="close" etiqueta={`Quitar ${r.t}`} c={C.suave} onPress={() => setLentes((x) => x.map((y) => (y.id === l.id ? { ...y, [r.k]: undefined } : y)))} />}
                  </Fila>
                ))}
              </Tarjeta>
            ))}
          </>
        )}

        {/* 4. Resumen y pago */}
        <Fila style={{ marginTop: 6 }}><Ico n="cash-register" c={C.primario} /><Txt b t={17} style={{ flex: 1 }}>Resumen y pago</Txt></Fila>
        <Tarjeta style={{ gap: 12 }}>
          {lentes.map((l, k) => <Dato key={l.id} k={`Lente ${k + 1} · ${l.tipo}${l.organico ? '' : ' (falta orgánico)'}`} v={bs(precio(l))} />)}
          {prods.map((p) => <Dato key={p.id} k={`${p.cantidad} × ${p.nombre}`} v={bs(p.precio * p.cantidad)} />)}
          {!lentes.length && !prods.length && <Txt t={13} c={C.suave}>Todavía no hay lentes ni productos.</Txt>}
          <Dato k="Subtotal" v={bs(subtotal)} />
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: conDescuento }} accessibilityLabel="Descuento" style={{ minHeight: 36, flexDirection: 'row', alignItems: 'center', gap: 8 }}
            onPress={() => { if (conDescuento) { setDescuento(''); setMotivo(''); } setConDescuento(!conDescuento); }}>
            <Txt c={C.primario} t={14}>{conDescuento ? 'Quitar descuento' : '+ Aplicar descuento'}</Txt>
          </Pressable>
          {conDescuento && (
            <>
              <Campo label="Descuento (Bs)" keyboardType="decimal-pad" value={descuento} onChangeText={setDescuento} />
              <Campo label="Motivo del descuento" value={motivo} onChangeText={setMotivo} />
            </>
          )}
          <Dato k="Total a pagar" v={bs(total)} b />
          {soloDirecta && <Nota tono="verde">Venta directa: se cobra completa ({bs(total)}) y se entrega ahora.</Nota>}
          <FormularioPago valor={pago} onChange={setPago} saldo={total} />
          {!errorPago && !soloDirecta && <Dato k="Saldo pendiente" v={bs(total - pagoFinal.monto)} />}
        </Tarjeta>
      </Pantalla>

      <Hoja visible={revisando} titulo="Confirmar venta" onCerrar={() => setRevisando(false)} ocupado={ocupado}
        pie={<>{!!error && <Txt t={13} c={C.rojo}>{error}</Txt>}<Boton titulo="Registrar venta" icono="check" onPress={guardar} off={!!error} cargando={ocupado} /></>}>
        <Tarjeta><Dato k="Tienda" v={tiendaNombre} /><Dato k="Cliente" v={cliente ? nombreDe(cliente) : 'Sin cliente'} b /></Tarjeta>
        {lentes.map((l) => (
          <Tarjeta key={l.id}>
            <Dato k={`Lente ${l.tipo}`} v={bs(precio(l))} b />
            <Txt t={13} c={C.suave}>Grado {grado(l.tipo, m).toFixed(2)}</Txt>
            {l.organico && <Dato k={`Orgánico: ${l.organico.nombre}`} v={`2 × ${bs(l.organico.precio)}`} />}
            <Dato k={`Montura: ${l.montura?.nombre ?? 'sin montura'}`} v={l.montura ? bs(l.montura.precio) : '—'} />
          </Tarjeta>
        ))}
        {lentes.length > 0 && <Tarjeta><Txt b>Medidas</Txt><VerMedidas m={m} intermedio={conIntermedio} />{!!nota && <Txt t={13} c={C.suave}>Nota: {nota}</Txt>}</Tarjeta>}
        {prods.length > 0 && <Tarjeta><Txt b>Productos</Txt>{prods.map((p) => <Dato key={p.id} k={`${p.cantidad} × ${p.nombre}`} v={bs(p.precio * p.cantidad)} />)}{soloDirecta && !!observacion.trim() && <Txt t={13} c={C.suave}>Obs.: {observacion.trim()}</Txt>}</Tarjeta>}
        <Tarjeta>
          <Dato k="Subtotal" v={bs(subtotal)} />
          {desc > 0 && <Dato k={`Descuento (${motivo.trim()})`} v={`− ${bs(desc)}`} />}
          <Dato k="Total" v={bs(total)} b />
          <Dato k={`Paga en ${pagoFinal.metodo}`} v={bs(pagoFinal.monto)} c={C.verde} b />
          {pagoFinal.detalleMixto && <Txt t={13} c={C.suave}>QR {bs(pagoFinal.detalleMixto.qr)} · Efectivo {bs(pagoFinal.detalleMixto.efectivo)}</Txt>}
          <Dato k="Saldo pendiente" v={bs(total - pagoFinal.monto)} c={total > pagoFinal.monto ? C.rojo : undefined} b />
        </Tarjeta>
      </Hoja>
      <ElegirCliente visible={elegir === 'cliente'} onCerrar={() => setElegir(null)} onElegir={(c) => void elegirCliente(c)} onNuevo={() => { setElegir(null); navigation.navigate('ClienteForm', {}); }} />
      <ElegirMedida clienteId={cliente?.id ?? ''} visible={elegir === 'medida'} onCerrar={() => setElegir(null)} onElegir={(g) => {
        ponerMedidas({ lejosDerecho: g.lejosDerecho, lejosIzquierdo: g.lejosIzquierdo, cercaDerecho: g.cercaDerecho, cercaIzquierdo: g.cercaIzquierdo, dip: g.dip, add: g.add }, false);
        setNota(g.nota || ''); setMedidaId(g.id); setTocadas(false); setElegir(null);
      }} />
      <Hoja visible={elegir === 'tipo'} titulo="Tipo de lente" onCerrar={() => setElegir(null)}>
        <Segmentos<TipoLente | ''> valor="" opciones={(['Lejos', 'Intermedio', 'Cerca', 'Bifocal', 'Multifocal'] as TipoLente[]).filter((t) => tipoDisponible(t, m)).map((t) => ({ v: t, t }))}
          onChange={(t) => { if (t) setLentes((l) => [...l, { id: String(++secuencia), tipo: t }]); setElegir(null); }} />
      </Hoja>
      <ElegirArticulo titulo={elegir === 'producto' ? 'Agregar producto' : null} buscar={(q) => api.productos(q, negocioId, tienda)} onCerrar={() => setElegir(null)} onElegir={agregar} />
      <ElegirArticulo titulo={ranura ? ranura.t : null} onCerrar={() => setElegir(null)} onElegir={ponerPieza}
        vacio={ranura?.tipo ? `No hay ${ranura.t.toLowerCase()}s registradas. Créalas en Más → Productos.` : `No hay orgánicos ${tipoOrganico(enLente?.tipo ?? 'Lejos')} para el grado ${grado(enLente?.tipo ?? 'Lejos', m).toFixed(2)}. Créalo o amplía un rango en Más → Orgánicos.`}
        buscar={(q) => ranura?.tipo ? api.materiales(ranura.tipo, q, negocioId, tienda) : api.organicos(q, tipoOrganico(enLente?.tipo ?? 'Lejos'), grado(enLente?.tipo ?? 'Lejos', m), negocioId).then((r) => r.map(organicoArticulo))} />
      <Hoja visible={editando} titulo="Medidas" onCerrar={cerrarMedidas} pie={<Boton titulo="Listo" onPress={cerrarMedidas} />}>
        <EditorMedidas m={m} onChange={(n) => ponerMedidas(n)} />
        <Campo label="Nota" multiline value={nota} onChangeText={(v) => { setNota(v); setTocadas(true); }} />
      </Hoja>
    </>
  );
}
