import { useEffect } from 'react';
import { Platform } from 'react-native';
import * as NavigationBar from 'expo-navigation-bar';
import { Stack, router, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, initialWindowMetrics } from 'react-native-safe-area-context';
import * as SplashScreen from 'expo-splash-screen';
import { AuthProvider, useAuth } from '@/contexts/AuthContext';
import { LanguageProvider, useLanguage } from '@/contexts/LanguageContext';
import { ToastProvider } from '@/contexts/ToastContext';
import { ThemeProvider, useTheme } from '@/contexts/ThemeContext';
import { NotifPrefsProvider } from '@/contexts/NotifPrefsContext';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { FONT_FAMILY } from '@/components/AppText';
import { AppUpdate } from '@/components/AppUpdate';
import { OfflineBanner } from '@/components/OfflineBanner';
import { DialogHost } from '@/lib/dialog';
import { HeaderBackArrow } from '@/components/HeaderBackArrow';
import { initErrorReporting } from '@/lib/errorReporting';
import { initAnalytics, track, screen, AnalyticsEvent } from '@/lib/analytics';
import { screenName } from '@/lib/screen-name';
import { initAttribution } from '@/lib/attribution';
import { initNotificationHandlers } from '@/lib/notifications-handler';

SplashScreen.preventAutoHideAsync();
initErrorReporting();
initAnalytics();
track(AnalyticsEvent.AppOpen);
initAttribution();

function ThemedStack() {
  const { colors, isDark } = useTheme();
  const { t } = useLanguage();
  const nav = t.navigation;

  useEffect(() => {
    initNotificationHandlers().catch(() => {});
  }, []);

  // A Google/Apple account has no phone until it verifies one, and the server
  // says so on the user. Hold it on verify-phone from wherever it lands --
  // sign-in, cold start, or backing out of the screen.
  const { user, loading } = useAuth();
  const segments = useSegments();
  const currentScreen = screenName(segments);
  // app/index hides the splash, but a link that launches the app opens its own
  // screen without ever mounting it.
  const openedElsewhere = !loading && !!(segments as string[])[0];
  useEffect(() => {
    if (openedElsewhere) SplashScreen.hideAsync().catch(() => {});
  }, [openedElsewhere]);
  useEffect(() => {
    screen(currentScreen);
  }, [currentScreen]);
  const mustVerifyPhone = !!user?.phoneVerificationRequired;
  const onVerifyPhone = (segments[0] as string | undefined) === 'verify-phone';
  useEffect(() => {
    if (mustVerifyPhone && !onVerifyPhone) router.replace({ pathname: '/verify-phone', params: { forced: '1' } });
  }, [mustVerifyPhone, onVerifyPhone]);

  // Android tints its navigation bar buttons from the system appearance, not
  // ours: with the phone in light mode and the app switched to dark, a white
  // strip stayed under every screen. Tell it what the app is showing. The
  // onboarding screen is white whatever the theme.
  const onOnboarding = (segments[0] as string | undefined) === '(onboarding)';
  useEffect(() => {
    if (Platform.OS === 'android') NavigationBar.setStyle(isDark && !onOnboarding ? 'dark' : 'light');
  }, [isDark, onOnboarding]);

  // Pushed screens show a plain "←" instead of the platform's "‹ Back" (see
  // HeaderBackArrow). Modal screens close by swiping down and get none.
  const back = {
    headerBackVisible: false,
    headerLeft: ({ tintColor }: { tintColor?: string }) => <HeaderBackArrow tintColor={tintColor} label={nav.back} />,
  };

  return (
    <>
    {/* Follow the in-app theme, not the system one: Info.plist pins the system
        appearance to Light, so style="auto" drew dark icons on the dark header. */}
    <StatusBar style={isDark ? 'light' : 'dark'} />
    <Stack
      screenOptions={{
        // Without it a screen is the navigator's light grey until it draws itself:
        // a white flash on every push in the dark theme.
        contentStyle: { backgroundColor: colors.bg },
        headerStyle: { backgroundColor: colors.surface },
        headerTintColor: colors.text,
        headerShadowVisible: false,
        headerBackTitle: nav.back,
        headerTitleStyle: { fontFamily: FONT_FAMILY, fontWeight: '700' },
        headerBackTitleStyle: { fontFamily: FONT_FAMILY },
      }}
    >
      <Stack.Screen name="index" options={{ headerShown: false }} />
      <Stack.Screen name="(onboarding)" options={{ headerShown: false, animation: 'none' }} />
      <Stack.Screen name="(auth)" options={{ headerShown: false, presentation: 'modal' }} />
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="task/[id]" options={{ title: nav.task, ...back }} />
      <Stack.Screen name="respond/[id]" options={{ title: nav.respond, presentation: 'modal' }} />
      <Stack.Screen name="chat/[partnerId]" options={{ ...back }} />
      <Stack.Screen name="create-task" options={{ title: nav.createTask, presentation: 'modal' }} />
      {/* Native headers, like every pushed screen: a headerless screen under one with a header
          intermittently left the upper screen's back button and swipe-back dead on iOS. */}
      <Stack.Screen name="notifications" options={{ title: nav.notifications, ...back }} />
      <Stack.Screen name="profile" options={{ title: t.tabs.profile, ...back }} />
      <Stack.Screen name="about" options={{ title: nav.about, ...back }} />
      <Stack.Screen name="contact" options={{ title: nav.contact, ...back }} />
      <Stack.Screen name="review/[taskId]" options={{ title: nav.review, presentation: 'modal' }} />
      <Stack.Screen name="provider/[id]" options={{ title: nav.provider, ...back }} />
      <Stack.Screen name="change-password" options={{ title: nav.changePassword, ...back }} />
      <Stack.Screen name="switch-role" options={{ title: nav.switchRole, ...back }} />
      <Stack.Screen name="change-email" options={{ title: nav.changeEmail, ...back }} />
      <Stack.Screen name="edit-profile" options={{ title: nav.editProfile, ...back }} />
      <Stack.Screen name="portfolio" options={{ title: nav.portfolio, ...back }} />
      <Stack.Screen name="my-services" options={{ title: nav.myServices, ...back }} />
      <Stack.Screen name="service-form" options={{ title: nav.serviceForm, ...back }} />
      <Stack.Screen name="subscription" options={{ title: nav.subscription, ...back }} />
      <Stack.Screen name="analytics" options={{ title: t.analytics.title, ...back }} />
      {/* Forced (see the guard above) it has no way back. Keyed on the route
          param, which unlike the user flag does not change while the screen is
          mounted. */}
      <Stack.Screen
        name="verify-phone"
        options={({ route }) => {
          const forced = (route.params as { forced?: string } | undefined)?.forced === '1';
          return forced
            ? { title: nav.verifyPhone, gestureEnabled: false, headerBackVisible: false }
            : { title: nav.verifyPhone, ...back };
        }}
      />
    </Stack>
    </>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider initialMetrics={initialWindowMetrics}>
    <ThemeProvider>
    <LanguageProvider>
      <ErrorBoundary>
        <ToastProvider>
        <NotifPrefsProvider>
        <AuthProvider>
          <AppUpdate>
            <ThemedStack />
          </AppUpdate>
          <OfflineBanner />
          <DialogHost />
        </AuthProvider>
        </NotifPrefsProvider>
        </ToastProvider>
      </ErrorBoundary>
    </LanguageProvider>
    </ThemeProvider>
    </SafeAreaProvider>
  );
}
