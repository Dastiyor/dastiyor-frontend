import React from 'react';
import { render, fireEvent, waitFor } from '@testing-library/react-native';
import { ThemeProvider } from '@/contexts/ThemeContext';
import { api } from '@/lib/api-client';
import { track } from '@/lib/analytics';
import { prepareService } from '@/lib/become-pro';
import { getTranslations } from '@/lib/i18n';
import { BecomeProSheet } from '../BecomeProSheet';

let mockUser: { role: string } | null;
const mockSwitchRole = jest.fn();
jest.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: mockUser, switchRole: mockSwitchRole }) }));
jest.mock('@/contexts/LanguageContext', () => ({
  useLanguage: () => ({ t: jest.requireActual('@/lib/i18n').getTranslations('en'), locale: 'en' }),
}));
jest.mock('@/lib/become-pro', () => ({ prepareService: jest.fn() }));
jest.mock('@/lib/analytics', () => ({
  track: jest.fn(),
  AnalyticsEvent: { AdOfferShown: 'ad_offer_shown', AdOfferAccepted: 'ad_offer_accepted', AdOfferDeclined: 'ad_offer_declined' },
}));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const a = getTranslations('en').adWarning;
const task = { category: 'Уборка', city: 'Душанбе', title: 'Убираю квартиры', description: '', amount: '' };
const handlers = { onDecline: jest.fn(), onSignIn: jest.fn(), onDone: jest.fn(), onClose: jest.fn() };
const sheet = () => render(<BecomeProSheet task={task} {...handlers} />, { wrapper: ({ children }) => <ThemeProvider>{children}</ThemeProvider> });

describe('BecomeProSheet', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockUser = { role: 'CUSTOMER' };
    (prepareService as jest.Mock).mockResolvedValue({ fromTask: '1' });
  });

  it('sends a guest to sign in', async () => {
    mockUser = null;
    fireEvent.press(sheet().getByText(a.becomeProvider));

    await waitFor(() => expect(handlers.onSignIn).toHaveBeenCalled());
    expect(mockSwitchRole).not.toHaveBeenCalled();
  });

  it('takes a provider straight to the service form', async () => {
    mockUser = { role: 'PROVIDER' };
    fireEvent.press(sheet().getByText(a.becomeProvider));

    await waitFor(() => expect(handlers.onDone).toHaveBeenCalledWith({ fromTask: '1' }));
    expect(mockSwitchRole).not.toHaveBeenCalled();
  });

  it('warns a customer about open tasks before switching the role', async () => {
    (api.get as jest.Mock).mockResolvedValue({ openTasks: 2, blocker: null });
    const view = sheet();
    fireEvent.press(view.getByText(a.becomeProvider));

    await waitFor(() => view.getByText(a.confirmTitle));
    expect(view.getByText(getTranslations('en').switchRole.openTasks.replace('{count}', '2'))).toBeTruthy();
    expect(mockSwitchRole).not.toHaveBeenCalled();

    fireEvent.press(view.getByText(a.confirm));
    await waitFor(() => expect(handlers.onDone).toHaveBeenCalled());
    expect(mockSwitchRole).toHaveBeenCalledWith('PROVIDER');
  });

  it('publishes the task when declined', () => {
    fireEvent.press(sheet().getByText(a.postAnyway));

    expect(handlers.onDecline).toHaveBeenCalled();
    expect(track).toHaveBeenCalledWith('ad_offer_declined');
  });
});
