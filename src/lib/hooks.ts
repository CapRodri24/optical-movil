import { useFocusEffect, useNavigation, usePreventRemove } from '@react-navigation/native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { confirmar } from '../components/ui';
import { useToast } from '../context/Toast';
import { mensaje } from './formato';
import { escuchar, type Evento } from './tiempoReal';

/** Carga al enfocar la pantalla, ignora respuestas viejas y conserva lo visible si falla la red. */
export function useCargar<X>(fn: () => Promise<X>, deps: unknown[], eventos: Evento[] = []) {
  const [datos, setDatos] = useState<X | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const turno = useRef(0);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const f = useCallback(fn, deps);

  const cargar = useCallback(async () => {
    const n = ++turno.current;
    setCargando(true);
    try {
      const r = await f();
      if (n !== turno.current) return;
      setDatos(r);
      setError(null);
    } catch (e) {
      if (n === turno.current) setError(mensaje(e));
    } finally {
      if (n === turno.current) setCargando(false);
    }
  }, [f]);

  // Al cambiar de tienda o filtro, lo anterior ya no corresponde.
  useEffect(() => setDatos(null), [f]);

  const clave = eventos.join();
  useFocusEffect(useCallback(() => {
    void cargar();
    const quitar = clave ? escuchar((e) => { if (clave.split(',').includes(e)) void cargar(); }) : undefined;
    return () => { turno.current++; quitar?.(); };
  }, [cargar, clave]));

  return { datos, cargando, error, cargar };
}

/** Ejecuta una acción una sola vez aunque se toque el botón repetidamente. */
export function useAccion() {
  const toast = useToast();
  const [ocupado, setOcupado] = useState(false);
  const bloqueo = useRef(false);
  const ejecutar = useCallback(async (fn: () => Promise<unknown>, ok?: string): Promise<boolean> => {
    if (bloqueo.current) return false;
    bloqueo.current = true;
    setOcupado(true);
    try {
      await fn();
      if (ok) toast(ok);
      return true;
    } catch (e) {
      toast(mensaje(e), 'error');
      return false;
    } finally {
      bloqueo.current = false;
      setOcupado(false);
    }
  }, [toast]);
  return { ocupado, ejecutar };
}

/**
 * Pide confirmación al salir con cambios sin guardar: botón atrás de Android,
 * gesto de iOS y flecha de la cabecera. `salir()` sale sin preguntar (tras guardar).
 */
export function useSalidaSegura(sucio: boolean) {
  const nav = useNavigation();
  const [listo, setListo] = useState(false);
  const preguntando = useRef(false);
  usePreventRemove(sucio && !listo, async ({ data }) => {
    if (preguntando.current) return;
    preguntando.current = true;
    const ok = await confirmar('¿Salir sin guardar?', 'Se perderán los cambios.', 'Salir', true);
    preguntando.current = false;
    if (ok) nav.dispatch(data.action);
  });
  const despues = useRef<(() => void) | undefined>(undefined);
  useEffect(() => {
    if (!listo) return;
    if (nav.canGoBack()) nav.goBack();
    despues.current?.();
  }, [listo, nav]);
  /** Sale sin preguntar; `luego` se ejecuta al volver (p. ej. abrir otra pantalla). */
  return useCallback((luego?: () => void) => { despues.current = luego; setListo(true); }, []);
}

export function useRetraso<X>(valor: X, ms = 350) {
  const [v, setV] = useState(valor);
  useEffect(() => {
    const r = setTimeout(() => setV(valor), ms);
    return () => clearTimeout(r);
  }, [valor, ms]);
  return v;
}
