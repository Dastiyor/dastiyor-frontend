import Link from 'next/link';
import styles from './services.module.css';

export type ProfileTab = 'services' | 'reviews' | 'portfolio';

/** Services first when there are any; otherwise the reviews. */
export function pickTab(asked: string | undefined, services: number): ProfileTab {
    if (asked === 'reviews' || asked === 'portfolio') return asked;
    return asked === 'services' || services > 0 ? 'services' : 'reviews';
}

type Props = { providerId: string; tab: ProfileTab; services: number; reviews: number; portfolio: number; t: (key: string) => string };

/** Plain links, so the tabs work before hydration and can be shared. */
export default function ProfileTabs({ providerId, tab, services, reviews, portfolio, t }: Props) {
    const tabs: [ProfileTab, string, number][] = [
        ['services', t('services.tabServices'), services],
        ['reviews', t('services.tabReviews'), reviews],
        ['portfolio', t('services.tabPortfolio'), portfolio],
    ];
    return (
        <nav className={styles.chips}>
            {tabs.map(([key, label, count]) => (
                <Link key={key} href={`/provider/${providerId}?tab=${key}`} scroll={false} aria-current={tab === key ? 'page' : undefined}
                    className={tab === key ? `${styles.chip} ${styles.chipActive}` : styles.chip}>
                    {label} · {count}
                </Link>
            ))}
        </nav>
    );
}
