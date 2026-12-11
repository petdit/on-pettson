import { TUNING } from '../../config/tuning';
import { localDateKey } from '../dates';
import { addDays } from '../days';
import { replay } from '../replay';
import type { DomainEvent, InitialState, LocalDate } from '../types';

const P = TUNING.points;
const PRICE = TUNING.freezes.price;

// 2026-06-01 is a Monday.
const MON = '2026-06-01';
const d = (n: number): LocalDate => addDays(MON, n - 1);
const init: InitialState = { trainingDays: [1, 3, 5], startDate: MON };

const qs = (date: LocalDate, questIds: string[]): DomainEvent => ({ type: 'quest_set_saved', date, questIds });
const tap = (date: LocalDate, questId: string): DomainEvent => ({ type: 'quest_completed', date, questId, via: 'tap' });
const buy = (date: LocalDate): DomainEvent => ({ type: 'freeze_bought', date });

/** Three quests, all done: 3 * quest + bonus, counts for the streak. */
const fullDay = (date: LocalDate): DomainEvent[] => [qs(date, ['a', 'b', 'c']), tap(date, 'a'), tap(date, 'b'), tap(date, 'c')];
const FULL = 3 * P.quest + P.allQuestsBonus;

describe('replay wiring', () => {
  it('empty event list: no days', () => {
    expect(replay([], init, TUNING)).toEqual({ days: [] });
  });

  it('events before startDate are ignored', () => {
    const r = replay([...fullDay(addDays(MON, -1)), ...fullDay(d(1))], init, TUNING);
    expect(r.days.map((x) => x.date)).toEqual([d(1)]);
    expect(r.days[0].balance).toBe(FULL);
  });

  it('a missed day with no events in the middle still gets a DayResult and resets the streak', () => {
    const r = replay([...fullDay(d(1)), ...fullDay(d(3))], init, TUNING);
    expect(r.days.map((x) => x.date)).toEqual([d(1), d(2), d(3)]);
    expect(r.days[1]).toEqual({ date: d(2), balance: FULL, streak: 0, freezes: 0, swoleLevel: 0, ledger: [] });
    expect(r.days[2].streak).toBe(1);
    expect(r.days[2].balance).toBe(2 * FULL);
  });

  it('the latest day is open: under N quests it is not missed yet', () => {
    const r = replay([...fullDay(d(1)), qs(d(2), ['a', 'b', 'c'])], init, TUNING);
    expect(r.days[1].streak).toBe(1);
  });

  it('local midnight: 23:59 and 00:00 local land on different days', () => {
    const late = localDateKey(new Date(2026, 5, 1, 23, 59));
    const early = localDateKey(new Date(2026, 5, 2, 0, 0));
    expect([late, early]).toEqual([d(1), d(2)]);
    const r = replay([...fullDay(late), ...fullDay(early)], init, TUNING);
    expect(r.days.map((x) => x.ledger.length)).toEqual([4, 4]);
    expect(r.days.map((x) => x.streak)).toEqual([1, 2]);
  });

  it('a freeze bought on the missed day covers it', () => {
    // Enough full days to afford the freeze, then a day with only the buy.
    const n = Math.ceil(PRICE / FULL) + 1; // index of the missed day
    const events: DomainEvent[] = [];
    for (let i = 1; i < n; i++) events.push(...fullDay(d(i)));
    const missed = d(n);
    events.push(buy(missed), ...fullDay(d(n + 1)));
    const r = replay(events, init, TUNING);
    const m = r.days[n - 1];
    expect(m.date).toBe(missed);
    expect(m.ledger).toEqual([{ date: missed, source: 'freeze_bought', points: -PRICE }]);
    expect(m.streak).toBe(n - 1); // covered: unchanged
    expect(m.freezes).toBe(0); // bought then used
    expect(r.days[n].streak).toBe(n);
  });

  it('a spend that cannot be paid changes nothing', () => {
    const r = replay([qs(d(1), ['a', 'b', 'c']), tap(d(1), 'a'), buy(d(1)), tap(d(1), 'b'), tap(d(1), 'c')], init, TUNING);
    const withoutBuy = replay(fullDay(d(1)), init, TUNING);
    expect(r).toEqual(withoutBuy);
    expect(r.days[0].freezes).toBe(0);
    expect(r.days[0].ledger.some((l) => l.source === 'freeze_bought')).toBe(false);
  });
});
