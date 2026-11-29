// Socket del backend: refresca pantallas y avisa de ventas mientras la app está activa.
import { io, type Socket } from 'socket.io-client';
import { SOCKET_URL } from '../config';

export type Evento = 'nueva-venta' | 'venta-anulada' | 'pago-pendiente-actualizado' | 'entrega-pendiente-actualizada' | 'caja-actualizada' | 'refresh';
const EVENTOS: Evento[] = ['nueva-venta', 'venta-anulada', 'pago-pendiente-actualizado', 'entrega-pendiente-actualizada', 'caja-actualizada', 'refresh'];

let socket: Socket | null = null;
const oyentes = new Set<(e: Evento, datos: any) => void>();

export const conectar = (token: string) => {
  desconectar();
  socket = io(SOCKET_URL, { auth: { token }, transports: ['websocket'], reconnectionDelayMax: 30_000 });
  EVENTOS.forEach((e) => socket!.on(e, (datos) => oyentes.forEach((f) => f(e, datos))));
};
export const desconectar = () => {
  socket?.removeAllListeners();
  socket?.disconnect();
  socket = null;
};
export const escuchar = (f: (e: Evento, datos: any) => void) => {
  oyentes.add(f);
  return () => { oyentes.delete(f); };
};
