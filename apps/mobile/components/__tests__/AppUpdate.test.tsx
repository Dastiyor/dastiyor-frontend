import React from 'react';
import { AppState, Linking, Text } from 'react-native';
import { act, fireEvent, render } from '@testing-library/react-native';
import { useSegments } from 'expo-router';
import * as Notifications from 'expo-notifications';
import * as Updates from 'expo-updates';
import { LanguageProvider } from '@/contexts/LanguageContext';
import { ThemeProvider } from '@/contexts/ThemeContext';
import * as storage from '@/lib/storage';
import * as appUpdate from '@/lib/app-update';
import { AppUpdate } from '../AppUpdate';

jest.mock('expo-updates', () => ({
  isEnabled: true,
  useUpdates: jest.fn(),
  reloadAsync: jest.fn(),
  checkForUpdateAsync: jest.fn(),
  fetchUpdateAsync: jest.fn(),
}));
jest.mock('expo-splash-screen', () => ({ hideAsync: jest.fn().mockResolvedValue(undefined) }));
jest.mock('@/lib/storage', () => ({
  getItem: jest.fn(), setItem: jest.fn(), deleteItem: jest.fn(),
}));

const SCREEN = 'Обновляем Dastiyor…';
const BANNER = 'Обновление готово';
const update = { type: 'new', updateId: 'u1', createdAt: new Date(0), manifest: {} };
const idle = {
  currentlyRunning: { isEmergencyLaunch: false },
  isStartupProcedureRunning: true, isUpdateAvailable: false, isUpdatePending: false,
};
const found = { ...idle, isUpdateAvailable: true, availableUpdate: update };
const ready = { ...found, isStartupProcedureRunning: false, isUpdatePending: true, downloadedUpdate: update };

const tree = () => (
  <ThemeProvider><LanguageProvider><AppUpdate><Text>app</Text></AppUpdate></LanguageProvider></ThemeProvider>
);
const report = (state: object) => (Updates.useUpdates as jest.Mock).mockReturnValue(state);

async function launch(state: object) {
  report(state);
  const view = render(tree());
  await act(async () => {});
  return {
    ...view,
    become: async (next: object) => { report(next); view.rerender(tree()); await act(async () => {}); },
  };
}
const wait = (ms: number) => act(async () => { jest.advanceTimersByTime(ms); });

let appStateChanged: ((s: string) => void) | null;

beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers();
  appStateChanged = null;
  jest.spyOn(appUpdate, 'updatesEnabled').mockReturnValue(true);
  jest.spyOn(Linking, 'getInitialURL').mockResolvedValue(null);
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, cb) => {
    appStateChanged = cb as (s: string) => void;
    return { remove: () => { appStateChanged = null; } } as ReturnType<typeof AppState.addEventListener>;
  });
  (storage.getItem as jest.Mock).mockResolvedValue(null);
  (storage.setItem as jest.Mock).mockResolvedValue(undefined);
  (Updates.reloadAsync as jest.Mock).mockResolvedValue(undefined);
  (Notifications.getLastNotificationResponseAsync as jest.Mock).mockResolvedValue(null);
  (useSegments as jest.Mock).mockReturnValue(['(tabs)']);
});
afterEach(() => { jest.useRealTimers(); jest.restoreAllMocks(); });

