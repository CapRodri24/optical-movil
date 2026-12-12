// Reglas ópticas, iguales a las del sistema web.
import type { Medidas, Ojo, TipoLente } from './tipos';

export const ojoVacio = (): Ojo => ({ esfera: '', cilindro: '', eje: '', av: '' });
export const medidasVacias = (): Medidas => ({
  lejosDerecho: ojoVacio(), lejosIzquierdo: ojoVacio(), cercaDerecho: ojoVacio(), cercaIzquierdo: ojoVacio(), dip: '', add: '',
});

const num = (v?: string) => {
  const n = parseFloat((v || '').replace(',', '.'));
  return isNaN(n) ? 0 : n;
};
export const valorAdd = (add?: string) => num(add);
export const addPositivo = (add?: string) => num(add) > 0;

export const formatear = (valor: string, campo: 'esfera' | 'cilindro' | 'eje' | 'add'): string => {
  const v = (valor || '').trim().replace(',', '.');
  const n = parseFloat(v);
  if (isNaN(n)) return '';
  if (campo === 'eje') return String(Math.min(180, Math.max(0, Math.round(n))));
  // Cilindro siempre negativo, pasos de 0.25, tope ±15.
  const x = campo === 'cilindro' ? -Math.abs(n) : n;
  const r = Math.round(Math.min(15, Math.max(-15, x)) * 4) / 4;
  return (v.startsWith('+') && r > 0 ? '+' : '') + (r === 0 ? 0 : r).toFixed(2);
};

const tieneDato = (o: Ojo) => !!(o.esfera || o.cilindro || o.eje);
export const tieneLejos = (m: Medidas) => tieneDato(m.lejosDerecho) || tieneDato(m.lejosIzquierdo);
export const tieneCerca = (m: Medidas) => addPositivo(m.add) && (tieneDato(m.cercaDerecho) || tieneDato(m.cercaIzquierdo));

/** Intermedio, bifocal y multifocal usan lejos y ADD: exigen lejos y cerca. */
export const tipoDisponible = (t: TipoLente, m: Medidas) =>
  t === 'Lejos' ? tieneLejos(m) : t === 'Cerca' ? tieneCerca(m) : tieneLejos(m) && tieneCerca(m);

/** Intermedio = esfera de lejos + ADD/2, con el mismo cilindro y eje. */
export const intermedioDe = (o: Ojo, add?: string): Ojo =>
  tieneDato(o) ? { ...o, av: '', esfera: o.esfera ? (num(o.esfera) + valorAdd(add) / 2).toFixed(2) : '' } : ojoVacio();
/** Lleva filas de intermedio (en pantalla y en la ficha): lentes Intermedio o Multifocal. */
export const llevaIntermedio = (tipos: string[], m: Medidas) =>
  tieneCerca(m) && tipos.some((t) => t === 'Intermedio' || t === 'Multifocal');

const ojoCompleto = (o: Ojo) =>
  !!o.esfera && !isNaN(parseFloat(o.esfera)) && (!o.cilindro || num(o.cilindro) === 0 || !!o.eje);
export const medidasValidas = (m: Medidas) =>
  (!tieneLejos(m) || (ojoCompleto(m.lejosDerecho) && ojoCompleto(m.lejosIzquierdo))) &&
  (!tieneCerca(m) || (ojoCompleto(m.cercaDerecho) && ojoCompleto(m.cercaIzquierdo)));

const ojoNormal = (o: Ojo): Ojo => ({ ...o, esfera: formatear(o.esfera, 'esfera'), cilindro: formatear(o.cilindro, 'cilindro'), eje: formatear(o.eje, 'eje') });
/** Aplica el formato final por si se guarda con el teclado aún abierto. */
export const normalizarMedidas = (m: Medidas): Medidas => ({
  ...m, add: formatear(m.add, 'add'), lejosDerecho: ojoNormal(m.lejosDerecho), lejosIzquierdo: ojoNormal(m.lejosIzquierdo),
  cercaDerecho: ojoNormal(m.cercaDerecho), cercaIzquierdo: ojoNormal(m.cercaIzquierdo),
});

/** Cerca = lejos con la esfera sumada al ADD. */
export const calcularCerca = (m: Medidas): Medidas => {
  if (!addPositivo(m.add)) return { ...m, cercaDerecho: ojoVacio(), cercaIzquierdo: ojoVacio() };
  const a = valorAdd(m.add);
  const c = (o: Ojo): Ojo => (tieneDato(o) ? { ...o, av: '', esfera: o.esfera ? (num(o.esfera) + a).toFixed(2) : '' } : ojoVacio());
  return { ...m, cercaDerecho: c(m.lejosDerecho), cercaIzquierdo: c(m.lejosIzquierdo) };
};

const maxOjo = (o: Ojo) => Math.max(Math.abs(num(o.esfera)), Math.abs(num(o.cilindro)));
export const grado = (tipo: TipoLente, m: Medidas): number => {
  const lejos = Math.max(maxOjo(m.lejosDerecho), maxOjo(m.lejosIzquierdo));
  const cerca = Math.max(maxOjo(m.cercaDerecho), maxOjo(m.cercaIzquierdo));
  if (tipo === 'Intermedio') return Math.max(maxOjo(intermedioDe(m.lejosDerecho, m.add)), maxOjo(intermedioDe(m.lejosIzquierdo, m.add)));
  return tipo === 'Lejos' ? lejos : tipo === 'Cerca' ? cerca : Math.max(lejos, cerca);
};
export const tipoOrganico = (t: TipoLente) => (t === 'Bifocal' || t === 'Multifocal' ? t : 'Monofocal');
