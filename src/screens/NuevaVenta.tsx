import { useEffect, useRef, useState } from 'react';
import { EditorMedidas, ElegirArticulo, ElegirCliente, ElegirMedida, FormularioPago, nombreDe, organicoArticulo, TiendaRequerida, useCajaAbierta, VerMedidas } from '../components/negocio';
import { Boton, BotonIco, Campo, confirmar, Dato, Fila, Hoja, Nota, Pantalla, Segmentos, Tarjeta, Txt } from '../components/ui';
import { C } from '../config';
import { useAuth } from '../context/Auth';
import { useToast } from '../context/Toast';
import { medidas as apiMedidas, venta as api } from '../lib/api';
import { pdfVenta } from '../lib/documentos';
import { bs, centavos, mensaje, numero } from '../lib/formato';
import { useAccion } from '../lib/hooks';
import { grado, medidasVacias, medidasValidas, normalizarMedidas, tieneCerca, tieneLejos, tipoDisponible, tipoOrganico, valorAdd } from '../lib/optica';
import { calcularPago, pagoInicial } from '../lib/pago';
import type { Articulo, Cliente, Medidas, TipoLente, Venta } from '../lib/tipos';
import { irInicio } from '../navigation/rutas';

interface Lente { id: string; tipo: TipoLente; organico?: Articulo; montura?: Articulo; franela?: Articulo; estuche?: Articulo }
interface Prod { id: number; nombre: string; precio: number; cantidad: number; stock: number | null }
type Ranura = 'organico' | 'montura' | 'franela' | 'estuche';
const RANURAS: { k: Ranura; t: string; tipo?: string }[] = [
  { k: 'organico', t: 'Orgánico' }, { k: 'montura', t: 'Montura', tipo: 'Montura' }, { k: 'franela', t: 'Franela', tipo: 'Franela' }, { k: 'estuche', t: 'Estuche', tipo: 'Estuche' },
];
// Se cobran dos cristales y la montura; franela y estuche van incluidos.
const precio = (l: Lente) => (l.organico?.precio ?? 0) * 2 + (l.montura?.precio ?? 0);
let secuencia = 0;

/** Es una pestaña: se conserva el borrador al cambiar a otra y se limpia al terminar. */
export function NuevaVenta({ navigation }: { navigation: any }) {
  const [n, setN] = useState(0);
  return <Formulario key={n} navigation={navigation} onNueva={() => setN((x) => x + 1)} />;
}

