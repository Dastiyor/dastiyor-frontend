import { createService, deleteService, listMyServices, parseService, updateService, MAX_SERVICES, MAX_SERVICE_IMAGES, SERVICE_ERRORS } from '../services';
import { prisma } from '@/lib/prisma';
import { getCategories } from '@/lib/categories';
import { needsPhoneVerification } from '@/lib/phone-gate';

jest.mock('@/lib/prisma', () => ({
    prisma: {
        user: { findUnique: jest.fn() },
        category: { findFirst: jest.fn() },
        providerService: { count: jest.fn(), findMany: jest.fn(), create: jest.fn(), findFirst: jest.fn(), update: jest.fn(), deleteMany: jest.fn() },
    },
}));
jest.mock('@/lib/categories', () => ({ getCategories: jest.fn() }));
jest.mock('@/lib/phone-gate', () => ({ needsPhoneVerification: jest.fn(), PHONE_VERIFICATION_REQUIRED: 'PHONE_VERIFICATION_REQUIRED' }));

const db = prisma as unknown as Record<string, Record<string, jest.Mock>>;
const body = { category: 'Ремонт техники', title: 'Ремонт стиральных машин', priceFrom: 100 };
const stored = { ...body, id: 's1', userId: 'u1', subcategory: '', description: null, images: [], status: 'ACTIVE' };

beforeEach(() => {
    jest.clearAllMocks();
    (getCategories as jest.Mock).mockResolvedValue(['Ремонт техники', 'Уборка']);
    (needsPhoneVerification as jest.Mock).mockReturnValue(false);
    db.user.findUnique.mockResolvedValue({ role: 'PROVIDER', categories: ['Ремонт техники'] });
    db.category.findFirst.mockResolvedValue({ subcategories: '["Холодильники"]' });
    db.providerService.count.mockResolvedValue(0);
    db.providerService.create.mockResolvedValue(stored);
    db.providerService.findFirst.mockResolvedValue(stored);
    db.providerService.update.mockResolvedValue(stored);
});

describe('parseService', () => {
    it('cleans a full body', () => {
        expect(parseService({ ...body, title: '  Ремонт  ', description: ' Любые марки ', images: ['https://dastiyor.com/a.jpg'], subcategory: 'Холодильники' }))
            .toEqual({ value: { category: 'Ремонт техники', subcategory: 'Холодильники', title: 'Ремонт', priceFrom: 100, description: 'Любые марки', images: ['https://dastiyor.com/a.jpg'] } });
    });

    it('allows price on request', () => {
        expect(parseService({ category: 'Уборка', title: 'Уборка квартир' })).toMatchObject({ value: { priceFrom: null, images: [], description: null } });
    });

    it.each([
        [{ title: 'Мини' }, SERVICE_ERRORS.title],
        [{ title: 'x'.repeat(81) }, SERVICE_ERRORS.title],
        [{ title: undefined }, SERVICE_ERRORS.title],
        [{ description: 5 }, SERVICE_ERRORS.description],
        [{ description: 'x'.repeat(601) }, SERVICE_ERRORS.description],
        [{ description: 'Звоните 90 123 45 67' }, SERVICE_ERRORS.contacts],
        [{ title: 'Ремонт, telegram' }, SERVICE_ERRORS.contacts],
        [{ priceFrom: 0 }, SERVICE_ERRORS.price],
        [{ priceFrom: 100001 }, SERVICE_ERRORS.price],
        [{ priceFrom: '100' }, SERVICE_ERRORS.price],
        [{ images: 'a.jpg' }, SERVICE_ERRORS.images],
        [{ images: ['https://evil.example/a.jpg'] }, SERVICE_ERRORS.images],
        [{ images: [1] }, SERVICE_ERRORS.images],
        [{ images: Array(MAX_SERVICE_IMAGES + 1).fill('https://dastiyor.com/a.jpg') }, SERVICE_ERRORS.tooManyImages],
        [{ category: '' }, SERVICE_ERRORS.category],
    ])('refuses %j', (change, error) => {
        expect(parseService({ ...body, ...change })).toEqual({ error });
    });

    it('refuses an empty body', () => {
        expect(parseService(null)).toEqual({ error: SERVICE_ERRORS.title });
    });
});

