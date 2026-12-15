import { nearbyServices, parseBoardParams, searchServiceBoard, DEFAULT_CITY, NEARBY_LIMIT } from '../service-board';
import { searchProfessionals } from '@/lib/professionals';
import { prisma } from '@/lib/prisma';

jest.mock('@/lib/prisma', () => ({ prisma: { providerService: { findMany: jest.fn() }, user: { findMany: jest.fn() } } }));
jest.mock('@/lib/professionals', () => ({
    searchProfessionals: jest.fn(),
    parseSearchParams: (p: URLSearchParams) => ({ q: p.get('q') ?? undefined, sort: 'newest', page: 1, limit: 20 }),
}));

const db = prisma as unknown as Record<string, Record<string, jest.Mock>>;
const provider = { id: 'p1', fullName: 'Фаррух', avatar: null, city: 'Душанбе', categories: ['Ремонт', 'Уборка'], avgRating: 4.9, reviewCount: 3, completedCount: 5, tier: null };
const listing = (id: string, over: object = {}) => ({ id, userId: 'p1', category: 'Ремонт', subcategory: '', title: `Услуга ${id}`, description: null, priceFrom: 100, images: [], ...over });
const found = (items: object[]) => ({ items, total: items.length, page: 1, limit: 20 });

const card = async (search: object = {}) => (await searchServiceBoard(search)).items[0];

beforeEach(() => {
    jest.clearAllMocks();
    (searchProfessionals as jest.Mock).mockResolvedValue(found([provider]));
    db.providerService.findMany.mockResolvedValue([
        listing('a'),
        listing('b', { category: 'Уборка', title: 'Мойка окон', priceFrom: 500, images: ['cover.jpg'] }),
        listing('gone', { category: 'Дизайн' }),
    ]);
    db.user.findMany.mockResolvedValue([{ id: 'p1', bio: 'Делаю   ремонт' }]);
});

it('shows one card with the first service and counts the rest', async () => {
    // "gone" is in a category the provider dropped from their profile.
    expect(await card()).toMatchObject({ providerId: 'p1', serviceId: 'a', moreCount: 1, pinned: false, image: null });
});

it.each([
    ['the text', { q: 'окон' }],
    ['the category', { category: 'Уборка' }],
    ['the lowest price', { priceMin: 400 }],
    ['the highest price', { priceMin: 200, priceMax: 600 }],
])('picks the service matching %s', async (_what, search) => {
    expect(await card(search)).toMatchObject({ serviceId: 'b', image: 'cover.jpg', priceFrom: 500 });
});

it('ignores a price on request when filtering by price', async () => {
    db.providerService.findMany.mockResolvedValue([listing('a', { priceFrom: null }), listing('c', { priceFrom: 50, description: 'x' })]);
    expect(await card({ priceMax: 60, q: 'x' })).toMatchObject({ serviceId: 'c' });
});

it('falls back to the profile when nothing fits', async () => {
    expect(await card({ category: 'Электрик' })).toMatchObject({ serviceId: null, category: 'Электрик', title: 'Делаю ремонт', moreCount: 2 });
});

it.each([
    ['Звоните 90 123 45 67', ''],
    [null, ''],
    ['я'.repeat(100), `${'я'.repeat(79)}…`],
])('titles a profile card from the bio %j', async (bio, title) => {
    db.providerService.findMany.mockResolvedValue([]);
    db.user.findMany.mockResolvedValue([{ id: 'p1', bio }]);
    expect(await card()).toMatchObject({ title, category: 'Ремонт', priceFrom: null });
});

it('copes with a provider who has no categories and no user row', async () => {
    (searchProfessionals as jest.Mock).mockResolvedValue(found([{ ...provider, categories: [], pinned: true }]));
    db.user.findMany.mockResolvedValue([]);
    expect(await card()).toMatchObject({ category: null, title: '', pinned: true });
});

it('asks no more questions when nobody matches', async () => {
    (searchProfessionals as jest.Mock).mockResolvedValue(found([]));
    expect((await searchServiceBoard({ priceMin: 1 })).items).toEqual([]);
    expect(searchProfessionals).toHaveBeenCalledWith({ board: { priceMin: 1, priceMax: undefined } });
    expect(db.providerService.findMany).not.toHaveBeenCalled();
});

it('asks nearby for providers with a service only', async () => {
    await expect(nearbyServices(DEFAULT_CITY)).resolves.toHaveLength(1);
    expect(searchProfessionals).toHaveBeenCalledWith({ city: DEFAULT_CITY, limit: NEARBY_LIMIT, board: { requireService: true } });
});

it('reads the prices and always ranks by rating', () => {
    expect(parseBoardParams(new URLSearchParams('priceMin=10&priceMax=abc'))).toMatchObject({ sort: 'rating', priceMin: 10, priceMax: undefined });
    expect(parseBoardParams(new URLSearchParams('priceMin=-1&priceMax=99999999999'))).toMatchObject({ priceMin: undefined, priceMax: 10_000_000 });
});

it('has no price limits when none are asked for', () => {
    expect(parseBoardParams(new URLSearchParams())).toMatchObject({ priceMin: undefined, priceMax: undefined });
});
