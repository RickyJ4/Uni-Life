import { useEffect } from 'react';
import { View } from 'react-native';
import { Stack, router, usePathname, useSegments } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import * as SplashScreen from 'expo-splash-screen';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import { BricolageGrotesque_500Medium, BricolageGrotesque_600SemiBold, BricolageGrotesque_700Bold, BricolageGrotesque_800ExtraBold } from '@expo-google-fonts/bricolage-grotesque';
import { Caveat_700Bold } from '@expo-google-fonts/caveat';
// Two faces for two scenes only: the magazine serif (fashion) and the arcade pixel font (gaming).
import { PlayfairDisplay_900Black } from '@expo-google-fonts/playfair-display/900Black';
import { PlayfairDisplay_900Black_Italic } from '@expo-google-fonts/playfair-display/900Black_Italic';
import { PlayfairDisplay_400Regular_Italic } from '@expo-google-fonts/playfair-display/400Regular_Italic';
import { PressStart2P_400Regular } from '@expo-google-fonts/press-start-2p/400Regular';
// The book's voice and the rubber stamp.
import { Fraunces_600SemiBold } from '@expo-google-fonts/fraunces/600SemiBold';
import { Fraunces_700Bold } from '@expo-google-fonts/fraunces/700Bold';
import { CourierPrime_700Bold } from '@expo-google-fonts/courier-prime/700Bold';

import { AuthProvider, gateHold, useAuth, useProfile } from '@/lib/auth';
import { isConfigured } from '@/lib/supabase';
import { usePush } from '@/lib/push';
import { C } from '@/lib/theme';
import { Loading } from '@/components/ui';

void SplashScreen.preventAutoHideAsync().catch(() => {});

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, staleTime: 15_000 } },
});

// Where you belong: setup (no project keys yet), sign-in, onboarding (no
// profile yet), or the book.
function Gate() {
  const { ready, session } = useAuth();
  const profile = useProfile();
  const segments = useSegments();
  const first = segments[0] as string | undefined;
  usePush(!!session && !!profile.data);
  const path = usePathname();

  // An invite link opened before sign-up: keep the code, open it once the book exists.
  useEffect(() => {
    const m = path.match(/^\/add\/([^/]+)/);
    if (m && (!session || !profile.data)) void AsyncStorage.setItem('ul-pending-invite', m[1]).catch(() => {});
  }, [path, session, profile.data]);
  useEffect(() => {
    if (!session || !profile.data || first !== '(tabs)') return;
    void AsyncStorage.getItem('ul-pending-invite').then((c) => {
      if (!c) return;
      void AsyncStorage.removeItem('ul-pending-invite');
      router.push({ pathname: '/add/[code]', params: { code: c } });
    }).catch(() => {});
  }, [session, profile.data, first]);

  useEffect(() => {
    if (!isConfigured) {
      if (first !== 'setup') router.replace('/setup');
      return;
    }
    if (!ready) return;
    if (!session) {
      if (first !== 'sign-in') router.replace('/sign-in');
      return;
    }
    if (profile.isLoading) return;
    if (!profile.data) {
      if (first !== 'onboarding') router.replace('/onboarding');
      return;
    }
    if (first === 'onboarding' && gateHold.current) return;
    if (first === 'sign-in' || first === 'onboarding' || first === 'setup') router.replace('/');
  }, [ready, session, profile.isLoading, profile.data, first]);

  return null;
}

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    BricolageGrotesque_500Medium, BricolageGrotesque_600SemiBold, BricolageGrotesque_700Bold, BricolageGrotesque_800ExtraBold,
    Caveat_700Bold,
    PlayfairDisplay_900Black, PlayfairDisplay_900Black_Italic, PlayfairDisplay_400Regular_Italic, PressStart2P_400Regular,
    Fraunces_600SemiBold, Fraunces_700Bold, CourierPrime_700Bold,
  });

  // Phones stay upright and iPads turn any way: set natively (Info.plist / manifest), not at runtime.
  useEffect(() => {
    if (fontsLoaded) void SplashScreen.hideAsync().catch(() => {});
  }, [fontsLoaded]);

  // The navigator must render from the very first frame (expo-router updates
  // it as soon as the start link resolves), so fonts load behind a cover.
  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <StatusBar style="dark" />
          {fontsLoaded ? <Gate /> : null}
          <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: C.paper } }}>
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="write" options={{ presentation: 'modal' }} />
            <Stack.Screen name="remix" options={{ presentation: 'modal' }} />
            <Stack.Screen name="wrapped" options={{ animation: 'fade' }} />
            <Stack.Screen name="first-new" options={{ presentation: 'modal' }} />
            <Stack.Screen name="table-new" options={{ presentation: 'modal' }} />
            <Stack.Screen name="sign-in" options={{ animation: 'fade' }} />
            <Stack.Screen name="onboarding" options={{ animation: 'fade' }} />
            <Stack.Screen name="tutorial" options={{ animation: 'fade', gestureEnabled: false }} />
          </Stack>
          {fontsLoaded ? null : (
            <View style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: C.paper }}>
              <Loading />
            </View>
          )}
        </AuthProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
