import * as storage from '@/lib/storage';
import * as StoreReview from 'expo-store-review';
import { hasNativeModule } from '@/lib/optional-native';
import { askForStoreRating } from '@/lib/store-review';

jest.mock('@/lib/storage', () => ({ getItem: jest.fn(), setItem: jest.fn() }));
jest.mock('@/lib/optional-native', () => ({ hasNativeModule: jest.fn() }));
jest.mock('expo-store-review', () => ({ isAvailableAsync: jest.fn(), hasAction: jest.fn(), requestReview: jest.fn() }));

const present = hasNativeModule as jest.Mock;
const available = StoreReview.isAvailableAsync as jest.Mock;
const action = StoreReview.hasAction as jest.Mock;

describe('askForStoreRating', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    present.mockReturnValue(true);
    available.mockResolvedValue(true);
    action.mockResolvedValue(true);
    (storage.getItem as jest.Mock).mockResolvedValue(null);
  });

  it('asks, and remembers that it did', async () => {
    await askForStoreRating();
    expect(StoreReview.requestReview).toHaveBeenCalled();
    expect(storage.setItem).toHaveBeenCalledWith('store_review_asked', '1');
  });

  it.each([
    ['the build has no module', () => present.mockReturnValue(false)],
    ['it asked before', () => (storage.getItem as jest.Mock).mockResolvedValue('1')],
    ['the sheet is unavailable', () => available.mockResolvedValue(false)],
    ['there is no store to show', () => action.mockResolvedValue(false)],
    ['it fails', () => available.mockRejectedValue(new Error('x'))],
  ])('stays quiet when %s', async (_name, arrange) => {
    arrange();
    await expect(askForStoreRating()).resolves.toBeUndefined();
    expect(StoreReview.requestReview).not.toHaveBeenCalled();
  });
});
