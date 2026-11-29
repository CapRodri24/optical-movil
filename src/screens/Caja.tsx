import { useState } from 'react';
import { TiendaRequerida } from '../components/negocio';
import { Boton, Campo, Chip, confirmar, Dato, Fila, FiltroPeriodo, Hoja, Lista, Pantalla, Tarjeta, Txt } from '../components/ui';
import { C } from '../config';
import { useAuth } from '../context/Auth';
import { caja as api } from '../lib/api';
import { sincronizar } from '../lib/avisos';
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
  const { ocupado, ejecutar } = useAccion();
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
    : modo === 'cerrar' ? (monto.trim() === '' ? 'Cuenta el efectivo e ingrésalo' : centavos(n) !== centavos(total) ? `No coincide con el total de ${bs(total)}` : null)
    : n <= 0 ? 'Ingresa un monto mayor a 0' : modo === 'egreso' && centavos(n) > centavos(total) ? `Saldo insuficiente: ${bs(total)}` : !desc.trim() ? 'Escribe la descripción' : null;
  const abrir = (m: Modo) => { setMonto(''); setDesc(''); setModo(m); };
  const enviar = async () => {
    if (!modo || err) return;
    if (modo === 'cerrar' && !(await confirmar('Cerrar caja', 'No se podrán registrar ventas ni cobros hasta abrirla de nuevo.', 'Cerrar'))) return;
    const ok = await ejecutar(() => (modo === 'abrir' ? api.abrir(tienda, n) : modo === 'cerrar' ? api.cerrar(tienda, n) : api.mover(tienda, modo, n, desc.trim())), `${TIT[modo]}: listo`);
    if (ok) { setModo(null); void cargar(); refrescarAvisos(); }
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
        {modo === 'cerrar' && <Dato k="Total según el sistema" v={bs(total)} b />}
        <Campo label="Monto (Bs)" keyboardType="decimal-pad" value={monto} onChangeText={setMonto} error={monto ? err : null} />
        {(modo === 'ingreso' || modo === 'egreso') && <Campo label="Descripción" value={desc} onChangeText={setDesc} maxLength={200} />}
      </Hoja>
    </>
  );
}
