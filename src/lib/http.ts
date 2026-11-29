import { API_URL } from '../config';

let token: string | null = null;
let alExpirar: (() => void) | null = null;

export const setToken = (t: string | null) => { token = t; };
export const getToken = () => token;
export const setAlExpirar = (fn: (() => void) | null) => { alExpirar = fn; };

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

type Params = Record<string, string | number | boolean | null | undefined>;

const consulta = (params?: Params) => {
  const s = Object.entries(params || {})
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
    .join('&');
  return s ? `?${s}` : '';
};

// Render "duerme" el servidor: la primera respuesta puede tardar cerca de un minuto.
const ESPERA = 75_000;

async function pedir<T>(metodo: string, ruta: string, params?: Params, cuerpo?: unknown): Promise<T> {
  const usado = token;
  const control = new AbortController();
  const reloj = setTimeout(() => control.abort(), ESPERA);
  const form = typeof FormData !== 'undefined' && cuerpo instanceof FormData;
  let estado = 0;
  let datos: any = null;
  try {
    const r = await fetch(API_URL + ruta + consulta(params), {
      method: metodo,
      signal: control.signal,
      headers: {
        Accept: 'application/json',
        ...(cuerpo !== undefined && !form ? { 'Content-Type': 'application/json' } : {}),
        ...(usado ? { Authorization: `Bearer ${usado}` } : {}),
      },
      body: cuerpo === undefined ? undefined : form ? (cuerpo as FormData) : JSON.stringify(cuerpo),
    });
    estado = r.status;
    datos = await r.json();
  } catch {
    // Con un estado de error, aunque no llegue JSON, se informa más abajo.
    if (estado < 400) {
      throw new ApiError(
        metodo === 'GET' || ruta.startsWith('/login/')
          ? 'Sin conexión con el servidor. Revisa tu internet.'
          : 'No hubo respuesta del servidor. Antes de repetir, revisa si la operación ya quedó registrada.',
        0,
      );
    }
  } finally {
    clearTimeout(reloj);
  }

  if (estado < 200 || estado >= 300 || datos?.success === false) {
    // Solo si sigue siendo la misma sesión: una respuesta tardía no debe cerrar una nueva.
    if (estado === 401 && usado && usado === token) alExpirar?.();
    throw new ApiError(datos?.message || `Error del servidor (${estado})`, estado);
  }
  return datos as T;
}

export const http = {
  get: <T = any>(ruta: string, params?: Params) => pedir<T>('GET', ruta, params),
  post: <T = any>(ruta: string, cuerpo: unknown = {}) => pedir<T>('POST', ruta, undefined, cuerpo),
  put: <T = any>(ruta: string, cuerpo: unknown = {}) => pedir<T>('PUT', ruta, undefined, cuerpo),
  patch: <T = any>(ruta: string, cuerpo: unknown = {}) => pedir<T>('PATCH', ruta, undefined, cuerpo),
  del: <T = any>(ruta: string, params?: Params) => pedir<T>('DELETE', ruta, params),
};
