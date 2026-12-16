import React from 'react';
import { act, render, fireEvent, waitFor } from '@testing-library/react-native';
import { ThemeProvider } from '@/contexts/ThemeContext';
import { api } from '@/lib/api-client';
import { Alert } from '@/lib/dialog';
import { getTranslations } from '@/lib/i18n';
import * as storage from '@/lib/storage';
import LoginScreen from '@/app/(auth)/login';
import RegisterScreen from '@/app/(auth)/register';

jest.mock('expo-router', () => ({ router: { push: jest.fn() }, Link: () => null }));
jest.mock('@/lib/nav', () => ({ goBack: jest.fn(), replaceFromModal: jest.fn() }));
jest.mock('@/lib/api-client', () => ({ api: { post: jest.fn() }, ApiError: class extends Error {} }));
jest.mock('@/lib/dialog', () => ({ Alert: { alert: jest.fn() } }));
jest.mock('@/lib/storage', () => ({ getItem: jest.fn(), setItem: jest.fn(), deleteItem: jest.fn() }));
jest.mock('@/lib/google-signin', () => ({ googleConfigured: false, signInWithGoogle: jest.fn() }));
jest.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({}) }));
jest.mock('@/contexts/LanguageContext', () => ({
  useLanguage: () => ({ t: jest.requireActual('@/lib/i18n').getTranslations('en'), locale: 'en' }),
}));
jest.mock('@/components/LanguageButton', () => ({ LanguageButton: () => null }));
jest.mock('expo-apple-authentication', () => ({
  AppleAuthenticationButton: () => null,
  AppleAuthenticationButtonType: {}, AppleAuthenticationButtonStyle: {}, AppleAuthenticationScope: {},
}));
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(), notificationAsync: jest.fn(),
  ImpactFeedbackStyle: {}, NotificationFeedbackType: {},
}));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const t = getTranslations('en');
const wrapper = ({ children }: { children: React.ReactNode }) => <ThemeProvider>{children}</ThemeProvider>;

describe('a number with no account', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    // An older, unfinished sign-up left another number behind.
    (storage.getItem as jest.Mock).mockImplementation(async (key: string) =>
      key === 'registration_draft' ? JSON.stringify({ fullName: 'Ali', phoneLocal: '911111111' }) : null);
    (storage.setItem as jest.Mock).mockResolvedValue(undefined);
  });

  it('is filled in on the sign-up screen, over an older draft, once', async () => {
    (api.post as jest.Mock).mockRejectedValue(Object.assign(new Error('Not registered'), { code: 'ACCOUNT_NOT_FOUND' }));
    const login = render(<LoginScreen />, { wrapper });
    fireEvent.changeText(login.getByLabelText(t.register.phone), '901234567');
    await act(async () => { fireEvent.press(login.getByLabelText(t.login.getCode)); });
    await waitFor(() => expect(Alert.alert).toHaveBeenCalled());
    const buttons = (Alert.alert as jest.Mock).mock.calls[0][2];
    act(() => buttons[1].onPress());
    login.unmount();

    const first = render(<RegisterScreen />, { wrapper });
    await first.findByDisplayValue('Ali'); // the draft has been read
    expect(first.getByDisplayValue('901234567')).toBeTruthy();
    first.unmount();

    const later = render(<RegisterScreen />, { wrapper });
    expect(await later.findByDisplayValue('911111111')).toBeTruthy();
  });
});
