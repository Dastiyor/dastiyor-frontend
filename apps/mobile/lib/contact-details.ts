/**
 * Does a text carry a way to reach someone outside the platform chat? Service
 * listings may not: a phone number, a link or email, an @handle or a messenger.
 *
 * Copied verbatim between apps/web/lib and apps/mobile/lib; a mobile test fails when the
 * two files differ, so edit both together.
 */

export type ContactDetail = 'phone' | 'url' | 'handle' | 'messenger';

const MESSENGER = /whats ?app|ватсап|вотсап|вацап|telegram|телеграм|viber|вайбер|вибер/;

/** Latin domains only, so "т.е." and "и т.д." never read as links. An email matches too. */
const URL = /https?:\/\/|www\.|(t|wa)\.me\/|[a-z0-9-]\.(tj|com|ru|net|org|me|io|info|biz|uz|kz)(?![a-z0-9])/;

const HANDLE = /@[a-z0-9_]{3,}/;

/** Digits joined by no more than a few spaces, dashes, dots or brackets. */
const DIGIT_RUN = /\d(?:[ \t ()\-–.]{0,3}\d)*/g;

const DATE = /(?<!\d)\d{1,2}\.\d{1,2}\.(19|20)\d\d(?!\d)/g;

/** "2015-2024" */
const YEARS = /^(19|20)\d\d ?[-–] ?(19|20)\d\d$/;

/** "10 000 - 50 000": both ends of a price range are round. */
const PRICES = /^[\d ]*00 ?[-–] ?[\d ]*00$/;

/** A Tajik number is 9 digits without the country code. */
const PHONE_DIGITS = 9;

export function findContactDetail(text: string): ContactDetail | null {
    const lower = text.toLowerCase().replace(/ё/g, 'е');
    // Dates go first, so "01.12.2026 - 15.12.2026" is not one long number.
    const runs = lower.replace(DATE, ' | ').match(DIGIT_RUN) ?? [];
    const isPhone = (run: string) =>
        run.replace(/\D/g, '').length >= PHONE_DIGITS && !YEARS.test(run) && !PRICES.test(run);

    if (runs.some(isPhone)) return 'phone';
    if (URL.test(lower)) return 'url';
    if (HANDLE.test(lower)) return 'handle';
    if (MESSENGER.test(lower)) return 'messenger';
    return null;
}

/**
 * The text without the sentences and lines that carry contact details, for
 * turning a task that reads like an ad into a service (which may carry none).
 */
export function stripContactDetails(text: string): string {
    return text
        .split('\n')
        .map((line) => line.split(/(?<=[.!?])\s+/).filter((part) => !findContactDetail(part)).join(' '))
        .join('\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
}
