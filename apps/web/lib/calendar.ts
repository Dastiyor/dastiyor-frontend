/**
 * Dates for components/ui/DatePicker. A day is the local-time string
 * "YYYY-MM-DD" and a moment "YYYY-MM-DDTHH:mm", the values the native date
 * inputs produced. Names are listed here because browsers rarely format Tajik.
 */
import type { Locale } from '@/lib/i18n/types';

export const MONTHS: Record<Locale, string[]> = {
    ru: ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'],
    tj: ['Январ', 'Феврал', 'Март', 'Апрел', 'Май', 'Июн', 'Июл', 'Август', 'Сентябр', 'Октябр', 'Ноябр', 'Декабр'],
};

/** The month as it reads inside a date: "5 марта 2026". */
const MONTHS_IN_DATE: Record<Locale, string[]> = {
    ru: ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'],
    tj: MONTHS.tj.map(month => month.toLowerCase()),
};

/** Monday first. */
export const WEEKDAYS: Record<Locale, string[]> = {
    ru: ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'],
    tj: ['Дш', 'Сш', 'Чш', 'Пш', 'Ҷм', 'Шн', 'Яш'],
};

const pad = (n: number) => String(n).padStart(2, '0');

export const toDay = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

/** The local date of a day or moment string; null for anything else, "31 February" included. */
export function parseDay(value: string): Date | null {
    const match = /^(\d{4})-(\d{2})-(\d{2})(T|$)/.exec(value);
    if (!match) return null;
    const [year, month, day] = [Number(match[1]), Number(match[2]) - 1, Number(match[3])];
    const date = new Date(year, month, day);
    return date.getMonth() === month && date.getDate() === day ? date : null;
}

/** "HH:mm" of a moment string; null when it has no time. */
export function timeOf(value: string): string | null {
    return /T(\d{2}:\d{2})/.exec(value)?.[1] ?? null;
}

export function addDays(date: Date, days: number): Date {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

/** The same day in another month, or that month's last day when it is shorter. */
export function addMonths(date: Date, months: number): Date {
    const last = new Date(date.getFullYear(), date.getMonth() + months + 1, 0);
    return new Date(last.getFullYear(), last.getMonth(), Math.min(date.getDate(), last.getDate()));
}

/** Monday = 0 … Sunday = 6. */
export const weekday = (date: Date) => (date.getDay() + 6) % 7;

/** The weeks of a month; null fills the cells that belong to its neighbours. */
export function monthWeeks(year: number, month: number): (Date | null)[][] {
    const days = new Date(year, month + 1, 0).getDate();
    const cells: (Date | null)[] = Array(weekday(new Date(year, month, 1))).fill(null);
    for (let day = 1; day <= days; day++) cells.push(new Date(year, month, day));
    while (cells.length % 7) cells.push(null);
    return Array.from({ length: cells.length / 7 }, (_, week) => cells.slice(week * 7, week * 7 + 7));
}

export function formatDay(date: Date, locale: Locale): string {
    return `${date.getDate()} ${MONTHS_IN_DATE[locale][date.getMonth()]} ${date.getFullYear()}`;
}

/** What the closed field shows; '' when there is no valid date. */
export function formatValue(value: string, locale: Locale): string {
    const date = parseDay(value);
    if (!date) return '';
    const time = timeOf(value);
    return time ? `${formatDay(date, locale)}, ${time}` : formatDay(date, locale);
}
