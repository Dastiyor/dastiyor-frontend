/**
 * The Services board: one card per provider, ranked like the professionals
 * directory (pinned, promoted, plan tier, rating, reviews). Which service a card
 * shows never changes the order, so publishing many or reposting gains nothing.
 *
 * Server-only: imports Prisma.
 */
import type { PaginatedResult, ProfessionalCard, ServiceCard } from '@dastiyor/types';
import { findContactDetail } from '@/lib/contact-details';
import { prisma } from '@/lib/prisma';
import { parseSearchParams, searchProfessionals, type ProfessionalSearch } from '@/lib/professionals';

export const NEARBY_LIMIT = 10;
export const DEFAULT_CITY = 'Душанбе';

export type BoardSearch = ProfessionalSearch & { priceMin?: number; priceMax?: number };

/** Read and clamp the query string of GET /api/services and the board page. */
export function parseBoardParams(params: URLSearchParams): BoardSearch {
    const price = (key: string) => {
        const n = parseInt(params.get(key) ?? '', 10);
        return Number.isFinite(n) && n >= 0 ? Math.min(n, 10_000_000) : undefined;
    };
    return { ...parseSearchParams(params), sort: 'rating', priceMin: price('priceMin'), priceMax: price('priceMax') };
}

type Listing = { id: string; userId: string; category: string; subcategory: string; title: string; description: string | null; priceFrom: number | null; images: string[] };

/** Text match first, then the category filter, then the price range, then the first published. */
function bestService(services: Listing[], { q, category, priceMin, priceMax }: BoardSearch): Listing | undefined {
    const inCategory = category ? services.filter((s) => s.category === category) : services;
    const needle = q?.toLowerCase();
    const score = (s: Listing) =>
        (needle && `${s.title}\n${s.description ?? ''}\n${s.subcategory}`.toLowerCase().includes(needle) ? 2 : 0)
        + ((priceMin === undefined && priceMax === undefined)
            || (s.priceFrom !== null && s.priceFrom >= (priceMin ?? 0) && s.priceFrom <= (priceMax ?? Infinity)) ? 1 : 0);
    // Array sort is stable, so ties keep the publishing order.
    return [...inCategory].sort((a, b) => score(b) - score(a))[0];
}

/** The bio as a card title, unless it carries contact details, which listings may not. */
function bioTitle(bio: string | null): string {
    const line = (bio ?? '').replace(/\s+/g, ' ').trim();
    if (findContactDetail(line)) return '';
    return line.length > 80 ? `${line.slice(0, 79)}…` : line;
}

async function toCards(providers: ProfessionalCard[], search: BoardSearch): Promise<ServiceCard[]> {
    if (providers.length === 0) return [];
    const ids = providers.map((p) => p.id);
    const [services, bios] = await Promise.all([
        prisma.providerService.findMany({
            where: { userId: { in: ids }, status: 'ACTIVE' },
            orderBy: { createdAt: 'asc' },
            select: { id: true, userId: true, category: true, subcategory: true, title: true, description: true, priceFrom: true, images: true },
        }),
        prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true, bio: true } }),
    ]);
    const bioOf = new Map(bios.map((u) => [u.id, u.bio]));

    return providers.map((p) => {
        const own = services.filter((s) => s.userId === p.id && p.categories.includes(s.category));
        const best = bestService(own, search);
        return {
            providerId: p.id,
            providerName: p.fullName,
            avatar: p.avatar,
            city: p.city,
            avgRating: p.avgRating,
            reviewCount: p.reviewCount,
            completedCount: p.completedCount,
            tier: p.tier,
            pinned: !!p.pinned,
            serviceId: best?.id ?? null,
            category: best?.category ?? (search.category || p.categories[0] || null),
            title: best ? best.title : bioTitle(bioOf.get(p.id) ?? null),
            priceFrom: best?.priceFrom ?? null,
            image: best?.images[0] ?? null,
            moreCount: best ? own.length - 1 : own.length,
        };
    });
}

export async function searchServiceBoard(search: BoardSearch): Promise<PaginatedResult<ServiceCard>> {
    const { priceMin, priceMax, ...directory } = search;
    const found = await searchProfessionals({ ...directory, board: { priceMin, priceMax } });
    return { ...found, items: await toCards(found.items, search) };
}

/** "Pros nearby": only providers who have published a service. */
export async function nearbyServices(city: string): Promise<ServiceCard[]> {
    const found = await searchProfessionals({ city, limit: NEARBY_LIMIT, board: { requireService: true } });
    return toCards(found.items, { city });
}
