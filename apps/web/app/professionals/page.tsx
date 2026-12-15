import type { Metadata } from 'next';
import Link from 'next/link';
import { getServerTranslation } from '@/lib/i18n/server';
import { getCategories } from '@/lib/categories';
import { CITIES } from '@/lib/config-fallback';
import { parseBoardParams, searchServiceBoard } from '@/lib/service-board';
import { viewerCity } from '@/lib/viewer-city';
import ServiceCardView from '@/components/services/ServiceCardView';
import cards from '@/components/services/services.module.css';
import Filters from './Filters';
import styles from './professionals.module.css';

export const metadata: Metadata = { alternates: { canonical: '/professionals' } };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function ServiceBoardPage({ searchParams }: Props) {
    const raw = await searchParams;
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(raw)) if (typeof v === 'string') params.set(k, v);

    // No city in the address means the viewer's; "all" means every city.
    const city = params.get('city') || await viewerCity();
    // The page always shows 20 per page; only the API lets clients pick a limit.
    const search = { ...parseBoardParams(params), limit: 20, city: city === 'all' ? undefined : city };
    const [{ t, tr }, categories, result] = await Promise.all([
        getServerTranslation(),
        getCategories(),
        searchServiceBoard(search),
    ]);
    const filtered = Boolean(search.q || search.category || params.get('city') || search.priceMin !== undefined || search.priceMax !== undefined);
    const lastPage = Math.max(1, Math.ceil(result.total / result.limit));

    const href = (change: Record<string, string>) => {
        const next = new URLSearchParams(params);
        next.delete('limit');
        next.delete('page');
        for (const [key, value] of Object.entries(change)) if (value) next.set(key, value); else next.delete(key);
        const qs = next.toString();
        return qs ? `/professionals?${qs}` : '/professionals';
    };
    const pageHref = (page: number) => href({ page: page > 1 ? String(page) : '' });

    return (
        <div style={{ backgroundColor: 'var(--secondary)', minHeight: '100vh', padding: '40px 0' }}>
            <div className="container">
                <div style={{ marginBottom: '24px' }}>
                    <h1 className="heading-lg" style={{ marginBottom: '8px' }}>{t('services.boardTitle')}</h1>
                    <p style={{ color: 'var(--text-light)', fontSize: '1.05rem' }}>{t('services.boardSubtitle')}</p>
                </div>

                <Filters cities={CITIES} city={city} />

                <nav className={cards.chips} aria-label={t('professionals.category')}>
                    {['', ...categories].map((name) => {
                        const active = (search.category ?? '') === name;
                        return (
                            <Link key={name} href={href({ category: name })} aria-current={active ? 'true' : undefined}
                                className={active ? `${cards.chip} ${cards.chipActive}` : cards.chip}>
                                {name ? tr(name) : t('professionals.allCategories')}
                            </Link>
                        );
                    })}
                </nav>

                {result.items.length === 0 ? (
                    <div style={{ padding: '60px 24px', textAlign: 'center', backgroundColor: 'white', borderRadius: '16px', border: '1px solid var(--border)' }}>
                        {filtered ? (
                            <>
                                <h3 className="heading-md" style={{ color: 'var(--text-light)' }}>{t('professionals.noResults')}</h3>
                                <Link href="/professionals?city=all" className="btn btn-outline" style={{ marginTop: '24px', display: 'inline-block' }}>
                                    {t('professionals.allCities')}
                                </Link>
                            </>
                        ) : (
                            <>
                                <h3 className="heading-md" style={{ color: 'var(--text-light)' }}>{t('professionals.noProfessionals')}</h3>
                                <p style={{ marginTop: '16px' }}>{t('professionals.becomeFirst')}</p>
                                <Link href="/register?type=provider" className="btn btn-primary" style={{ marginTop: '24px', display: 'inline-block' }}>
                                    {t('professionals.registerAsProvider')}
                                </Link>
                            </>
                        )}
                    </div>
                ) : (
                    <>
                        <p style={{ color: 'var(--text-light)', marginBottom: '16px', fontVariantNumeric: 'tabular-nums' }}>
                            {t('professionals.found', { n: result.total })}
                        </p>
                        <div className={cards.grid}>
                            {result.items.map((card) => <ServiceCardView key={card.providerId} card={card} t={t} tr={tr} />)}
                        </div>

                        {lastPage > 1 && (
                            <nav className={styles.pager} aria-label={t('professionals.pagination')}>
                                {result.page > 1 && <Link href={pageHref(result.page - 1)} className="btn btn-outline">{t('professionals.prev')}</Link>}
                                <span style={{ fontVariantNumeric: 'tabular-nums' }}>{result.page} / {lastPage}</span>
                                {result.page < lastPage && <Link href={pageHref(result.page + 1)} className="btn btn-outline">{t('professionals.next')}</Link>}
                            </nav>
                        )}
                    </>
                )}
            </div>
        </div>
    );
}
