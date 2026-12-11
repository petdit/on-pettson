import { TUNING } from '../../config/tuning';
import { QUEST_HIT_PROTEIN, QUEST_LOG_WORKOUT } from '../../data/quests';
import { proteinAddEvents, proteinProgress, proteinTotal } from '../protein';
import { completedQuests } from '../quests';
import { replay } from '../replay';
import type { DomainEvent, LedgerLine } from '../types';

const TARGET = 100;
const MON = '2026-06-01'; // Monday (training day with DAYS)
const TUE = '2026-06-02'; // Tuesday (rest day)
const DAYS = [1, 3, 5] as const;

const at = (d: number, h: number, m: number) => new Date(2026, 5, d, h, m);
const MON_1800 = at(1, 18, 0);
const MON_2359 = at(1, 23, 59);
const TUE_0001 = at(2, 0, 1);

const setFor = (date: string): DomainEvent => ({
  type: 'quest_set_saved',
  date,
  questIds: [QUEST_LOG_WORKOUT, QUEST_HIT_PROTEIN, 'water_2l'],
});

/** Apply quick-adds in order, as the app does: each tap appends what the domain returns. */
function tap(events: DomainEvent[], grams: number, now: Date, target = TARGET): DomainEvent[] {
  return [...events, ...proteinAddEvents(events, grams, now, target)];
}

const proteinQuestLines = (events: readonly DomainEvent[]): LedgerLine[] =>
  replay(events, { trainingDays: DAYS, startDate: MON }, TUNING)
    .days.flatMap((d) => d.ledger)
    .filter((l) => l.source === 'quest' && l.ref === QUEST_HIT_PROTEIN);

describe('proteinAddEvents', () => {
  it('below the target: only a protein_added for the local date', () => {
    expect(proteinAddEvents([], 30, MON_1800, TARGET)).toEqual([{ type: 'protein_added', date: MON, grams: 30 }]);
  });

  it('the add that reaches the target also emits protein_target_reached, once', () => {
    let ev: DomainEvent[] = [setFor(MON)];
    ev = tap(ev, 30, MON_1800);
    ev = tap(ev, 30, MON_1800);
    ev = tap(ev, 30, MON_1800); // 90 < 100
    expect(ev.filter((e) => e.type === 'protein_target_reached')).toHaveLength(0);
    const reaching = proteinAddEvents(ev, 10, MON_1800, TARGET); // exactly 100
    expect(reaching).toEqual([
      { type: 'protein_added', date: MON, grams: 10 },
      { type: 'protein_target_reached', date: MON },
    ]);
    ev = [...ev, ...reaching];
    ev = tap(ev, 30, MON_1800); // past the target: no repeat
    ev = tap(ev, 10, MON_1800);
    expect(ev.filter((e) => e.type === 'protein_target_reached')).toHaveLength(1);
    expect(proteinTotal(ev, MON)).toBe(140);
  });

  it('overshooting in one add counts as reaching', () => {
    const ev = tap([], 90, MON_1800);
    expect(proteinAddEvents(ev, 30, MON_1800, TARGET).map((e) => e.type)).toEqual([
      'protein_added',
      'protein_target_reached',
    ]);
  });

  it('rejects non-positive or non-finite grams (no events)', () => {
    expect(() => proteinAddEvents([], 0, MON_1800, TARGET)).toThrow();
    expect(() => proteinAddEvents([], -10, MON_1800, TARGET)).toThrow();
    expect(() => proteinAddEvents([], Number.NaN, MON_1800, TARGET)).toThrow();
  });
});