describe('at launch', () => {
  it('shows only the app when there is no update', async () => {
    const view = await launch(idle);
    await wait(10_000);
    expect(view.getByText('app')).toBeTruthy();
    expect(view.queryByText(SCREEN)).toBeNull();
    expect(Updates.reloadAsync).not.toHaveBeenCalled();
  });

  it('shows the update screen, then restarts once, remembering the update first', async () => {
    const view = await launch(found);
    expect(view.getByText(SCREEN)).toBeTruthy();
    expect(Updates.reloadAsync).not.toHaveBeenCalled();
    await view.become(ready);
    await view.become({ ...ready });
    expect(Updates.reloadAsync).toHaveBeenCalledTimes(1);
    expect(storage.setItem).toHaveBeenCalledWith('update_restart_attempted', 'u1');
    expect(view.getByText(SCREEN)).toBeTruthy();
  });

  it('lets the person in after 5 seconds and offers the late update in the banner', async () => {
    const view = await launch(found);
    await wait(appUpdate.UPDATE_SCREEN_MAX_MS);
    expect(view.queryByText(SCREEN)).toBeNull();
    await view.become(ready);
    expect(Updates.reloadAsync).not.toHaveBeenCalled();
    expect(view.getByText(BANNER)).toBeTruthy();
    fireEvent.press(view.getByText('Перезапустить'));
    await act(async () => {});
    expect(Updates.reloadAsync).toHaveBeenCalledTimes(1);
  });

  it('leaves the app alone when the update is found late', async () => {
    const view = await launch(idle);
    await wait(appUpdate.UPDATE_SCREEN_WINDOW_MS);
    await view.become(found);
    expect(view.queryByText(SCREEN)).toBeNull();
  });

  it('leaves the app alone once the person has touched it', async () => {
    const view = await launch(idle);
    fireEvent(view.getByText('app'), 'startShouldSetResponderCapture');
    await view.become(ready);
    expect(view.queryByText(SCREEN)).toBeNull();
    expect(Updates.reloadAsync).not.toHaveBeenCalled();
  });

  it('does not take over a launch from a link or a notification', async () => {
    (Linking.getInitialURL as jest.Mock).mockResolvedValue('dastiyor://task/1');
    expect((await launch(ready)).queryByText(SCREEN)).toBeNull();
    (Linking.getInitialURL as jest.Mock).mockResolvedValue(null);
    (Notifications.getLastNotificationResponseAsync as jest.Mock).mockResolvedValue({ notification: {} });
    expect((await launch(ready)).queryByText(SCREEN)).toBeNull();
    expect(Updates.reloadAsync).not.toHaveBeenCalled();
  });

  it('closes the screen when the download fails', async () => {
    const view = await launch(found);
    await view.become({ ...found, isStartupProcedureRunning: false, downloadError: new Error('x') });
    expect(view.queryByText(SCREEN)).toBeNull();
  });

  it('closes the screen when the restart fails or never comes', async () => {
    (Updates.reloadAsync as jest.Mock).mockRejectedValueOnce(new Error('x'));
    expect((await launch(ready)).queryByText(SCREEN)).toBeNull();
    const stuck = await launch(ready);
    expect(stuck.getByText(SCREEN)).toBeTruthy();
    await wait(appUpdate.RESTART_MAX_MS);
    expect(stuck.queryByText(SCREEN)).toBeNull();
  });

  it('does not restart again for an update that failed to start', async () => {
    (storage.getItem as jest.Mock).mockImplementation(async (k) => (k === 'update_restart_attempted' ? 'u1' : null));
    const view = await launch(ready);
    await wait(10_000);
    expect(view.queryByText(BANNER)).toBeNull();
    expect(Updates.reloadAsync).not.toHaveBeenCalled();
  });

  it('ignores a finished download that brought nothing', async () => {
    const view = await launch({ ...idle, isStartupProcedureRunning: false, isUpdatePending: true });
    await wait(10_000);
    expect(view.queryByText(BANNER)).toBeNull();
    expect(Updates.reloadAsync).not.toHaveBeenCalled();
  });
});

describe('the banner', () => {
  it('stays off forms and chats, and goes away when dismissed', async () => {
    const view = await launch(idle);
    await wait(appUpdate.UPDATE_SCREEN_WINDOW_MS);
    (useSegments as jest.Mock).mockReturnValue(['create-task']);
    await view.become(ready);
    expect(view.queryByText(BANNER)).toBeNull();
    (useSegments as jest.Mock).mockReturnValue(['(tabs)']);
    await view.become(ready);
    fireEvent.press(view.getByLabelText('Позже'));
    expect(view.queryByText(BANNER)).toBeNull();
  });
});

describe('coming back to the app', () => {
  const settled = { ...idle, isStartupProcedureRunning: false };

  it('looks for an update at most every 30 minutes', async () => {
    (Updates.checkForUpdateAsync as jest.Mock).mockResolvedValue({ isAvailable: true });
    await launch(settled);
    await act(async () => { appStateChanged?.('active'); });
    expect(Updates.checkForUpdateAsync).not.toHaveBeenCalled();
    await wait(appUpdate.FOREGROUND_CHECK_MS);
    await act(async () => { appStateChanged?.('active'); });
    await act(async () => { appStateChanged?.('active'); });
    expect(Updates.checkForUpdateAsync).toHaveBeenCalledTimes(1);
    expect(Updates.fetchUpdateAsync).toHaveBeenCalledTimes(1);
  });

  it('survives a failed check', async () => {
    (Updates.checkForUpdateAsync as jest.Mock).mockRejectedValue(new Error('offline'));
    await expect(appUpdate.downloadUpdate()).resolves.toBeUndefined();
    expect(Updates.fetchUpdateAsync).not.toHaveBeenCalled();
  });
});

it('renders just the app where updates are off', async () => {
  (appUpdate.updatesEnabled as jest.Mock).mockReturnValue(false);
  expect((await launch(ready)).queryByText(SCREEN)).toBeNull();
});
