import { useState } from 'react';
import { CabeceraEntrega, HojaCobro, ResumenSaldo, saldoDe } from '../components/negocio';
import { Boton, Buscador, Dato, FiltroPeriodo, Fila, Hoja, HOY, Lista, Segmentos, Tarjeta, Txt, Vacio } from '../components/ui';
import { C } from '../config';
import { useAuth } from '../context/Auth';
import { pagos } from '../lib/api';
import { pdfPago } from '../lib/documentos';
import { bs, diasDesde, normalizar } from '../lib/formato';
import { useAccion, useCargar } from '../lib/hooks';
import { calcularPago } from '../lib/pago';
import { whatsapp } from '../lib/telefono';
import type { Entrega } from '../lib/tipos';

export function Pagos({ route }: { route?: { params?: { buscar?: string } } }) {
  const inicial = route?.params?.buscar ?? '';
  const { tienda } = useAuth();
  const { ocupado, ejecutar } = useAccion();
  const [ver, setVer] = useState<'conSaldo' | 'completos'>('conSaldo');
  const [filtro, setFiltro] = useState(inicial ? { dateFilterType: 'all' } : HOY);
  const [q, setQ] = useState(inicial);
  const [cobro, setCobro] = useState<Entrega | null>(null);
  const [detalle, setDetalle] = useState<Entrega | null>(null);
  const { datos, cargando, error, cargar } = useCargar(() => pagos.lista(tienda, filtro), [tienda, filtro], ['nueva-venta', 'venta-anulada', 'pago-pendiente-actualizado', 'entrega-pendiente-actualizada']);
  const b = normalizar(q);
  const lista = (datos?.[ver] ?? []).filter((e) => !b || normalizar(`${e.clientName} ${e.ventaId}`).includes(b));
  const total = (datos?.conSaldo ?? []).reduce((s, e) => s + saldoDe(e), 0);
  return (
    <>
      <Lista datos={lista} id={(e) => e.id} cargando={cargando} error={error} onRefrescar={cargar} vacio={ver === 'conSaldo' ? 'No hay pagos pendientes' : 'Sin pagos completos en este periodo'}
        cabecera={
          <>
            <Tarjeta><Dato k="Total por cobrar" v={bs(total)} c={C.rojo} b /></Tarjeta>
            <Segmentos opciones={[{ v: 'conSaldo', t: `Con saldo (${datos?.conSaldo.length ?? 0})` }, { v: 'completos', t: `Completos (${datos?.completos.length ?? 0})` }]} valor={ver} onChange={setVer} />
            <Buscador valor={q} onChange={setQ} placeholder="Cliente o código de venta" />
            {ver === 'completos' ? <FiltroPeriodo onChange={setFiltro} inicial={filtro.dateFilterType} /> : <Txt t={13} c={C.suave}>Se muestran todos los saldos, sin importar la fecha.</Txt>}
          </>
        }
        render={(e) => (
          <Tarjeta>
            <CabeceraEntrega e={e} dias={ver === 'conSaldo' ? diasDesde(e.fechaVentaRaw) : 0} />
            <Dato k="Total" v={bs(e.total)} /><Dato k="Pagado" v={bs(e.montoPagado)} c={C.verde} />
            {saldoDe(e) > 0 && <Dato k="Saldo" v={bs(saldoDe(e))} c={C.rojo} b />}
            <Fila>
              <Boton chico tipo="borde" titulo="Historial" icono="history" style={{ flex: 1 }} onPress={() => setDetalle(e)} />
              {saldoDe(e) > 0 && <Boton chico titulo="Cobrar" icono="cash-plus" style={{ flex: 1 }} onPress={() => setCobro(e)} />}
            </Fila>
          </Tarjeta>
        )} />
      <HojaCobro entrega={cobro} onCerrar={() => setCobro(null)} ocupado={ocupado} validar={(f, s) => calcularPago(f, s).error}
        onCobrar={async (f) => {
          const { pago } = calcularPago(f, saldoDe(cobro!));
          if (await ejecutar(() => pagos.registrar(cobro!.id, pago), `Pago de ${bs(pago.monto)} registrado`)) { setCobro(null); void cargar(); }
        }} />
      {detalle && (
        <Hoja visible titulo={`Pagos de ${detalle.clientName}`} onCerrar={() => setDetalle(null)}>
          <ResumenSaldo e={detalle} />
          {detalle.pagos.map((p, i) => (
            <Tarjeta key={i}><Dato k={`${p.fecha} · ${p.metodo}`} v={bs(p.monto)} c={C.verde} b />
              {p.detalleMixto && <Txt t={13} c={C.suave}>QR {bs(p.detalleMixto.qr)} · Efectivo {bs(p.detalleMixto.efectivo)}</Txt>}<Txt t={13} c={C.suave}>por {p.registradoPor}</Txt></Tarjeta>
          ))}
          {detalle.pagos.length === 0 && <Vacio texto="Sin pagos registrados" />}
          <Boton tipo="borde" titulo="Comprobante (PDF)" icono="file-pdf-box" onPress={() => void ejecutar(() => pdfPago(detalle))} />
          {!!detalle.clientPhone && saldoDe(detalle) > 0 && (
            <Boton tipo="borde" titulo="Recordar por WhatsApp" icono="whatsapp" onPress={() => whatsapp(detalle.clientPhone, `Hola ${detalle.clientName}, le recordamos que su pedido ${detalle.ventaId} en ${detalle.tiendaNombre} tiene un saldo de ${bs(saldoDe(detalle))}.`)} />
          )}
        </Hoja>
      )}
    </>
  );
}
