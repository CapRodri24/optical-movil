import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C } from '../config';

type Tipo = 'ok' | 'error';
const Contexto = createContext<(texto: string, tipo?: Tipo) => void>(() => undefined);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [msg, setMsg] = useState<{ texto: string; tipo: Tipo } | null>(null);
  const reloj = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const { top } = useSafeAreaInsets();

  const mostrar = useCallback((texto: string, tipo: Tipo = 'ok') => {
    clearTimeout(reloj.current);
    setMsg({ texto, tipo });
    AccessibilityInfo.announceForAccessibility?.(texto);
    reloj.current = setTimeout(() => setMsg(null), tipo === 'error' ? 5000 : 3000);
  }, []);
  useEffect(() => () => clearTimeout(reloj.current), []);

  return (
    <Contexto.Provider value={mostrar}>
      <View style={{ flex: 1 }}>
        {children}
        {msg && (
          <View style={[s.caja, { top: top + 10, backgroundColor: msg.tipo === 'ok' ? C.verde : C.rojo, pointerEvents: 'none' }]}>
            <Text style={s.texto}>{msg.texto}</Text>
          </View>
        )}
      </View>
    </Contexto.Provider>
  );
}
export const useToast = () => useContext(Contexto);

const s = StyleSheet.create({
  caja: { position: 'absolute', left: 16, right: 16, padding: 14, borderRadius: 12, elevation: 8, zIndex: 99 },
  texto: { color: C.blanco, fontWeight: '600', textAlign: 'center' },
});
