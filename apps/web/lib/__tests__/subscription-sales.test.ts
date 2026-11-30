import { prismaMock } from '../../__tests__/mocks/prisma';
import { getSubscriptionSales, isSubscriptionSalesEnabled } from '@/lib/subscription-sales';

const stored = (value: string | null) =>
    (prismaMock.systemSetting.findUnique as jest.Mock).mockResolvedValue(value === null ? null : { key: 'subscriptions', value });
const BOTH = { ios: true, webAndAndroid: true };

describe('subscription sales switches', () => {
    beforeEach(() => jest.clearAllMocks());

    it('are on when the admin has never touched them', async () => {
        stored(null);
        await expect(getSubscriptionSales()).resolves.toEqual(BOTH);
        expect(prismaMock.systemSetting.findUnique).toHaveBeenCalledWith({ where: { key: 'subscriptions' } });
    });

    it('switch each platform off on its own', async () => {
        stored('{"iosSalesEnabled":false,"webAndroidSalesEnabled":true}');
        await expect(isSubscriptionSalesEnabled('ios')).resolves.toBe(false);
        await expect(isSubscriptionSalesEnabled('android')).resolves.toBe(true);
        await expect(isSubscriptionSalesEnabled('web')).resolves.toBe(true);

        stored('{"iosSalesEnabled":true,"webAndroidSalesEnabled":false}');
        await expect(isSubscriptionSalesEnabled('ios')).resolves.toBe(true);
        await expect(isSubscriptionSalesEnabled('android')).resolves.toBe(false);
        await expect(isSubscriptionSalesEnabled('web')).resolves.toBe(false);
    });

    it('count as on everywhere only when both are', async () => {
        stored('{"iosSalesEnabled":true,"webAndroidSalesEnabled":false}');
        await expect(isSubscriptionSalesEnabled()).resolves.toBe(false);
        stored('{"iosSalesEnabled":true,"webAndroidSalesEnabled":true}');
        await expect(isSubscriptionSalesEnabled()).resolves.toBe(true);
    });

    it('read the old single switch as both, unless a new value is stored', async () => {
        stored('{"salesEnabled":false}');
        await expect(getSubscriptionSales()).resolves.toEqual({ ios: false, webAndAndroid: false });
        stored('{"salesEnabled":false,"iosSalesEnabled":true}');
        await expect(getSubscriptionSales()).resolves.toEqual({ ios: true, webAndAndroid: false });
    });

    it.each(['{"salesEnabled":true}', '{}', 'null', '{"iosSalesEnabled":"false"}', '', 'not json'])(
        'stay on for %j', async (value) => {
            jest.spyOn(console, 'error').mockImplementation(() => {});
            stored(value);
            await expect(getSubscriptionSales()).resolves.toEqual(BOTH);
        });

    it('stay on when the lookup fails', async () => {
        jest.spyOn(console, 'error').mockImplementation(() => {});
        (prismaMock.systemSetting.findUnique as jest.Mock).mockRejectedValue(new Error('down'));
        await expect(getSubscriptionSales()).resolves.toEqual(BOTH);
    });
});
