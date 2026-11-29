export const API_URL = (process.env.EXPO_PUBLIC_API_URL || 'https://optical-back.onrender.com/api').replace(/\/$/, '');
export const SOCKET_URL = API_URL.replace(/\/api$/, '');
export const TZ = 'America/La_Paz';

export const C = {
  fondo: '#F3F5F7', tarjeta: '#FFFFFF', texto: '#1F2633', suave: '#5F6B7B', borde: '#D9DFE5',
  primario: '#1F8A80', primarioOscuro: '#17716A', primarioSuave: '#DDF1EF',
  rojo: '#C62F2F', rojoSuave: '#FBE4E4', verde: '#1F7448', verdeSuave: '#DDF3E6',
  ambar: '#8A5700', ambarSuave: '#FCEFD3', azul: '#1D5FA8', azulSuave: '#E0ECF9', blanco: '#FFFFFF',
};
