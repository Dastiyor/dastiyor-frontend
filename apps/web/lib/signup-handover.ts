/**
 * The number a new customer typed at sign-in, carried to the signup form so it
 * is not typed twice. In sessionStorage: a phone number does not belong in a URL.
 */
const KEY = 'signup_phone';

export function saveSignupPhone(localDigits: string): void {
    try {
        sessionStorage.setItem(KEY, localDigits);
    } catch { /* storage blocked: the form just starts empty */ }
}

/** Read once; '' when there is none. */
export function takeSignupPhone(): string {
    try {
        const digits = sessionStorage.getItem(KEY) ?? '';
        sessionStorage.removeItem(KEY);
        return digits;
    } catch {
        return '';
    }
}
