import Constants from 'expo-constants';
import { elegirApi } from './lib/entorno';

export const API_URL = elegirApi({
  entorno: process.env.EXPO_PUBLIC_ENTORNO,
  url: process.env.EXPO_PUBLIC_API_URL,
  puerto: process.env.EXPO_PUBLIC_PUERTO,
  host: Constants.expoConfig?.hostUri,
  desarrollo: __DEV__,
});
if (__DEV__) console.log('Backend:', API_URL);
export const SOCKET_URL = API_URL.replace(/\/api$/, '');
export const TZ = 'America/La_Paz';

export const C = {
  fondo: '#F3F5F7', tarjeta: '#FFFFFF', texto: '#1F2633', suave: '#5F6B7B', borde: '#D9DFE5',
  primario: '#1F8A80', primarioOscuro: '#17716A', primarioSuave: '#DDF1EF',
  rojo: '#C62F2F', rojoSuave: '#FBE4E4', verde: '#1F7448', verdeSuave: '#DDF3E6',
  ambar: '#8A5700', ambarSuave: '#FCEFD3', azul: '#1D5FA8', azulSuave: '#E0ECF9', blanco: '#FFFFFF',
};