describe('local-midnight boundary', () => {
  it('23:59 counts for Monday, 00:01 for Tuesday', () => {
    expect(proteinAddEvents([], 10, MON_2359, TARGET)[0]).toMatchObject({ date: MON });
    expect(proteinAddEvents([], 10, TUE_0001, TARGET)[0]).toMatchObject({ date: TUE });
  });

  it("Monday's total does not carry into Tuesday", () => {
    let ev: DomainEvent[] = [];
    ev = tap(ev, 90, MON_2359);
    ev = tap(ev, 30, TUE_0001); // 30 on Tuesday, not 120
    expect(proteinTotal(ev, MON)).toBe(90);
    expect(proteinTotal(ev, TUE)).toBe(30);
    expect(ev.filter((e) => e.type === 'protein_target_reached')).toHaveLength(0);
  });

  it('reaching Monday at 23:59 does not count as reached on Tuesday; Tuesday reaches separately', () => {
    let ev: DomainEvent[] = [setFor(MON)];
    ev = tap(ev, 100, MON_2359);
    expect(proteinProgress(ev, TUE_0001, TARGET)).toEqual({ date: TUE, totalG: 0, targetG: TARGET, reached: false });
    ev = [...ev, setFor(TUE)];
    ev = tap(ev, 60, TUE_0001);
    expect(ev.filter((e) => e.type === 'protein_target_reached')).toEqual([{ type: 'protein_target_reached', date: MON }]);
    ev = tap(ev, 40, TUE_0001);
    expect(ev.filter((e) => e.type === 'protein_target_reached')).toEqual([
      { type: 'protein_target_reached', date: MON },
      { type: 'protein_target_reached', date: TUE },
    ]);
  });
});

describe('proteinProgress', () => {
  it("today's total, the target and whether it is reached", () => {
    let ev: DomainEvent[] = [];
    expect(proteinProgress(ev, MON_1800, TARGET)).toEqual({ date: MON, totalG: 0, targetG: TARGET, reached: false });
    ev = tap(ev, 60, MON_1800);
    expect(proteinProgress(ev, MON_1800, TARGET)).toEqual({ date: MON, totalG: 60, targetG: TARGET, reached: false });
    ev = tap(ev, 60, MON_1800);
    expect(proteinProgress(ev, MON_1800, TARGET)).toEqual({ date: MON, totalG: 120, targetG: TARGET, reached: true });
  });
});

describe('hit protein quest through the rules engine', () => {
  it('a tap before the target does not complete it; reaching it does, exactly once (+10 once)', () => {
    let ev: DomainEvent[] = [setFor(MON)];
    ev = tap(ev, 30, MON_1800);
    expect(completedQuests(ev)).not.toContain(QUEST_HIT_PROTEIN);
    expect(proteinQuestLines(ev)).toEqual([]);
    ev = tap(ev, 30, MON_1800);
    ev = tap(ev, 30, MON_1800);
    ev = tap(ev, 30, MON_1800); // 120 >= 100
    expect(completedQuests(ev)).toContain(QUEST_HIT_PROTEIN);
    ev = tap(ev, 30, MON_1800);
    ev = tap(ev, 30, MON_1800);
    expect(proteinQuestLines(ev)).toEqual([
      { date: MON, source: 'quest', points: TUNING.points.quest, ref: QUEST_HIT_PROTEIN },
    ]);
  });

  it('adds on the next local day earn that day its own line', () => {
    let ev: DomainEvent[] = [setFor(MON)];
    ev = tap(ev, 100, MON_2359);
    ev = [...ev, setFor(TUE)];
    ev = tap(ev, 50, TUE_0001);
    expect(proteinQuestLines(ev).map((l) => l.date)).toEqual([MON]);
    ev = tap(ev, 50, TUE_0001);
    expect(proteinQuestLines(ev).map((l) => l.date)).toEqual([MON, TUE]);
  });

  it('protein_added events alone change no ledger line', () => {
    const ev: DomainEvent[] = [setFor(MON), { type: 'protein_added', date: MON, grams: 10 }];
    const lines = replay(ev, { trainingDays: DAYS, startDate: MON }, TUNING).days.flatMap((d) => d.ledger);
    expect(lines).toEqual([]);
  });
});
