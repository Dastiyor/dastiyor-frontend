import type { Subscription } from '@prisma/client';
import { formatTaskDate } from '@/lib/format-date';
import { normalizePlan, PLANS } from '@/lib/plans';

type Props = {
    subscription: Pick<Subscription, 'plan' | 'isActive' | 'endDate'> | null;
    t: (key: string, params?: Record<string, string | number>) => string;
};

/**
 * The provider's running plan and its end date, read-only: a plan bought in the
 * iPhone app shows here while the website's checkout and plan pages are off.
 * No price or buy button. Nothing on FREE.
 */
export default function PlanSummary({ subscription, t }: Props) {
    const plan = subscription?.isActive && subscription.endDate > new Date() ? normalizePlan(subscription.plan) : null;
    if (!subscription || !plan) return null;

    return (
        <div style={{ backgroundColor: 'white', padding: '20px', borderRadius: '16px', border: '1px solid #E2E8F0', marginBottom: '24px' }}>
            <div style={{ fontWeight: 700, color: '#1E293B', marginBottom: '4px' }}>
                {t('plans.currentTitle')}: {PLANS[plan].name}
            </div>
            <div style={{ color: '#64748B', fontSize: '0.9rem' }}>
                {t('plans.until', { date: formatTaskDate(subscription.endDate.toISOString()) })}
            </div>
        </div>
    );
}
