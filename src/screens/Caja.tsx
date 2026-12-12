import { useState } from 'react';
import { TiendaRequerida } from '../components/negocio';
import { Boton, Campo, Chip, confirmar, Dato, Fila, FiltroPeriodo, Hoja, Lista, Nota, Pantalla, Segmentos, Tarjeta, Txt } from '../components/ui';
import { C } from '../config';
import { useAuth } from '../context/Auth';
import { caja as api } from '../lib/api';
import { sincronizar } from '../lib/avisos';
import { pdfArqueo } from '../lib/documentos';
import { bs, centavos, fechaHora, numero } from '../lib/formato';
import { useAccion, useCargar } from '../lib/hooks';

type Modo = 'abrir' | 'cerrar' | 'ingreso' | 'egreso';
const TIT: Record<Modo, string> = { abrir: 'Abrir caja', cerrar: 'Cerrar caja', ingreso: 'Registrar ingreso', egreso: 'Registrar egreso' };
const PERIODO: Record<string, string> = { thisWeek: 'week', thisMonth: 'month' };

export function Caja() {
  const { tienda, usuario } = useAuth();
  return tienda === 'todas' ? <Pantalla><Txt>La caja se maneja por tienda.</Txt><TiendaRequerida /></Pantalla> : <CajaTienda key={tienda} tienda={tienda} refrescarAvisos={() => { if (usuario) sincronizar(usuario).catch(() => undefined); }} />;
}

