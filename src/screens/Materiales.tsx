import { useState } from 'react';
import { Boton, Buscador, Campo, Chip, confirmar, Dato, ErrorCaja, Fila, Interruptor, Lista, Nota, Pantalla, Segmentos, Selector, Tarjeta, Txt } from '../components/ui';
import { C } from '../config';
import { useAuth } from '../context/Auth';
import { materiales } from '../lib/api';
import { bs, normalizar, numero } from '../lib/formato';
import { useAccion, useCargar, useSalidaSegura } from '../lib/hooks';
import type { Material } from '../lib/tipos';
import { navRef, type P } from '../navigation/rutas';

const controla = (m: Material, t: string) => m.stockPorTienda[t] !== null && m.stockPorTienda[t] !== undefined;
const bajo = (m: Material, t: string) => controla(m, t) && Number(m.stockPorTienda[t]) < Number(m.stockMinimo[t] ?? 0);

export function Materiales() {
  const { negocioId, tienda, usuario } = useAuth();
  const { ocupado, ejecutar } = useAccion();
  const [q, setQ] = useState('');
  const [tipo, setTipo] = useState('');
  const [soloBajo, setSoloBajo] = useState(false);
  const { datos, cargando, error, cargar } = useCargar(async () => {
    const [l, t] = await Promise.all([materiales.lista(negocioId), materiales.tipos(negocioId)]);
    return { l, t };
  }, [negocioId], ['nueva-venta', 'venta-anulada']);
  const tiendas = (usuario?.tiendas ?? []).filter((t) => tienda === 'todas' || t.id === tienda);
  const b = normalizar(q);
  const lista = (datos?.l ?? []).filter((m) => (!b || normalizar(`${m.nombre} ${m.codigo ?? ''}`).includes(b)) && (!tipo || m.tipo === tipo) && (!soloBajo || tiendas.some((t) => bajo(m, t.id))));
  return (
    <Lista datos={lista} id={(m) => String(m.id)} cargando={cargando} error={error} onRefrescar={cargar} vacio="No hay productos con estos filtros"
      cabecera={
        <>
          <Fila><Boton chico titulo="Nuevo" icono="plus" style={{ flex: 1 }} onPress={() => navRef.navigate('MaterialForm', {})} /><Boton chico tipo="borde" titulo="Tipos" icono="shape" style={{ flex: 1 }} onPress={() => navRef.navigate('Catalogo', { cual: 'materiales' })} /></Fila>
          <Buscador valor={q} onChange={setQ} placeholder="Nombre o código" />
          <Segmentos opciones={[{ v: '', t: 'Todos' }, ...(datos?.t ?? []).map((t) => ({ v: t.nombre, t: t.nombre }))]} valor={tipo} onChange={setTipo} />
          <Interruptor label="Solo stock bajo" valor={soloBajo} onChange={setSoloBajo} />
        </>
      }
      render={(m) => (
        <Tarjeta>
          <Fila><Txt b style={{ flex: 1 }}>{m.nombre}</Txt><Chip texto={m.tipo} tono="azul" /></Fila>
          <Dato k={m.codigo || 'Sin código'} v={bs(m.precioVenta)} b />
          {tiendas.map((t) => <Dato key={t.id} k={t.nombre} v={controla(m, t.id) ? `${m.stockPorTienda[t.id]} (mín. ${m.stockMinimo[t.id] ?? 0})` : 'Sin control'} c={bajo(m, t.id) ? C.rojo : C.suave} />)}
          <Fila>
            <Boton chico tipo="borde" titulo="Stock" style={{ flex: 1 }} onPress={() => navRef.navigate('Stock', { material: m })} />
            <Boton chico tipo="borde" titulo="Editar" style={{ flex: 1 }} onPress={() => navRef.navigate('MaterialForm', { material: m })} />
            <Boton chico tipo="peligro" titulo="Borrar" style={{ flex: 1 }} off={ocupado} onPress={async () => {
              if (await confirmar('Eliminar producto', `¿Eliminar "${m.nombre}"?`, 'Eliminar', true)) if (await ejecutar(() => materiales.borrar(m.id, negocioId), 'Producto eliminado')) void cargar();
            }} />
          </Fila>
        </Tarjeta>
      )} />
  );
}

