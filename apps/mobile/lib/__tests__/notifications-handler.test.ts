import { setActiveConversation, navigateFromNotificationData } from '../notifications-handler';
import { router } from 'expo-router';

describe('notification routing', () => {
  afterEach(() => { setActiveConversation(null); jest.clearAllMocks(); });

  it('navigates to a task when the push carries one', () => {
    navigateFromNotificationData({ taskId: 'task-1' });
    expect(router.push).toHaveBeenCalledWith('/task/task-1');
  });

  it('navigates to a chat when the push carries a partner', () => {
    navigateFromNotificationData({ partnerId: 'user-2' });
    expect(router.push).toHaveBeenCalledWith(
      expect.objectContaining({ params: { partnerId: 'user-2' } })
    );
  });

  it('does nothing without data', () => {
    navigateFromNotificationData(undefined);
    expect(router.push).not.toHaveBeenCalled();
  });

  it('tracking the active conversation does not throw', () => {
    // The handler reads this to stay silent for the chat already on screen.
    expect(() => { setActiveConversation('user-2'); setActiveConversation(null); }).not.toThrow();
  });
});

describe('draft reminder tap', () => {
  it('opens the task form', () => {
    navigateFromNotificationData({ link: '/create-task' });
    expect(jest.requireMock('expo-router').router.push).toHaveBeenCalledWith('/create-task');
  });
});

describe('where a notification leads', () => {
  beforeEach(() => jest.clearAllMocks());

  it('opens the profile for a plan notice', () => {
    for (const link of ['/subscription', '/provider/subscription', 'https://www.dastiyor.com/subscription?x=1']) {
      expect(navigateFromNotificationData({ link })).toBe(true);
    }
    expect(router.push).toHaveBeenCalledTimes(3);
    expect(router.push).toHaveBeenLastCalledWith('/profile');
  });

  it('opens the task a stored link names', () => {
    expect(navigateFromNotificationData({ link: '/tasks/task-9' })).toBe(true);
    expect(router.push).toHaveBeenCalledWith('/task/task-9');
  });

  it('says so when there is nowhere to go', () => {
    for (const data of [{}, { link: null }, { link: '/somewhere' }, undefined]) {
      expect(navigateFromNotificationData(data)).toBe(false);
    }
    expect(router.push).not.toHaveBeenCalled();
  });
});
