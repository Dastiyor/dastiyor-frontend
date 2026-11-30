import { useEffect } from 'react';
import { Stack } from 'expo-router';
import { cancelReturnToTask } from '@/lib/auth-return';
import { useTheme } from '@/contexts/ThemeContext';

export default function AuthLayout() {
  const { colors } = useTheme();
  // Closed without signing in: a later, unrelated sign-in goes to the tabs.
  useEffect(() => cancelReturnToTask, []);

  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
      <Stack.Screen name="login" />
      <Stack.Screen name="register" />
      <Stack.Screen name="forgot-password" />
      <Stack.Screen name="reset-password" />
    </Stack>
  );
}
