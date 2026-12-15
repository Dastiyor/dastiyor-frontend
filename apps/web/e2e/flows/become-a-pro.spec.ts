import { test, expect, open, loginAs } from '../support/test';
import { createUser, e2eTag, prisma } from '../support/db';

// A customer whose task reads like an ad offers it as a service instead.
const SHOTS = process.env.E2E_SHOTS;

test('an ad posted as a task becomes a service draft', async ({ page }) => {
    const tag = e2eTag();
    const customer = await createUser('CUSTOMER', { fullName: `Умед ${tag}` });
    await prisma.task.create({
        data: { title: `${tag} Открытое задание`, description: '', category: 'Уборка', city: 'Душанбе', budgetType: 'negotiable', userId: customer.id },
    });
    await loginAs(page, customer);

    await open(page, '/create-task?category=%D0%A1%D0%B0%D0%BD%D1%82%D0%B5%D1%85%D0%BD%D0%B8%D0%BA%D0%B0');
    await page.locator('#task-title').fill(`Предлагаю свои услуги сантехника ${tag}`);
    await page.locator('#task-description').fill('Чиню краны и трубы. Звоните +992 90 123 45 67.');
    await page.getByRole('button', { name: 'Опубликовать', exact: true }).click();

    const offer = page.getByRole('dialog');
    await offer.getByRole('button', { name: 'Предложить свою услугу' }).click();
    await expect(offer.getByText('1', { exact: false }).first()).toBeVisible();
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/offer.png` });
    await offer.getByRole('button', { name: 'Стать исполнителем' }).click();

    await expect(page).toHaveURL(/\/provider\/services/);
    await expect(page.locator('#sv-title')).toHaveValue(`Предлагаю свои услуги сантехника ${tag}`);
    await expect(page.locator('#sv-desc')).toHaveValue('Чиню краны и трубы.');
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/prefill.png`, fullPage: true });
    await page.getByRole('button', { name: 'Опубликовать услугу' }).click();
    await expect(page.getByRole('heading', { name: `Предлагаю свои услуги сантехника ${tag}` })).toBeVisible();

    const user = await prisma.user.findUniqueOrThrow({ where: { id: customer.id } });
    expect(user.role).toBe('PROVIDER');
    expect(user.categories).toEqual(['Сантехника']);
    const tasks = await prisma.task.findMany({ where: { userId: customer.id } });
    expect(tasks.map((task) => task.status)).toEqual(['CANCELLED']); // the ad itself was never published
});