export function MaterialForm({ route }: P<'MaterialForm'>) {
  const m = route.params?.material;
  const { negocioId, usuario } = useAuth();
  const { ocupado, ejecutar } = useAccion();
  const tiendas = usuario?.tiendas ?? [];
  const [ini] = useState(() => ({
    nombre: m?.nombre ?? '', tipo: m?.tipo ?? '', codigo: m?.codigo ?? '', compra: m ? String(Number(m.precioCompra)) : '', venta: m ? String(Number(m.precioVenta)) : '',
    t: Object.fromEntries(tiendas.map((x) => [x.id, { on: m ? controla(m, x.id) : false, stock: String(m?.stockPorTienda[x.id] ?? ''), min: m && controla(m, x.id) ? String(m.stockMinimo[x.id] ?? '') : '' }])) as Record<string, { on: boolean; stock: string; min: string }>,
  }));
  const [f, setF] = useState(ini);
  const [ver, setVer] = useState(false);
  const salir = useSalidaSegura(JSON.stringify(f) !== JSON.stringify(ini));
  const tipos = useCargar(() => materiales.tipos(negocioId), [negocioId]);
  const set = (x: Partial<typeof ini>) => setF((y) => ({ ...y, ...x }));
  const setT = (id: string, x: object) => setF((y) => ({ ...y, t: { ...y.t, [id]: { ...y.t[id], ...x } } }));
  const entero = (v: string) => /^\d+$/.test(v);
  const err = { nombre: f.nombre.trim() ? null : 'Requerido', tipo: f.tipo ? null : 'Requerido', compra: numero(f.compra) >= 0 ? null : 'Inválido', venta: numero(f.venta) > 0 ? null : 'Debe ser mayor a 0' };
  const guardar = () => {
    setVer(true);
    if (Object.values(err).some(Boolean) || Object.values(f.t).some((x) => x.on && (!entero(x.stock) || !entero(x.min)))) return;
    // Las tiendas que este usuario no administra conservan su stock tal cual.
    const stock: Record<string, number | null> = { ...(m?.stockPorTienda ?? {}) };
    const min: Record<string, number> = Object.fromEntries(Object.entries(m?.stockMinimo ?? {}).map(([k, v]) => [k, Number(v ?? 0)]));
    for (const [id, x] of Object.entries(f.t)) { stock[id] = x.on ? Number(x.stock) : null; min[id] = x.on ? Number(x.min) : 0; }
    const d = { nombre: f.nombre.trim(), tipo: f.tipo, codigo: f.codigo.trim() || null, precioCompra: numero(f.compra), precioVenta: numero(f.venta), stockPorTienda: stock, stockMinimoPorTienda: min, tiendasSeleccionadas: Object.keys(stock) };
    void ejecutar(() => materiales.guardar(m?.id, d, negocioId), 'Producto guardado').then((ok) => ok && salir());
  };
  return (
    <Pantalla pie={<Boton titulo="Guardar" icono="content-save" onPress={guardar} cargando={ocupado} />}>
      <Campo label="Nombre" value={f.nombre} onChangeText={(nombre) => set({ nombre })} error={ver ? err.nombre : null} maxLength={100} />
      {!!tipos.error && <ErrorCaja texto={tipos.error} onReintentar={tipos.cargar} />}
      <Selector label="Tipo" valor={f.tipo} opciones={(tipos.datos ?? []).map((t) => ({ v: t.nombre, t: t.nombre }))} onChange={(tipo) => set({ tipo })} error={ver ? err.tipo : null} off={!tipos.datos} />
      <Campo label="Código (opcional)" value={f.codigo} onChangeText={(codigo) => set({ codigo })} maxLength={50} />
      <Fila style={{ alignItems: 'flex-start' }}>
        <Campo label="Precio de compra" style={{ flex: 1 }} keyboardType="decimal-pad" value={f.compra} onChangeText={(compra) => set({ compra })} error={ver ? err.compra : null} />
        <Campo label="Precio de venta" style={{ flex: 1 }} keyboardType="decimal-pad" value={f.venta} onChangeText={(venta) => set({ venta })} error={ver ? err.venta : null} />
      </Fila>
      {tiendas.map((t) => (
        <Tarjeta key={t.id}>
          <Interruptor label={t.nombre} ayuda="Controlar stock" valor={f.t[t.id].on} onChange={(on) => setT(t.id, { on })} />
          {f.t[t.id].on && (
            <Fila style={{ alignItems: 'flex-start' }}>
              <Campo label="Stock" style={{ flex: 1 }} keyboardType="number-pad" value={f.t[t.id].stock} onChangeText={(stock) => setT(t.id, { stock })} error={ver && !entero(f.t[t.id].stock) ? 'Entero' : null} />
              <Campo label="Mínimo" style={{ flex: 1 }} keyboardType="number-pad" value={f.t[t.id].min} onChangeText={(min) => setT(t.id, { min })} error={ver && !entero(f.t[t.id].min) ? 'Entero' : null} />
            </Fila>
          )}
        </Tarjeta>
      ))}
    </Pantalla>
  );
}

