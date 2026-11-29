export const PRODUCCION = 'https://optical-back.onrender.com/api';

/**
 * Elige el backend según el .env.
 * - Un build instalable usa siempre producción, salvo URL explícita.
 * - En local, la IP es la del PC que sirve la app (la misma del QR).
 */
export const elegirApi = (o: { entorno?: string; url?: string; puerto?: string; host?: string | null; desarrollo: boolean }): string => {
  if (o.url) return o.url.replace(/\/$/, '');
  if (o.entorno !== 'local' || !o.desarrollo) return PRODUCCION;
  const ip = o.host?.replace(/^\w+:\/\//, '').split(/[:/]/)[0];
  return `http://${ip || 'localhost'}:${o.puerto || '5000'}/api`;
};
