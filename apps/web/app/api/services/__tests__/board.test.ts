/** @jest-environment node */
import { GET } from '../route';
import { GET as NEARBY } from '../nearby/route';
import { nearbyServices, searchServiceBoard } from '@/lib/service-board';

jest.mock('@/lib/service-board', () => ({
    DEFAULT_CITY: 'Душанбе',
    parseBoardParams: (p: URLSearchParams) => ({ q: p.get('q') }),
    searchServiceBoard: jest.fn(),
    nearbyServices: jest.fn(),
}));
jest.mock('@/lib/require-auth', () => ({ requireAuth: jest.fn() }));

const url = (path: string) => new Request(`http://test${path}`);

beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(console, 'error').mockImplementation(() => {});
});

it('serves the board to anyone', async () => {
    (searchServiceBoard as jest.Mock).mockResolvedValue({ items: [], total: 0, page: 1, limit: 20 });
    const res = await GET(url('/api/services?q=кран'));
    expect(res.status).toBe(200);
    expect(searchServiceBoard).toHaveBeenCalledWith({ q: 'кран' });
});

it('serves nearby cards, for Dushanbe unless told otherwise', async () => {
    (nearbyServices as jest.Mock).mockResolvedValue([]);
    await NEARBY(url('/api/services/nearby'));
    await NEARBY(url('/api/services/nearby?city=Худжанд'));
    expect((nearbyServices as jest.Mock).mock.calls).toEqual([['Душанбе'], ['Худжанд']]);
});

it('answers 500 when the database fails', async () => {
    (searchServiceBoard as jest.Mock).mockRejectedValue(new Error('down'));
    (nearbyServices as jest.Mock).mockRejectedValue(new Error('down'));
    expect((await GET(url('/api/services'))).status).toBe(500);
    expect((await NEARBY(url('/api/services/nearby'))).status).toBe(500);
});
