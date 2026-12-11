import { COMPANION_NAME_MAX_LENGTH, DEFAULT_COMPANION_PICK } from '@/config/tuning';
import {
  COMPANION_PICKS,
  companionCallName,
  companionNoun,
  isCompanionPick,
  parseCompanionName,
} from '@/domain/companion';

describe('companion pick', () => {
  it('has exactly bro, sis and neutral; the default before a pick is neutral', () => {
    expect([...COMPANION_PICKS]).toEqual(['bro', 'sis', 'neutral']);
    expect(DEFAULT_COMPANION_PICK).toBe('neutral');
  });

  it('isCompanionPick accepts the three picks only', () => {
    for (const p of COMPANION_PICKS) expect(isCompanionPick(p)).toBe(true);
    for (const x of ['Bro', 'dude', '', null, undefined, 1]) expect(isCompanionPick(x)).toBe(false);
  });

  it('the noun follows the pick; only the bro pick says "bro"', () => {
    expect(companionNoun('bro')).toBe('bro');
    expect(companionNoun('sis')).toBe('sis');
    expect(companionNoun('neutral')).not.toMatch(/\bbro\b|\bsis\b/i);
  });
});

describe('parseCompanionName', () => {
  const max = COMPANION_NAME_MAX_LENGTH;

  it('trims and collapses inner whitespace; blank means no name', () => {
    expect(parseCompanionName('  Big   Ron ', max)).toBe('Big Ron');
    expect(parseCompanionName('   ', max)).toBe('');
    expect(parseCompanionName('', max)).toBe('');
  });

  it('accepts a name at the limit, rejects one over it (null)', () => {
    expect(parseCompanionName('x'.repeat(max), max)).toBe('x'.repeat(max));
    expect(parseCompanionName('x'.repeat(max + 1), max)).toBeNull();
    // Measured after trimming.
    expect(parseCompanionName(` ${'x'.repeat(max)} `, max)).toBe('x'.repeat(max));
  });

  it('rejects a non-string (a corrupt saved value)', () => {
    expect(parseCompanionName(42 as unknown as string, max)).toBeNull();
  });
});

describe('companionCallName', () => {
  it('is the name when set, else "your <noun>"', () => {
    expect(companionCallName({ pick: 'sis', name: 'Gains Goblin' })).toBe('Gains Goblin');
    expect(companionCallName({ pick: 'bro', name: '' })).toBe('your bro');
    expect(companionCallName({ pick: 'sis', name: '' })).toBe('your sis');
    expect(companionCallName({ pick: 'neutral', name: '' })).toBe(`your ${companionNoun('neutral')}`);
  });
});
