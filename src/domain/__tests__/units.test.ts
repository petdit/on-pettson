import {
  KG_PER_LB,
  LB_PER_KG,
  formatWeight,
  fromKg,
  kgToLb,
  lbToKg,
  parseWeightEdit,
  parseWeightEntry,
  toKg,
} from '@/domain/units';

describe('kg <-> lb conversion', () => {
  it('uses 1 kg = 2.20462 lb', () => {
    expect(LB_PER_KG).toBe(2.20462);
    expect(KG_PER_LB).toBeCloseTo(1 / 2.20462, 12);
    expect(kgToLb(1)).toBe(2.20462);
    expect(kgToLb(100)).toBeCloseTo(220.462, 9);
    expect(lbToKg(2.20462)).toBeCloseTo(1, 12);
    expect(lbToKg(0)).toBe(0);
  });

  it('fromKg / toKg are the identity for kg', () => {
    expect(fromKg(62.5, 'kg')).toBe(62.5);
    expect(toKg(62.5, 'kg')).toBe(62.5);
  });

  it('fromKg / toKg convert for lb', () => {
    expect(fromKg(100, 'lb')).toBeCloseTo(220.462, 9);
    expect(toKg(225, 'lb')).toBeCloseTo(225 / 2.20462, 12);
  });
});

describe('formatWeight', () => {
  it('shows 100 kg as 220.5 in lb (one decimal)', () => {
    expect(formatWeight(100, 'lb')).toBe('220.5');
  });

  it('rounds lb to one decimal and drops a trailing .0', () => {
    expect(formatWeight(20, 'lb')).toBe('44.1'); // 44.0924
    expect(formatWeight(lbToKg(45), 'lb')).toBe('45');
    expect(formatWeight(0, 'lb')).toBe('0');
    expect(formatWeight(60, 'lb')).toBe('132.3'); // 132.2772
  });

  it('keeps kg as entered (1.25 kg plates stay visible), trailing zeros dropped', () => {
    expect(formatWeight(100, 'kg')).toBe('100');
    expect(formatWeight(62.5, 'kg')).toBe('62.5');
    expect(formatWeight(61.25, 'kg')).toBe('61.25');
    expect(formatWeight(0.1 + 0.2, 'kg')).toBe('0.3'); // float noise hidden
  });

  it('never shows "-0"', () => {
    expect(formatWeight(-0, 'kg')).toBe('0');
    expect(formatWeight(-0.001, 'lb')).toBe('0');
  });
});

describe('parseWeightEntry (typed text -> stored kg)', () => {
  it('blank is null, junk is undefined', () => {
    expect(parseWeightEntry('', 'lb')).toBeNull();
    expect(parseWeightEntry('   ', 'kg')).toBeNull();
    expect(parseWeightEntry('abc', 'lb')).toBeUndefined();
    expect(parseWeightEntry('1..2', 'kg')).toBeUndefined();
  });

  it('rejects negative weights', () => {
    expect(parseWeightEntry('-5', 'kg')).toBeUndefined();
    expect(parseWeightEntry('-5', 'lb')).toBeUndefined();
  });

  it('kg entry is stored as typed; a decimal comma is accepted', () => {
    expect(parseWeightEntry('62,5', 'kg')).toBe(62.5);
    expect(parseWeightEntry(' 100 ', 'kg')).toBe(100);
  });

  it('lb entry is converted to kg', () => {
    expect(parseWeightEntry('225', 'lb')).toBeCloseTo(102.0584, 4);
    expect(parseWeightEntry('220,5', 'lb')).toBeCloseTo(220.5 / 2.20462, 12);
  });

  it('an lb entry round-trips to the same text', () => {
    for (const text of ['45', '135', '225', '220.5', '2.5', '0.1', '317.3', '999.9']) {
      const kg = parseWeightEntry(text, 'lb');
      expect(kg).not.toBeNull();
      expect(formatWeight(kg as number, 'lb')).toBe(text);
    }
  });

  it('every one-decimal lb entry from 0 to 1000 round-trips', () => {
    for (let tenths = 0; tenths <= 10000; tenths++) {
      const text = String(tenths / 10);
      expect(formatWeight(parseWeightEntry(text, 'lb') as number, 'lb')).toBe(text);
    }
  });

  it('a kg entry round-trips to the same text', () => {
    for (const text of ['20', '61.25', '102.5', '0.5']) {
      expect(formatWeight(parseWeightEntry(text, 'kg') as number, 'kg')).toBe(text);
    }
  });
});

describe('parseWeightEdit (editing a field that shows a stored weight)', () => {
  it('re-typing the shown text keeps the stored kg exactly (no lb rounding drift)', () => {
    expect(parseWeightEdit('220.5', 'lb', 100)).toBe(100);
    expect(parseWeightEdit('220,50', 'lb', 100)).toBe(100);
    expect(parseWeightEdit('61.25', 'kg', 61.25)).toBe(61.25);
    const odd = 100.0123; // shows as 100.01 kg
    expect(parseWeightEdit('100.01', 'kg', odd)).toBe(odd);
  });

  it('a different number is parsed as usual', () => {
    expect(parseWeightEdit('221', 'lb', 100)).toBeCloseTo(221 / 2.20462, 12);
    expect(parseWeightEdit('101', 'kg', 100)).toBe(101);
  });

  it('blank, unparseable and no stored weight behave like parseWeightEntry', () => {
    expect(parseWeightEdit('', 'lb', 100)).toBeNull();
    expect(parseWeightEdit('abc', 'lb', 100)).toBeUndefined();
    expect(parseWeightEdit('220.5', 'lb', null)).toBe(parseWeightEntry('220.5', 'lb'));
  });
});
