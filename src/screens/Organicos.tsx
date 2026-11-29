import { useState } from 'react';
import { Boton, BotonIco, Buscador, Campo, Chip, confirmar, Dato, Fila, Lista, Pantalla, Segmentos, Tarjeta, Txt } from '../components/ui';
import { C } from '../config';
import { useAuth } from '../context/Auth';
import { organicos } from '../lib/api';
import { bs, normalizar, numero } from '../lib/formato';
import { useAccion, useCargar, useSalidaSegura } from '../lib/hooks';
import type { Organico } from '../lib/tipos';
import { navRef, type P } from '../navigation/rutas';

type Tipo = Organico['tipo'];
const TIPOS: { v: Tipo; t: string }[] = [{ v: 'Monofocal', t: 'Monofocal' }, { v: 'Bifocal', t: 'Bifocal' }, { v: 'Multifocal', t: 'Multifocal' }];

export function Organicos() {
  const { negocioId } = useAuth();
  const { ocupado, ejecutar } = useAccion();
  const [q, setQ] = useState('');
  const [tipo, setTipo] = useState<Tipo | ''>('');
  const { datos, cargando, error, cargar } = useCargar(() => organicos.lista(negocioId), [negocioId]);
  return (
    <Lista datos={(datos ?? []).filter((o) => normalizar(o.nombre).includes(normalizar(q)) && (!tipo || o.tipo === tipo))} id={(o) => o.id} cargando={cargando} error={error} onRefrescar={cargar} vacio="No hay orgánicos"
      cabecera={<><Boton titulo="Nuevo orgánico" icono="plus" onPress={() => navRef.navigate('OrganicoForm', {})} /><Buscador valor={q} onChange={setQ} placeholder="Nombre" /><Segmentos<Tipo | ''> opciones={[{ v: '', t: 'Todos' }, ...TIPOS]} valor={tipo} onChange={setTipo} /></>}
      render={(o) => (
        <Tarjeta>
          <Fila><Txt b style={{ flex: 1 }}>{o.nombre}</Txt><Chip texto={o.tipo} tono="azul" /></Fila>
          {o.rangos.map((r) => <Dato key={r.id} k={`${r.esferaInicio} a ${r.esferaFin}`} v={`${bs(r.precioCompra)} → ${bs(r.precioVenta)}`} />)}
          <Fila>
            <Boton chico tipo="borde" titulo="Editar" style={{ flex: 1 }} onPress={() => navRef.navigate('OrganicoForm', { organico: o })} />
            <Boton chico tipo="peligro" titulo="Eliminar" style={{ flex: 1 }} off={ocupado} onPress={async () => {
              if (await confirmar('Eliminar orgánico', `¿Eliminar "${o.nombre}"?`, 'Eliminar', true)) if (await ejecutar(() => organicos.borrar(o.id), 'Orgánico eliminado')) void cargar();
            }} />
          </Fila>
        </Tarjeta>
      )} />
  );
}

export function OrganicoForm({ route }: P<'OrganicoForm'>) {
  const o = route.params?.organico;
  const { ocupado, ejecutar } = useAccion();
  const [ini] = useState(() => ({
    nombre: o?.nombre ?? '', tipo: (o?.tipo ?? '') as Tipo | '',
    r: o ? o.rangos.map((x) => ({ i: String(x.esferaInicio), f: String(x.esferaFin), c: String(x.precioCompra), v: String(x.precioVenta) })) : [{ i: '', f: '', c: '', v: '' }],
  }));
  const [f, setF] = useState(ini);
  const [ver, setVer] = useState(false);
  const salir = useSalidaSegura(JSON.stringify(f) !== JSON.stringify(ini));
  const r = f.r.map((x) => ({ esferaInicio: numero(x.i), esferaFin: numero(x.f), precioCompra: numero(x.c), precioVenta: numero(x.v) }));
  const orden = [...r].sort((a, b) => a.esferaInicio - b.esferaInicio);
  const cuarto = (n: number) => n >= 0 && n <= 15 && Number.isInteger(n * 4);
  const err =
    !f.nombre.trim() ? 'Escribe el nombre' : !f.tipo ? 'Elige el tipo' : f.r.some((x) => !x.i.trim() || !x.f.trim()) ? 'Completa el inicio y fin de cada rango' : !r.length ? 'Agrega al menos un rango'
    : r.some((x) => !cuarto(x.esferaInicio) || !cuarto(x.esferaFin)) ? 'Los rangos van de 0 a 15, en pasos de 0.25'
    : r.some((x) => x.esferaFin < x.esferaInicio) ? 'El fin debe ser mayor o igual al inicio'
    : r.some((x) => x.precioVenta <= 0 || x.precioCompra < 0) ? 'Revisa los precios'
    : orden.some((x, i) => i > 0 && x.esferaInicio <= orden[i - 1].esferaFin) ? 'Hay rangos que se superponen' : null;
  const guardar = () => { setVer(true); if (!err) void ejecutar(() => organicos.guardar(o?.id, { nombre: f.nombre.trim(), tipo: f.tipo, rangos: orden }), 'Orgánico guardado').then((ok) => ok && salir()); };
  const poner = (i: number, x: object) => setF((y) => ({ ...y, r: y.r.map((z, k) => (k === i ? { ...z, ...x } : z)) }));
  return (
    <Pantalla pie={<>{ver && !!err && <Txt t={13} c={C.rojo}>{err}</Txt>}<Boton titulo="Guardar" icono="content-save" onPress={guardar} cargando={ocupado} /></>}>
      <Campo label="Nombre" value={f.nombre} onChangeText={(nombre) => setF((y) => ({ ...y, nombre }))} maxLength={100} />
      <Segmentos<Tipo | ''> opciones={TIPOS} valor={f.tipo} onChange={(tipo) => setF((y) => ({ ...y, tipo }))} />
      {f.r.map((x, i) => (
        <Tarjeta key={i}>
          <Fila><Txt b style={{ flex: 1 }}>Rango {i + 1}</Txt><BotonIco n="delete" etiqueta="Quitar rango" c={C.rojo} onPress={() => setF((y) => ({ ...y, r: y.r.filter((_, k) => k !== i) }))} /></Fila>
          <Fila><Campo label="Desde" style={{ flex: 1 }} keyboardType="decimal-pad" value={x.i} onChangeText={(v) => poner(i, { i: v })} /><Campo label="Hasta" style={{ flex: 1 }} keyboardType="decimal-pad" value={x.f} onChangeText={(v) => poner(i, { f: v })} /></Fila>
          <Fila><Campo label="Compra (Bs)" style={{ flex: 1 }} keyboardType="decimal-pad" value={x.c} onChangeText={(v) => poner(i, { c: v })} /><Campo label="Venta (Bs)" style={{ flex: 1 }} keyboardType="decimal-pad" value={x.v} onChangeText={(v) => poner(i, { v })} /></Fila>
        </Tarjeta>
      ))}
      <Boton tipo="borde" titulo="Agregar rango" icono="plus" onPress={() => setF((y) => ({ ...y, r: [...y.r, { i: '', f: '', c: '', v: '' }] }))} />
    </Pantalla>
  );
}
