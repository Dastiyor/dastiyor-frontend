import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import ServicesManager from '../ServicesManager';

// Stable functions, like the real memoized ones from I18nProvider.
jest.mock('@/lib/i18n', () => {
    const i18n = { t: (key: string) => key, tr: (v: string) => v, tError: (m: string) => m, locale: 'ru' };
    return { useTranslation: () => i18n };
});

const services = [
    { id: 'a', category: 'Уборка', subcategory: '', title: 'Уборка квартир', priceFrom: 200, description: null, images: [], status: 'ACTIVE' },
    { id: 'b', category: 'Ремонт', subcategory: '', title: 'Мелкий ремонт', priceFrom: null, description: null, images: [], status: 'BLOCKED' },
];
const json = (body: unknown, ok = true) => Promise.resolve({ ok, json: () => Promise.resolve(body) });
const fetchMock = jest.fn();
global.fetch = fetchMock as unknown as typeof fetch;

let writeReply = () => json({});
beforeEach(() => {
    writeReply = () => json({});
    fetchMock.mockReset();
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
        if (init?.method) return writeReply();
        return url === '/api/profile' ? json({ user: { categories: ['Уборка'] } }) : json({ services, used: 2, max: 5 });
    });
});

const writes = () => fetchMock.mock.calls.filter(([, init]) => init?.method);

it('lists services and offers nothing on a blocked one', async () => {
    render(<ServicesManager />);
    expect(await screen.findByText('Уборка квартир')).toBeInTheDocument();
    expect(screen.getByText('2 / 5')).toBeInTheDocument();
    expect(screen.getAllByText('services.edit')).toHaveLength(1);
});

it('refuses to publish contact details and sends a clean service', async () => {
    render(<ServicesManager />);
    fireEvent.click(await screen.findByText('services.add'));
    fireEvent.change(screen.getByLabelText('services.name'), { target: { value: 'Мойка окон 90 123 45 67' } });
    expect(screen.getByText('services.noContacts')).toBeInTheDocument();
    expect(screen.getByText('services.publish')).toBeDisabled();

    fireEvent.change(screen.getByLabelText('services.name'), { target: { value: 'Мойка окон' } });
    fireEvent.change(screen.getByLabelText('services.priceFromLabel'), { target: { value: '15a0' } });
    fireEvent.click(screen.getByText('services.publish'));

    await waitFor(() => expect(writes()).toHaveLength(1));
    const [url, init] = writes()[0];
    expect([url, init.method]).toEqual(['/api/services', 'POST']);
    expect(JSON.parse(init.body)).toEqual({ category: 'Уборка', title: 'Мойка окон', priceFrom: 150, description: '', images: [] });
});

it('hides, deletes after a question, and shows the server\'s refusal', async () => {
    render(<ServicesManager />);
    fireEvent.click(await screen.findByText('services.hide'));
    await waitFor(() => expect(writes()).toHaveLength(1));
    expect(JSON.parse(writes()[0][1].body)).toEqual({ status: 'HIDDEN' });

    writeReply = () => json({ error: 'Услуга не найдена' }, false);
    fireEvent.click(screen.getByText('services.delete'));
    fireEvent.click(screen.getByText('services.confirmDelete'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Услуга не найдена');
    expect(writes()[1][1].method).toBe('DELETE');
});

it('says so when the list cannot load', async () => {
    fetchMock.mockImplementation(() => json({}, false));
    render(<ServicesManager />);
    expect(await screen.findByRole('alert')).toHaveTextContent('services.loadFailed');
});
