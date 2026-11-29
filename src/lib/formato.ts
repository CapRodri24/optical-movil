import { TZ } from '../config';

export const centavos = (v: string | number | null | undefined) =>
  Math.round((Number(String(v ?? '').replace(',', '.')) || 0) * 100);
export const numero = (v: string | number | null | undefined) => centavos(v) / 100;
export const bs = (v: string | number | null | undefined) => `Bs ${(Number(v) || 0).toFixed(2)}`;

const valida = (v?: string | null) => {
  const d = v ? new Date(v) : null;
  return d && !isNaN(d.getTime()) ? d : null;
};
const partes = (d: Date) => {
  const p = new Intl.DateTimeFormat('en-US', {
    timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(d);
  const g = (t: string) => p.find((x) => x.type === t)?.value ?? '';
  return { a: g('year'), m: g('month'), d: g('day'), h: g('hour'), min: g('minute') };
};

export const soloFecha = (v?: string | null) => {
  const f = valida(v);
  if (!f) return '—';
  const p = partes(f);
  return `${p.d}/${p.m}/${p.a}`;
};
export const fechaHora = (v?: string | null) => {
  const f = valida(v);
  if (!f) return '—';
  const p = partes(f);
  return `${p.d}/${p.m}/${p.a} ${p.h}:${p.min}`;
};
/** Día de calendario AAAA-MM-DD en hora de Bolivia. */
export const isoDia = (f: Date = new Date()) => {
  const p = partes(f);
  return `${p.a}-${p.m}-${p.d}`;
};
export const diaLegible = (iso?: string | null) => (iso ? iso.slice(0, 10).split('-').reverse().join('/') : '');
export const diasDesde = (v?: string | null) => {
  const f = valida(v);
  return f ? Math.round((Date.parse(isoDia()) - Date.parse(isoDia(f))) / 86_400_000) : 0;
};

export const normalizar = (s: string) =>
  (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
export const mensaje = (e: unknown) => (e instanceof Error ? e.message : 'Ocurrió un error');
