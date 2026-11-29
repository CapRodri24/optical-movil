import { useState } from 'react';
import { View } from 'react-native';
import { Cargando, Dato, ErrorCaja, FiltroPeriodo, Pantalla, Segmentos, Tarjeta, Txt, Vacio } from '../components/ui';
import { C } from '../config';
import { useAuth } from '../context/Auth';
import { reportes } from '../lib/api';
import { bs, fechaHora } from '../lib/formato';
import { useCargar } from '../lib/hooks';

const PERIODO: Record<string, string> = { thisWeek: 'week', thisMonth: 'month' };

function Barras({ titulo, filas, texto }: { titulo: string; filas: { n: string; v: number }[]; texto: (v: number) => string }) {
  const max = Math.max(1, ...filas.map((f) => f.v));
  return (
    <Tarjeta><Txt b t={16}>{titulo}</Txt>
      {filas.length === 0 && <Txt c={C.suave}>Sin datos</Txt>}
      {filas.map((f, i) => (
        <View key={i} style={{ gap: 4 }}><Dato k={f.n} v={texto(f.v)} b />
          <View style={{ height: 8, borderRadius: 4, backgroundColor: C.fondo }}><View style={{ height: 8, borderRadius: 4, backgroundColor: C.primario, width: `${Math.max(0, (f.v / max) * 100)}%` }} /></View></View>
      ))}
    </Tarjeta>
  );
}

export function Reportes() {
  const { tienda } = useAuth();
  const [ver, setVer] = useState<'ventas' | 'stock'>('ventas');
  const [f, setF] = useState<{ dateFilterType: string; specificDate?: string; startDate?: string; endDate?: string }>({ dateFilterType: 'thisMonth' });
  const { datos: r, cargando, error, cargar } = useCargar<any>(() => {
    const { dateFilterType, ...extra } = f;
    const p = { filterType: PERIODO[dateFilterType] ?? dateFilterType, ...extra };
    return ver === 'ventas' ? reportes.completo(tienda, p) : reportes.stock(tienda, p);
  }, [tienda, f, ver], ['nueva-venta', 'venta-anulada']);
  return (
    <Pantalla refrescando={cargando && !!r} onRefrescar={cargar}>
      <Segmentos opciones={[{ v: 'ventas', t: 'Ventas' }, { v: 'stock', t: 'Movimientos de stock' }]} valor={ver} onChange={setVer} />
      <FiltroPeriodo onChange={setF} inicial="thisMonth" permitidos={['today', 'yesterday', 'thisWeek', 'thisMonth', 'specific', 'range']} />
      {!!error && <ErrorCaja texto={error} onReintentar={cargar} />}
      {!r && cargando && <Cargando />}
      {r?.resumen && (
        <>
          <Tarjeta><Txt b t={16}>Resumen</Txt><Dato k="Total vendido" v={bs(r.resumen.total_ventas)} b /><Dato k="Ventas" v={r.resumen.cantidad_ventas} /><Dato k="Ganancia estimada (40 %)" v={bs(r.resumen.ganancia_neta)} /><Dato k="Productos vendidos" v={r.resumen.productos_vendidos} /><Dato k="Clientes atendidos" v={r.resumen.clientes_atendidos} /></Tarjeta>
          <Barras titulo="Ventas por mes" filas={r.ventas_por_mes.map((x: any) => ({ n: x.mes, v: x.ventas }))} texto={bs} />
          <Barras titulo="Por categoría" filas={r.ventas_por_categoria.map((x: any) => ({ n: x.nombre_categoria, v: x.total_venta }))} texto={bs} />
          <Barras titulo="Métodos de pago" filas={r.ventas_por_metodo_pago.map((x: any) => ({ n: x.name, v: x.value }))} texto={String} />
          <Barras titulo="Más vendidos" filas={r.productos_mas_vendidos.map((x: any) => ({ n: x.nombre, v: x.cantidad_vendida }))} texto={String} />
          <Barras titulo="Menos vendidos" filas={r.productos_menos_vendidos.map((x: any) => ({ n: x.nombre, v: x.cantidad_vendida }))} texto={String} />
          <Tarjeta><Txt b t={16}>Clientes frecuentes</Txt>{r.clientes_frecuentes.map((x: any, i: number) => <Dato key={i} k={x.nombre} v={`${x.visitas} visitas · ${x.ultimaCompra}`} />)}</Tarjeta>
        </>
      )}
      {r?.movimientos?.map((m: any) => (
        <Tarjeta key={m.id}><Dato k={m.producto} v={`${m.cantidad > 0 ? '+' : ''}${m.cantidad}`} c={m.cantidad < 0 ? C.rojo : C.verde} b /><Txt t={13} c={C.suave}>{m.stockAnterior} → {m.stockNuevo} · {m.sucursal} · @{m.usuario} · {fechaHora(m.fecha)}</Txt></Tarjeta>
      ))}
      {r?.movimientos?.length === 0 && <Vacio texto="Sin movimientos" />}
    </Pantalla>
  );
}
