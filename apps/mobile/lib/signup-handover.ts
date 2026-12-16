/**
 * The number typed at sign-in that turned out to have no account, carried to the
 * sign-up screen so it is not typed twice. Held in memory and read once.
 */
let handed = '';

export function handPhoneToSignup(localDigits: string): void {
  handed = localDigits;
}

export function takeSignupPhone(): string {
  const digits = handed;
  handed = '';
  return digits;
}
