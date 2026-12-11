// The M1 frozen scenario's own events, read from src/domain/__tests__/scenario.test.ts (frozen:
// never edited, exports nothing). The block from its `day` helper to the end of its `events`
// array is cut out by markers that occur once, transpiled and evaluated, so the e2e seed is the
// scenario's events byte for byte, never a copy that could drift.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import ts from 'typescript';

import type { DomainEvent, InitialState } from '../src/domain/types';

export const SCENARIO_PATH = join(__dirname, '..', 'src', 'domain', '__tests__', 'scenario.test.ts');

const START = 'const day = (n: number): string =>';
const EVENTS = 'const events: DomainEvent[] = [';
const END = '\n];\n';

function once(src: string, marker: string): number {
  const at = src.indexOf(marker);
  if (at < 0 || src.indexOf(marker, at + 1) >= 0) throw new Error(`marker not found exactly once: ${marker}`);
  return at;
}

export function scenarioSource(): string {
  return readFileSync(SCENARIO_PATH, 'utf8').replace(/\r\n/g, '\n');
}

export function loadScenario(): { events: DomainEvent[]; initialState: InitialState } {
  const src = scenarioSource();
  const from = once(src, START);
  const eventsAt = once(src, EVENTS);
  const to = src.indexOf(END, eventsAt);
  if (from > eventsAt || to < 0) throw new Error('scenario layout changed');
  const block = src.slice(from, to + END.length);
  const js = ts.transpileModule(`function scenario() {\n${block}\nreturn { events, initialState };\n}`, {
    compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.None },
  }).outputText;
  return new Function(`${js}\nreturn scenario();`)() as { events: DomainEvent[]; initialState: InitialState };
}
