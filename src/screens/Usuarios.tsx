import { useState } from 'react';
import { Boton, Buscador, Campo, Chip, confirmar, Dato, Fila, Interruptor, Lista, Nota, Pantalla, Segmentos, Selector, Tarjeta, Txt } from '../components/ui';
import { C } from '../config';
import { useAuth } from '../context/Auth';
import { usuarios } from '../lib/api';
import { normalizar } from '../lib/formato';
import { useAccion, useCargar, useSalidaSegura } from '../lib/hooks';
import { ETIQUETA, permisosDe, porDefecto, TODOS } from '../lib/permisos';
import { PAISES, errorCelular, separar } from '../lib/telefono';
import type { Rol, UsuarioFila } from '../lib/tipos';
import { navRef, type P } from '../navigation/rutas';
import { Clave } from './Acceso';

export function Usuarios() {
  const { negocioId, tienda, usuario } = useAuth();
  const { ocupado, ejecutar } = useAccion();
  const [q, setQ] = useState('');
  const { datos, cargando, error, cargar } = useCargar(() => usuarios.lista(negocioId, tienda), [negocioId, tienda]);
  const propias = (usuario?.tiendas ?? []).map((t) => t.id);
  const accion = async (titulo: string, texto: string, fn: () => Promise<unknown>) => {
    if (await confirmar(titulo, texto, 'Continuar', true)) if (await ejecutar(fn, 'Listo')) void cargar();
  };
  const borrar = (u: UsuarioFila) => u.role === 'Medidor'
    ? accion('Quitar medidor', `${u.name} dejará de trabajar en tus tiendas.`, async () => { for (const t of u.tiendaIds.filter((x) => propias.includes(String(x)))) await usuarios.quitarDeTienda(u.id, t); })
    : accion('Eliminar usuario', `${u.name} ya no podrá ingresar.`, () => usuarios.borrar(u.id));
  return (
    <Lista datos={(datos ?? []).filter((u) => normalizar(`${u.name} ${u.lastname} ${u.username} ${u.carnet}`).includes(normalizar(q)))} id={(u) => String(u.id)} cargando={cargando} error={error} onRefrescar={cargar} vacio="No hay usuarios"
      cabecera={<><Boton titulo="Nuevo usuario" icono="account-plus" onPress={() => navRef.navigate('UsuarioForm', {})} /><Buscador valor={q} onChange={setQ} placeholder="Nombre, usuario o carnet" /></>}
      render={(u) => {
        const yo = String(u.id) === usuario?.id;
        // Un vendedor con permiso de usuarios no gestiona administradores.
        const gestiona = u.role !== 'Spider Admin' && (u.role !== 'Administrador' || usuario?.rol === 'Administrador');
        return (
          <Tarjeta>
            <Fila><Txt b style={{ flex: 1 }}>{u.name} {u.lastname}{yo ? ' (tú)' : ''}</Txt><Chip texto={u.status === 'active' ? 'Activo' : 'Inactivo'} tono={u.status === 'active' ? 'verde' : 'rojo'} /></Fila>
            <Txt t={13} c={C.suave}>@{u.username} · {u.role}</Txt>
            <Dato k="Tiendas" v={u.tiendaIds.map((t) => usuario?.tiendas.find((x) => x.id === String(t))?.nombre).filter(Boolean).join(', ') || '—'} />
            {gestiona && (
              <Fila style={{ flexWrap: 'wrap' }}>
                {u.role !== 'Medidor' && <Boton chico tipo="borde" titulo="Editar" onPress={() => navRef.navigate('UsuarioForm', { usuario: u })} />}
                {u.role === 'Vendedor' && <Boton chico tipo="borde" titulo="Permisos" onPress={() => navRef.navigate('PermisosUsuario', { usuario: u })} />}
                {!yo && u.role !== 'Medidor' && <Boton chico tipo="borde" titulo={u.status === 'active' ? 'Desactivar' : 'Activar'} off={ocupado} onPress={() => void accion('Cambiar estado', `¿${u.status === 'active' ? 'Desactivar' : 'Activar'} a ${u.name}?`, () => usuarios.estado(u.id))} />}
                {!yo && <Boton chico tipo="peligro" titulo={u.role === 'Medidor' ? 'Quitar' : 'Eliminar'} off={ocupado} onPress={() => void borrar(u)} />}
              </Fila>
            )}
          </Tarjeta>
        );
      }} />
  );
}

