import { registerRootComponent } from 'expo';
// La tarea en segundo plano debe definirse antes de montar la app.
import './src/lib/tarea';
import App from './App';

registerRootComponent(App);
