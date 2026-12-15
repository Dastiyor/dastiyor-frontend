import { renderHook, act, waitFor } from '@testing-library/react-native';
import { api } from '@/lib/api-client';
import { useServiceBoard, type BoardFilters } from '../useServiceBoard';

const get = api.get as jest.Mock;
const page = (ids: string[], total: number, p = 1) => ({ items: ids.map((providerId) => ({ providerId })), total, page: p, limit: 20 });
const none: BoardFilters = { q: '', category: '', city: '', priceMin: '', priceMax: '' };
const params = (call: number) => new URLSearchParams((get.mock.calls[call][0] as string).split('?')[1]);
const ids = (items: { providerId: string }[]) => items.map((i) => i.providerId);

describe('useServiceBoard', () => {
  beforeEach(() => get.mockReset());

  it('loads page 1, leaving empty filters out', async () => {
    get.mockResolvedValueOnce(page(['a'], 1));
    const { result } = renderHook(() => useServiceBoard({ ...none, category: 'Ремонт' }));

    await waitFor(() => expect(result.current.items).toHaveLength(1));
    expect(params(0).get('category')).toBe('Ремонт');
    expect([...params(0).keys()].sort()).toEqual(['category', 'limit', 'page']);
  });

  it('appends page 2 and stops at the total', async () => {
    get.mockResolvedValueOnce(page(['a'], 2)).mockResolvedValueOnce(page(['b'], 2, 2));
    const { result } = renderHook(() => useServiceBoard(none));
    await waitFor(() => expect(result.current.items).toHaveLength(1));

    await act(async () => { await result.current.loadMore(); });
    await act(async () => { await result.current.loadMore(); });

    expect(ids(result.current.items)).toEqual(['a', 'b']);
    expect(get).toHaveBeenCalledTimes(2);
  });

  it('debounces what is typed, price included', async () => {
    jest.useFakeTimers();
    get.mockResolvedValue(page([], 0));
    const { rerender } = renderHook((f: BoardFilters) => useServiceBoard(f), { initialProps: none });
    await act(async () => { jest.advanceTimersByTime(300); });
    expect(get).toHaveBeenCalledTimes(1);
    get.mockClear();

    rerender({ ...none, q: 'кр' });
    rerender({ ...none, q: 'кран', priceMax: '200' });
    await act(async () => { jest.advanceTimersByTime(299); });
    expect(get).not.toHaveBeenCalled();
    await act(async () => { jest.advanceTimersByTime(1); });

    expect(get).toHaveBeenCalledTimes(1);
    expect(params(0).get('q')).toBe('кран');
    expect(params(0).get('priceMax')).toBe('200');
    jest.useRealTimers();
  });

  it('reports a load error', async () => {
    get.mockRejectedValueOnce(new Error('offline'));
    const { result } = renderHook(() => useServiceBoard(none));
    await waitFor(() => expect(result.current.error).toBe('offline'));
  });
});
