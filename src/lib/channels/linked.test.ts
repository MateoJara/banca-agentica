import { describe, expect, it } from 'vitest';
import { linkedEmail, linkedPhone } from './linked';

describe('número y correo vinculados de Francisco', () => {
  it('usa FRANCISCO_* y, mientras Vercel tenga las variables viejas, LAURA_*', () => {
    expect(linkedPhone({ FRANCISCO_PHONE: '+57300', LAURA_PHONE: '+57999' })).toBe('+57300');
    expect(linkedPhone({ LAURA_PHONE: '+57999' })).toBe('+57999');
    expect(linkedPhone({})).toBeUndefined();
    expect(linkedEmail({ LAURA_EMAIL: 'a@b.test' })).toBe('a@b.test');
    expect(linkedEmail({ FRANCISCO_EMAIL: '' })).toBeUndefined();
  });
});
