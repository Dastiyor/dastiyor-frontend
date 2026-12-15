/**
 * "This reads like a service ad" → the person offers it as a service instead.
 * Runs in the browser, on the same routes the profile and role pages use.
 */
import { stripContactDetails } from '@/lib/contact-details';

export const SERVICE_DRAFT_KEY = 'service_draft';

/** What the service form opens with. */
export interface ServiceDraft {
    category: string;
    title: string;
    price: string;
    description: string;
    images: string[];
}

export interface TaskText {
    category: string;
    city: string;
    title: string;
    description: string;
    /** TJS as typed, '' when negotiable */
    amount: string;
    images: string[];
}

const MAX_CATEGORIES = 5;

async function call<T>(url: string, method = 'GET', body?: unknown): Promise<T> {
    const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const data = await res.json().catch(() => ({}));
    // The server's own Russian text; the caller translates it for display.
    if (!res.ok) throw new Error(data.error || 'Internal Server Error');
    return data as T;
}

/**
 * Makes the account a provider (if it is not one), puts the task's category and
 * city on the profile where there is room, and returns the service draft.
 */
export async function becomePro(task: TaskText, switchRole: boolean): Promise<ServiceDraft> {
    if (switchRole) await call('/api/account/role', 'POST', { role: 'PROVIDER' });

    const { user } = await call<{ user: { fullName: string; city: string | null; categories: string[] } }>('/api/profile');
    const own = user.categories;
    const categories = !task.category || own.includes(task.category) || own.length >= MAX_CATEGORIES
        ? own
        : [...own, task.category];
    const city = user.city || task.city;
    if (categories !== own || (city && city !== user.city)) {
        await call('/api/profile', 'PUT', { fullName: user.fullName, categories, ...(city ? { city } : {}) });
    }

    return {
        category: categories.includes(task.category) ? task.category : categories[0] ?? '',
        title: stripContactDetails(task.title).slice(0, 80),
        price: task.amount.replace(/\D/g, '').slice(0, 6),
        description: stripContactDetails(task.description).slice(0, 600),
        images: task.images.slice(0, 4),
    };
}
