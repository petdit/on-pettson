// The one fixed M1 entry point. Pure: everything derives from events + initial state + tuning.
// Rule spec: __tests__/scenario.frozen.ts (top comment block).

import type { Tuning } from '../config/tuning';
import type { DomainEvent, InitialState, ReplayResult } from './types';

export function replay(events: readonly DomainEvent[], initialState: InitialState, tuning: Tuning): ReplayResult {
  throw new Error('not implemented');
}
