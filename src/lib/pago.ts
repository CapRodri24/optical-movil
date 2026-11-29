import { centavos } from './formato';
import type { Metodo, PagoNuevo } from './tipos';

export interface FormPago { metodo: Metodo | ''; monto: string; qr: string; efectivo: string }
/** Nada viene elegido ni escrito: lo decide quien cobra. */
export const pagoInicial = (): FormPago => ({ metodo: '', monto: '', qr: '', efectivo: '' });

/** Valida en centavos para evitar errores como 0.1 + 0.2. */
export const calcularPago = (f: FormPago, saldo: number): { pago: PagoNuevo; error: string | null } => {
  const qr = centavos(f.qr);
  const ef = centavos(f.efectivo);
  const mixto = f.metodo === 'Mixto';
  const monto = mixto ? qr + ef : centavos(f.monto);
  let error: string | null = null;
  if (!f.metodo) error = 'Elige el método de pago';
  else if (mixto && (qr <= 0 || ef <= 0)) error = 'QR y efectivo deben ser mayores a 0';
  else if (monto <= 0) error = 'Ingresa un monto mayor a 0';
  else if (monto > centavos(saldo)) error = `El monto excede el saldo de Bs ${saldo.toFixed(2)}`;
  return { pago: { monto: monto / 100, metodo: f.metodo as Metodo, ...(mixto ? { detalleMixto: { qr: qr / 100, efectivo: ef / 100 } } : {}) }, error };
};
