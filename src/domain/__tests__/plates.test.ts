import { PLATE_SETUP } from '@/config/tuning';
import { calculatePlates, type PlateSetup } from '@/domain/plates';

const KG: PlateSetup = PLATE_SETUP.kg;
const LB: PlateSetup = PLATE_SETUP.lb;

const sum = (xs: readonly number[]): number => xs.reduce((a, b) => a + b, 0);

describe('tuning plate setups', () => {
  it('are a 20 kg bar with 25..1.25 plates and a 45 lb bar with 45..2.5 plates', () => {
    expect(KG).toEqual({ bar: 20, plates: [25, 20, 15, 10, 5, 2.5, 1.25] });
    expect(LB).toEqual({ bar: 45, plates: [45, 35, 25, 10, 5, 2.5] });
  });
});

describe('calculatePlates: kg', () => {
  it('100 kg on a 20 kg bar = 25 + 15 per side', () => {
    expect(calculatePlates(100, KG)).toEqual({ kind: 'exact', target: 100, total: 100, perSide: [25, 15] });
  });

  it('the bar alone needs no plates', () => {
    expect(calculatePlates(20, KG)).toEqual({ kind: 'exact', target: 20, total: 20, perSide: [] });
  });

  it('uses the 1.25 kg plates: 62.5 kg = 20 + 1.25 per side', () => {
    expect(calculatePlates(62.5, KG)).toEqual({ kind: 'exact', target: 62.5, total: 62.5, perSide: [20, 1.25] });
  });

  it('stacks the same plate more than once: 140 kg = 25 + 25 + 10', () => {
    expect(calculatePlates(140, KG)).toEqual({ kind: 'exact', target: 140, total: 140, perSide: [25, 25, 10] });
  });

  it('IMPOSSIBLE: 101 kg is not reachable; returns the nearest lower weight (100) and its plates', () => {
    expect(calculatePlates(101, KG)).toEqual({ kind: 'not_reachable', target: 101, total: 100, perSide: [25, 15] });
  });

  it('IMPOSSIBLE: 21 kg is not reachable; nearest lower is the bar alone', () => {
    expect(calculatePlates(21, KG)).toEqual({ kind: 'not_reachable', target: 21, total: 20, perSide: [] });
  });

  it('IMPOSSIBLE: below the bar', () => {
    expect(calculatePlates(15, KG)).toEqual({ kind: 'below_bar', target: 15, bar: 20 });
    expect(calculatePlates(0, KG)).toEqual({ kind: 'below_bar', target: 0, bar: 20 });
    expect(calculatePlates(-10, KG)).toEqual({ kind: 'below_bar', target: -10, bar: 20 });
  });

  it('a non-number target is treated as below the bar', () => {
    expect(calculatePlates(Number.NaN, KG).kind).toBe('below_bar');
  });

  it('every multiple of 2.5 kg from 20 to 300 is exact, plates heaviest first and summing right', () => {
    for (let t = 20; t <= 300; t += 2.5) {
      const r = calculatePlates(t, KG);
      expect(r.kind).toBe('exact');
      if (r.kind === 'below_bar') throw new Error('unreachable');
      expect(KG.bar + 2 * sum(r.perSide)).toBeCloseTo(t, 9);
      expect([...r.perSide].sort((a, b) => b - a)).toEqual(r.perSide);
    }
  });
});

describe('calculatePlates: lb', () => {
  it('225 lb on a 45 lb bar = two 45s per side', () => {
    expect(calculatePlates(225, LB)).toEqual({ kind: 'exact', target: 225, total: 225, perSide: [45, 45] });
  });

  it('135 lb = one 45 per side', () => {
    expect(calculatePlates(135, LB)).toEqual({ kind: 'exact', target: 135, total: 135, perSide: [45] });
  });

  it('uses the fewest plates: 165 lb = 35 + 25 per side, not 45 + 10 + 5', () => {
    expect(calculatePlates(165, LB)).toEqual({ kind: 'exact', target: 165, total: 165, perSide: [35, 25] });
  });

  it('ties on plate count go to the heavier plates first: 185 lb = 45 + 25, not 35 + 35', () => {
    expect(calculatePlates(185, LB)).toEqual({ kind: 'exact', target: 185, total: 185, perSide: [45, 25] });
  });

  it('uses the 2.5 lb plates: 50 lb = 2.5 per side', () => {
    expect(calculatePlates(50, LB)).toEqual({ kind: 'exact', target: 50, total: 50, perSide: [2.5] });
  });

  it('IMPOSSIBLE: 220.5 lb (100 kg shown in lb) is not reachable; nearest lower is 220', () => {
    expect(calculatePlates(220.5, LB)).toEqual({
      kind: 'not_reachable',
      target: 220.5,
      total: 220,
      perSide: [45, 35, 5, 2.5],
    });
  });

  it('IMPOSSIBLE: below the 45 lb bar', () => {
    expect(calculatePlates(40, LB)).toEqual({ kind: 'below_bar', target: 40, bar: 45 });
  });
});

describe('calculatePlates: custom setup', () => {
  it('works with an arbitrary plate list given in any order', () => {
    const setup: PlateSetup = { bar: 10, plates: [5, 20] };
    expect(calculatePlates(60, setup)).toEqual({ kind: 'exact', target: 60, total: 60, perSide: [20, 5] });
    // 10 + 2*(20+5) = 60; 62 cannot be made, nearest lower is 60.
    expect(calculatePlates(62, setup)).toEqual({ kind: 'not_reachable', target: 62, total: 60, perSide: [20, 5] });
  });

  it('greedy would miss what the plate set can reach: bar 0, plates 7 and 5, target 20 = 5+5 per side', () => {
    // Greedy from the top would take 7 (leaving 3) and fall short.
    expect(calculatePlates(20, { bar: 0, plates: [7, 5] })).toEqual({ kind: 'exact', target: 20, total: 20, perSide: [5, 5] });
  });

  it('no plates: only the bar is reachable', () => {
    expect(calculatePlates(30, { bar: 20, plates: [] })).toEqual({ kind: 'not_reachable', target: 30, total: 20, perSide: [] });
  });
});
