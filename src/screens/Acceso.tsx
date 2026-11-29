import { useState } from 'react';
import { Image, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Boton, BotonIco, Campo, Nota, Pantalla, Selector, Tarjeta, Txt } from '../components/ui';
import { C } from '../config';
import { useAuth } from '../context/Auth';
import { auth } from '../lib/api';
import { PAISES, celularOk } from '../lib/telefono';
import { useAccion, useSalidaSegura } from '../lib/hooks';
import type { P } from '../navigation/rutas';

export function Clave({ label, valor, onChange, error, onSubmit }: { label: string; valor: string; onChange: (v: string) => void; error?: string | null; onSubmit?: () => void }) {
  const [ver, setVer] = useState(false);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
      <Campo label={label} value={valor} onChangeText={onChange} error={error} secureTextEntry={!ver} autoCapitalize="none" autoCorrect={false} textContentType="password" onSubmitEditing={onSubmit} style={{ flex: 1 }} />
      <View style={{ marginTop: 24 }}><BotonIco n={ver ? 'eye-off' : 'eye'} etiqueta={ver ? 'Ocultar contraseña' : 'Mostrar contraseña'} onPress={() => setVer(!ver)} /></View>
    </View>
  );
}

export function Login({ navigation }: P<'Login'>) {
  const { entrar } = useAuth();
  const { ocupado, ejecutar } = useAccion();
  const { top } = useSafeAreaInsets();
  const [u, setU] = useState('');
  const [c, setC] = useState('');
  const ir = () => { if (u.trim() && c) void ejecutar(() => entrar(u, c)); };
  return (
    <Pantalla>
      <View style={{ alignItems: 'center', gap: 4, paddingTop: top + 24 }}>
        <Image source={require('../../assets/logo.png')} accessibilityLabel="OptiSystem" style={{ width: 130, height: 130, borderRadius: 28 }} resizeMode="contain" />
        <Txt t={26} b>OptiSystem</Txt>
        <Txt c={C.suave}>Gestión de ópticas</Txt>
      </View>
      <Tarjeta style={{ gap: 14, marginTop: 12 }}>
        <Campo label="Usuario" value={u} onChangeText={setU} autoCapitalize="none" autoCorrect={false} autoComplete="username" textContentType="username" />
        <Clave label="Contraseña" valor={c} onChange={setC} onSubmit={ir} />
        <Boton titulo="Iniciar sesión" icono="login" onPress={ir} cargando={ocupado} off={!u.trim() || !c} />
        {ocupado && <Txt t={13} c={C.suave} style={{ textAlign: 'center' }}>Si el servidor estaba inactivo, la primera conexión puede tardar cerca de un minuto.</Txt>}
      </Tarjeta>
      <Boton tipo="borde" titulo="Registrar mi tienda" icono="store-plus" onPress={() => navigation.navigate('CrearTienda')} off={ocupado} />
    </Pantalla>
  );
}

const VACIO = { nombre: '', ubicacion: '', telefono: '', carnet: '', nombres: '', apellidos: '', celular: '', usuario: '', clave: '', clave2: '', pais: '+591', paisT: '+591' };

export function CrearTienda(_: P<'CrearTienda'>) {
  const { ocupado, ejecutar } = useAccion();
  const [f, setF] = useState(VACIO);
  const [ver, setVer] = useState(false);
  const [listo, setListo] = useState(false);
  const salir = useSalidaSegura(!listo && JSON.stringify(f) !== JSON.stringify(VACIO));
  const set = (k: keyof typeof VACIO) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const err = {
    nombre: f.nombre.trim() ? null : 'Requerido', ubicacion: f.ubicacion.trim() ? null : 'Requerido',
    telefono: celularOk(f.paisT, f.telefono) ? null : 'Número inválido para el país',
    carnet: /^(?=.*\d)[A-Z0-9]{6,12}$/.test(f.carnet) ? null : 'De 6 a 12 letras y números, con al menos un número',
    nombres: f.nombres.trim() ? null : 'Requerido', apellidos: f.apellidos.trim() ? null : 'Requerido',
    celular: celularOk(f.pais, f.celular) ? null : 'Número inválido para el país',
    usuario: f.usuario.length >= 3 ? null : 'Mínimo 3 caracteres',
    clave: f.clave.length >= 6 ? null : 'Mínimo 6 caracteres', clave2: f.clave === f.clave2 ? null : 'No coincide',
  };
  const e = (k: keyof typeof err) => (ver ? err[k] : null);
  const enviar = () => {
    setVer(true);
    if (Object.values(err).some(Boolean)) return;
    void ejecutar(async () => {
      if (await auth.carnetExiste(f.carnet)) throw new Error('Ese carnet ya está registrado. Consulta con soporte.');
      if (!(await auth.usuarioLibre(f.usuario))) throw new Error('Ese nombre de usuario no está disponible');
      await auth.crearTienda({
        tienda: { nombre: f.nombre.trim(), ubicacion: f.ubicacion.trim(), telefono: `${f.paisT} ${f.telefono}` },
        responsable: { carnet: f.carnet, nombres: f.nombres.trim(), apellidos: f.apellidos.trim(), telefono: `${f.pais} ${f.celular}`, usuario: f.usuario, contraseña: f.clave },
      });
      setListo(true);
    });
  };
  if (listo) return (
    <Pantalla>
      <Nota tono="verde">Tienda creada. Tienes 1 mes de prueba gratis. Ya puedes iniciar sesión con tu usuario.</Nota>
      <Boton titulo="Ir a iniciar sesión" onPress={salir} />
    </Pantalla>
  );
  return (
    <Pantalla pie={<Boton titulo="Crear tienda" onPress={enviar} cargando={ocupado} />}>
      <Txt t={18} b>Tienda</Txt>
      <Campo label="Nombre" value={f.nombre} onChangeText={set('nombre')} error={e('nombre')} />
      <Campo label="Ubicación" value={f.ubicacion} onChangeText={set('ubicacion')} error={e('ubicacion')} />
      <Selector label="País del teléfono" valor={f.paisT} opciones={PAISES} onChange={set('paisT')} />
      <Campo label="Teléfono" value={f.telefono} onChangeText={(v) => set('telefono')(v.replace(/\D/g, ''))} keyboardType="phone-pad" error={e('telefono')} />
      <Txt t={18} b>Responsable</Txt>
      <Campo label="Carnet" value={f.carnet} onChangeText={(v) => set('carnet')(v.toUpperCase().replace(/[^A-Z0-9]/g, ''))} autoCapitalize="characters" maxLength={12} error={e('carnet')} />
      <Campo label="Nombres" value={f.nombres} onChangeText={set('nombres')} error={e('nombres')} />
      <Campo label="Apellidos" value={f.apellidos} onChangeText={set('apellidos')} error={e('apellidos')} />
      <Selector label="País del celular" valor={f.pais} opciones={PAISES} onChange={set('pais')} />
      <Campo label="Celular" value={f.celular} onChangeText={(v) => set('celular')(v.replace(/\D/g, ''))} keyboardType="phone-pad" error={e('celular')} />
      <Campo label="Usuario" value={f.usuario} onChangeText={(v) => set('usuario')(v.toLowerCase().replace(/\s/g, ''))} autoCapitalize="none" autoCorrect={false} error={e('usuario')} />
      <Clave label="Contraseña" valor={f.clave} onChange={set('clave')} error={e('clave')} />
      <Clave label="Repetir contraseña" valor={f.clave2} onChange={set('clave2')} error={e('clave2')} />
    </Pantalla>
  );
}
