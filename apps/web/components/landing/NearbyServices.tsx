import Link from 'next/link';
import ServiceCardView from '@/components/services/ServiceCardView';
import cards from '@/components/services/services.module.css';
import { getServerTranslation } from '@/lib/i18n/server';
import { nearbyServices } from '@/lib/service-board';
import { viewerCity } from '@/lib/viewer-city';

/** "Pros nearby" under the hero. Nothing at all when the city has no services. */
export default async function NearbyServices() {
    const city = await viewerCity();
    // The home page must load even if this query fails.
    const items = await nearbyServices(city).catch((error) => {
        console.error('Nearby Services Error:', error);
        return [];
    });
    if (items.length === 0) return null;
    const { t, tr } = await getServerTranslation();

    return (
        <section aria-labelledby="nearby-title" style={{ padding: '48px 0' }}>
            <div className="container">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12, marginBottom: 20 }}>
                    <h2 id="nearby-title" className="heading-md">{t('services.nearby')}</h2>
                    <Link href="/professionals" style={{ color: 'var(--primary)', fontWeight: 600 }}>{t('services.all')}</Link>
                </div>
                <div className={cards.row}>
                    {items.map((card) => <ServiceCardView key={card.providerId} card={card} t={t} tr={tr} />)}
                </div>
            </div>
        </section>
    );
}
