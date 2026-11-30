/** @jest-environment node */
import { clientPlatform } from '../client-platform';

const from = (headers: Record<string, string>) => clientPlatform(new Request('http://localhost', { headers }));

it('believes the app when it says which platform it is', () => {
    expect(from({ 'x-app-platform': 'android', 'user-agent': 'Dastiyor/36 CFNetwork/3826 Darwin/25.0' })).toBe('android');
    expect(from({ 'x-app-platform': 'ios' })).toBe('ios');
});

it('knows app builds that do not say, by their user agent', () => {
    expect(from({ 'user-agent': 'okhttp/4.12.0' })).toBe('android');
    expect(from({ 'user-agent': 'Dastiyor/34 CFNetwork/3826.500.131 Darwin/24.5.0' })).toBe('ios');
});

it('takes everything else, iPhone browsers included, for the website', () => {
    expect(from({ 'user-agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1' })).toBe('web');
    expect(from({ 'x-app-platform': 'windows' })).toBe('web');
    expect(from({})).toBe('web');
});
