/** @jest-environment node */
import { becomePro } from '@/lib/become-pro';

const task = { category: 'Сантехника', city: 'Душанбе', title: 'Чиню краны', description: 'Быстро. Тел 900112233', amount: '80', images: ['a', 'b', 'c', 'd', 'e'] };
const ok = (body: unknown) => ({ ok: true, json: async () => body });
const fetchMock = jest.fn();

const profile = (user: { city: string | null; categories: string[] }) => {
    fetchMock.mockImplementation(async (url: string, init: { method: string }) =>
        ok(url === '/api/profile' && init.method === 'GET' ? { user: { fullName: 'Али', ...user } } : {}));
};
const calls = () => fetchMock.mock.calls.map(([url, init]) => [url, init.method, init.body && JSON.parse(init.body)]);

beforeEach(() => {
    fetchMock.mockReset();
    global.fetch = fetchMock as unknown as typeof fetch;
});

describe('becomePro', () => {
    it('switches the role, fills the profile and returns a clean draft', async () => {
        profile({ city: null, categories: [] });

        await expect(becomePro(task, true)).resolves.toEqual({
            category: 'Сантехника', title: 'Чиню краны', price: '80', description: 'Быстро.', images: ['a', 'b', 'c', 'd'],
        });
        expect(calls()).toEqual([
            ['/api/account/role', 'POST', { role: 'PROVIDER' }],
            ['/api/profile', 'GET', undefined],
            ['/api/profile', 'PUT', { fullName: 'Али', categories: ['Сантехника'], city: 'Душанбе' }],
        ]);
    });

    it('leaves a complete profile alone, and picks one of its categories when full', async () => {
        const full = ['1', '2', '3', '4', '5'];
        profile({ city: 'Худжанд', categories: full });

        await expect(becomePro(task, false)).resolves.toMatchObject({ category: '1' });
        expect(calls()).toEqual([['/api/profile', 'GET', undefined]]);
    });

    it('has no category to offer for a task without one on an empty profile', async () => {
        profile({ city: null, categories: [] });

        await expect(becomePro({ ...task, category: '', city: '' }, false)).resolves.toMatchObject({ category: '' });
        expect(calls()).toHaveLength(1);
    });

    it('saves the category alone when neither side has a city', async () => {
        profile({ city: null, categories: [] });

        await becomePro({ ...task, city: '' }, false);
        expect(calls()[1]).toEqual(['/api/profile', 'PUT', { fullName: 'Али', categories: ['Сантехника'] }]);
    });

    it('throws the server message', async () => {
        fetchMock.mockResolvedValueOnce({ ok: false, json: async () => ({ error: 'Нельзя' }) });
        await expect(becomePro(task, true)).rejects.toThrow('Нельзя');
    });

    it('throws a generic message when the server sends none', async () => {
        fetchMock.mockResolvedValueOnce({ ok: false, json: async () => { throw new Error('html'); } });
        await expect(becomePro(task, true)).rejects.toThrow('Internal Server Error');
    });
});
