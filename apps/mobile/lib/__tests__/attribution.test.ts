import { Linking, Platform } from 'react-native';
import * as storage from '@/lib/storage';
import { track } from '@/lib/analytics';
import { hasNativeModule } from '@/lib/optional-native';

jest.mock('@/lib/storage', () => ({ getItem: jest.fn(), setItem: jest.fn() }));
jest.mock('@/lib/analytics', () => ({
  track: jest.fn(),
  AnalyticsEvent: { InstallAttributed: 'install_attributed', DeepLinkOpened: 'deep_link_opened' },
}));
jest.mock('@/lib/optional-native', () => ({ hasNativeModule: jest.fn(() => true) }));
jest.mock('expo-application', () => ({ getInstallReferrerAsync: jest.fn().mockResolvedValue('utm_source=instagram&utm_medium=cpc') }));

const flush = () => new Promise((r) => setTimeout(r, 0));
const os = Platform.OS;
// A fresh module each time: initAttribution runs once per launch.
const load = (): typeof import('@/lib/attribution') => {
  let mod!: typeof import('@/lib/attribution');
  jest.isolateModules(() => { mod = require('@/lib/attribution'); });
  return mod;
};

describe('attribution', () => {
  let onUrl: (e: { url: string }) => void = () => {};
  beforeEach(() => {
    jest.clearAllMocks();
    Platform.OS = 'android';
    (hasNativeModule as jest.Mock).mockReturnValue(true);
    (storage.getItem as jest.Mock).mockResolvedValue(null);
    jest.spyOn(Linking, 'getInitialURL').mockResolvedValue(null);
    jest.spyOn(Linking, 'addEventListener').mockImplementation(((_: string, cb: typeof onUrl) => { onUrl = cb; return { remove: jest.fn() }; }) as never);
  });
  afterAll(() => { Platform.OS = os; });

  it('keeps campaign parameters only', () => {
    const { campaignParams } = load();
    expect(campaignParams('dastiyor://task/1?utm_source=ig&token=secret&utm_campaign=a+b%21&utm_term#x')).toEqual({ utm_source: 'ig', utm_campaign: 'a b!' });
    expect(campaignParams('gclid=%E0%A4%A')).toEqual({ gclid: '%E0%A4%A' });
    expect(campaignParams('dastiyor://task/1')).toEqual({});
  });

  it('sends the install referrer once, on Android', async () => {
    load().initAttribution();
    await flush();
    expect(track).toHaveBeenCalledWith('install_attributed', {
      utm_source: 'instagram', utm_medium: 'cpc',
      $set_once: { initial_utm_source: 'instagram', initial_utm_medium: 'cpc' },
    });
    expect(storage.setItem).toHaveBeenCalledWith('install_referrer_sent', '1');
  });

  it.each([
    ['on iOS', () => { Platform.OS = 'ios'; }],
    ['without the module', () => (hasNativeModule as jest.Mock).mockReturnValue(false)],
    ['a second time', () => (storage.getItem as jest.Mock).mockResolvedValue('1')],
  ])('sends no referrer %s', async (_name, arrange) => {
    arrange();
    load().initAttribution();
    await flush();
    expect(track).not.toHaveBeenCalled();
  });

  it('swallows failures reading the referrer or the first link', async () => {
    (storage.getItem as jest.Mock).mockRejectedValue(new Error('x'));
    (Linking.getInitialURL as jest.Mock).mockRejectedValue(new Error('x'));
    load().initAttribution();
    await flush();
    expect(track).not.toHaveBeenCalled();
  });

  it('records links that carry a campaign, at launch and later', async () => {
    Platform.OS = 'ios';
    (Linking.getInitialURL as jest.Mock).mockResolvedValue('dastiyor://?utm_source=sms');
    const { initAttribution } = load();
    initAttribution();
    initAttribution();
    await flush();
    onUrl({ url: 'dastiyor://task/1' });
    onUrl({ url: 'dastiyor://?utm_source=ad' });
    expect((track as jest.Mock).mock.calls.map((c) => c[1].utm_source)).toEqual(['sms', 'ad']);
    expect(Linking.addEventListener).toHaveBeenCalledTimes(1);
  });
});