describe('createService', () => {
    it('saves a valid service for its owner', async () => {
        await expect(createService('u1', body)).resolves.toEqual({ ok: true, service: stored });
        expect(db.providerService.create).toHaveBeenCalledWith({ data: expect.objectContaining({ userId: 'u1', subcategory: '' }), select: expect.any(Object) });
    });

    it('accepts a subcategory of that category', async () => {
        await expect(createService('u1', { ...body, subcategory: 'Холодильники' })).resolves.toMatchObject({ ok: true });
    });

    it.each([[null], [{ role: 'CUSTOMER' }]])('refuses the account %j', async (user) => {
        db.user.findUnique.mockResolvedValue(user);
        await expect(createService('u1', body)).resolves.toMatchObject({ status: 403, error: SERVICE_ERRORS.notProvider });
    });

    it('asks for a verified phone', async () => {
        (needsPhoneVerification as jest.Mock).mockReturnValue(true);
        await expect(createService('u1', body)).resolves.toMatchObject({ status: 403, code: 'PHONE_VERIFICATION_REQUIRED' });
    });

    it.each([
        [{ title: 'x' }, SERVICE_ERRORS.title],
        [{ category: 'Нет такой' }, SERVICE_ERRORS.category],
        [{ category: 'Уборка' }, SERVICE_ERRORS.notInProfile],
        [{ subcategory: 'Пылесосы' }, SERVICE_ERRORS.subcategory],
    ])('refuses %j', async (change, error) => {
        await expect(createService('u1', { ...body, ...change })).resolves.toEqual({ ok: false, status: 400, error });
        expect(db.providerService.create).not.toHaveBeenCalled();
    });

    it.each([[null], [{ subcategories: null }], [{ subcategories: 'not json' }], [{ subcategories: '{}' }]])(
        'treats the category row %j as having no subcategories', async (row) => {
            db.category.findFirst.mockResolvedValue(row);
            await expect(createService('u1', { ...body, subcategory: 'Холодильники' })).resolves.toMatchObject({ error: SERVICE_ERRORS.subcategory });
        });

    it('stops at five', async () => {
        db.providerService.count.mockResolvedValue(MAX_SERVICES);
        await expect(createService('u1', body)).resolves.toMatchObject({ status: 409, error: SERVICE_ERRORS.limit });
    });

    it('answers 409 for a second one in the same category', async () => {
        db.providerService.create.mockRejectedValue({ code: 'P2002' });
        await expect(createService('u1', body)).resolves.toMatchObject({ status: 409, error: SERVICE_ERRORS.duplicate });
    });

    it('lets other database errors through', async () => {
        db.providerService.create.mockRejectedValue(new Error('down'));
        await expect(createService('u1', body)).rejects.toThrow('down');
    });
});

describe('updateService', () => {
    it('hides without rechecking the fields', async () => {
        await updateService('u1', 's1', { status: 'HIDDEN' });
        expect(getCategories).not.toHaveBeenCalled();
        expect(db.providerService.update).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 's1' }, data: { status: 'HIDDEN' } }));
    });

    it('changes one field and keeps the rest', async () => {
        await updateService('u1', 's1', { priceFrom: null });
        expect(db.providerService.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ priceFrom: null, title: body.title }) }));
    });

    it.each([
        [{ status: 'BLOCKED' }, SERVICE_ERRORS.status],
        [{ title: 'x' }, SERVICE_ERRORS.title],
        [{ category: 'Уборка' }, SERVICE_ERRORS.notInProfile],
    ])('refuses %j', async (change, error) => {
        await expect(updateService('u1', 's1', change)).resolves.toEqual({ ok: false, status: 400, error });
    });

    it('does nothing to an empty body', async () => {
        await updateService('u1', 's1', null);
        expect(db.providerService.update).toHaveBeenCalledWith(expect.objectContaining({ data: {} }));
    });

    it('refuses a customer, a stranger and a blocked service', async () => {
        db.user.findUnique.mockResolvedValueOnce({ role: 'CUSTOMER' });
        await expect(updateService('u1', 's1', {})).resolves.toMatchObject({ status: 403 });
        db.providerService.findFirst.mockResolvedValueOnce(null);
        await expect(updateService('u1', 's1', {})).resolves.toMatchObject({ status: 404 });
        db.providerService.findFirst.mockResolvedValueOnce({ ...stored, status: 'BLOCKED' });
        await expect(updateService('u1', 's1', { status: 'ACTIVE' })).resolves.toMatchObject({ error: SERVICE_ERRORS.blocked });
        expect(db.providerService.update).not.toHaveBeenCalled();
    });
});

describe('deleteService', () => {
    it('deletes the owner\'s own service', async () => {
        await expect(deleteService('u1', 's1')).resolves.toEqual({ ok: true });
        expect(db.providerService.deleteMany).toHaveBeenCalledWith({ where: { id: 's1', userId: 'u1' } });
    });

    it('refuses a missing and a blocked one', async () => {
        db.providerService.findFirst.mockResolvedValueOnce(null).mockResolvedValueOnce({ status: 'BLOCKED' });
        await expect(deleteService('u1', 's1')).resolves.toMatchObject({ status: 404 });
        await expect(deleteService('u1', 's1')).resolves.toMatchObject({ status: 403 });
        expect(db.providerService.deleteMany).not.toHaveBeenCalled();
    });
});

describe('listMyServices', () => {
    it('lists everything the provider has, with the limit', async () => {
        db.providerService.findMany.mockResolvedValue([stored]);
        await expect(listMyServices('u1')).resolves.toEqual({ ok: true, services: [stored], used: 1, max: MAX_SERVICES });
    });

    it('refuses a customer', async () => {
        db.user.findUnique.mockResolvedValue({ role: 'CUSTOMER' });
        await expect(listMyServices('u1')).resolves.toMatchObject({ status: 403 });
    });
});
