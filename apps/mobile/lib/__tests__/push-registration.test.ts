import * as storage from '@/lib/storage';
import { canAskForPush, registerForPushNotifications, unregisterPushNotifications } from '@/lib/push';

jest.mock('@/lib/storage', () => ({ getItem: jest.fn(), setItem: jest.fn(), deleteItem: jest.fn() }));
jest.mock('@/lib/push', () => ({
  canAskForPush: jest.fn(), registerForPushNotifications: jest.fn(), unregisterPushNotifications: jest.fn(),
}));
const canAsk = canAskForPush as jest.Mock;
// A fresh module per test: enablePush asks once per launch.
let lib: typeof import('@/lib/push-registration');
const register = registerForPushNotifications as jest.Mock;

describe('push registration', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    canAsk.mockResolvedValue(true);
    jest.isolateModules(() => { lib = require('@/lib/push-registration'); });
  });

  it('asks for permission only through enablePush, once, and keeps the token', async () => {
    register.mockResolvedValue('tok');
    await lib.syncPushRegistration();
    expect(storage.setItem).toHaveBeenCalledWith('expo_push_token', 'tok');
    expect(register).toHaveBeenLastCalledWith(undefined);
    await lib.enablePush();
    expect(register).toHaveBeenLastCalledWith({ prompt: true });
    await lib.enablePush();
    expect(register).toHaveBeenCalledTimes(2);
  });

  it('does nothing when there is nothing to ask', async () => {
    canAsk.mockResolvedValue(false);
    await lib.enablePush();
    expect(register).not.toHaveBeenCalled();
  });

  it('stores nothing without a token and never throws', async () => {
    register.mockResolvedValueOnce(null).mockRejectedValueOnce(new Error('x'));
    await lib.syncPushRegistration();
    await expect(lib.syncPushRegistration()).resolves.toBeUndefined();
    expect(storage.setItem).not.toHaveBeenCalled();
  });

  it('unregisters the stored token', async () => {
    (storage.getItem as jest.Mock).mockResolvedValueOnce('tok').mockRejectedValueOnce(new Error('x'));
    await lib.clearPushRegistration();
    expect(unregisterPushNotifications).toHaveBeenCalledWith('tok');
    expect(storage.deleteItem).toHaveBeenCalledWith('expo_push_token');
    await expect(lib.clearPushRegistration()).resolves.toBeUndefined();
  });
});
