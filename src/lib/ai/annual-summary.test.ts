import { describe, it, expect, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ callClaude: vi.fn(), saved: { overview: 'The City repaired streets during the year. Residents verified the repairs. Crews improved their pace.', recommendations: ['Continue tracking completed repairs next year.', 'Ask neighbors to verify each completed repair.', 'Prioritize permanent repairs at repeat locations.'] } }));
vi.mock('./anthropic.server', () => ({ callClaude: mocks.callClaude, parseJsonText: JSON.parse }));
vi.mock('./db.server', () => ({ adminTable: async () => ({ select: () => { const q = { eq: () => q, maybeSingle: async () => ({ data: { year: 2026, stats_hash: 'old', ...mocks.saved, model: 'anthropic/claude-sonnet-5', created_at: '2026-11-13' }, error: null }) }; return q; } }) }));
import { runCityReport } from './city-report.server';
describe('yearly generation rule', () => {
  it('reuses the saved 2026 summary even if the numbers hash changes', async () => {
    const result = await runCityReport({ mode: 'generate', year: 2026, hash: 'new', input: null });
    expect(result.source).toBe('saved'); expect(result.summary).toEqual(mocks.saved); expect(mocks.callClaude).not.toHaveBeenCalled();
  });
});
