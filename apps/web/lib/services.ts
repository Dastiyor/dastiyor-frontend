/**
 * Provider services: the listings a provider publishes on their profile, and
 * the rules for writing them. The routes only authenticate and pass the body in.
 *
 * Switching to CUSTOMER and editing profile categories leave the rows alone, so
 * whatever lists services must show only ACTIVE ones whose owner is a PROVIDER
 * who still has that category on the profile.
 *
 * Server-only: imports Prisma.
 */
import { prisma } from '@/lib/prisma';
import { isSafeAvatarUrl } from '@/lib/avatar-url';
import { getCategories } from '@/lib/categories';
import { findContactDetail } from '@/lib/contact-details';
import { needsPhoneVerification, PHONE_VERIFICATION_REQUIRED } from '@/lib/phone-gate';
import { sanitizeString } from '@/lib/validation';
import type { MyServicesResponse, ServiceStatus } from '@dastiyor/types';

/** One limit for every plan. A profile holds at most as many categories. */
export const MAX_SERVICES = 5;
export const MAX_SERVICE_IMAGES = 4;
const MAX_PRICE = 100_000;

export const SERVICE_ERRORS = {
    notProvider: 'Услуги доступны только исполнителям',
    verifyPhone: 'Подтвердите номер телефона, чтобы добавить услугу',
    title: 'Название услуги: от 5 до 80 символов',
    description: 'Описание услуги не должно превышать 600 символов',
    price: 'Цена: целое число от 1 до 100 000 сомони',
    contacts: 'Уберите телефоны, ссылки и названия мессенджеров: клиенты напишут вам в чат',
    images: 'Некорректная ссылка на фото',
    tooManyImages: 'Не больше 4 фотографий',
    category: 'Неизвестная категория',
    notInProfile: 'Сначала добавьте эту категорию в профиль',
    subcategory: 'Неизвестная подкатегория',
    limit: 'Можно добавить не больше 5 услуг',
    duplicate: 'У вас уже есть услуга в этой категории',
    notFound: 'Услуга не найдена',
    blocked: 'Услуга заблокирована модератором',
    status: 'Неверный статус услуги',
} as const;

export interface ServiceInput {
    category: string;
    subcategory: string;
    title: string;
    priceFrom: number | null;
    description: string | null;
    images: string[];
}

export type ServiceFailure = { ok: false; status: number; error: string; code?: string };
export type ServiceResult<T> = { ok: true; service: T } | ServiceFailure;

const fail = (status: number, error: string, code?: string): ServiceFailure => ({ ok: false, status, error, ...(code ? { code } : {}) });

const text = (value: unknown) => (typeof value === 'string' ? sanitizeString(value) : '');

/** Check the fields on their own. Whether this provider may use the category is checked on write. */
export function parseService(body: unknown): { value: ServiceInput } | { error: string } {
    const { category, subcategory, title, priceFrom = null, description, images = [] } = (body ?? {}) as Record<string, unknown>;

    const cleanTitle = text(title);
    if (cleanTitle.length < 5 || cleanTitle.length > 80) return { error: SERVICE_ERRORS.title };
    const cleanDescription = text(description);
    if ((description != null && typeof description !== 'string') || cleanDescription.length > 600) {
        return { error: SERVICE_ERRORS.description };
    }
    // Checked after cleaning, so a control character cannot split a number in two.
    if (findContactDetail(`${cleanTitle}\n${cleanDescription}`)) return { error: SERVICE_ERRORS.contacts };
    if (priceFrom !== null && !(Number.isInteger(priceFrom) && (priceFrom as number) >= 1 && (priceFrom as number) <= MAX_PRICE)) {
        return { error: SERVICE_ERRORS.price };
    }
    if (!Array.isArray(images)) return { error: SERVICE_ERRORS.images };
    if (images.length > MAX_SERVICE_IMAGES) return { error: SERVICE_ERRORS.tooManyImages };
    if (!images.every((url) => typeof url === 'string' && isSafeAvatarUrl(url))) return { error: SERVICE_ERRORS.images };
    if (!text(category)) return { error: SERVICE_ERRORS.category };

    return {
        value: {
            category: text(category),
            subcategory: text(subcategory),
            title: cleanTitle,
            priceFrom: priceFrom as number | null,
            description: cleanDescription || null,
            images: images as string[],
        },
    };
}

const SERVICE_SELECT = {
    id: true, category: true, subcategory: true, title: true, priceFrom: true, description: true, images: true,
} as const;

const MINE_SELECT = { ...SERVICE_SELECT, status: true } as const;

