import { useState } from 'react';
import { FormularioPago } from '../components/negocio';
import { Boton, Buscador, Campo, Cargando, Chip, confirmar, Dato, ErrorCaja, Fila, Hoja, Lista, Pantalla, Selector, Tarjeta, Txt, Vacio } from '../components/ui';
import { C } from '../config';
import { spider } from '../lib/api';
import { bs, fechaHora, normalizar, numero, soloFecha } from '../lib/formato';
import { useAccion, useCargar } from '../lib/hooks';
import { calcularPago, pagoInicial } from '../lib/pago';
import { PAISES, celularOk } from '../lib/telefono';
import type { Negocio, TiendaSpider } from '../lib/tipos';

export function ResumenSpider() {
  const { datos, cargando, error, cargar } = useCargar(async () => { const [s, i] = await Promise.all([spider.stats(), spider.ingresos()]); return { s, i }; }, []);
  return (
    <Pantalla refrescando={cargando && !!datos} onRefrescar={cargar}>
      {!!error && <ErrorCaja texto={error} onReintentar={cargar} />}{!datos && cargando && <Cargando />}
      {datos && (
        <>
          <Tarjeta><Dato k="Tiendas" v={datos.s.totalTiendas} b /><Dato k="Usuarios" v={datos.s.totalUsuarios} b /><Dato k="Ingresos" v={bs(datos.s.totalIngresos)} b /><Dato k="Solicitudes pendientes" v={datos.s.requestsPendientes} b c={datos.s.requestsPendientes ? C.rojo : undefined} /></Tarjeta>
          <Tarjeta><Txt b>Ingresos por mes</Txt>{datos.i.map((x) => <Dato key={x.mes} k={x.mes} v={bs(x.total)} />)}</Tarjeta>
        </>
      )}
    </Pantalla>
  );
}

type Modo = { m: 'limite' | 'precio' | 'pagar' | 'pagos'; n: Negocio; t: TiendaSpider } | { m: 'nueva'; n: Negocio; t?: undefined };
const TIT = { limite: 'Límite de usuarios', precio: 'Mensualidad', pagar: 'Registrar pago', pagos: 'Historial de pagos', nueva: 'Nueva tienda' };