export function Stock({ route }: P<'Stock'>) {
  const m = route.params.material;
  const { negocioId, usuario } = useAuth();
  const { ocupado, ejecutar } = useAccion();
  const tiendas = usuario?.tiendas ?? [];
  const conControl = tiendas.filter((t) => controla(m, t.id));
  const transferible = usuario?.rol === 'Administrador' && conControl.length > 0 && tiendas.length > 1;
  const [modo, setModo] = useState<'' | 'sumar' | 'mover'>(transferible ? '' : 'sumar');
  const [origen, setOrigen] = useState('');
  const [destino, setDestino] = useState('');
  const [cant, setCant] = useState('');
  const salir = useSalidaSegura(!!cant);
  const n = /^\d+$/.test(cant) ? Number(cant) : 0;
  const hay = Number(m.stockPorTienda[origen] ?? 0);
  const err = !modo ? 'Elige qué quieres hacer' : !origen ? 'Elige la tienda' : n <= 0 ? 'Cantidad entera mayor a 0' : modo === 'mover' ? (!destino ? 'Elige el destino' : destino === origen ? 'Deben ser distintas' : n > hay ? `Solo hay ${hay}` : null) : null;
  const guardar = () => void ejecutar(() => (modo === 'sumar' ? materiales.sumar(m.id, origen, n, negocioId) : materiales.transferir(m.id, origen, destino, n, negocioId)), 'Stock actualizado').then((ok) => ok && salir());
  const op = (l: typeof tiendas) => l.map((t) => ({ v: t.id, t: t.nombre, d: controla(m, t.id) ? `Stock: ${m.stockPorTienda[t.id]}` : 'Sin control de stock' }));
  return (
    <Pantalla pie={<>{!!err && !!cant && <Txt t={13} c={C.rojo}>{err}</Txt>}<Boton titulo="Confirmar" onPress={guardar} off={!!err} cargando={ocupado} /></>}>
      <Txt b t={18}>{m.nombre}</Txt>
      {conControl.length === 0 && <Nota>Este producto no controla stock en tus tiendas. Actívalo al editarlo.</Nota>}
      {transferible && <Segmentos<'' | 'sumar' | 'mover'> opciones={[{ v: 'sumar', t: 'Agregar stock' }, { v: 'mover', t: 'Transferir' }]} valor={modo} onChange={setModo} />}
      {!!modo && <Selector label={modo === 'mover' ? 'Desde' : 'Tienda'} valor={origen} opciones={op(conControl)} onChange={setOrigen} />}
      {modo === 'mover' && <Selector label="Hacia" valor={destino} opciones={op(conControl.filter((t) => t.id !== origen))} onChange={setDestino} />}
      <Campo label="Cantidad" keyboardType="number-pad" value={cant} onChangeText={setCant} />
    </Pantalla>
  );
}
