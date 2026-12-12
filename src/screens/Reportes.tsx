// Reportes con gráficos (como en la web): resumen, ventas por mes, métodos de pago,
// categorías, más y menos vendidos, clientes frecuentes y movimientos de stock.
import { useState } from 'react';
import { useWindowDimensions, View } from 'react-native';
import Svg, { Circle, Defs, G, LinearGradient, Path, Stop, Text as SvgText } from 'react-native-svg';
import { Cargando, Chip, Dato, ErrorCaja, FiltroPeriodo, Fila, Pantalla, Segmentos, Tarjeta, Txt, Vacio } from '../components/ui';
import { C } from '../config';
import { useAuth } from '../context/Auth';
import { reportes } from '../lib/api';
import { bs, fechaHora } from '../lib/formato';
import { useCargar } from '../lib/hooks';

const PERIODO: Record<string, string> = { thisWeek: 'week', thisMonth: 'month' };
const COLORES = [C.primario, '#3B82F6', '#F59E0B', '#8B5CF6', '#EF4444', '#10B981', '#EC4899', '#64748B'];
const num = (v: unknown) => Number(v) || 0;
const corto = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}k` : String(Math.round(n)));

/** Tarjetas de indicadores, de a dos por fila. */
function Indicadores({ items }: { items: { t: string; v: string; c?: string }[] }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
      {items.map((x) => (
        <View key={x.t} style={{ flexBasis: '47%', flexGrow: 1, backgroundColor: C.tarjeta, borderRadius: 14, borderWidth: 1, borderColor: C.borde, padding: 12, gap: 4 }}>
          <Txt t={12} c={C.suave}>{x.t}</Txt>
          <Txt t={20} b c={x.c ?? C.texto}>{x.v}</Txt>
        </View>
      ))}
    </View>
  );
}

/** Área con línea: ventas por mes. */
function GraficoArea({ titulo, puntos }: { titulo: string; puntos: { n: string; v: number }[] }) {
  const { width } = useWindowDimensions();
  const ancho = Math.min(width - 64, 640);
  const alto = 170;
  const margen = { izq: 34, der: 8, arr: 14, aba: 26 };
  if (puntos.length === 0) return <Tarjeta><Txt b t={16}>{titulo}</Txt><Txt c={C.suave}>Sin datos</Txt></Tarjeta>;
  const max = Math.max(1, ...puntos.map((p) => p.v));
  const w = ancho - margen.izq - margen.der;
  const h = alto - margen.arr - margen.aba;
  const x = (i: number) => margen.izq + (puntos.length === 1 ? w / 2 : (i / (puntos.length - 1)) * w);
  const y = (v: number) => margen.arr + h - (v / max) * h;
  const linea = puntos.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ');
  const area = `${linea} L${x(puntos.length - 1).toFixed(1)},${margen.arr + h} L${x(0).toFixed(1)},${margen.arr + h} Z`;
  const cada = Math.ceil(puntos.length / 6);
  return (
    <Tarjeta>
      <Txt b t={16}>{titulo}</Txt>
      <Svg width={ancho} height={alto}>
        <Defs>
          <LinearGradient id="relleno" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={C.primario} stopOpacity={0.35} />
            <Stop offset="1" stopColor={C.primario} stopOpacity={0.02} />
          </LinearGradient>
        </Defs>
        {[0, 0.5, 1].map((k) => (
          <G key={k}>
            <Path d={`M${margen.izq},${y(max * k)} H${ancho - margen.der}`} stroke={C.borde} strokeWidth={1} />
            <SvgText x={margen.izq - 4} y={y(max * k) + 4} fontSize={10} fill={C.suave} textAnchor="end">{corto(max * k)}</SvgText>
          </G>
        ))}
        <Path d={area} fill="url(#relleno)" />
        <Path d={linea} stroke={C.primario} strokeWidth={2.5} fill="none" />
        {puntos.map((p, i) => <Circle key={i} cx={x(i)} cy={y(p.v)} r={3.5} fill={C.blanco} stroke={C.primario} strokeWidth={2} />)}
        {puntos.map((p, i) => (i % cada === 0 || i === puntos.length - 1) && (
          <SvgText key={`t${i}`} x={x(i)} y={alto - 8} fontSize={10} fill={C.suave} textAnchor="middle">{p.n}</SvgText>
        ))}
      </Svg>
    </Tarjeta>
  );
}

/** Dona con leyenda: métodos de pago. */
function GraficoDona({ titulo, partes, texto }: { titulo: string; partes: { n: string; v: number }[]; texto: (v: number) => string }) {
  const total = partes.reduce((s, p) => s + p.v, 0);
  const r = 52;
  const grosor = 22;
  const circ = 2 * Math.PI * r;
  let acumulado = 0;
  return (
    <Tarjeta>
      <Txt b t={16}>{titulo}</Txt>
      {total <= 0 ? <Txt c={C.suave}>Sin datos</Txt> : (
        <Fila style={{ alignItems: 'center', gap: 16 }}>
          <Svg width={2 * (r + grosor / 2)} height={2 * (r + grosor / 2)}>
            <G rotation={-90} origin={`${r + grosor / 2}, ${r + grosor / 2}`}>
              {partes.map((p, i) => {
                const largo = (p.v / total) * circ;
                const arco = (
                  <Circle key={p.n} cx={r + grosor / 2} cy={r + grosor / 2} r={r} stroke={COLORES[i % COLORES.length]} strokeWidth={grosor}
                    fill="none" strokeDasharray={`${largo} ${circ - largo}`} strokeDashoffset={-acumulado} />
                );
                acumulado += largo;
                return arco;
              })}
            </G>
            <SvgText x={r + grosor / 2} y={r + grosor / 2 + 5} fontSize={14} fontWeight="bold" fill={C.texto} textAnchor="middle">{texto(total)}</SvgText>
          </Svg>
          <View style={{ flex: 1, gap: 6 }}>
            {partes.map((p, i) => (
              <Fila key={p.n} style={{ gap: 6 }}>
                <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: COLORES[i % COLORES.length] }} />
                <Txt t={13} style={{ flex: 1 }} numberOfLines={1}>{p.n}</Txt>
                <Txt t={13} b>{Math.round((p.v / total) * 100)}%</Txt>
              </Fila>
            ))}
          </View>
        </Fila>
      )}
    </Tarjeta>
  );
}

/** Barras horizontales de colores. */
function Barras({ titulo, filas, texto }: { titulo: string; filas: { n: string; v: number }[]; texto: (v: number) => string }) {
  const max = Math.max(1, ...filas.map((f) => f.v));
  return (
    <Tarjeta>
      <Txt b t={16}>{titulo}</Txt>
      {filas.length === 0 && <Txt c={C.suave}>Sin datos</Txt>}
      {filas.map((f, i) => (
        <View key={i} style={{ gap: 4 }}>
          <Fila><Txt t={13} style={{ flex: 1 }} numberOfLines={1}>{f.n}</Txt><Txt t={13} b>{texto(f.v)}</Txt></Fila>
          <View style={{ height: 10, borderRadius: 5, backgroundColor: C.fondo }}>
            <View style={{ height: 10, borderRadius: 5, backgroundColor: COLORES[i % COLORES.length], width: `${Math.max(2, (f.v / max) * 100)}%` }} />
          </View>
        </View>
      ))}
    </Tarjeta>
  );
}

export function Reportes() {
  const { tienda } = useAuth();
  const [ver, setVer] = useState<'ventas' | 'stock'>('ventas');
  const [tipo, setTipo] = useState<'' | 'ENTRADA' | 'SALIDA'>('');
  const [f, setF] = useState<{ dateFilterType: string; specificDate?: string; startDate?: string; endDate?: string }>({ dateFilterType: 'thisMonth' });
  const { datos: r, cargando, error, cargar } = useCargar<any>(() => {
    const { dateFilterType, ...extra } = f;
    const p = { filterType: PERIODO[dateFilterType] ?? dateFilterType, ...extra };
    return ver === 'ventas' ? reportes.completo(tienda, p) : reportes.stock(tienda, { ...p, ...(tipo ? { tipo } : {}) });
  }, [tienda, f, ver, tipo], ['nueva-venta', 'venta-anulada']);

  const resumen = r?.resumen;
  const movs: any[] = r?.movimientos ?? [];
  const entradas = movs.filter((m) => num(m.cantidad) > 0).reduce((s, m) => s + num(m.cantidad), 0);
  const salidas = movs.filter((m) => num(m.cantidad) < 0).reduce((s, m) => s - num(m.cantidad), 0);

  return (
    <Pantalla refrescando={cargando && !!r} onRefrescar={cargar}>
      {/* Filtros arriba y juntos: qué ver y de qué periodo. */}
      <Tarjeta style={{ gap: 10 }}>
        <Segmentos opciones={[{ v: 'ventas', t: 'Ventas' }, { v: 'stock', t: 'Stock' }]} valor={ver} onChange={setVer} />
        <FiltroPeriodo onChange={setF} inicial="thisMonth" compacto permitidos={['today', 'yesterday', 'thisWeek', 'thisMonth', 'specific', 'range']} />
        {ver === 'stock' && (
          <Segmentos<'' | 'ENTRADA' | 'SALIDA'> opciones={[{ v: '', t: 'Todos' }, { v: 'ENTRADA', t: 'Entradas' }, { v: 'SALIDA', t: 'Salidas' }]} valor={tipo} onChange={setTipo} />
        )}
      </Tarjeta>
      {!!error && <ErrorCaja texto={error} onReintentar={cargar} />}
      {!r && cargando && <Cargando />}

      {ver === 'ventas' && resumen && (
        <>
          <Indicadores items={[
            { t: 'Total vendido', v: bs(resumen.total_ventas), c: C.primario },
            { t: 'Ventas', v: String(num(resumen.cantidad_ventas)) },
            { t: 'Ticket promedio', v: bs(num(resumen.cantidad_ventas) ? num(resumen.total_ventas) / num(resumen.cantidad_ventas) : 0) },
            { t: 'Clientes atendidos', v: String(num(resumen.clientes_atendidos)) },
          ]} />
          <GraficoArea titulo="Ventas por mes" puntos={(r.ventas_por_mes ?? []).map((x: any) => ({ n: String(x.mes).slice(0, 3), v: num(x.ventas) }))} />
          <GraficoDona titulo="Métodos de pago" partes={(r.ventas_por_metodo_pago ?? []).map((x: any) => ({ n: x.name, v: num(x.value) })).filter((p: { v: number }) => p.v > 0)} texto={String} />
          <Barras titulo="Por categoría" filas={(r.ventas_por_categoria ?? []).map((x: any) => ({ n: x.nombre_categoria, v: num(x.total_venta) }))} texto={bs} />
          <Barras titulo="Más vendidos" filas={(r.productos_mas_vendidos ?? []).slice(0, 6).map((x: any) => ({ n: x.nombre, v: num(x.cantidad_vendida) }))} texto={String} />
          <Barras titulo="Menos vendidos" filas={(r.productos_menos_vendidos ?? []).slice(0, 6).map((x: any) => ({ n: x.nombre, v: num(x.cantidad_vendida) }))} texto={String} />
          <Tarjeta>
            <Txt b t={16}>Clientes frecuentes</Txt>
            {(r.clientes_frecuentes ?? []).length === 0 && <Txt c={C.suave}>Sin datos</Txt>}
            {(r.clientes_frecuentes ?? []).map((x: any, i: number) => (
              <Fila key={i}><Txt t={14} style={{ flex: 1 }} numberOfLines={1}>{x.nombre}</Txt><Chip texto={`${x.visitas} visitas`} tono="azul" /></Fila>
            ))}
          </Tarjeta>
        </>
      )}

      {ver === 'stock' && r && (
        <>
          <Indicadores items={[
            { t: 'Entradas', v: `+${entradas}`, c: C.verde },
            { t: 'Salidas', v: `−${salidas}`, c: C.rojo },
          ]} />
          {movs.map((m) => (
            <Tarjeta key={m.id}>
              <Fila><Txt b style={{ flex: 1 }} numberOfLines={2}>{m.producto}</Txt><Txt b c={num(m.cantidad) < 0 ? C.rojo : C.verde}>{num(m.cantidad) > 0 ? '+' : ''}{m.cantidad}</Txt></Fila>
              <Fila style={{ flexWrap: 'wrap', gap: 6 }}>
                <Chip texto={m.motivo || 'AJUSTE'} tono={num(m.cantidad) < 0 ? 'rojo' : 'verde'} />
                {!!m.codigoPedido && <Chip texto={m.codigoPedido} />}
              </Fila>
              <Txt t={13} c={C.suave}>{m.stockAnterior} → {m.stockNuevo} · {m.sucursal} · @{m.usuario} · {fechaHora(m.fecha)}</Txt>
            </Tarjeta>
          ))}
          {movs.length === 0 && <Vacio texto="Sin movimientos en este periodo" />}
        </>
      )}
      {ver === 'ventas' && r && !resumen && <Dato k="Sin datos" v="" />}
    </Pantalla>
  );
}
