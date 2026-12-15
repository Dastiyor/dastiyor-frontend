import { test, expect } from '../support/test';

// Read-only: the public Services board and its two read APIs.
test('the services board is public', async ({ page }) => {
    await page.goto('/services');
    await expect(page).toHaveURL(/\/professionals$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Услуги' })).toBeVisible();
});

test('the board APIs answer guests, without contact fields', async ({ request }) => {
    for (const url of ['/api/services', '/api/services/nearby']) {
        const res = await request.get(url);
        expect(res.status()).toBe(200);
        const { items } = await res.json();
        expect(Array.isArray(items)).toBe(true);
        for (const card of items) expect(Object.keys(card)).not.toEqual(expect.arrayContaining(['phone']));
    }
});

test('a guest cannot read or write services of their own', async ({ request }) => {
    expect((await request.get('/api/services/mine')).status()).toBe(401);
    expect((await request.post('/api/services', { data: {} })).status()).toBe(401);
});
