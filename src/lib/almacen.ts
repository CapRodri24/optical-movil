import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const CLAVE_TOKEN = 'optisystem_token';
const web = Platform.OS === 'web';

// El token va al Keychain (iOS) / Keystore (Android).
// AFTER_FIRST_UNLOCK permite leerlo desde la tarea en segundo plano con el teléfono bloqueado.
const opciones = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY };

export const leerToken = async (): Promise<string | null> => {
  try {
    return web ? await AsyncStorage.getItem(CLAVE_TOKEN) : await SecureStore.getItemAsync(CLAVE_TOKEN, opciones);
  } catch {
    return null;
  }
};

export const guardarToken = async (token: string | null): Promise<void> => {
  if (web) await (token ? AsyncStorage.setItem(CLAVE_TOKEN, token) : AsyncStorage.removeItem(CLAVE_TOKEN));
  else await (token ? SecureStore.setItemAsync(CLAVE_TOKEN, token, opciones) : SecureStore.deleteItemAsync(CLAVE_TOKEN, opciones));
};

export const leer = async <T,>(clave: string, defecto: T): Promise<T> => {
  try {
    const v = await AsyncStorage.getItem(clave);
    return v ? (JSON.parse(v) as T) : defecto;
  } catch {
    return defecto;
  }
};
export const guardar = (clave: string, valor: unknown) => AsyncStorage.setItem(clave, JSON.stringify(valor));
export const borrar = (...claves: string[]) => Promise.all(claves.map((c) => AsyncStorage.removeItem(c)));
