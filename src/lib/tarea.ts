// Revisión periódica con la app cerrada o en segundo plano.
import * as BackgroundTask from 'expo-background-task';
import * as TaskManager from 'expo-task-manager';
import { leer, leerToken } from './almacen';
import { nativo, sincronizar, TAREA } from './avisos';
import { getToken, setToken } from './http';
import type { Usuario } from './tipos';

if (nativo) {
  TaskManager.defineTask(TAREA, async () => {
    try {
      const usuario = await leer<Usuario | null>('usuario', null);
      const token = await leerToken();
      if (!usuario || !token) return BackgroundTask.BackgroundTaskResult.Success;
      if (!getToken()) setToken(token);
      await sincronizar(usuario);
      return BackgroundTask.BackgroundTaskResult.Success;
    } catch {
      return BackgroundTask.BackgroundTaskResult.Failed;
    }
  });
}