export function Negocios() {
  const { ocupado, ejecutar } = useAccion();
  const [q, setQ] = useState('');
  const [modo, setModo] = useState<Modo | null>(null);
  const [v, setV] = useState('');
  const [f, setF] = useState({ nombre: '', ubicacion: '', pais: '+591', tel: '' });
  const [pago, setPago] = useState(pagoInicial());
  const { datos, cargando, error, cargar } = useCargar(() => spider.negocios(), []);
  const hist = useCargar(() => (modo?.m === 'pagos' ? spider.pagos(modo.t.id) : Promise.resolve([])), [modo]);
  const monto = modo?.t?.montoPago ?? 0;
  const pc = calcularPago(pago, monto);
  const abrir = (x: Modo) => {
    setV(x.m === 'limite' ? String(x.t.limiteUsuarios) : x.m === 'precio' ? String(x.t.montoPago) : '');
    setPago(pagoInicial(x.t?.montoPago ?? 0));
    setF({ nombre: '', ubicacion: '', pais: '+591', tel: '' });
    setModo(x);
  };
  const err = !modo ? null : modo.m === 'limite' ? (/^[1-9]\d*$/.test(v) ? null : 'Entero mayor a 0') : modo.m === 'precio' ? (numero(v) > 0 ? null : 'Monto mayor a 0')
    : modo.m === 'pagar' ? (pc.error ?? (pc.pago.monto !== monto ? `Debe pagarse la mensualidad completa: ${bs(monto)}` : null))
    : modo.m === 'nueva' ? (!f.nombre.trim() || !f.ubicacion.trim() ? 'Nombre y ubicación son requeridos' : !celularOk(f.pais, f.tel) ? 'Teléfono inválido' : null) : null;
  const guardar = async () => {
    if (!modo || err) return;
    if (modo.m === 'pagar' && !(await confirmar('Registrar pago', `${modo.t.nombre}: ${bs(pc.pago.monto)} (${pc.pago.metodo}). Se sumarán 30 días.`, 'Registrar'))) return;
    const admin = modo.n.usuarioId;
    const ok = await ejecutar(() => {
      switch (modo.m) {
        case 'limite': return spider.limite(modo.t.id, Number(v));
        case 'precio': return spider.precio(modo.t.id, numero(v));
        case 'pagar': {
          const { metodo, monto: m, detalleMixto: d } = pc.pago;
          return spider.pagar({ adminId: admin, storeId: modo.t.id, monto: m, metodo, pagoEfectivo: metodo === 'Efectivo' ? m : d?.efectivo ?? 0, pagoQR: metodo === 'QR' ? m : d?.qr ?? 0 });
        }
        default: return spider.crearTienda({ adminId: admin, nombre: f.nombre.trim(), ubicacion: f.ubicacion.trim(), telefono: f.tel, countryCode: f.pais });
      }
    }, 'Guardado');
    if (ok) { setModo(null); void cargar(); }
  };
  return (
    <>
      <Lista datos={(datos ?? []).filter((n) => normalizar(`${n.nombreNegocio} ${n.responsable} ${n.tiendas.map((t) => t.nombre).join(' ')}`).includes(normalizar(q)))} id={(n) => n.id} cargando={cargando} error={error} onRefrescar={cargar} vacio="Sin negocios"
        cabecera={<Buscador valor={q} onChange={setQ} placeholder="Negocio, responsable o tienda" />}
        render={(n) => (
          <Tarjeta style={{ gap: 12 }}>
            <Txt b t={16}>{n.nombreNegocio}</Txt><Txt t={13} c={C.suave}>{n.responsable} · {n.telefono}</Txt>
            {n.tiendas.map((t) => (
              <Tarjeta key={t.id}>
                <Fila><Txt b style={{ flex: 1 }}>{t.nombre}</Txt>{!!t.estado && <Chip texto={t.estado} tono={t.estado === 'activo' ? 'verde' : 'rojo'} />}</Fila>
                <Dato k="Usuarios" v={`${t.usuarios} de ${t.limiteUsuarios}`} /><Dato k="Mensualidad" v={bs(t.montoPago)} /><Dato k="Próximo pago" v={soloFecha(t.proximoPago)} c={new Date(t.proximoPago).getTime() < Date.now() ? C.rojo : undefined} />
                <Fila style={{ flexWrap: 'wrap' }}>
                  <Boton chico tipo="borde" titulo="Límite" onPress={() => abrir({ m: 'limite', n, t })} /><Boton chico tipo="borde" titulo="Precio" onPress={() => abrir({ m: 'precio', n, t })} /><Boton chico tipo="borde" titulo="Pagos" onPress={() => abrir({ m: 'pagos', n, t })} />
                  {!!n.usuarioId && <Boton chico titulo="Cobrar" onPress={() => abrir({ m: 'pagar', n, t })} />}
                </Fila>
              </Tarjeta>
            ))}
            {!!n.usuarioId && <Boton chico tipo="borde" titulo="Agregar tienda" icono="store-plus" onPress={() => abrir({ m: 'nueva', n })} />}
          </Tarjeta>
        )} />
      <Hoja visible={!!modo} titulo={modo ? `${TIT[modo.m]}${modo.t ? ` · ${modo.t.nombre}` : ''}` : ''} onCerrar={() => setModo(null)} ocupado={ocupado} pie={modo?.m === 'pagos' ? undefined : <>{!!err && <Txt t={13} c={C.suave}>{err}</Txt>}<Boton titulo="Guardar" onPress={guardar} off={!!err} cargando={ocupado} /></>}>
        {(modo?.m === 'limite' || modo?.m === 'precio') && <Campo label={TIT[modo.m]} keyboardType={modo.m === 'limite' ? 'number-pad' : 'decimal-pad'} value={v} onChangeText={setV} />}
        {modo?.m === 'pagar' && <FormularioPago valor={pago} onChange={setPago} saldo={monto} />}
        {modo?.m === 'pagos' && (hist.cargando ? <Cargando /> : hist.error ? <ErrorCaja texto={hist.error} /> : hist.datos?.length ? hist.datos.map((p) => <Tarjeta key={p.id}><Dato k={fechaHora(p.fecha)} v={bs(p.monto)} b /><Txt t={13} c={C.suave}>{p.metodo}</Txt></Tarjeta>) : <Vacio texto="Sin pagos" />)}
        {modo?.m === 'nueva' && (
          <>
            <Campo label="Nombre" value={f.nombre} onChangeText={(nombre) => setF({ ...f, nombre })} /><Campo label="Ubicación" value={f.ubicacion} onChangeText={(ubicacion) => setF({ ...f, ubicacion })} />
            <Selector label="País" valor={f.pais} opciones={PAISES} onChange={(pais) => setF({ ...f, pais })} /><Campo label="Teléfono" keyboardType="phone-pad" value={f.tel} onChangeText={(x) => setF({ ...f, tel: x.replace(/\D/g, '') })} />
          </>
        )}
      </Hoja>
    </>
  );
}

export function Solicitudes() {
  const { ocupado, ejecutar } = useAccion();
  const { datos, cargando, error, cargar } = useCargar(() => spider.solicitudes(), []);
  return (
    <Lista datos={datos ?? []} id={(s) => s.id} cargando={cargando} error={error} onRefrescar={cargar} vacio="Sin solicitudes"
      render={(s) => (
        <Tarjeta>
          <Fila><Txt b style={{ flex: 1 }}>{s.tiendaNombre}</Txt><Chip texto={s.estado} tono={s.estado === 'aprobada' ? 'verde' : s.estado === 'rechazada' ? 'rojo' : 'ambar'} /></Fila>
          <Txt t={13} c={C.suave}>{s.adminName} · {s.tipo === 'mas_usuarios' ? `+${s.cantidadSolicitada ?? s.cantidadUsuarios} usuarios` : 'Nueva tienda'} · {soloFecha(s.fechaSolicitud)}</Txt>
          {s.estado === 'pendiente' && (
            <Fila>
              <Boton chico titulo="Aprobar" style={{ flex: 1 }} off={ocupado} onPress={async () => { if (await confirmar('Aprobar', `¿Aprobar la solicitud de ${s.adminName}?`, 'Aprobar')) if (await ejecutar(() => spider.aprobar(s.id, s.adminId), 'Aprobada')) void cargar(); }} />
              <Boton chico tipo="peligro" titulo="Rechazar" style={{ flex: 1 }} off={ocupado} onPress={async () => { if (await confirmar('Rechazar', `¿Rechazar la solicitud de ${s.adminName}?`, 'Rechazar', true)) if (await ejecutar(() => spider.rechazar(s.id), 'Rechazada')) void cargar(); }} />
            </Fila>
          )}
        </Tarjeta>
      )} />
  );
}