function CajaTienda({ tienda, refrescarAvisos }: { tienda: string; refrescarAvisos: () => void }) {
  const { tiendaNombre } = useAuth();
  const { ocupado, ejecutar } = useAccion();
  // Cierre del día: se cuenta el efectivo y queda el arqueo (uno por día).
  const [delDia, setDelDia] = useState(true);
  const [motivo, setMotivo] = useState('');
  const [arqueo, setArqueo] = useState<Awaited<ReturnType<typeof api.arqueo>> | null>(null);
  const [f, setF] = useState({ dateFilterType: 'today' } as { dateFilterType: string; specificDate?: string; startDate?: string; endDate?: string });
  const [modo, setModo] = useState<Modo | null>(null);
  const [monto, setMonto] = useState('');
  const [desc, setDesc] = useState('');
  const { datos, cargando, error, cargar } = useCargar(async () => {
    const { dateFilterType, ...extra } = f;
    const [estado, mov] = await Promise.all([api.estado(tienda), api.movimientos(tienda, PERIODO[dateFilterType] ?? dateFilterType, extra)]);
    return { estado, mov };
  }, [tienda, f], ['nueva-venta', 'venta-anulada', 'pago-pendiente-actualizado', 'caja-actualizada']);

  const abierta = datos?.estado.estado === 'abierta';
  const total = datos?.estado.total ?? 0;
  const n = numero(monto);
  const err =
    modo === 'abrir' ? (monto.trim() === '' || n < 0 ? 'Ingresa el monto inicial (puede ser 0)' : null)
    : modo === 'cerrar' && delDia ? (arqueo?.hecho ? 'El arqueo de hoy ya se hizo: cierra sin arqueo' : !arqueo ? 'Cargando el resumen del día…' : monto.trim() === '' ? 'Escribe el efectivo que entregas'
      : centavos(n + arqueo.arqueo.qr) !== centavos(arqueo.arqueo.saldoTotal) && !motivo.trim() ? 'Hay diferencia: escribe el motivo' : null)
    : modo === 'cerrar' ? (monto.trim() === '' ? 'Cuenta el efectivo e ingrésalo' : centavos(n) !== centavos(total) ? `No coincide con el total de ${bs(total)}` : null)
    : n <= 0 ? 'Ingresa un monto mayor a 0' : modo === 'egreso' && centavos(n) > centavos(total) ? `Saldo insuficiente: ${bs(total)}` : !desc.trim() ? 'Escribe la descripción' : null;
  const abrir = (m: Modo) => {
    setMonto(''); setDesc(''); setMotivo(''); setModo(m);
    if (m === 'cerrar') {
      setArqueo(null);
      api.arqueo(tienda).then((a) => { setArqueo(a); setDelDia(!a.hecho); }).catch(() => setDelDia(false));
    }
  };
  const enviar = async () => {
    if (!modo || err) return;
    if (modo === 'cerrar' && !(await confirmar('Cerrar caja', 'No se podrán registrar ventas ni cobros hasta abrirla de nuevo.', 'Cerrar'))) return;
    let hecho: { arqueo?: unknown } | undefined;
    const ok = await ejecutar(async () => {
      if (modo === 'cerrar' && delDia) hecho = await api.cerrarDelDia(tienda, n, motivo.trim());
      else await (modo === 'abrir' ? api.abrir(tienda, n) : modo === 'cerrar' ? api.cerrar(tienda, n) : api.mover(tienda, modo, n, desc.trim()));
    }, `${TIT[modo]}: listo`);
    if (ok) {
      setModo(null); void cargar(); refrescarAvisos();
      // El arqueo se comparte para imprimirlo o guardarlo.
      const a = (hecho as { arqueo?: Parameters<typeof pdfArqueo>[0] } | undefined)?.arqueo;
      if (a && (await confirmar('Arqueo guardado', '¿Compartir el arqueo en PDF para imprimirlo?', 'Compartir'))) void ejecutar(() => pdfArqueo(a, tienda, tiendaNombre));
    }
  };

  return (
    <>
      <Lista datos={datos?.mov.movimientos ?? []} id={(m) => m.idmovimiento_caja} cargando={cargando} error={error} onRefrescar={cargar} vacio="Sin movimientos en este periodo"
        cabecera={
          <>
            {datos && (
              <Tarjeta style={{ gap: 10 }}>
                <Fila style={{ justifyContent: 'space-between' }}><Txt c={C.suave}>Total en caja</Txt><Chip texto={abierta ? 'Abierta' : 'Cerrada'} tono={abierta ? 'verde' : 'rojo'} /></Fila>
                <Txt t={30} b>{bs(total)}</Txt>
                {abierta ? (
                  <>
                    <Fila><Boton chico style={{ flex: 1 }} titulo="Ingreso" icono="plus" onPress={() => abrir('ingreso')} /><Boton chico tipo="peligro" style={{ flex: 1 }} titulo="Egreso" icono="minus" onPress={() => abrir('egreso')} /></Fila>
                    <Boton chico tipo="borde" titulo="Cerrar caja" icono="lock" onPress={() => abrir('cerrar')} />
                  </>
                ) : <Boton titulo="Abrir caja" icono="lock-open" onPress={() => abrir('abrir')} />}
              </Tarjeta>
            )}
            <FiltroPeriodo onChange={setF} permitidos={['today', 'yesterday', 'thisWeek', 'thisMonth', 'specific', 'range']} />
            {['thisWeek', 'thisMonth'].includes(f.dateFilterType) && <Txt t={13} c={C.suave}>Últimos {f.dateFilterType === 'thisWeek' ? 7 : 30} días.</Txt>}
            {datos && <Tarjeta><Dato k="Ingresos" v={bs(datos.mov.totales.ingresos)} c={C.verde} b /><Dato k="Egresos" v={bs(datos.mov.totales.egresos)} c={C.rojo} b /></Tarjeta>}
          </>
        }
        render={(m) => (
          <Tarjeta>
            <Dato k={m.tipo[0].toUpperCase() + m.tipo.slice(1)} v={`${m.tipo === 'egreso' ? '−' : ''}${bs(m.monto)}`} c={m.tipo === 'egreso' ? C.rojo : m.tipo === 'ingreso' ? C.verde : C.texto} b />
            <Txt t={14}>{m.descripcion}{m.codigo_pedido ? ` · ${m.codigo_pedido}` : ''}</Txt><Txt t={13} c={C.suave}>{fechaHora(m.fecha)} · @{m.usuario_username}</Txt>
          </Tarjeta>
        )} />
      <Hoja visible={!!modo} titulo={modo ? TIT[modo] : ''} onCerrar={() => setModo(null)} ocupado={ocupado} pie={<Boton titulo="Confirmar" onPress={enviar} off={!!err} cargando={ocupado} />}>
        {modo === 'cerrar' && (
          <Segmentos opciones={[{ v: 'dia', t: 'Cierre del día' }, { v: 'simple', t: 'Sin arqueo' }]} valor={delDia ? 'dia' : 'simple'} onChange={(v) => setDelDia(v === 'dia')} />
        )}
        {modo === 'cerrar' && delDia && arqueo?.hecho && <Nota>El arqueo de hoy ya se hizo. Para volver a hacerlo, un administrador debe anularlo desde la web.</Nota>}
        {modo === 'cerrar' && delDia && arqueo && !arqueo.hecho && (
          <Tarjeta>
            {arqueo.arqueo.ingresos.filter((x) => x.monto > 0).map((x) => <Dato key={x.concepto} k={x.concepto} v={bs(x.monto)} />)}
            <Dato k="Total ingresos" v={bs(arqueo.arqueo.totalIngresos)} b />
            {arqueo.arqueo.egresos.map((x, k) => <Dato key={k} k={x.concepto} v={`− ${bs(x.monto)}`} c={C.rojo} />)}
            <Dato k="Saldo total" v={bs(arqueo.arqueo.saldoTotal)} b />
            <Dato k="QR" v={bs(arqueo.arqueo.qr)} />
            {monto.trim() !== '' && <Dato k="Diferencia" v={bs(n + arqueo.arqueo.qr - arqueo.arqueo.saldoTotal)} c={centavos(n + arqueo.arqueo.qr) === centavos(arqueo.arqueo.saldoTotal) ? C.verde : C.rojo} b />}
          </Tarjeta>
        )}
        {modo === 'cerrar' && !delDia && <Dato k="Total según el sistema" v={bs(total)} b />}
        <Campo label={modo === 'cerrar' && delDia ? 'Efectivo que entregas (Bs)' : 'Monto (Bs)'} keyboardType="decimal-pad" value={monto} onChangeText={setMonto} error={monto ? err : null} />
        {modo === 'cerrar' && delDia && arqueo && !arqueo.hecho && monto.trim() !== '' && centavos(n + arqueo.arqueo.qr) !== centavos(arqueo.arqueo.saldoTotal) && (
          <Campo label="Motivo de la diferencia" value={motivo} onChangeText={setMotivo} maxLength={200} />
        )}
        {(modo === 'ingreso' || modo === 'egreso') && <Campo label="Descripción" value={desc} onChangeText={setDesc} maxLength={200} />}
      </Hoja>
    </>
  );
}
