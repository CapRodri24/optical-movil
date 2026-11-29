// Comprobantes en PDF: se generan en el teléfono y se comparten (WhatsApp, impresora, archivos…).
import * as FileSystem from 'expo-file-system/legacy';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';
import { config } from './api';
import { bs, fechaHora, mensaje, soloFecha } from './formato';
import { addPositivo, tieneLejos } from './optica';
import type { Entrega, Medidas, Venta } from './tipos';

// Todo texto del usuario se escapa: el PDF se arma con HTML.
const e = (v: unknown) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const fila = (k: string, v: unknown, b = false) => `<tr${b ? ' class="b"' : ''}><td>${e(k)}</td><td class="r">${e(v)}</td></tr>`;

const tablaMedidas = (m?: Medidas | null) => {
  if (!m || !tieneLejos(m)) return '';
  const f = (n: string, o: Medidas['lejosDerecho']) => `<tr><td>${n}</td><td>${e(o.esfera || '—')}</td><td>${e(o.cilindro || '—')}</td><td>${e(o.eje || '—')}</td></tr>`;
  const t = (n: string, d: Medidas['lejosDerecho'], i: Medidas['lejosDerecho']) =>
    `<h3>${n}</h3><table class="m"><tr><th></th><th>Esfera</th><th>Cilindro</th><th>Eje</th></tr>${f('OD', d)}${f('OI', i)}</table>`;
  return t('Lejos', m.lejosDerecho, m.lejosIzquierdo) + (addPositivo(m.add) ? t('Cerca', m.cercaDerecho, m.cercaIzquierdo) : '') +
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

export const pdfVenta = (v: Venta, tienda: string, medidas?: Medidas | null) =>
  emitir(`Venta ${v.codigoVenta}`, v.tiendaId, tienda, v.tiendaCelular, `
    <table>${fila('Fecha', fechaHora(v.fecha))}${fila('Cliente', v.clientName)}${v.clienteCelular ? fila('Celular', v.clienteCelular) : ''}${fila('Atendido por', v.usuario)}</table>
    <h3>Detalle</h3><table>
    ${v.lentes.map((l) => fila(`Lente ${l.tipo}: ${[l.organico, l.frame, l.franela, l.estuche].filter(Boolean).join(', ')}`, bs(l.total))).join('')}
    ${v.productosAdicionales.map((p) => fila(`${p.cantidad} × ${p.nombre}`, bs(p.total))).join('')}
    ${fila('Subtotal', bs(v.subtotal))}${v.descuento ? fila('Descuento', `- ${bs(v.descuento)}`) : ''}${fila('Total', bs(v.total), true)}
    ${fila('Método', v.metodoPago)}${fila('Pagado', bs(v.pagoEfectivo + v.pagoQR))}</table>
    ${tablaMedidas(medidas)}<p class="c">¡Gracias por su compra!</p>`);

export const pdfPago = (x: Entrega) =>
  emitir(`Comprobante de pago ${x.ventaId}`, x.tiendaId, x.tiendaNombre, x.tiendaCelular, `
    <table>${fila('Cliente', x.clientName)}${fila('Fecha de venta', x.fechaVenta)}</table><h3>Pagos</h3><table>
    ${x.pagos.map((p) => fila(`${p.fecha} · ${p.metodo}`, bs(p.monto))).join('')}
    ${fila('Total', bs(x.total), true)}${fila('Pagado', bs(x.montoPagado))}${fila('Saldo', bs(x.total - x.montoPagado), true)}</table>`);

/** Orden para laboratorio: sin precios. */
export const pdfEntrega = (x: Entrega) =>
  emitir(`Orden ${x.ventaId}`, x.tiendaId, x.tiendaNombre, x.tiendaCelular, `
    <table>${fila('Cliente', x.clientName)}${fila('Fecha', x.fechaVenta)}${fila('Tipo de lente', x.sistemaLente)}${fila('Orgánico', x.materialName)}${fila('Montura', x.frameName || '—')}
    ${fila('Accesorios', [x.accesorios.franela, x.accesorios.estuche].filter(Boolean).join(', ') || 'Ninguno')}${fila('Registrado por', x.registradoPor)}</table>${tablaMedidas(x.medidas)}`);

export const pdfMedidas = (m: Medidas, cliente: string, fecha: string | null, tienda?: { id: string; nombre: string }, nota?: string) =>
  emitir('Medidas oftálmicas', tienda?.id, tienda?.nombre ?? '', undefined,
    `<table>${fila('Cliente', cliente)}${fila('Fecha', soloFecha(fecha))}</table>${tablaMedidas(m)}${nota ? `<p>Nota: ${e(nota)}</p>` : ''}`);
