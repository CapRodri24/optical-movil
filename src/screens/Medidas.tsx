import { useLayoutEffect, useState } from 'react';
import { EditorMedidas, filtrarClientes, nombreDe } from '../components/negocio';
import { Boton, Buscador, Campo, Lista, Nota, Pantalla, Tarjeta, Txt } from '../components/ui';
import { C } from '../config';
import { useAuth } from '../context/Auth';
import { clientes, medidas } from '../lib/api';
import { useAccion, useCargar, useSalidaSegura } from '../lib/hooks';
import { medidasVacias, medidasValidas, normalizarMedidas, tieneLejos } from '../lib/optica';
import type { Medidas as TMedidas } from '../lib/tipos';
import { navRef, type P } from '../navigation/rutas';

export function Medidas() {
  const { negocioId } = useAuth();
  const [q, setQ] = useState('');
  const { datos, cargando, error, cargar } = useCargar(() => clientes.lista(negocioId), [negocioId]);
  return (
    <Lista datos={filtrarClientes(datos ?? [], q)} id={(c) => c.id} cargando={cargando} error={error} onRefrescar={cargar} vacio="No hay clientes con esa búsqueda"
      cabecera={<><Txt b t={18}>¿A quién vas a medir?</Txt><Buscador valor={q} onChange={setQ} placeholder="Nombre, carnet o celular" /><Boton tipo="borde" titulo="Nuevo cliente" icono="account-plus" onPress={() => navRef.navigate('ClienteForm', {})} /></>}
      render={(c) => <Tarjeta onPress={() => navRef.navigate('Cliente', { id: c.id })}><Txt b>{nombreDe(c)}</Txt><Txt t={13} c={C.suave}>CI {c.carnet} · {c.celular}</Txt></Tarjeta>} />
  );
}

export function MedidaForm({ route, navigation }: P<'MedidaForm'>) {
  const { clienteId, nombre, medida } = route.params;
  const { ocupado, ejecutar } = useAccion();
  const [ini] = useState<{ m: TMedidas; nota: string }>(() => ({
    m: medida ? { lejosDerecho: medida.lejosDerecho, lejosIzquierdo: medida.lejosIzquierdo, cercaDerecho: medida.cercaDerecho, cercaIzquierdo: medida.cercaIzquierdo, dip: medida.dip, add: medida.add } : medidasVacias(),
    nota: medida?.nota ?? '',
  }));
  const [m, setM] = useState(ini.m);
  const [nota, setNota] = useState(ini.nota);
  const salir = useSalidaSegura(JSON.stringify({ m, nota }) !== JSON.stringify(ini));
  useLayoutEffect(() => navigation.setOptions({ title: nombre }), [nombre, navigation]);
  const ok = tieneLejos(m) && medidasValidas(m);
  // El backend exige ADD: vacío se guarda como 0.
  const guardar = () => void ejecutar(() => medidas.guardar(clienteId, { ...normalizarMedidas(m), add: normalizarMedidas(m).add || '0' }, nota.trim(), medida?.id), 'Medidas guardadas').then((r) => r && salir());
  return (
    <Pantalla pie={<>{!ok && <Txt t={13} c={C.suave}>Completa la esfera de ambos ojos, y el eje si hay cilindro.</Txt>}<Boton titulo="Guardar medidas" icono="content-save" onPress={guardar} off={!ok} cargando={ocupado} /></>}>
      {medida && <Nota>Estás editando una medida existente: su fecha pasará a ser la de hoy.</Nota>}
      <EditorMedidas m={m} onChange={setM} />
      <Campo label="Nota" multiline value={nota} onChangeText={setNota} />
    </Pantalla>
  );
}
