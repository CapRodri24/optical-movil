// Comprobantes en PDF: se generan en el teléfono y se comparten (WhatsApp, impresora, archivos…).
import * as FileSystem from 'expo-file-system/legacy';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';
import { config } from './api';
import { bs, fechaHora, mensaje, soloFecha } from './formato';
import { addPositivo, intermedioDe, tieneLejos } from './optica';
import type { Entrega, Medidas, Venta } from './tipos';

// Todo texto del usuario se escapa: el PDF se arma con HTML.
const e = (v: unknown) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const fila = (k: string, v: unknown, b = false) => `<tr${b ? ' class="b"' : ''}><td>${e(k)}</td><td class="r">${e(v)}</td></tr>`;

/** Con intermedio (lentes Intermedio o Multifocal) se imprimen lejos, intermedio y cerca. */
const tablaMedidas = (m?: Medidas | null, intermedio = false) => {
  if (!m || !tieneLejos(m)) return '';
  const f = (n: string, o: Medidas['lejosDerecho']) => `<tr><td>${n}</td><td>${e(o.esfera || '—')}</td><td>${e(o.cilindro || '—')}</td><td>${e(o.eje || '—')}</td></tr>`;
  const t = (n: string, d: Medidas['lejosDerecho'], i: Medidas['lejosDerecho']) =>
    `<h3>${n}</h3><table class="m"><tr><th></th><th>Esfera</th><th>Cilindro</th><th>Eje</th></tr>${f('OD', d)}${f('OI', i)}</table>`;
  return t('Lejos', m.lejosDerecho, m.lejosIzquierdo) +
    (intermedio && addPositivo(m.add) ? t('Intermedio', intermedioDe(m.lejosDerecho, m.add), intermedioDe(m.lejosIzquierdo, m.add)) : '') +
    (addPositivo(m.add) ? t('Cerca', m.cercaDerecho, m.cercaIzquierdo) : '') +
    `<p>${m.dip ? `DIP: ${e(m.dip)} mm ` : ''}${addPositivo(m.add) ? `ADD: ${e(m.add)}` : ''}</p>`;
};

async function emitir(titulo: string, tiendaId: string | undefined, tienda: string, celular: string | undefined, cuerpo: string) {
  const logo = tiendaId ? await config.logo(tiendaId).catch(() => null) : null;
  const img = logo && !/[^A-Za-z0-9+/=]/.test(logo) ? `<img src="data:image/${logo.startsWith('/9j') ? 'jpeg' : 'png'};base64,${logo}">` : '';
  const html = `<!doctype html><html><head><meta charset="utf-8"><style>
    body{font-family:Helvetica,Arial,sans-serif;font-size:13px;color:#1F2633;padding:24px;max-width:420px;margin:auto}
    h1{font-size:18px;text-align:center;margin:6px}h2{font-size:15px;text-align:center;margin:4px}h3{font-size:13px;margin:12px 0 4px}
    p{margin:4px 0}.c{text-align:center}img{display:block;margin:auto;max-height:80px;max-width:180px}
    table{width:100%;border-collapse:collapse}td,th{padding:4px 2px}.r{text-align:right}.b td{font-weight:bold;border-top:1px solid #999}
    .m td,.m th{border:1px solid #bbb;text-align:center}</style></head><body>
    ${img}<h1>${e(tienda || 'Óptica')}</h1>${celular ? `<p class="c">Cel: ${e(celular)}</p>` : ''}<h2>${e(titulo)}</h2>${cuerpo}</body></html>`;
  if (Platform.OS === 'web') {
    await Print.printAsync({ html });
    return;
  }
  // El archivo que crea expo-print puede quedar fuera de lo que expo-sharing tiene permitido
  // leer (Expo Go en Android). Se guarda una copia propia, además con un nombre reconocible.
  let uri: string;
  try {
    const pdf = await Print.printToFileAsync({ html, base64: true });
    if (!pdf.base64 || !FileSystem.cacheDirectory) throw new Error('archivo vacío');
    uri = `${FileSystem.cacheDirectory}${titulo.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9-]+/g, '_')}.pdf`;
    await FileSystem.writeAsStringAsync(uri, pdf.base64, { encoding: FileSystem.EncodingType.Base64 });
  } catch (err) {
    console.warn('No se pudo generar el PDF:', err);
    throw new Error(`No se pudo generar el PDF: ${mensaje(err)}`);
  }
  try {
    if (!(await Sharing.isAvailableAsync())) throw new Error('compartir no está disponible');
    await Sharing.shareAsync(uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: titulo });
  } catch (err) {
    // Alternativa: la ventana de impresión del sistema, que también permite guardar como PDF.
    console.warn('No se pudo compartir el PDF, se abre impresión:', err);
    await Print.printAsync({ html });
  }
}

export const pdfVenta = (v: Venta, tienda: string, medidas?: Medidas | null, intermedio = false) =>
  emitir(`Venta ${v.codigoVenta}`, v.tiendaId, tienda, v.tiendaCelular, `
    <table>${fila('Fecha', fechaHora(v.fecha))}${fila('Cliente', v.clientName)}${v.clienteCelular ? fila('Celular', v.clienteCelular) : ''}${fila('Atendido por', v.usuario)}</table>
    <h3>Detalle</h3><table>
    ${v.lentes.map((l) => fila(`Lente ${l.tipo}: ${[l.organico, l.frame].filter(Boolean).join(', ')}`, bs(l.total))).join('')}
    ${v.productosAdicionales.map((p) => fila(`${p.cantidad} × ${p.nombre}`, bs(p.total))).join('')}
    ${fila('Subtotal', bs(v.subtotal))}${v.descuento ? fila('Descuento', `- ${bs(v.descuento)}`) : ''}${fila('Total', bs(v.total), true)}
    ${fila('Método', v.metodoPago)}${fila('Pagado', bs(v.pagoEfectivo + v.pagoQR))}</table>
    ${tablaMedidas(medidas, intermedio)}<p class="c">¡Gracias por su compra!</p>`);

