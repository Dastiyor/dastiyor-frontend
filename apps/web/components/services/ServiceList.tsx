import type { ServiceDetail } from '@dastiyor/types';
import CategorySquare from './CategorySquare';

type Props = {
    services: ServiceDetail[];
    /** The service the visitor came from: shown open. */
    highlighted?: string;
    t: (key: string) => string;
    tr: (value: string) => string;
};

/** A provider's services on their public profile. <details> opens without any script. */
export default function ServiceList({ services, highlighted, t, tr }: Props) {
    if (services.length === 0) return <p style={{ color: 'var(--text-light)' }}>{t('services.none')}</p>;
    return (
        <div style={{ display: 'grid', gap: 12 }}>
            {services.map((service) => (
                <details key={service.id} open={service.id === highlighted} style={{
                    backgroundColor: 'white', borderRadius: 16, padding: 16,
                    border: service.id === highlighted ? '2px solid var(--primary)' : '1px solid var(--border)',
                }}>
                    <summary style={{ display: 'flex', gap: 14, alignItems: 'center', cursor: 'pointer' }}>
                        <CategorySquare category={service.category} image={service.images[0]} size={56} />
                        <span style={{ flex: 1, minWidth: 0 }}>
                            <span style={{ display: 'block', fontWeight: 700, overflowWrap: 'anywhere' }}>{service.title}</span>
                            <span style={{ color: 'var(--text-light)', fontSize: '0.85rem' }}>{tr(service.category)}</span>
                        </span>
                        <span style={{ fontWeight: 700, color: 'var(--primary)', textAlign: 'right' }}>
                            {service.priceFrom === null ? t('services.onRequest') : `${t('services.from')} ${service.priceFrom} TJS`}
                        </span>
                    </summary>
                    {service.description && <p style={{ marginTop: 12, lineHeight: 1.6, whiteSpace: 'pre-line' }}>{service.description}</p>}
                    {service.images.length > 0 && (
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))', gap: 10, marginTop: 12 }}>
                            {service.images.map((src, i) => (
                                <a key={src + i} href={src} target="_blank" rel="noopener noreferrer">
                                    <img src={src} alt={`${service.title} ${i + 1}`} loading="lazy" style={{ width: '100%', aspectRatio: '1', objectFit: 'cover', borderRadius: 10, display: 'block' }} />
                                </a>
                            ))}
                        </div>
                    )}
                </details>
            ))}
        </div>
    );
}
