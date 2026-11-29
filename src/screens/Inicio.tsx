import { View } from 'react-native';
import { Boton, Cargando, Chip, Dato, ErrorCaja, Fila, Ico, Nota, Pantalla, Tarjeta, Txt, type Icono } from '../components/ui';
import { C } from '../config';
import { useAuth } from '../context/Auth';
import { entregas, inicio, pagos } from '../lib/api';
import { bs, soloFecha } from '../lib/formato';
import { useCargar } from '../lib/hooks';
import { irTab, navRef, type Rutas } from '../navigation/rutas';

export function Inicio() {
  const { usuario, tienda, puede } = useAuth();
  const verE = puede('entregas');
  const verP = puede('pagos');
  const { datos, cargando, error, cargar } = useCargar(async () => {
    const [stats, variacion, meta, e, p] = await Promise.all([
      inicio.stats(), inicio.variacion(), inicio.meta(),
      verE ? entregas.stats(tienda) : null, verP ? pagos.stats(tienda) : null,
    ]);
    const filas = stats.filter((s) => tienda === 'todas' || String(s.id_tienda) === tienda).map((s) => ({
      ...s, variacion: variacion.find((v) => v.id_tienda === s.id_tienda), meta: meta.find((m) => m.id_tienda === s.id_tienda),
    }));
    return { filas, e, p };
  }, [tienda, verE, verP], ['nueva-venta', 'venta-anulada', 'pago-pendiente-actualizado', 'entrega-pendiente-actualizada']);

  const porVencer = usuario?.rol === 'Administrador'
    ? usuario.tiendas.filter((t) => t.fechaPago && new Date(t.fechaPago).getTime() - Date.now() < 5 * 86_400_000) : [];
  const ir = (r: keyof Rutas) => navRef.navigate(r as any);
  const total = datos?.filas.reduce((s, f) => s + f.ventasHoy, 0) ?? 0;
  const bajos = datos?.filas.reduce((s, f) => s + f.productosBajoStock, 0) ?? 0;
  const acceso = (i: Icono, t: string, v: string, r: keyof Rutas, tono: string) => (
    <Tarjeta style={{ flex: 1, minWidth: '45%' }} onPress={() => ir(r)}><Fila><Ico n={i} c={tono} /><Txt t={13} c={C.suave} style={{ flex: 1 }}>{t}</Txt></Fila><Txt t={20} b>{v}</Txt></Tarjeta>
  );

  return (
    <Pantalla refrescando={cargando && !!datos} onRefrescar={cargar}>
      <Txt t={22} b>Hola, {usuario?.nombre}</Txt>
      {porVencer.map((t) => <Nota key={t.id} tono={new Date(t.fechaPago!).getTime() < Date.now() ? 'rojo' : 'ambar'}>Pago del sistema de {t.nombre}: {soloFecha(t.fechaPago)}</Nota>)}
      {puede('ventas') && <Boton titulo="Nueva venta" icono="cart-plus" onPress={() => irTab('TabVenta')} />}
      {!!error && <ErrorCaja texto={error} onReintentar={cargar} />}
      {!datos && cargando && <Cargando />}
      {datos && (
        <>
          <Tarjeta style={{ backgroundColor: C.primario, borderColor: C.primario }}><Txt c={C.blanco}>Ventas de hoy</Txt><Txt t={32} b c={C.blanco}>{bs(total)}</Txt></Tarjeta>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            {datos.e && acceso('package-variant-closed', 'Entregas pendientes', String(datos.e.pendientes), 'Entregas', C.ambar)}
            {datos.p && acceso('cash-clock', 'Por cobrar', bs(datos.p.saldoTotal), 'Pagos', C.rojo)}
            {puede('materiales') && acceso('alert', 'Productos con stock bajo', String(bajos), 'Materiales', C.ambar)}
            {puede('historial') && acceso('history', 'Historial', 'Ver ventas', 'Historial', C.azul)}
          </View>
          {datos.filas.map((f) => (
            <Tarjeta key={f.id_tienda}>
              <Fila style={{ justifyContent: 'space-between' }}><Txt b t={16} style={{ flex: 1 }}>{f.nombre_tienda}</Txt><Chip texto={f.cajaAbierta ? 'Caja abierta' : 'Caja cerrada'} tono={f.cajaAbierta ? 'verde' : 'rojo'} /></Fila>
              <Dato k="Hoy" v={bs(f.ventasHoy)} b />
              <Dato k="Ayer" v={bs(f.ventasAyer)} />
              {f.variacion && <Dato k="Variación" v={`${f.variacion.porcentaje >= 0 ? '+' : ''}${Number(f.variacion.porcentaje).toFixed(0)} %`} c={f.variacion.esPositivo ? C.verde : C.rojo} />}
              {f.meta && <Dato k="Lentes vendidos" v={`${f.meta.actual} de ${f.meta.meta}`} />}
              <Dato k="Última venta" v={f.ultimaVenta} />
            </Tarjeta>
          ))}
        </>
      )}
    </Pantalla>
  );
}
