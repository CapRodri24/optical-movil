import { useState } from 'react';
import { ElegirArticulo, FormularioPago, ResumenSaldo, saldoDe, useCajaAbierta, CabeceraEntrega, VerMedidas } from '../components/negocio';
import { Boton, BotonIco, Buscador, confirmar as preguntar, Dato, FiltroPeriodo, Fila, Hoja, HOY, Interruptor, Lista, Nota, Segmentos, Tarjeta, Txt } from '../components/ui';
import { View } from 'react-native';
import { C } from '../config';
import { useAuth } from '../context/Auth';
import { entregas, venta } from '../lib/api';
import { pdfEntrega, pdfNotaEntrega } from '../lib/documentos';
import { bs, diasDesde, normalizar } from '../lib/formato';
import { useAccion, useCargar } from '../lib/hooks';
import { calcularPago, pagoInicial, type FormPago } from '../lib/pago';
import { whatsapp } from '../lib/telefono';
import type { Articulo, Entrega } from '../lib/tipos';

type Elegidos = Record<string, { franela?: Articulo; estuche?: Articulo }>;

function HojaEntrega({ e, onCerrar, onListo }: { e: Entrega; onCerrar: () => void; onListo: () => void }) {
  const { puede, negocioId } = useAuth();
  const [elegidos, setElegidos] = useState<Elegidos>({});
  const [buscando, setBuscando] = useState<{ idLente: string; cual: 'franela' | 'estuche' } | null>(null);
  // Cuántas franelas y estuches hay registrados (para avisar si faltan).
  const { datos: catalogo } = useCargar(() => venta.catalogo(negocioId), [negocioId]);
  const lentes = (e.lentes ?? []).filter((l) => !l.franelaId || !l.estucheId);
  const sinFranelas = catalogo ? catalogo.franela === 0 : false;
  const sinEstuches = catalogo ? catalogo.estuche === 0 : false;
  const algunoElegido = Object.values(elegidos).some((x) => x.franela || x.estuche);
  const { ocupado, ejecutar } = useAccion();
  const saldo = saldoDe(e);
  const [cobrar, setCobrar] = useState(false);
  const [f, setF] = useState<FormPago>(pagoInicial());
  const { abierta } = useCajaAbierta(e.tiendaId);
  const { pago, error } = calcularPago(f, saldo);
  const cobra = cobrar && saldo > 0;
  const confirmar = async () => {
    // Se puede entregar sin franela ni estuche, pero se confirma.
    if (lentes.length > 0 && !algunoElegido && !(sinFranelas && sinEstuches)
      && !(await preguntar('¿Entregar sin franela ni estuche?', 'No elegiste franela ni estuche para este pedido.', 'Entregar sin accesorios'))) return;
    const accesorios = Object.entries(elegidos)
      .map(([idLente, x]) => ({ idLente, franelaId: x.franela ? String(x.franela.id) : '', estucheId: x.estuche ? String(x.estuche.id) : '' }))
      .filter((x) => x.franelaId || x.estucheId);
    if (await ejecutar(() => entregas.entregar(e.id, cobra ? pago : undefined, accesorios), cobra ? `Entregado y cobrado ${bs(pago.monto)}` : 'Pedido entregado')) onListo();
  };
  const poner = (a: Articulo | undefined) => {
    if (!buscando) return;
    setElegidos((x) => ({ ...x, [buscando.idLente]: { ...x[buscando.idLente], [buscando.cual]: a } }));
    setBuscando(null);
  };
  return (
    <Hoja visible titulo="Confirmar entrega" onCerrar={onCerrar} ocupado={ocupado}
      pie={<Boton titulo={cobra ? 'Entregar y cobrar' : 'Sí, entregar'} icono="check" cargando={ocupado} off={cobra && (!!error || !abierta)} onPress={confirmar} />}>
      <Txt>Vas a marcar el pedido de <Txt b>{e.clientName}</Txt> como entregado. No se puede deshacer.</Txt>
      {lentes.length > 0 && (
        <Tarjeta style={{ gap: 8 }}>
          <Txt b>Franela y estuche</Txt>
          {(sinFranelas || sinEstuches) && (
            <Nota>No tienes {[sinFranelas && 'franelas', sinEstuches && 'estuches'].filter(Boolean).join(' ni ')} registrados. Puedes entregar sin ellos o registrarlos en Más → Productos.</Nota>
          )}
          {lentes.map((l, k) => (
            <View key={l.id} style={{ gap: 6 }}>
              <Txt t={13} c={C.suave}>{lentes.length > 1 ? `Lente ${k + 1} · ` : ''}{l.tipo} · {l.organico}</Txt>
              {(['franela', 'estuche'] as const).map((cual) => {
                const ya = cual === 'franela' ? l.franelaId : l.estucheId;
                const sinRegistro = cual === 'franela' ? sinFranelas : sinEstuches;
                if (ya || sinRegistro) return null;
                const elegido = elegidos[l.id]?.[cual];
                const etiqueta = cual === 'franela' ? 'Franela' : 'Estuche';
                return (
                  <Fila key={cual}>
                    <Boton chico tipo="borde" style={{ flex: 1, justifyContent: 'flex-start' }} titulo={elegido ? `${etiqueta}: ${elegido.nombre}` : `${etiqueta}: elegir`} onPress={() => setBuscando({ idLente: l.id, cual })} />
                    {elegido && <BotonIco n="close" etiqueta={`Quitar ${etiqueta}`} c={C.suave} onPress={() => setElegidos((x) => ({ ...x, [l.id]: { ...x[l.id], [cual]: undefined } }))} />}
                  </Fila>
                );
              })}
            </View>
          ))}
        </Tarjeta>
      )}
      <ResumenSaldo e={e} />
      {saldo <= 0 ? <Nota tono="verde">El pedido ya está pagado por completo.</Nota> : puede('pagos') && (
        <>
          <Interruptor label="Registrar el pago ahora" valor={cobrar} onChange={setCobrar} off={!abierta} />
          {abierta === false && <Nota tono="rojo">Caja cerrada: puedes entregar sin registrar el pago.</Nota>}
          {cobrar && <FormularioPago valor={f} onChange={setF} saldo={saldo} error={error} />}
        </>
      )}
      <ElegirArticulo titulo={buscando ? (buscando.cual === 'franela' ? 'Franela' : 'Estuche') : null} onCerrar={() => setBuscando(null)} onElegir={poner}
        vacio={buscando ? `Registra ${buscando.cual === 'franela' ? 'franelas' : 'estuches'} en Más → Productos.` : ''}
        buscar={(q) => venta.materiales(buscando?.cual === 'franela' ? 'Franela' : 'Estuche', q, negocioId, e.tiendaId)} />
    </Hoja>
  );
}

