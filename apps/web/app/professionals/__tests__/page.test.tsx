import { render, screen } from '@testing-library/react';
import ServiceBoardPage from '../page';
import { searchServiceBoard } from '@/lib/service-board';
import { prisma } from '@/lib/prisma';
import { verifyJWT } from '@/lib/auth';

jest.mock('@/lib/service-board', () => ({
    DEFAULT_CITY: 'Душанбе',
    parseBoardParams: (p: URLSearchParams) => ({ q: p.get('q') ?? undefined, category: p.get('category') ?? undefined, page: Number(p.get('page') ?? 1), sort: 'rating' }),
    searchServiceBoard: jest.fn(),
}));
jest.mock('@/lib/categories', () => ({ getCategories: jest.fn(async () => ['Ремонт']) }));
jest.mock('@/lib/prisma', () => ({ prisma: { user: { findUnique: jest.fn() } } }));
jest.mock('@/lib/auth', () => ({ verifyJWT: jest.fn() }));
let token: { value: string } | undefined;
jest.mock('next/headers', () => ({ cookies: async () => ({ get: () => token }) }));
jest.mock('../Filters', () => ({ __esModule: true, default: ({ city }: { city: string }) => <div data-testid="filters">{city}</div> }));
jest.mock('next/link', () => ({ __esModule: true, default: ({ children, href, ...rest }: { children: React.ReactNode; href: string }) => <a href={href} {...rest}>{children}</a> }));
jest.mock('@/lib/i18n/server', () => {
    const TJ: Record<string, string> = { 'Ремонт': 'Таъмир' };
    return {
        getServerTranslation: async () => ({
            t: (k: string, p?: Record<string, string | number>) => (p ? `${k}:${Object.values(p).join(',')}` : k),
            tr: (v: string) => TJ[v] ?? v,
            locale: 'tj',
        }),
    };
});

const card = {
    providerId: 'p1', providerName: 'Ali Karimov', avatar: null, city: 'Душанбе', avgRating: 4.5, reviewCount: 3, completedCount: 9,
    tier: null, pinned: false, serviceId: 's1', category: 'Ремонт', title: 'Ремонт квартир', priceFrom: 100, image: null, moreCount: 2,
};
const search = searchServiceBoard as jest.Mock;
const renderPage = async (sp: Record<string, string> = {}) =>
    render(await ServiceBoardPage({ searchParams: Promise.resolve(sp) }));

describe('/professionals page', () => {
    beforeEach(() => {
        token = undefined;
        search.mockResolvedValue({ items: [card], total: 41, page: 1, limit: 20 });
    });

    it('shows one card per provider, linking to the service', async () => {
        await renderPage();
        expect(screen.getByRole('link', { name: /Ali Karimov/ })).toHaveAttribute('href', '/provider/p1?service=s1');
        expect(screen.getByText('services.from 100 TJS')).toBeInTheDocument();
        expect(screen.getByText('services.more:2')).toBeInTheDocument();
        expect(screen.getByText('professionals.found:41')).toBeInTheDocument();
    });

    it('shows a new provider\'s profile card without a price', async () => {
        search.mockResolvedValue({ items: [{ ...card, serviceId: null, title: '', priceFrom: null, reviewCount: 0, avgRating: null, moreCount: 0 }], total: 1, page: 1, limit: 20 });
        await renderPage();
        expect(screen.getByRole('link', { name: /Ali Karimov/ })).toHaveAttribute('href', '/provider/p1');
        expect(screen.getByRole('heading', { name: 'Таъмир' })).toBeInTheDocument();
        expect(screen.getByText('services.newPro')).toBeInTheDocument();
        expect(screen.queryByText(/services\.from|services\.onRequest/)).not.toBeInTheDocument();
    });

    it('starts in Dushanbe for a guest and in their own city for a signed-in person', async () => {
        await renderPage();
        expect(screen.getByTestId('filters')).toHaveTextContent('Душанбе');
        expect(search).toHaveBeenLastCalledWith(expect.objectContaining({ city: 'Душанбе' }));

        token = { value: 't' };
        (verifyJWT as jest.Mock).mockResolvedValue({ id: 'u1' });
        (prisma.user.findUnique as jest.Mock).mockResolvedValue({ city: 'Худжанд' });
        await renderPage();
        expect(search).toHaveBeenLastCalledWith(expect.objectContaining({ city: 'Худжанд' }));
    });

    it('searches every city on city=all', async () => {
        await renderPage({ city: 'all' });
        expect(search).toHaveBeenLastCalledWith(expect.objectContaining({ city: undefined }));
    });

    it('offers categories as links and paginates with the filters kept', async () => {
        search.mockResolvedValue({ items: [card], total: 41, page: 2, limit: 20 });
        await renderPage({ category: 'Ремонт', page: '2' });
        const encoded = encodeURIComponent('Ремонт');
        expect(screen.getByRole('link', { name: 'Таъмир' })).toHaveAttribute('href', `/professionals?category=${encoded}`);
        expect(screen.getByRole('link', { name: 'Таъмир' })).toHaveAttribute('aria-current', 'true');
        expect(screen.getByRole('link', { name: 'professionals.allCategories' })).toHaveAttribute('href', '/professionals');
        expect(screen.getByRole('link', { name: 'professionals.prev' })).toHaveAttribute('href', `/professionals?category=${encoded}`);
        expect(screen.getByRole('link', { name: 'professionals.next' })).toHaveAttribute('href', `/professionals?category=${encoded}&page=3`);
    });

    it('offers all cities when nothing matches a filter', async () => {
        search.mockResolvedValue({ items: [], total: 0, page: 1, limit: 20 });
        await renderPage({ q: 'zzz' });
        expect(screen.getByText('professionals.noResults')).toBeInTheDocument();
        expect(screen.getByRole('link', { name: 'professionals.allCities' })).toHaveAttribute('href', '/professionals?city=all');
    });

    it('invites providers to register when there are none at all', async () => {
        search.mockResolvedValue({ items: [], total: 0, page: 1, limit: 20 });
        await renderPage();
        expect(screen.getByRole('link', { name: 'professionals.registerAsProvider' })).toHaveAttribute('href', '/register?type=provider');
    });
});
