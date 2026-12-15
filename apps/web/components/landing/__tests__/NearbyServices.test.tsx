import { render, screen } from '@testing-library/react';
import NearbyServices from '../NearbyServices';
import { nearbyServices } from '@/lib/service-board';

jest.mock('@/lib/service-board', () => ({ nearbyServices: jest.fn() }));
jest.mock('@/lib/viewer-city', () => ({ viewerCity: async () => 'Душанбе' }));
jest.mock('@/lib/i18n/server', () => ({ getServerTranslation: async () => ({ t: (k: string) => k, tr: (v: string) => v }) }));

const card = {
    providerId: 'p1', providerName: 'Ali', avatar: null, city: 'Душанбе', avgRating: 5, reviewCount: 1, completedCount: 1,
    tier: 'business', pinned: true, serviceId: 's1', category: 'Уборка', title: 'Мойка окон', priceFrom: null, image: 'https://x.test/a.jpg', moreCount: 0,
};

it('shows the cards for the viewer\'s city', async () => {
    (nearbyServices as jest.Mock).mockResolvedValue([card]);
    render(await NearbyServices() as React.ReactElement);
    expect(nearbyServices).toHaveBeenCalledWith('Душанбе');
    expect(screen.getByRole('link', { name: /Мойка окон/ })).toHaveAttribute('href', '/provider/p1?service=s1');
    expect(screen.getByRole('link', { name: 'services.all' })).toHaveAttribute('href', '/professionals');
    expect(screen.getByText('services.onRequest')).toBeInTheDocument();
    expect(screen.getByText('TOP')).toBeInTheDocument();
});

it('is absent with no services, and when the query fails', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    (nearbyServices as jest.Mock).mockResolvedValueOnce([]).mockRejectedValueOnce(new Error('down'));
    await expect(NearbyServices()).resolves.toBeNull();
    await expect(NearbyServices()).resolves.toBeNull();
});
