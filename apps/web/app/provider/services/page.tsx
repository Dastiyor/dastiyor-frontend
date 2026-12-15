import ServicesManager from '@/components/provider/ServicesManager';
import { getServerTranslation } from '@/lib/i18n/server';

// The provider layout has already checked the session and the role.
export default async function ProviderServicesPage() {
    const { t } = await getServerTranslation();

    return (
        <div style={{ backgroundColor: 'var(--secondary)', minHeight: '100vh', padding: '40px 0' }}>
            <div className="container" style={{ maxWidth: '900px' }}>
                <div style={{ marginBottom: '32px' }}>
                    <h1 className="heading-lg">{t('services.mine')}</h1>
                    <p style={{ color: 'var(--text-light)', marginTop: '8px' }}>{t('services.mineDesc')}</p>
                </div>
                <ServicesManager />
            </div>
        </div>
    );
}
