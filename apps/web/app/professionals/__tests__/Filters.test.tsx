import { render, screen, fireEvent } from '@testing-library/react';
import Filters from '../Filters';

const replace = jest.fn();
let current = new URLSearchParams();
jest.mock('next/navigation', () => ({
    useRouter: () => ({ replace }),
    useSearchParams: () => current,
}));
jest.mock('@/lib/i18n', () => {
    const TJ: Record<string, string> = { 'Ремонт': 'Таъмир', 'Худжанд': 'Хуҷанд' };
    const i18n = { t: (k: string) => k, tr: (v: string) => TJ[v] ?? v, locale: 'tj' };
    return { useTranslation: () => i18n };
});

const renderFilters = (city = 'Душанбе') => render(<Filters cities={['Душанбе', 'Худжанд']} city={city} />);
const lastUrl = () => replace.mock.calls.at(-1)[0] as string;
const lastParams = () => new URLSearchParams(lastUrl().split('?')[1]);

describe('professionals Filters', () => {
    beforeEach(() => {
        replace.mockClear();
        current = new URLSearchParams();
    });

    it('writes canonical values to the URL and shows translated labels', () => {
        renderFilters();
        expect(screen.getByRole('option', { name: 'Хуҷанд' })).toHaveValue('Худжанд');
        fireEvent.change(screen.getByLabelText('professionals.city'), { target: { value: 'Худжанд' } });
        expect(lastParams().get('city')).toBe('Худжанд');
    });

    it('applies the text and prices on submit and drops the page', () => {
        current = new URLSearchParams('page=4&priceMin=5');
        renderFilters();
        fireEvent.change(screen.getByLabelText('professionals.searchLabel'), { target: { value: ' сантехник ' } });
        fireEvent.change(screen.getByLabelText('services.priceMin'), { target: { value: '' } });
        fireEvent.change(screen.getByLabelText('services.priceMax'), { target: { value: '50a0' } });
        fireEvent.click(screen.getByRole('button', { name: 'professionals.searchBtn' }));

        expect(lastParams().get('q')).toBe('сантехник');
        expect(lastParams().get('priceMax')).toBe('500');
        expect(lastParams().has('priceMin')).toBe(false);
        expect(lastParams().has('page')).toBe(false);
    });

    it('goes back to the plain address when nothing is set', () => {
        renderFilters();
        fireEvent.click(screen.getByRole('button', { name: 'professionals.searchBtn' }));
        expect(lastUrl()).toBe('/professionals');
    });

    it('works as a plain GET search before hydration, keeping the category', () => {
        current = new URLSearchParams('category=%D0%A0%D0%B5%D0%BC%D0%BE%D0%BD%D1%82');
        const { container } = renderFilters('all');
        const form = container.querySelector('form')!;
        expect(form).toHaveAttribute('method', 'get');
        expect(form).toHaveAttribute('action', '/professionals');
        const names = Array.from(form.querySelectorAll('[name]')).map(el => el.getAttribute('name'));
        expect(names).toEqual(['q', 'priceMin', 'priceMax', 'city', 'category']);
        expect(screen.getByLabelText('professionals.city')).toHaveValue('all');
    });
});
