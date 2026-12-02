import { PressStart2P_400Regular } from '@expo-google-fonts/press-start-2p';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { COLORS, FONTS } from '@/constants/theme';
import { AppStoreProvider, useAppStore } from '@/store/AppStore';
import { AuthProvider, useAuth } from '@/store/Auth';

// Keep the splash screen up until fonts, the saved login, and the climber's data are
// ready, so the app never flashes the sign-in screen or empty tabs.
SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  return (
    <AuthProvider>
      <AppStoreProvider>
        <RootStack />
      </AppStoreProvider>
    </AuthProvider>
  );
}

function RootStack() {
  const [fontsLoaded, fontError] = useFonts({ PressStart2P_400Regular });
  const { ready: authReady } = useAuth();
  const { status } = useAppStore();
  const ready = (fontsLoaded || !!fontError) && authReady && status !== 'loading';

  useEffect(() => {
    if (ready) SplashScreen.hideAsync();
  }, [ready]);

  if (!ready) return null;

  const signedIn = status === 'ready';

  return (
    <>
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: COLORS.background },
          headerTintColor: COLORS.text,
          headerTitleStyle: { fontFamily: FONTS.retro, fontSize: 13 },
          contentStyle: { backgroundColor: COLORS.background },
        }}
      >
        <Stack.Protected guard={signedIn}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen
            name="create-climb"
            options={{ presentation: 'modal', title: 'Log a Climb' }}
          />
          <Stack.Screen name="post/[id]" options={{ title: 'Climb' }} />
        </Stack.Protected>
        <Stack.Protected guard={!signedIn}>
          <Stack.Screen name="sign-in" options={{ headerShown: false }} />
        </Stack.Protected>
      </Stack>
    </>
  );
}
