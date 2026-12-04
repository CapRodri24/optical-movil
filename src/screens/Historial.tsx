import { useState } from 'react';
import { View } from 'react-native';
import { Boton, Buscador, Chip, confirmar, Dato, Fila, FiltroPeriodo, HOY, Ico, Lista, Pantalla, Selector, Tarjeta, Txt } from '../components/ui';
import { C } from '../config';
import { useAuth } from '../context/Auth';
import { historial } from '../lib/api';
import { pdfVenta } from '../lib/documentos';
import { bs, fechaHora } from '../lib/formato';
import { useAccion, useCargar, useRetraso } from '../lib/hooks';
import type { Venta } from '../lib/tipos';
import { navRef, type P } from '../navigation/rutas';

const pagado = (v: Venta) => v.pagoEfectivo + v.pagoQR;
/** Resumen de lo cobrado en el periodo. */
function Totales({ l }: { l: Venta[] }) {
  const ef = l.reduce((s, v) => s + v.pagoEfectivo, 0);
  const qr = l.reduce((s, v) => s + v.pagoQR, 0);
  const parte = (icono: 'cash' | 'qrcode', t: string, v: number) => (
    <View style={{ flex: 1, backgroundColor: '#FFFFFF26', borderRadius: 10, padding: 10, gap: 2 }}>
      <Fila style={{ gap: 6 }}><Ico n={icono} c={C.blanco} t={16} /><Txt t={12} c="#E3F4F2">{t}</Txt></Fila>
      <Txt b c={C.blanco}>{bs(v)}</Txt>
    </View>
  );
  return (
    <View style={{ backgroundColor: C.primario, borderRadius: 16, padding: 16, gap: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' }}>
        <View style={{ gap: 2 }}>
          <Txt t={13} c="#E3F4F2">Total cobrado</Txt>
          <Txt b t={28} c={C.blanco}>{bs(ef + qr)}</Txt>
        </View>
        <View style={{ backgroundColor: C.blanco, borderRadius: 20, paddingHorizontal: 12, paddingVertical: 4 }}>
          <Txt b t={13} c={C.primarioOscuro}>{l.length} {l.length === 1 ? 'cobro' : 'cobros'}</Txt>
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: 10 }}>{parte('cash', 'Efectivo', ef)}{parte('qrcode', 'QR', qr)}</View>
    </View>
  );
}

const METODOS = [{ v: 'all', t: 'Todos' }, { v: 'Efectivo', t: 'Efectivo' }, { v: 'QR', t: 'QR' }, { v: 'Mixto', t: 'Mixto' }];

export function Historial({ route }: P<'Historial'>) {
  const inicial = route.params?.buscar ?? '';
  const { negocioId, tienda } = useAuth();
  const [filtro, setFiltro] = useState(inicial ? { dateFilterType: 'all' } : HOY);
  const [metodo, setMetodo] = useState<'all' | 'Efectivo' | 'QR' | 'Mixto'>('all');
  const [q, setQ] = useState(inicial);
  const busqueda = useRetraso(q);
  const { datos, cargando, error, cargar } = useCargar(
    () => historial.lista({ negocioId, tienda, filtro, metodo: metodo === 'all' ? undefined : metodo, busqueda: busqueda.trim() || undefined }),
    [negocioId, tienda, filtro, metodo, busqueda], ['nueva-venta', 'venta-anulada', 'pago-pendiente-actualizado']);
  const l = datos ?? [];
  return (
    <Lista datos={l} id={(v) => v.id} cargando={cargando} error={error} onRefrescar={cargar} vacio="Sin ventas con estos filtros"
      cabecera={
        <>
          <Buscador valor={q} onChange={setQ} placeholder="Buscar cliente, código o vendedor" />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1.15 }}><FiltroPeriodo compacto onChange={setFiltro} inicial={filtro.dateFilterType} /></View>
            <Selector pastilla icono="wallet-outline" label="Método de pago" valor={metodo} opciones={METODOS} onChange={(v) => setMetodo(v as typeof metodo)}
              corto={(o) => (o.v === 'all' ? 'Todo pago' : o.t)} style={{ flex: 1 }} />
          </View>
          <Totales l={l} />
        </>
      }
      render={(v) => (
        <Tarjeta onPress={() => navRef.navigate('VentaDetalle', { venta: v })}>
          <Fila style={{ justifyContent: 'space-between' }}><Txt b style={{ flex: 1 }}>{v.clientName}</Txt><Chip texto={v.metodoPago} tono="azul" /></Fila>
          <Txt t={13} c={C.suave}>{v.codigoVenta} · {fechaHora(v.fecha)} · @{v.usuario}</Txt>
          <Dato k="Pedido" v={bs(v.total)} /><Dato k="Cobrado" v={bs(pagado(v))} b c={C.verde} />
        </Tarjeta>
      )} />
  );
}

