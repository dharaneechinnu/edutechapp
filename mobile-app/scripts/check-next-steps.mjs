// Runs the app's next-step rules against the backend's shared cases, so the two never drift apart.
// Usage (from mobile-app/): node --experimental-strip-types scripts/check-next-steps.mjs
import { readFileSync } from 'node:fs';
import { nextSteps } from '../src/store/nextStepRules.ts';

const { cases } = JSON.parse(readFileSync(new URL('../../backend/learning/fixtures/next_steps_cases.json', import.meta.url), 'utf8'));
let failed = 0;
for (const c of cases) {
  const got = nextSteps(c.links, c.surface, new Set(c.done ?? []), new Set(c.hidden ?? []), undefined, new Set(c.preferred ?? [])).map((l) => l.target);
  const ok = JSON.stringify(got) === JSON.stringify(c.expect);
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${c.name}${ok ? '' : `\n     expected ${JSON.stringify(c.expect)}, got ${JSON.stringify(got)}`}`);
}
console.log(`${cases.length - failed} of ${cases.length} cases pass`);
process.exit(failed ? 1 : 0);
