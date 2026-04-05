import { Stack, useSegments } from 'expo-router';
import { useEffect } from 'react';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import {
  useFonts,
  Nunito_400Regular,
  Nunito_600SemiBold,
  Nunito_700Bold,
  Nunito_800ExtraBold,
  Nunito_900Black,
} from '@expo-google-fonts/nunito';
import * as SplashScreen from 'expo-splash-screen';
import { Redirect } from 'expo-router';
import { AuthProvider } from '../contexts/AuthContext';
import { CartProvider } from '../contexts/CartContext';
import { useAuth } from '../hooks/useAuth';
import { isLoginAnimating } from '../utils/loginAnimation';

// Impede a splash nativa de se esconder automaticamente
SplashScreen.preventAutoHideAsync().catch(() => {});

// Guard de autenticação — usa <Redirect> (declarativo, confiável)
function NavigationGuard() {
  const { user, loading } = useAuth();
  const segments = useSegments();

  // Espera auth carregar antes de decidir
  if (loading) return null;

  const seg0       = (segments as string[])[0];
  const inSplash   = !seg0 || seg0 === 'index';
  const inLogin    = seg0 === 'login';
  const inRegister = seg0 === 'register';
  const isPublic   = inSplash || inLogin || inRegister;

  // Não logado tentando acessar rota privada → login
  if (!user && !isPublic) {
    return <Redirect href="/login" />;
  }

  // Já logado na tela de login/registro → home
  // Mas espera a animação de login terminar antes de redirecionar
  if (user && (inLogin || inRegister)) {
    if (isLoginAnimating()) return null;
    return <Redirect href="/(tabs)" />;
  }

  return null;
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Nunito_400Regular,
    Nunito_600SemiBold,
    Nunito_700Bold,
    Nunito_800ExtraBold,
    Nunito_900Black,
  });

  // Esconde a splash nativa assim que o layout monta — não espera fontes.
  // Nossa splash animada (index.tsx) já tem fundo laranja e cobre qualquer flash.
  useEffect(() => {
    SplashScreen.hideAsync().catch(() => {});
  }, []);

  return (
    // Fundo laranja cobre qualquer flash branco entre a splash nativa e a nossa
    <View style={{ flex: 1, backgroundColor: '#E86200' }}>
      <SafeAreaProvider>
        <AuthProvider>
          <CartProvider>
            <NavigationGuard />
            <Stack screenOptions={{ headerShown: false }}>
              <Stack.Screen name="index" />
              <Stack.Screen name="login" />
              <Stack.Screen name="register" />
              <Stack.Screen name="(tabs)" />
              <Stack.Screen
                name="restaurant/[id]"
                options={{ headerShown: false, animation: 'slide_from_right' }}
              />
              <Stack.Screen
                name="cart"
                options={{ headerShown: false, animation: 'slide_from_bottom', presentation: 'modal' }}
              />
              <Stack.Screen
                name="checkout"
                options={{ headerShown: false, animation: 'slide_from_right' }}
              />
              <Stack.Screen
                name="order/[id]"
                options={{ headerShown: false, animation: 'slide_from_right' }}
              />
            </Stack>
          </CartProvider>
        </AuthProvider>
      </SafeAreaProvider>
    </View>
  );
}
