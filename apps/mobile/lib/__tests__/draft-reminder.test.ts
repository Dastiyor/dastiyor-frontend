import * as storage from '@/lib/storage';
import { scheduleDraftReminder, cancelDraftReminder, DRAFT_REMINDER_SECONDS } from '@/lib/draft-reminder';
import { getTranslations } from '@/lib/i18n';

jest.mock('@/lib/storage', () => ({ getItem: jest.fn() }));

const Notifications = jest.requireMock('expo-notifications');

describe('draft reminder', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    Notifications.getPermissionsAsync.mockResolvedValue({ status: 'granted' });
    Notifications.scheduleNotificationAsync = jest.fn().mockResolvedValue('id');
    Notifications.cancelScheduledNotificationAsync = jest.fn().mockResolvedValue(undefined);
    (storage.getItem as jest.Mock).mockResolvedValue(null);
  });

  it.each([[null, 'ru'], ['tj', 'tj'], ['en', 'en']] as const)('schedules in the app language (%s)', async (stored, locale) => {
    (storage.getItem as jest.Mock).mockResolvedValue(stored);
    await scheduleDraftReminder();
    const request = Notifications.scheduleNotificationAsync.mock.calls[0][0];
    expect(request.content).toEqual({ ...getTranslations(locale).draftReminder, data: { link: '/create-task' } });
    expect(request.trigger.seconds).toBe(DRAFT_REMINDER_SECONDS);
    expect(request.identifier).toBe('task-draft-reminder');
  });

  it('never asks for permission, and schedules nothing without it', async () => {
    Notifications.getPermissionsAsync.mockResolvedValue({ status: 'undetermined' });
    await scheduleDraftReminder();
    expect(Notifications.requestPermissionsAsync).not.toHaveBeenCalled();
    expect(Notifications.scheduleNotificationAsync).not.toHaveBeenCalled();
  });

  it('a cancel right after a schedule wins', async () => {
    const order: string[] = [];
    Notifications.scheduleNotificationAsync.mockImplementation(async () => { order.push('schedule'); });
    Notifications.cancelScheduledNotificationAsync.mockImplementation(async () => { order.push('cancel'); });
    scheduleDraftReminder();
    await cancelDraftReminder();
    expect(order).toEqual(['schedule', 'cancel']);
  });

  it('survives a failing module', async () => {
    Notifications.scheduleNotificationAsync.mockRejectedValue(new Error('no'));
    await expect(scheduleDraftReminder()).resolves.toBeUndefined();
  });
});
