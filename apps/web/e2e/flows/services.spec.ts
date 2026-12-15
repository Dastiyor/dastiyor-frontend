import { test, expect, open, loginAs } from '../support/test';
import { createUser, e2eTag, prisma } from '../support/db';

// A provider publishes a service and a guest finds it: board, profile, home.
const SHOTS = process.env.E2E_SHOTS;

test('a service can be created, found, edited, hidden and deleted', async ({ page, browser }) => {
    const tag = e2eTag();
    const provider = await createUser('PROVIDER', { fullName: `Мастер ${tag}` });
    await prisma.user.update({ where: { id: provider.id }, data: { categories: ['Ремонт техники', 'Уборка'], city: 'Душанбе' } });
    await loginAs(page, provider);

    await open(page, '/provider/services');
    await page.getByRole('button', { name: 'Добавить услугу' }).click();
    await page.locator('#sv-title').fill(`Ремонт стиральных машин ${tag}`);
    await page.locator('#sv-price').fill('100');
    await page.locator('#sv-desc').fill('Звоните +992 90 123 45 67');
    await expect(page.getByRole('button', { name: 'Опубликовать услугу' })).toBeDisabled();
    await page.locator('#sv-desc').fill('Любые марки, выезд на дом.');
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/form.png`, fullPage: true });
    await page.getByRole('button', { name: 'Опубликовать услугу' }).click();
    await expect(page.getByRole('heading', { name: `Ремонт стиральных машин ${tag}` })).toBeVisible();
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/mine.png`, fullPage: true });

    const guest = await (await browser.newContext({ locale: 'ru-RU' })).newPage();
    await open(guest, '/services');
    await expect(guest).toHaveURL(/\/professionals$/);
    await expect(guest.getByRole('heading', { name: `Ремонт стиральных машин ${tag}` })).toBeVisible();
    if (SHOTS) await guest.screenshot({ path: `${SHOTS}/board.png`, fullPage: true });

    await guest.getByRole('heading', { name: `Ремонт стиральных машин ${tag}` }).click();
    await expect(guest).toHaveURL(/service=/);
    await expect(guest.getByText('Любые марки, выезд на дом.')).toBeVisible();
    if (SHOTS) await guest.screenshot({ path: `${SHOTS}/profile.png`, fullPage: true });

    await open(guest, '/');
    await expect(guest.getByRole('heading', { name: 'Мастера рядом' })).toBeVisible();
    if (SHOTS) await guest.screenshot({ path: `${SHOTS}/home.png` , fullPage: true });
    await guest.setViewportSize({ width: 390, height: 844 });
    await open(guest, '/professionals');
    if (SHOTS) await guest.screenshot({ path: `${SHOTS}/board-phone.png`, fullPage: true });

    await page.getByRole('button', { name: 'Изменить', exact: true }).click();
    await page.locator('#sv-price').fill('150');
    await page.getByRole('button', { name: 'Сохранить' }).click();
    await expect(page.getByText('от 150 TJS')).toBeVisible();

    await page.getByRole('button', { name: 'Скрыть' }).click();
    await expect(page.getByText('Скрыта')).toBeVisible();
    await open(guest, '/professionals');
    await expect(guest.getByRole('heading', { name: `Ремонт стиральных машин ${tag}` })).toHaveCount(0);

    await page.getByRole('button', { name: 'Удалить', exact: true }).click();
    await page.getByRole('button', { name: 'Да, удалить' }).click();
    await expect(page.getByText('У вас пока нет услуг')).toBeVisible();
    await guest.context().close();
});
