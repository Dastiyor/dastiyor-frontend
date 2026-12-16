import React from 'react';
import { render, fireEvent, waitFor, act } from '@testing-library/react-native';
import { ThemeProvider } from '@/contexts/ThemeContext';
import { api } from '@/lib/api-client';
import { getTranslations } from '@/lib/i18n';
import ServiceFormScreen from '@/app/service-form';
import { router } from 'expo-router';
import { track } from '@/lib/analytics';

let mockRouteParams: Record<string, string> = {};
// The screen's focus callback, so a test can "come back" from another screen.
let mockFocus: () => void = () => {};
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn() },
  useLocalSearchParams: () => mockRouteParams,
  useNavigation: () => ({ setOptions: jest.fn() }),
  useFocusEffect: (callback: () => void) => { mockFocus = callback; },
}));
jest.mock('@/lib/api-client', () => ({ api: { get: jest.fn(), post: jest.fn(), patch: jest.fn() }, uploadFile: jest.fn() }));
jest.mock('@/lib/dialog', () => ({ Alert: { alert: jest.fn() } }));
jest.mock('expo-image-picker', () => ({}));
jest.mock('@/lib/analytics', () => ({ track: jest.fn(), AnalyticsEvent: { ServiceCreatedFromTask: 'service_created_from_task' } }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@/contexts/LanguageContext', () => ({
  useLanguage: () => ({ t: jest.requireActual('@/lib/i18n').getTranslations('en'), tr: (v: string) => v }),
}));

const s = getTranslations('en').services;
const get = api.get as jest.Mock;
const screen = () => render(<ServiceFormScreen />, { wrapper: ({ children }) => <ThemeProvider>{children}</ThemeProvider> });
const profile = { user: { categories: ['Сантехника'] } };

describe('ServiceFormScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockRouteParams = {};
    get.mockImplementation((url: string) => Promise.resolve(url === '/api/profile' ? profile : {
      services: [{ id: 's1', category: 'Сантехника', title: 'Замена крана', priceFrom: 80, description: null, images: [], status: 'ACTIVE' }],
    }));
  });

  it('publishes a new service in the first profile category', async () => {
    (api.post as jest.Mock).mockResolvedValue({});
    const view = screen();
    await waitFor(() => view.getByLabelText(s.name));

    fireEvent.changeText(view.getByLabelText(s.name), 'Замена крана');
    fireEvent.changeText(view.getByLabelText(s.priceFromLabel), '80 сом');
    fireEvent.press(view.getByText(s.publish));

    await waitFor(() => expect(router.back).toHaveBeenCalled());
    expect(api.post).toHaveBeenCalledWith('/api/services', {
      category: 'Сантехника', title: 'Замена крана', priceFrom: 80, description: '', images: [],
    });
  });

  it('opens with the task it came from and records the service', async () => {
    mockRouteParams = { fromTask: '1', category: 'Сантехника', title: 'Чиню краны', price: '50', description: 'Быстро' };
    (api.post as jest.Mock).mockResolvedValue({});
    const view = screen();
    await waitFor(() => view.getByDisplayValue('Чиню краны'));

    fireEvent.press(view.getByText(s.publish));

    await waitFor(() => expect(track).toHaveBeenCalledWith('service_created_from_task', { category: 'Сантехника' }));
    expect(router.replace).toHaveBeenCalledWith('/my-services');
    expect(router.back).not.toHaveBeenCalled();
  });

  it('will not publish contact details', async () => {
    const view = screen();
    await waitFor(() => view.getByLabelText(s.name));

    fireEvent.changeText(view.getByLabelText(s.name), 'Звоните +992 900 11 22 33');
    expect(view.getByText(s.noContacts)).toBeTruthy();
    fireEvent.press(view.getByText(s.publish));

    expect(api.post).not.toHaveBeenCalled();
  });

  it('picks up categories added in the profile and keeps what was typed', async () => {
    let categories: string[] = [];
    get.mockImplementation(() => Promise.resolve({ user: { categories } }));
    const view = screen();
    await waitFor(() => view.getByText(s.needCategory));
    fireEvent.changeText(view.getByLabelText(s.name), 'Замена крана');

    fireEvent.press(view.getByText(s.editProfile));
    categories = ['Сантехника'];
    await act(async () => mockFocus());

    expect(view.queryByText(s.needCategory)).toBeNull();
    expect(view.getByText('Сантехника')).toBeTruthy();
    expect(view.getByDisplayValue('Замена крана')).toBeTruthy();
  });

  it('says why it cannot publish yet', async () => {
    const view = screen();
    await waitFor(() => view.getByLabelText(s.name));
    expect(view.getByText(s.titleShort)).toBeTruthy();

    fireEvent.changeText(view.getByLabelText(s.name), 'Замена крана');

    expect(view.queryByText(s.titleShort)).toBeNull();
  });

  it('fills the form and patches when editing', async () => {
    mockRouteParams = { id: 's1' };
    (api.patch as jest.Mock).mockResolvedValue({});
    const view = screen();
    await waitFor(() => view.getByDisplayValue('Замена крана'));

    fireEvent.press(view.getByText(s.save));

    await waitFor(() => expect(api.patch).toHaveBeenCalledWith('/api/services/s1', expect.objectContaining({ priceFrom: 80 })));
  });
});
