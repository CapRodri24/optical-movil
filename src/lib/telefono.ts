import { Linking } from 'react-native';

const LISTA: [string, string, number][] = [
  ['Bolivia', '+591', 8], ['Argentina', '+54', 10], ['Chile', '+56', 9], ['Colombia', '+57', 10], ['Costa Rica', '+506', 8],
  ['Ecuador', '+593', 9], ['España', '+34', 9], ['Estados Unidos', '+1', 10], ['México', '+52', 10], ['Perú', '+51', 9],
];
export const PAISES = LISTA.map(([n, c]) => ({ v: c, t: `${n} (${c})` }));
export const celularOk = (pais: string, n: string) => n.length === LISTA.find((x) => x[1] === pais)?.[2];
/** Mensaje para el campo de celular, o null si es válido. */
export const errorCelular = (pais: string, n: string) => (!pais ? 'Elige el país' : celularOk(pais, n) ? null : 'Número inválido para el país');

/** "+591 71234567" → ['+591', '71234567'] */
export const separar = (tel?: string | null): [string, string] => {
  const t = (tel || '').trim();
  const p = LISTA.find((x) => t.startsWith(`${x[1]} `));
  if (!t) return ['', ''];
  return p ? [p[1], t.slice(p[1].length).replace(/\D/g, '')] : ['+591', t.replace(/\D/g, '')];
};
const internacional = (tel: string) => separar(tel).join('').replace(/\D/g, '');
export const llamar = (tel: string) => Linking.openURL(`tel:+${internacional(tel)}`).catch(() => undefined);
export const whatsapp = (tel: string, texto = '') =>
  Linking.openURL(`https://wa.me/${internacional(tel)}${texto ? `?text=${encodeURIComponent(texto)}` : ''}`).catch(() => undefined);
