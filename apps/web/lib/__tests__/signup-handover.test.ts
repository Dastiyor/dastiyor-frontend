/**
 * @jest-environment jsdom
 */
import { saveSignupPhone, takeSignupPhone } from '@/lib/signup-handover';

afterEach(() => {
    jest.restoreAllMocks();
    sessionStorage.clear();
});

describe('signup handover', () => {
    it('hands the number over once', () => {
        saveSignupPhone('901234567');
        expect(takeSignupPhone()).toBe('901234567');
        expect(takeSignupPhone()).toBe('');
    });

    it('carries nothing when storage is blocked', () => {
        const blocked = () => { throw new Error('SecurityError'); };
        jest.spyOn(Storage.prototype, 'setItem').mockImplementation(blocked);
        jest.spyOn(Storage.prototype, 'getItem').mockImplementation(blocked);
        expect(() => saveSignupPhone('901234567')).not.toThrow();
        expect(takeSignupPhone()).toBe('');
    });
});