export function VentaDetalle({ route, navigation }: P<'VentaDetalle'>) {
  const v = route.params.venta;
  const { usuario, negocioId, puede } = useAuth();
  const { ocupado, ejecutar } = useAccion();
  const tienda = usuario?.tiendas.find((t) => t.id === String(v.tiendaId))?.nombre ?? '';
  const anular = async () => {
    if (!(await confirmar('Anular venta', `Se eliminará el pedido ${v.codigoVenta} completo con TODOS sus pagos, se devolverá el stock y el efectivo saldrá de la caja. No se puede deshacer.`, 'Anular', true))) return;
    if (await ejecutar(() => historial.anular(v.id, negocioId), 'Venta anulada')) navigation.goBack();
  };
  return (
    <Pantalla>
      <Tarjeta>
        <Txt b t={18}>{v.codigoVenta}</Txt><Dato k="Cliente" v={v.clientName} /><Dato k="Fecha" v={fechaHora(v.fecha)} /><Dato k="Tienda" v={tienda || '—'} /><Dato k="Atendido por" v={v.usuario} />
        <Dato k="Método" v={v.metodoPago} /><Dato k="Efectivo" v={bs(v.pagoEfectivo)} /><Dato k="QR" v={bs(v.pagoQR)} />
      </Tarjeta>
      {v.lentes.map((l) => <Tarjeta key={l.id}><Dato k={`Lente ${l.tipo}`} v={bs(l.total)} b /><Txt t={14} c={C.suave}>{[l.organico, l.frame, l.franela, l.estuche].filter(Boolean).join(' · ')}</Txt></Tarjeta>)}
      {v.productosAdicionales.map((p, i) => <Tarjeta key={i}><Dato k={`${p.cantidad} × ${p.nombre}`} v={bs(p.total)} b /></Tarjeta>)}
      <Tarjeta><Dato k="Subtotal" v={bs(v.subtotal)} />{v.descuento > 0 && <Dato k={`Descuento${v.motivoDescuento ? ` (${v.motivoDescuento})` : ''}`} v={`− ${bs(v.descuento)}`} />}<Dato k="Total" v={bs(v.total)} b /></Tarjeta>
      <Boton titulo="Compartir comprobante (PDF)" icono="file-pdf-box" cargando={ocupado} onPress={() => void ejecutar(() => pdfVenta(v, tienda))} />
      {puede('pagos') && <Boton tipo="borde" titulo="Ver pagos" icono="cash-multiple" onPress={() => navigation.navigate('Pagos', { buscar: v.codigoVenta })} />}
      {puede('entregas') && <Boton tipo="borde" titulo="Ver entrega" icono="package-variant-closed" onPress={() => navigation.navigate('Entregas', { buscar: v.codigoVenta })} />}
      {usuario?.rol === 'Administrador' && <Boton tipo="peligro" titulo="Anular venta" icono="cancel" onPress={anular} off={ocupado} />}
    </Pantalla>
  );
}
