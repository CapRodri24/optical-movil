# OptiSystem móvil

App de Android e iOS (Expo SDK 58, React Native, TypeScript). Usa el mismo backend y la misma base que la web.

## Empezar

```powershell
npm install
npx expo start
```

Abre **Expo Go** (versión compatible con SDK 58) y escanea el QR. Algunas funciones en segundo plano necesitan un build propio.

Copia `.env.example` como `.env` y elige el backend con `EXPO_PUBLIC_ENTORNO`:

- `local`: tu PC, en el puerto 5000. La IP se detecta sola; el teléfono debe estar en la misma Wi-Fi.
- `produccion`: Render.

Tras cambiarlo reinicia con `npx expo start --clear`. La terminal muestra `Backend: ...` con la URL en uso.
Los builds instalables usan siempre producción. El backend local usa la base que indique **su propio** `.env`.

## Generar la app

```powershell
npx eas-cli build --profile preview --platform android
npx eas-cli build --profile production --platform all
```

`preview` genera un APK instalable. iOS requiere cuenta de Apple Developer. Antes del primer build revisa en `app.json` los identificadores `com.spiderlabs.optisystem`: no se pueden cambiar después de publicar.

## Estructura

- `src/lib`: API, sesión, permisos, reglas ópticas, notificaciones, PDF.
- `src/context`: sesión, tienda seleccionada y mensajes.
- `src/components`: piezas reutilizables.
- `src/navigation`: rutas, pestañas y botón atrás.
- `src/screens`: pantallas.

## Botón atrás

- Android: vuelve a la pantalla anterior; desde otra pestaña va al inicio; en el inicio pide pulsar dos veces para salir. La casita de la cabecera lleva al inicio desde cualquier pantalla.
- iOS: gesto desde el borde y flecha de la cabecera.
- Las hojas inferiores se cierran con atrás, salvo mientras guardan.
- Los formularios con cambios preguntan antes de salir.

## Notificaciones

Son **locales**: las programa el propio teléfono, sin tocar el backend.

| Aviso | Cuándo |
|---|---|
| Resumen diario | Entregas pendientes y saldos, a la hora elegida, con los datos de la última revisión |
| Caja abierta | A la hora elegida, si quedó abierta en la última revisión |
| Stock bajo | Cuando un producto baja de su mínimo |
| Venta nueva | De otro usuario, con la app abierta |
| Pago del sistema | Desde 5 días antes (administrador) |
| Solicitudes | Nuevas solicitudes (Spider Admin) |

Con la app cerrada se revisa periódicamente, cuando Android o iOS lo permiten: no es inmediato, y la sesión dura 12 horas. Para avisos instantáneos con la app cerrada hace falta push desde el backend.