export function UsuarioForm({ route }: P<'UsuarioForm'>) {
  const u = route.params?.usuario;
  const { usuario } = useAuth();
  const { ocupado, ejecutar } = useAccion();
  const tiendas = usuario?.tiendas ?? [];
  const [pais0, cel0] = separar(u?.phoneNumber);
  const [ini] = useState(() => ({
    rol: (u?.role ?? '') as Rol | '', carnet: u?.carnet ?? '', nombre: u?.name ?? '', apellido: u?.lastname ?? '', pais: pais0, cel: cel0, usuario: u?.username ?? '', clave: '', clave2: '',
    tiendas: u ? u.tiendaIds.map(String).filter((t) => tiendas.some((x) => x.id === t)) : [],
  }));
  const [f, setF] = useState(ini);
  const [ver, setVer] = useState(false);
  const salir = useSalidaSegura(JSON.stringify(f) !== JSON.stringify(ini));
  const set = (x: Partial<typeof ini>) => setF((y) => ({ ...y, ...x }));
  const igual = !!u && f.cel === cel0 && f.pais === pais0;
  const err = {
    carnet: (u && f.carnet === u.carnet) || /^(?=.*\d)[A-Z0-9]{5,12}$/.test(f.carnet) ? null : 'De 5 a 12 letras y números, con al menos un número',
    nombre: f.nombre.trim() ? null : 'Requerido', apellido: f.apellido.trim() ? null : 'Requerido', cel: igual ? null : errorCelular(f.pais, f.cel),
    usuario: f.usuario.length >= 3 ? null : 'Mínimo 3 caracteres',
    clave: u && !f.clave ? null : f.clave.length >= 6 && /[a-zA-Z]/.test(f.clave) && /\d/.test(f.clave) ? null : 'Mínimo 6 caracteres, con letras y números',
    clave2: f.clave === f.clave2 ? null : 'No coincide', tiendas: f.tiendas.length ? null : 'Elige al menos una tienda',
  };
  const e = (k: keyof typeof err) => (ver ? err[k] : null);
  const guardar = () => {
    setVer(true);
    if (!f.rol || Object.values(err).some(Boolean)) return;
    const t = { tiendaId: f.tiendas[0], tiendaIds: f.tiendas };
    void ejecutar(async () => {
      if (u) return usuarios.editar(u.id, { name: f.nombre.trim(), lastname: f.apellido.trim(), phoneNumber: igual ? u.phoneNumber : `${f.pais} ${f.cel}`, username: f.usuario, carnet: f.carnet, role: f.rol, ...t, ...(f.clave ? { password: f.clave } : {}) });
      // Igual que en la web, el cupo por tienda se aplica a vendedores.
      if (f.rol === 'Vendedor' && !(await usuarios.cupo(f.tiendas[0]))) throw new Error('La tienda alcanzó su límite de usuarios. Solicita más desde Configuración.');
      return usuarios.crear({ carnet: f.carnet, nombres: f.nombre.trim(), apellidos: f.apellido.trim(), countryCode: f.pais, phoneNumber: f.cel, usuario: f.usuario, contraseña: f.clave, role: f.rol, ...t });
    }, 'Usuario guardado').then((ok) => ok && salir());
  };
  const roles: Rol[] = usuario?.rol === 'Administrador' ? ['Vendedor', 'Medidor', 'Administrador'] : ['Vendedor', 'Medidor'];
  return (
    <Pantalla pie={<Boton titulo="Guardar" icono="content-save" onPress={guardar} cargando={ocupado} />}>
      <Txt b>Rol</Txt>
      {ver && !f.rol && <Txt t={13} c={C.rojo}>Elige el rol</Txt>}
      <Segmentos<Rol | ''> opciones={(u ? [u.role] : roles).map((r) => ({ v: r, t: r }))} valor={f.rol} onChange={(rol) => set({ rol, tiendas: rol === 'Vendedor' ? f.tiendas.slice(0, 1) : f.tiendas })} />
      {!f.rol ? null : f.rol === 'Vendedor' ? (
        <Selector label="Tienda" valor={f.tiendas[0] ?? ''} opciones={tiendas.map((t) => ({ v: t.id, t: t.nombre }))} onChange={(v) => set({ tiendas: [v] })} error={e('tiendas')} />
      ) : (
        <Tarjeta><Txt b>Tiendas</Txt>{tiendas.map((t) => <Interruptor key={t.id} label={t.nombre} valor={f.tiendas.includes(t.id)} onChange={(on) => set({ tiendas: on ? [...f.tiendas, t.id] : f.tiendas.filter((x) => x !== t.id) })} />)}{!!e('tiendas') && <Txt t={13} c={C.rojo}>{e('tiendas')}</Txt>}</Tarjeta>
      )}
      <Campo label="Carnet" value={f.carnet} onChangeText={(v) => set({ carnet: v.toUpperCase().replace(/[^A-Z0-9]/g, '') })} autoCapitalize="characters" maxLength={12} error={e('carnet')} />
      <Campo label="Nombres" value={f.nombre} onChangeText={(nombre) => set({ nombre })} error={e('nombre')} maxLength={50} />
      <Campo label="Apellidos" value={f.apellido} onChangeText={(apellido) => set({ apellido })} error={e('apellido')} maxLength={50} />
      <Selector label="País" valor={f.pais} opciones={PAISES} onChange={(pais) => set({ pais })} />
      <Campo label="Celular" value={f.cel} onChangeText={(v) => set({ cel: v.replace(/\D/g, '') })} keyboardType="phone-pad" error={e('cel')} />
      <Campo label="Usuario" value={f.usuario} onChangeText={(v) => set({ usuario: v.toLowerCase().replace(/\s/g, '') })} autoCapitalize="none" autoCorrect={false} error={e('usuario')} maxLength={50} />
      {u && <Nota tono="azul">Deja la contraseña vacía para no cambiarla.</Nota>}
      <Clave label="Contraseña" valor={f.clave} onChange={(clave) => set({ clave })} error={e('clave')} />
      <Clave label="Repetir contraseña" valor={f.clave2} onChange={(clave2) => set({ clave2 })} error={e('clave2')} />
    </Pantalla>
  );
}

