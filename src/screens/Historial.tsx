import { useState } from 'react';
import { View } from 'react-native';
import { Boton, Buscador, Chip, confirmar, Dato, Fila, FiltroPeriodo, HOY, Lista, Pantalla, Selector, Tarjeta, Txt } from '../components/ui';
import { C } from '../config';
import { useAuth } from '../context/Auth';
import { historial } from '../lib/api';
import { pdfVenta } from '../lib/documentos';
import { bs, fechaHora } from '../lib/formato';
import { useAccion, useCargar, useRetraso } from '../lib/hooks';
import type { Venta } from '../lib/tipos';
import { navRef, type P } from '../navigation/rutas';

const pagado = (v: Venta) => v.pagoEfectivo + v.pagoQR;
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
          <Fila style={{ alignItems: 'flex-start' }}>
            <View style={{ flex: 1 }}><FiltroPeriodo compacto onChange={setFiltro} inicial={filtro.dateFilterType} /></View>
            <View style={{ flex: 1 }}><Selector label="Pago" valor={metodo} opciones={METODOS} onChange={(v) => setMetodo(v as typeof metodo)} /></View>
          </Fila>
          <Tarjeta style={{ backgroundColor: C.primarioSuave, borderColor: C.primarioSuave }}>
            <Fila style={{ justifyContent: 'space-between' }}><Txt b>{l.length} {l.length === 1 ? 'cobro' : 'cobros'}</Txt><Txt b t={18} c={C.primarioOscuro}>{bs(l.reduce((s, v) => s + pagado(v), 0))}</Txt></Fila>
            <Txt t={13} c={C.suave}>Efectivo {bs(l.reduce((s, v) => s + v.pagoEfectivo, 0))} · QR {bs(l.reduce((s, v) => s + v.pagoQR, 0))}</Txt>
          </Tarjeta>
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