export const pdfPago = (x: Entrega) =>
  emitir(`Comprobante de pago ${x.ventaId}`, x.tiendaId, x.tiendaNombre, x.tiendaCelular, `
    <table>${fila('Cliente', x.clientName)}${fila('Fecha de venta', x.fechaVenta)}</table><h3>Pagos</h3><table>
    ${x.pagos.map((p) => fila(`${p.fecha} · ${p.metodo}`, bs(p.monto))).join('')}
    ${fila('Total', bs(x.total), true)}${fila('Pagado', bs(x.montoPagado))}${fila('Saldo', bs(x.total - x.montoPagado), true)}</table>`);

const lentesDe = (x: Entrega) =>
  x.lentes?.length
    ? x.lentes.map((l, k) => fila(`Lente ${x.lentes!.length > 1 ? `${k + 1} · ` : ''}${l.tipo}`, [l.organico, l.montura, l.franela, l.estuche].filter(Boolean).join(', '))).join('')
    : fila(`Lente ${x.sistemaLente}`, [x.materialName, x.frameName, x.accesorios.franela, x.accesorios.estuche].filter(Boolean).join(', '));

/** Orden para laboratorio: sin precios. */
export const pdfEntrega = (x: Entrega) =>
  emitir(`Laboratorio ${x.ventaId}`, x.tiendaId, x.tiendaNombre, x.tiendaCelular, `
    <table>${fila('Fecha', x.fechaVenta)}${fila('Cliente', x.clientName)}${x.clientPhone ? fila('Teléfono', x.clientPhone) : ''}</table>
    ${tablaMedidas(x.medidas, !!x.intermedio)}<table>${lentesDe(x)}${fila('Registrado por', x.registradoPor)}</table>`);

/** Nota de entrega: el cliente firma que recibió sus lentes. */
export const pdfNotaEntrega = (x: Entrega) =>
  emitir(`Nota de entrega ${x.ventaId}`, x.tiendaId, x.tiendaNombre, x.tiendaCelular, `
    <table>${fila('Cliente', x.clientName)}${fila('Fecha de venta', x.fechaVenta)}</table><table>${lentesDe(x)}</table>
    <table>${fila('Total', bs(x.total), true)}${fila('A cuenta', bs(x.montoPagado))}${fila('Saldo', bs(Math.max(0, x.total - x.montoPagado)), true)}</table>
    <p class="c" style="margin-top:28px">Recibí conforme:</p><p class="c" style="margin-top:40px">______________________________</p><p class="c">${e(x.clientName)}</p>`);

export interface ArqueoMovil {
  fecha: string; ingresos: { concepto: string; monto: number }[]; egresos: { concepto: string; monto: number }[];
  totalIngresos: number; totalEgresos: number; saldoTotal: number; qr: number; detalleQr?: { codigo: string; monto: number }[];
  efectivoEntregado?: number; totalEntregado?: number; diferencia?: number; motivoDiferencia?: string; usuario?: string;
}
/** Arqueo de caja del día (cierre). */
export const pdfArqueo = (a: ArqueoMovil, tiendaId: string, tienda: string) =>
  emitir(`Arqueo de caja ${soloFecha(a.fecha)}`, tiendaId, tienda, undefined, `
    <h3>Ingresos</h3><table>${a.ingresos.map((x) => fila(x.concepto, bs(x.monto))).join('')}${fila('Total ingresos', bs(a.totalIngresos), true)}</table>
    <h3>Egresos</h3><table>${a.egresos.map((x) => fila(x.concepto, bs(x.monto))).join('') || fila('Sin egresos', '')}${fila('Total egresos', bs(a.totalEgresos), true)}</table>
    <table>${fila('Saldo total', bs(a.saldoTotal), true)}${fila('Efectivo entregado', bs(a.efectivoEntregado ?? 0))}${fila('QR', bs(a.qr))}
    ${(a.detalleQr ?? []).map((q) => fila(`  ${q.codigo}`, bs(q.monto))).join('')}
    ${fila('Total entregado', bs(a.totalEntregado ?? 0), true)}${fila('Diferencia', bs(a.diferencia ?? 0))}</table>
    ${a.motivoDiferencia ? `<p>Motivo de la diferencia: ${e(a.motivoDiferencia)}</p>` : ''}
    <p style="margin-top:30px">Cajero: ${e(a.usuario ?? '')} ______________________</p><p style="margin-top:24px">Supervisor: ______________________</p>`);

export const pdfMedidas = (m: Medidas, cliente: string, fecha: string | null, tienda?: { id: string; nombre: string }, nota?: string) =>
  emitir('Medidas oftálmicas', tienda?.id, tienda?.nombre ?? '', undefined,
    `<table>${fila('Cliente', cliente)}${fila('Fecha', soloFecha(fecha))}</table>${tablaMedidas(m)}${nota ? `<p>Nota: ${e(nota)}</p>` : ''}`);
