import { prisma } from '@/lib/prisma';
import type { ClientPlatform } from '@/lib/client-platform';

/**
 * The admin's "sell subscriptions" switches (dastiyor-admin → Subscriptions),
 * one for the iPhone app and one for the website with Android, stored as
 * `{ "iosSalesEnabled": boolean, "webAndroidSalesEnabled": boolean }` in
 * `SystemSetting['subscriptions']`. A row from before there were two holds
 * `salesEnabled`, which still speaks for both.
 *
 * They can only switch sales off: the env flags still decide whether anything is
 * sold at all. Off hides buying there. It does not touch what people already
 * paid for (badges, ranking, alerts, promotions), and it cannot cancel an App
 * Store subscription.
 *
 * Only an explicit `false` turns sales off. A missing row, a broken value or a
 * failed lookup leave things as the env flags have them.
 */
export interface SubscriptionSales {
    ios: boolean;
    webAndAndroid: boolean;
}

export async function getSubscriptionSales(): Promise<SubscriptionSales> {
    try {
        const row = await prisma.systemSetting.findUnique({ where: { key: 'subscriptions' } });
        if (row?.value) {
            const stored = (JSON.parse(row.value) ?? {}) as Record<string, unknown>;
            const on = (key: string) => (stored[key] ?? stored.salesEnabled) !== false;
            return { ios: on('iosSalesEnabled'), webAndAndroid: on('webAndroidSalesEnabled') };
        }
    } catch (err) {
        console.error('[subscription-sales] lookup failed, leaving sales on:', err);
    }
    return { ios: true, webAndAndroid: true };
}

/**
 * Whether plans are on sale to someone on `platform`. Without one: whether they
 * are on sale everywhere, which is what the response limit needs, so that nobody
 * meets a limit on a device where they cannot buy their way past it.
 */
export async function isSubscriptionSalesEnabled(platform?: ClientPlatform): Promise<boolean> {
    const sales = await getSubscriptionSales();
    if (!platform) return sales.ios && sales.webAndAndroid;
    return platform === 'ios' ? sales.ios : sales.webAndAndroid;
}