export function PermisosUsuario({ route }: P<'PermisosUsuario'>) {
  const u = route.params.usuario;
  const { ocupado, ejecutar } = useAccion();
  const [ini] = useState(() => permisosDe(u.role, u.grantedPermissions, u.revokedPermissions));
  const [p, setP] = useState(ini);
  const salir = useSalidaSegura([...p].sort().join() !== [...ini].sort().join());
  const base = porDefecto(u.role);
  const guardar = () => void ejecutar(() => usuarios.permisos(u.id, p.filter((x) => !base.includes(x)), base.filter((x) => !p.includes(x))), 'Permisos guardados').then((ok) => ok && salir());
  return (
    <Pantalla pie={<Boton titulo="Guardar" onPress={guardar} cargando={ocupado} />}>
      <Txt b t={18}>{u.name} {u.lastname}</Txt><Txt c={C.suave}>{u.role}</Txt>
      <Tarjeta style={{ gap: 14 }}>{TODOS.map((x) => <Interruptor key={x} label={ETIQUETA[x]} ayuda={base.includes(x) ? 'Incluido en su rol' : undefined} valor={p.includes(x)} onChange={(on) => setP((l) => (on ? [...l, x] : l.filter((y) => y !== x)))} />)}</Tarjeta>
      <Nota tono="azul">Los cambios se aplican cuando el usuario vuelva a abrir la app o recargue la web.</Nota>
    </Pantalla>
  );
}
