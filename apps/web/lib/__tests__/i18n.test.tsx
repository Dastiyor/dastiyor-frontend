import { render, screen, act } from '@testing-library/react';
import { I18nProvider, useTranslation, LOCALES, DEFAULT_LOCALE, LOCALE_NAMES } from '@/lib/i18n';
import { getServerTranslation } from '@/lib/i18n/server';
import { translateApiError } from '@/lib/i18n/api-errors';
import { localizeTerm } from '@/lib/i18n/terms';
import { howItWorksContent } from '@/lib/i18n/pages/how-it-works';
import { helpContent } from '@/lib/i18n/pages/help';
import { safetyContent } from '@/lib/i18n/pages/safety';
import { cookies } from 'next/headers';

// jest.setup.js stubs the context for component tests; this tests the real one.
jest.unmock('@/lib/i18n/context');
const refresh = jest.fn();
jest.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));
jest.mock('next/headers', () => ({ cookies: jest.fn() }));

const key = 'footer.allRightsReserved';

describe('server translation', () => {
    it.each<[string | undefined, string]>([['tj', 'tj'], ['ru', 'ru'], ['en', 'ru'], [undefined, 'ru']])(
        'reads the cookie %p as %s', async (value, locale) => {
            (cookies as jest.Mock).mockResolvedValue({ get: () => (value ? { value } : undefined) });
            const t = await getServerTranslation();
            expect(t.locale).toBe(locale);
            expect(t.t(key)).toBeTruthy();
            expect(t.t(key, { year: 1 })).toBeTruthy();
            expect(t.t('no.such.key')).toBe('no.such.key');
            expect(t.t(`${key}.deeper.still`)).toBe(`${key}.deeper.still`);
            expect(t.t('footer')).toBe('footer');
            expect(t.tr('Unknown')).toBe('Unknown');
        });
});

describe('client translation', () => {
    let api!: ReturnType<typeof useTranslation>;
    const Probe = () => {
        api = useTranslation();
        return <p>{api.t(key)}</p>;
    };
    beforeEach(() => {
        refresh.mockClear();
        global.fetch = jest.fn().mockRejectedValue(new Error('offline'));
    });

    it('requires the provider', () => {
        jest.spyOn(console, 'error').mockImplementation(() => {});
        expect(() => render(<Probe />)).toThrow('I18nProvider');
    });

    it('translates, fills parameters and passes unknown keys through', () => {
        render(<I18nProvider><Probe /></I18nProvider>);
        expect(screen.getByText('Все права защищены.')).toBeInTheDocument();
        expect(api.t('missing')).toBe('missing');
        expect(api.t('footer')).toBe('footer');
        expect(api.t(`${key}.x.y`)).toBe(`${key}.x.y`);
        expect(api.t('Hi {name}', { name: 'Ali' })).toBe('Hi Ali');
        expect(api.tr('Unknown')).toBe('Unknown');
        expect([api.tError(null), api.tError('x')]).toEqual(['', 'x']);
    });

    it.each([true, false])('switches language, saving it to the account when signed in (%p)', async (signedIn) => {
        render(<I18nProvider initialLocale="ru" isAuthenticated={signedIn}><Probe /></I18nProvider>);
        await act(async () => { api.setLocale('tj'); });
        expect(api.locale).toBe('tj');
        expect(document.documentElement.lang).toBe('tj');
        expect(document.cookie).toContain('dastiyor_locale=tj');
        expect(localStorage.getItem('dastiyor_locale')).toBe('tj');
        expect(refresh).toHaveBeenCalled();
        expect(global.fetch).toHaveBeenCalledTimes(signedIn ? 1 : 0);
    });
});

describe('server errors in Tajik', () => {
    const one = 'Продвижения на этот период закончились';
    const two = 'В этой категории уже закреплены 3 исполнителя';

    it('translates known text, alone or joined', () => {
        const tj = translateApiError(one, 'tj');
        expect(tj).not.toBe(one);
        expect(translateApiError(`${one}, ${two}`, 'tj')).toBe(`${tj}, ${translateApiError(two, 'tj')}`);
        expect(translateApiError(`${one}. ${two}`, 'tj')).toContain('. ');
    });

    it.each(['', 'Unknown', `${one}, unknown`, 'a. b'])('leaves %p as it is', (message) => {
        expect(translateApiError(message, 'tj')).toBe(message);
    });

    it('leaves Russian alone', () => expect(translateApiError(one, 'ru')).toBe(one));
});

it('offers two languages with long page text in both', () => {
    expect([LOCALES, DEFAULT_LOCALE, Object.keys(LOCALE_NAMES)]).toEqual([['ru', 'tj'], 'ru', ['ru', 'tj']]);
    for (const content of [howItWorksContent, helpContent, safetyContent]) {
        expect(Object.keys(content.tj)).toEqual(Object.keys(content.ru));
    }
    expect(localizeTerm('x', 'en' as never)).toBe('x');
});