export function Entregas({ route }: { route?: { params?: { buscar?: string } } }) {
  const inicial = route?.params?.buscar ?? '';
  const { tienda, puede } = useAuth();
  const { ejecutar } = useAccion();
  const [ver, setVer] = useState<'pendientes' | 'entregadas'>('pendientes');
  const [filtro, setFiltro] = useState(inicial ? { dateFilterType: 'all' } : HOY);
  const [q, setQ] = useState(inicial);
  const [elegida, setElegida] = useState<Entrega | null>(null);
  const [detalle, setDetalle] = useState<Entrega | null>(null);
  const { datos, cargando, error, cargar } = useCargar(() => entregas.lista(tienda, filtro), [tienda, filtro], ['nueva-venta', 'venta-anulada', 'entrega-pendiente-actualizada', 'pago-pendiente-actualizado']);
  const b = normalizar(q);
  const lista = (datos?.[ver] ?? []).filter((e) => !b || normalizar(`${e.clientName} ${e.ventaId}`).includes(b));
  return (
    <>
      <Lista datos={lista} id={(e) => e.id} cargando={cargando} error={error} onRefrescar={cargar} vacio={ver === 'pendientes' ? 'No hay entregas pendientes' : 'Sin entregas en este periodo'}
        cabecera={
          <>
            <Segmentos opciones={[{ v: 'pendientes', t: `Pendientes (${datos?.pendientes.length ?? 0})` }, { v: 'entregadas', t: `Entregadas (${datos?.entregadas.length ?? 0})` }]} valor={ver} onChange={setVer} />
            <Buscador valor={q} onChange={setQ} placeholder="Cliente o código de venta" />
            {ver === 'entregadas' ? <FiltroPeriodo onChange={setFiltro} inicial={filtro.dateFilterType} /> : <Txt t={13} c={C.suave}>Se muestran todas las pendientes, sin importar la fecha.</Txt>}
          </>
        }
        render={(e) => (
          <Tarjeta>
            <CabeceraEntrega e={e} dias={ver === 'pendientes' ? diasDesde(e.fechaVentaRaw) : 0} />
            <Dato k={e.sistemaLente} v={[e.materialName, e.frameName].filter(Boolean).join(' · ')} />
            {saldoDe(e) > 0 && <Dato k="Saldo" v={bs(saldoDe(e))} c={C.rojo} b />}
            <Fila>
              <Boton chico tipo="borde" titulo="Detalle" icono="eye" style={{ flex: 1 }} onPress={() => setDetalle(e)} />
              {ver === 'pendientes'
                ? <Boton chico titulo="Entregar" icono="package-variant-closed-check" style={{ flex: 1 }} onPress={() => setElegida(e)} />
                : <Boton chico tipo="borde" titulo="Nota de entrega" icono="file-pdf-box" style={{ flex: 1 }} onPress={() => void ejecutar(() => pdfNotaEntrega(e))} />}
            </Fila>
          </Tarjeta>
        )} />
      {elegida && <HojaEntrega key={elegida.id} e={elegida} onCerrar={() => setElegida(null)} onListo={() => { setElegida(null); void cargar(); }} />}
      {detalle && (
        <Hoja visible titulo={detalle.clientName} onCerrar={() => setDetalle(null)}>
          <Tarjeta>
            <Dato k="Venta" v={detalle.ventaId} /><Dato k="Fecha" v={detalle.fechaVenta} /><Dato k="Lente" v={detalle.sistemaLente} /><Dato k="Orgánico" v={detalle.materialName} />
            <Dato k="Montura" v={detalle.frameName || '—'} /><Dato k="Accesorios" v={[detalle.accesorios.franela, detalle.accesorios.estuche].filter(Boolean).join(', ') || 'Ninguno'} /><Dato k="Registrado por" v={detalle.registradoPor} />
          </Tarjeta>
          <Tarjeta><VerMedidas m={detalle.medidas} intermedio={!!detalle.intermedio} /></Tarjeta>
          <Boton tipo="borde" titulo="Laboratorio (PDF)" icono="file-pdf-box" onPress={() => void ejecutar(() => pdfEntrega(detalle))} />
          {ver === 'entregadas' && <Boton tipo="borde" titulo="Nota de entrega (PDF)" icono="file-pdf-box" onPress={() => void ejecutar(() => pdfNotaEntrega(detalle))} />}
          {!!detalle.clientPhone && ver === 'pendientes' && puede('entregas') && (
            <Boton tipo="borde" titulo="Avisar por WhatsApp" icono="whatsapp" onPress={() => whatsapp(detalle.clientPhone, `Hola ${detalle.clientName}, sus lentes del pedido ${detalle.ventaId} están listos para recoger en ${detalle.tiendaNombre}.`)} />
          )}
        </Hoja>
      )}
    </>
  );
}