function Formulario({ navigation, onNueva }: { navigation: any; onNueva: () => void }) {
  const { usuario, tienda, tiendaNombre, puedeCambiarTienda, negocioId, puede } = useAuth();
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
  const [pago, setPago] = useState(pagoInicial());
  const [elegir, setElegir] = useState<null | 'cliente' | 'medida' | 'tipo' | 'producto' | { id: string; r: Ranura }>(null);
  const [hecha, setHecha] = useState<{ venta: Venta; medidas: Medidas; tienda: string } | null>(null);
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
  const { pago: pagoFinal, error: errorPago } = calcularPago(pago, total);
  const requiereTienda = tienda === 'todas';

  const error =
    requiereTienda ? 'Elige la tienda' : abierta === false ? 'La caja está cerrada: ábrela para vender' : errorCaja ? `No se pudo consultar la caja: ${errorCaja}` : abierta === null ? 'Consultando caja…'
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
    if (!(await confirmar('Confirmar venta', `${cliente ? nombreDe(cliente) : 'Sin cliente'}\nTotal ${bs(total)} · Paga ${bs(pagoFinal.monto)} (${pagoFinal.metodo})\nSaldo ${bs(total - pagoFinal.monto)}`, 'Registrar'))) return;
    const efectivo = pagoFinal.metodo === 'Efectivo' ? pagoFinal.monto : pagoFinal.detalleMixto?.efectivo ?? 0;
    const qr = pagoFinal.metodo === 'QR' ? pagoFinal.monto : pagoFinal.detalleMixto?.qr ?? 0;
    await ejecutar(async () => {
      const r = await api.registrar({
        negocioId, tiendaId: tienda, tiendaNombre, clientId: cliente?.id ?? '', clientName: cliente ? nombreDe(cliente) : 'Cliente sin registrar',
        sistemaLente: lentes[0]?.tipo ?? 'No especificado', subtotal, descuento: desc, motivoDescuento: motivo.trim(), total,
        montoPagado: pagoFinal.monto, metodoPago: pagoFinal.metodo, pagoEfectivo: efectivo, pagoQR: qr, registradoPor: usuario?.nombre,
        // Sin cambios no se reenvía la medida: evita duplicarla en el historial en cada compra.
        medidas: tocadas && cliente && tieneLejos(m) ? { ...m, add: String(valorAdd(m.add)), nota, medidaId } : undefined,
        lentes: lentes.map((l) => ({ tipo: l.tipo, materialId: l.organico!.id, frameId: l.montura?.id ?? '', franela: l.franela?.id ?? '', estuche: l.estuche?.id ?? '', precioTotal: precio(l) })),
        productos: prods.map((p) => ({ nombre: p.nombre, precio: p.precio, cantidad: p.cantidad })),
      });
      setHecha({
        tienda: tiendaNombre, medidas: m,
        venta: {
          id: '', codigoVenta: r.codigoVenta, fecha: new Date().toISOString(), usuario: usuario?.username ?? '', metodoPago: pagoFinal.metodo, subtotal, descuento: desc, motivoDescuento: motivo,
          total, clientName: cliente ? nombreDe(cliente) : 'Sin cliente', clienteCelular: cliente?.celular, tiendaCelular: r.tiendaCelular, tiendaId: tienda, pagoEfectivo: efectivo, pagoQR: qr,
          lentes: lentes.map((l) => ({ id: l.id, tipo: l.tipo, organico: l.organico!.nombre, frame: l.montura?.nombre ?? '', franela: l.franela?.nombre ?? '', estuche: l.estuche?.nombre ?? '', total: precio(l) })),
          productosAdicionales: prods.map((p) => ({ nombre: p.nombre, cantidad: p.cantidad, total: p.precio * p.cantidad })),
        },
      });
    }, 'Venta registrada');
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
      <Boton titulo="Compartir comprobante (PDF)" icono="file-pdf-box" onPress={() => void ejecutar(() => pdfVenta(hecha.venta, hecha.tienda, hecha.venta.lentes.length ? hecha.medidas : null))} cargando={ocupado} />
      <Boton tipo="borde" titulo="Otra venta" icono="cart-plus" onPress={onNueva} />
      <Boton tipo="borde" titulo="Terminar" onPress={() => { onNueva(); irInicio(); }} />
    </Pantalla>
  );

  return (
    <>
      <Pantalla pie={<><Dato k="Total" v={bs(total)} b />{!!error && <Txt t={13} c={C.rojo}>{error}</Txt>}<Boton titulo="Registrar venta" icono="check" onPress={guardar} off={!!error} cargando={ocupado} /></>}>
        {(!!cliente || prods.length > 0) && <Boton chico tipo="borde" titulo="Vaciar venta" icono="delete-sweep" off={ocupado} onPress={async () => { if (await confirmar('Vaciar venta', 'Se perderá lo que llevas cargado.', 'Vaciar', true)) onNueva(); }} />}
        {puedeCambiarTienda && <TiendaRequerida />}
        {abierta === false && <Nota tono="rojo">La caja está cerrada. {puede('caja') ? 'Ábrela para vender.' : 'Pide que la abran.'}</Nota>}
        {(abierta === false || !!errorCaja) && puede('caja') && <Boton tipo="borde" titulo="Ir a Caja" icono="cash-register" onPress={() => navigation.navigate('Caja')} />}

        <Txt b t={18}>1. Cliente</Txt>
        {cliente ? (
          <Tarjeta><Fila><Txt b style={{ flex: 1 }}>{nombreDe(cliente)}</Txt><BotonIco n="close" etiqueta="Quitar cliente" c={C.rojo} onPress={() => { turno.current++; setCliente(null); setLentes([]); setM(medidasVacias()); setNota(''); setMedidaId(null); setTocadas(false); }} /></Fila>
            <Txt t={13} c={C.suave}>CI {cliente.carnet} · {cliente.celular}</Txt></Tarjeta>
        ) : <Boton tipo="borde" titulo="Elegir cliente" icono="account-search" onPress={() => setElegir('cliente')} />}
        {!cliente && <Txt t={13} c={C.suave}>Opcional si solo vendes productos.</Txt>}

        {cliente && (
          <>
            <Txt b t={18}>2. Medidas</Txt>
            <Tarjeta><VerMedidas m={m} />{!medidasValidas(m) && <Txt t={13} c={C.rojo}>Medidas incompletas</Txt>}</Tarjeta>
            <Fila>
              <Boton chico tipo="borde" titulo="Editar" icono="pencil" style={{ flex: 1 }} onPress={() => setEditando(true)} />
              <Boton chico tipo="borde" titulo="Historial" icono="history" style={{ flex: 1 }} onPress={() => setElegir('medida')} />
            </Fila>
            <Txt b t={18}>3. Lentes</Txt>
            {lentes.map((l) => (
              <Tarjeta key={l.id}>
                <Fila><Txt b style={{ flex: 1 }}>{l.tipo}</Txt><Txt b>{bs(precio(l))}</Txt><BotonIco n="delete" etiqueta="Quitar lente" c={C.rojo} onPress={() => setLentes((x) => x.filter((y) => y.id !== l.id))} /></Fila>
                <Txt t={13} c={C.suave}>Grado {grado(l.tipo, m).toFixed(2)}</Txt>
                {RANURAS.map((r) => (
                  <Fila key={r.k}>
                    <Boton chico tipo="borde" style={{ flex: 1, justifyContent: 'flex-start' }} off={requiereTienda} titulo={l[r.k] ? `${r.t}: ${l[r.k]!.nombre}` : `${r.t}${r.k === 'organico' ? ' *' : ''}`} onPress={() => setElegir({ id: l.id, r: r.k })} />
                    {l[r.k] && <BotonIco n="close" etiqueta={`Quitar ${r.t}`} c={C.suave} onPress={() => setLentes((x) => x.map((y) => (y.id === l.id ? { ...y, [r.k]: undefined } : y)))} />}
                  </Fila>
                ))}
              </Tarjeta>
            ))}
            <Boton tipo="borde" titulo="Agregar lente" icono="glasses" off={!tieneLejos(m) && !tieneCerca(m)} onPress={() => setElegir('tipo')} />
            {!tieneLejos(m) ? <Txt t={13} c={C.suave}>Registra las medidas para agregar lentes.</Txt> : !tieneCerca(m) && <Txt t={13} c={C.suave}>Sin medidas de cerca solo puedes agregar Lejos. Agrega el ADD para Cerca, Bifocal o Multifocal.</Txt>}
          </>
        )}

        <Txt b t={18}>Productos</Txt>
        {prods.map((p) => (
          <Tarjeta key={p.id}>
            <Dato k={p.nombre} v={bs(p.precio * p.cantidad)} b />
            <Fila>
              <BotonIco n="minus-circle-outline" etiqueta="Menos" onPress={() => setProds((l) => l.map((x) => (x.id === p.id ? { ...x, cantidad: Math.max(1, x.cantidad - 1) } : x)))} />
              <Txt b>{p.cantidad}</Txt>
              <BotonIco n="plus-circle-outline" etiqueta="Más" onPress={() => setProds((l) => l.map((x) => (x.id === p.id ? { ...x, cantidad: Math.min(x.cantidad + 1, x.stock ?? Infinity) } : x)))} />
              <Txt t={13} c={C.suave} style={{ flex: 1 }}>{p.stock === null ? '' : `Stock ${p.stock}`}</Txt>
              <BotonIco n="delete" etiqueta="Quitar producto" c={C.rojo} onPress={() => setProds((l) => l.filter((x) => x.id !== p.id))} />
            </Fila>
          </Tarjeta>
        ))}
        <Boton tipo="borde" titulo="Agregar producto" icono="plus" off={requiereTienda} onPress={() => setElegir('producto')} />

        <Txt b t={18}>Pago</Txt>
        <Tarjeta style={{ gap: 12 }}>
          <Dato k="Subtotal" v={bs(subtotal)} />
          <Campo label="Descuento (Bs)" keyboardType="decimal-pad" value={descuento} onChangeText={setDescuento} />
          {desc > 0 && <Campo label="Motivo del descuento" value={motivo} onChangeText={setMotivo} />}
          <Dato k="Total" v={bs(total)} b />
          <FormularioPago valor={pago} onChange={setPago} saldo={total} />
          {!errorPago && <Dato k="Saldo pendiente" v={bs(total - pagoFinal.monto)} />}
        </Tarjeta>
      </Pantalla>

      <ElegirCliente visible={elegir === 'cliente'} onCerrar={() => setElegir(null)} onElegir={(c) => void elegirCliente(c)} onNuevo={() => { setElegir(null); navigation.navigate('ClienteForm', {}); }} />
      <ElegirMedida clienteId={cliente?.id ?? ''} visible={elegir === 'medida'} onCerrar={() => setElegir(null)} onElegir={(g) => {
        ponerMedidas({ lejosDerecho: g.lejosDerecho, lejosIzquierdo: g.lejosIzquierdo, cercaDerecho: g.cercaDerecho, cercaIzquierdo: g.cercaIzquierdo, dip: g.dip, add: g.add }, false);
        setNota(g.nota || ''); setMedidaId(g.id); setTocadas(false); setElegir(null);
      }} />
      <Hoja visible={elegir === 'tipo'} titulo="Tipo de lente" onCerrar={() => setElegir(null)}>
        <Segmentos<TipoLente | ''> valor="" opciones={(['Lejos', 'Cerca', 'Bifocal', 'Multifocal'] as TipoLente[]).filter((t) => tipoDisponible(t, m)).map((t) => ({ v: t, t }))}
          onChange={(t) => { if (t) setLentes((l) => [...l, { id: String(++secuencia), tipo: t }]); setElegir(null); }} />
      </Hoja>
      <ElegirArticulo titulo={elegir === 'producto' ? 'Agregar producto' : null} buscar={(q) => api.productos(q, negocioId, tienda)} onCerrar={() => setElegir(null)} onElegir={agregar} />
      <ElegirArticulo titulo={ranura ? ranura.t : null} onCerrar={() => setElegir(null)} onElegir={ponerPieza}
        buscar={(q) => ranura?.tipo ? api.materiales(ranura.tipo, q, negocioId, tienda) : api.organicos(q, tipoOrganico(enLente?.tipo ?? 'Lejos'), grado(enLente?.tipo ?? 'Lejos', m), negocioId).then((r) => r.map(organicoArticulo))} />
      <Hoja visible={editando} titulo="Medidas" onCerrar={cerrarMedidas} pie={<Boton titulo="Listo" onPress={cerrarMedidas} />}>
        <EditorMedidas m={m} onChange={(n) => ponerMedidas(n)} />
        <Campo label="Nota" multiline value={nota} onChangeText={(v) => { setNota(v); setTocadas(true); }} />
      </Hoja>
    </>
  );
}
