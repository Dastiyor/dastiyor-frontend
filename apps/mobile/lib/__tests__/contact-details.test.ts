import fs from 'fs';
import path from 'path';
import { findContactDetail } from '../contact-details';

describe('findContactDetail', () => {
  it('finds a phone number and leaves a price alone', () => {
    expect(findContactDetail('Звоните +992 90 123 45 67')).toBe('phone');
    expect(findContactDetail('от 100 сомони')).toBeNull();
  });

  // The full cases live in apps/web/lib/__tests__/contact-details.test.ts; this
  // copy must stay identical so the app flags what the server refuses.
  const webFile = path.join(__dirname, '../../../web/lib/contact-details.ts');
  (fs.existsSync(webFile) ? it : it.skip)('is identical to the web copy', () => {
    expect(fs.readFileSync(path.join(__dirname, '../contact-details.ts'), 'utf8')).toBe(fs.readFileSync(webFile, 'utf8'));
  });
});
