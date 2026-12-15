/**
 * "This reads like a service ad" → the person offers it as a service instead.
 * Same steps as apps/web/lib/become-pro.ts.
 */
import { api } from './api-client';
import { stripContactDetails } from './contact-details';

export interface TaskText {
  category: string;
  city: string;
  title: string;
  description: string;
  /** TJS as typed, '' when negotiable */
  amount: string;
}

const MAX_CATEGORIES = 5;

/**
 * Puts the task's category and city on the profile where there is room, and
 * returns the params the service form opens with. The account must already be
 * a provider.
 */
export async function prepareService(task: TaskText): Promise<Record<string, string>> {
  const { user } = await api.get<{ user: { fullName: string; city: string | null; categories: string[] } }>('/api/profile');
  const own = user.categories;
  const categories = !task.category || own.includes(task.category) || own.length >= MAX_CATEGORIES
    ? own
    : [...own, task.category];
  const city = user.city || task.city;
  if (categories !== own || (city && city !== user.city)) {
    await api.put('/api/profile', { fullName: user.fullName, categories, ...(city ? { city } : {}) });
  }
  return {
    fromTask: '1',
    category: categories.includes(task.category) ? task.category : categories[0] ?? '',
    title: stripContactDetails(task.title).slice(0, 80),
    price: task.amount.replace(/\D/g, '').slice(0, 6),
    description: stripContactDetails(task.description).slice(0, 600),
  };
}
