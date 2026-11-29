import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider } from './src/context/Auth';
import { ToastProvider } from './src/context/Toast';
import { Navegacion } from './src/navigation/Navegacion';

export default function App() {
  return (
    <SafeAreaProvider>
      <ToastProvider>
        <AuthProvider>
          <StatusBar style="dark" />
          <Navegacion />
        </AuthProvider>
      </ToastProvider>
    </SafeAreaProvider>
  );
}