/** The owner's list, hidden and blocked ones included. */
export async function listMyServices(userId: string): Promise<({ ok: true } & MyServicesResponse) | ServiceFailure> {
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { role: true } });
    if (user?.role !== 'PROVIDER') return fail(403, SERVICE_ERRORS.notProvider);
    const rows = await prisma.providerService.findMany({ where: { userId }, orderBy: { createdAt: 'asc' }, select: MINE_SELECT });
    const services = rows.map((row) => ({ ...row, status: row.status as ServiceStatus }));
    return { ok: true, services, used: services.length, max: MAX_SERVICES };
}

/** The signed-in account, if it may write services at all. */
async function loadOwner(userId: string) {
    const user = await prisma.user.findUnique({
        where: { id: userId },
        select: { role: true, categories: true, phoneVerified: true, googleId: true, appleId: true },
    });
    if (user?.role !== 'PROVIDER') return fail(403, SERVICE_ERRORS.notProvider);
    if (needsPhoneVerification(user)) return fail(403, SERVICE_ERRORS.verifyPhone, PHONE_VERIFICATION_REQUIRED);
    return { ok: true as const, categories: user.categories };
}

/** The category must exist, be on the profile, and own the subcategory. */
async function categoryError(input: ServiceInput, profileCategories: string[]): Promise<string | null> {
    if (!(await getCategories()).includes(input.category)) return SERVICE_ERRORS.category;
    if (!profileCategories.includes(input.category)) return SERVICE_ERRORS.notInProfile;
    if (!input.subcategory) return null;

    const row = await prisma.category.findFirst({ where: { name: input.category }, select: { subcategories: true } });
    let known: unknown = [];
    try {
        known = JSON.parse(row?.subcategories ?? '[]');
    } catch {
        // A hand-edited row that is not JSON has no subcategories.
    }
    return Array.isArray(known) && known.includes(input.subcategory) ? null : SERVICE_ERRORS.subcategory;
}

/** The unique index on (user, category, subcategory) is what stops a second one. */
async function write<T>(query: () => Promise<T>): Promise<ServiceResult<T>> {
    try {
        return { ok: true, service: await query() };
    } catch (error) {
        if ((error as { code?: string }).code === 'P2002') return fail(409, SERVICE_ERRORS.duplicate);
        throw error;
    }
}

export async function createService(userId: string, body: unknown) {
    const owner = await loadOwner(userId);
    if (!owner.ok) return owner;

    const parsed = parseService(body);
    if ('error' in parsed) return fail(400, parsed.error);
    const invalid = await categoryError(parsed.value, owner.categories);
    if (invalid) return fail(400, invalid);

    // ponytail: two creates at the same moment can both pass this count. Lock the
    // user row if anyone ever ends up with six.
    if ((await prisma.providerService.count({ where: { userId } })) >= MAX_SERVICES) {
        return fail(409, SERVICE_ERRORS.limit);
    }
    return write(() => prisma.providerService.create({ data: { ...parsed.value, userId }, select: MINE_SELECT }));
}

/**
 * Change some fields, or show and hide with `status`. A blocked service is
 * frozen. Hiding and showing alone does not recheck the fields, so a provider
 * can always hide one whose category has since gone.
 */
export async function updateService(userId: string, id: string, body: unknown) {
    const owner = await loadOwner(userId);
    if (!owner.ok) return owner;

    const current = await prisma.providerService.findFirst({ where: { id, userId } });
    if (!current) return fail(404, SERVICE_ERRORS.notFound);
    if (current.status === 'BLOCKED') return fail(403, SERVICE_ERRORS.blocked);

    const { status, ...fields } = (body ?? {}) as Record<string, unknown>;
    if (status !== undefined && status !== 'ACTIVE' && status !== 'HIDDEN') return fail(400, SERVICE_ERRORS.status);

    let changes: Partial<ServiceInput> = {};
    if (Object.keys(fields).length > 0) {
        const parsed = parseService({ ...current, ...fields });
        if ('error' in parsed) return fail(400, parsed.error);
        const invalid = await categoryError(parsed.value, owner.categories);
        if (invalid) return fail(400, invalid);
        changes = parsed.value;
    }
    return write(() => prisma.providerService.update({
        where: { id },
        data: { ...changes, ...(status !== undefined ? { status: status as string } : {}) },
        select: MINE_SELECT,
    }));
}

/**
 * Delete for good. Not a blocked one: deleting and posting it again would undo
 * the block. Deleting the account still removes it (cascade).
 */
export async function deleteService(userId: string, id: string): Promise<{ ok: true } | ServiceFailure> {
    const current = await prisma.providerService.findFirst({ where: { id, userId }, select: { status: true } });
    if (!current) return fail(404, SERVICE_ERRORS.notFound);
    if (current.status === 'BLOCKED') return fail(403, SERVICE_ERRORS.blocked);
    await prisma.providerService.deleteMany({ where: { id, userId } });
    return { ok: true };
}
