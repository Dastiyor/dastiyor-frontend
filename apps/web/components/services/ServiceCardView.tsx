import Link from 'next/link';
import { Star } from 'lucide-react';
import type { ServiceCard } from '@dastiyor/types';
import TierBadge, { tierCardStyle } from '@/components/TierBadge';
import { categoryIcon } from '@/lib/category-icons';
import styles from './services.module.css';

type Translate = { t: (key: string, params?: Record<string, string | number>) => string; tr: (value: string) => string };

/** One provider on the board or the "Pros nearby" row. Renders on the server. */
export default function ServiceCardView({ card, t, tr }: { card: ServiceCard } & Translate) {
    const { icon: Icon, tint, color } = categoryIcon(card.category ?? '');
    const profile = `/provider/${card.providerId}`;

    return (
        <Link href={card.serviceId ? `${profile}?service=${card.serviceId}` : profile} className={styles.card} style={tierCardStyle(card.tier)}>
            {card.image
                ? <img src={card.image} alt="" className={styles.cover} />
                : <span className={styles.cover} style={{ background: tint, color }} aria-hidden="true"><Icon size={36} /></span>}
            <span className={styles.body}>
                <TierBadge tier={card.tier} size="sm" />
                <h3 className={styles.title}>{card.title || (card.category ? tr(card.category) : t('professionals.provider'))}</h3>
                {card.serviceId && (
                    <span className={styles.price}>
                        {card.priceFrom === null ? t('services.onRequest') : `${t('services.from')} ${card.priceFrom} TJS`}
                    </span>
                )}
                <span className={styles.who}>
                    <span>{card.providerName}</span>
                    {card.reviewCount > 0 && card.avgRating !== null ? (
                        <>
                            <span className={styles.rating}><Star size={13} fill="#fbbf24" color="#fbbf24" aria-hidden />{card.avgRating.toFixed(1)}</span>
                            <span>{t('professionals.reviewsCount', { n: card.reviewCount })}</span>
                        </>
                    ) : (
                        <span>{t('services.newPro')}</span>
                    )}
                </span>
                {card.moreCount > 0 && <span className={styles.more}>{t('services.more', { n: card.moreCount })}</span>}
            </span>
        </Link>
    );
}
