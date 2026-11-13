import { callJev, readNoul, scrubPersonal } from './jev.server';
import { DUPLICATE_QUESTION, type DuplicateInput } from './duplicate';
export async function runDuplicateCheck(input: DuplicateInput) {
  // Distance is always checked before any model request, even if the caller already filtered.
  if (input.distance_m > input.radius_m) return { probability: 0, source: 'distance' as const, call: null };
  const res = await callJev({
    fn: 'duplicate-check', reportId: input.candidate.id,
    questions: { same_problem: DUPLICATE_QUESTION },
    state: { incoming: { category: input.category, description: scrubPersonal(input.description) }, existing: { category: input.candidate.category, description: scrubPersonal(input.candidate.description) } },
    parse: answers => readNoul(answers, 'same_problem'),
  });
  return res.ok ? { probability: res.value, source: 'ai' as const, call: res.call }
    : { probability: input.category === input.candidate.category ? 1 : 0, source: 'fallback' as const, call: res.call };
}
