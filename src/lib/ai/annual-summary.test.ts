import { describe, it, expect, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ callClaude: vi.fn(), hasSaved: true, saved: { overview: 'The City repaired streets during the year. Residents verified the repairs. Crews improved their pace.', recommendations: ['Continue tracking completed repairs next year.', 'Ask neighbors to verify each completed repair.', 'Prioritize permanent repairs at repeat locations.'] } }));
vi.mock('./anthropic.server', () => ({ callClaude: mocks.callClaude, parseJsonText: JSON.parse }));
vi.mock('./db.server', () => ({ adminTable: async () => ({ select: () => { const q = { eq: () => q, maybeSingle: async () => ({ data: mocks.hasSaved ? { year: 2026, stats_hash: 'old', ...mocks.saved, model: 'anthropic/claude-sonnet-5', created_at: '2026-11-13' } : null, error: null }) }; return q; } }) }));
import { runCityReport } from './city-report.server';
describe('yearly generation rule', () => {
  it('reuses the saved 2026 summary even if the numbers hash changes', async () => {
    const result = await runCityReport({ mode: 'generate', year: 2026, hash: 'new', input: null });
    expect(result.source).toBe('saved'); expect(result.summary).toEqual(mocks.saved); expect(mocks.callClaude).not.toHaveBeenCalled();
  });
});

it('annual timeout keeps the deterministic summary without saving failed output', async () => {
  mocks.hasSaved = false;
  mocks.callClaude.mockResolvedValue({ ok: false, error: 'timeout', call: { ms: 8000 } });
  const input = { year: 2026, year_to_date: false, through: null, totals: { repairs: 0, spent_usd: 0, avg_days_on_site: null, avg_days_report_to_verified: null, verified_by_residents_pct: null }, previous_year: null, by_type: [], monthly_spend_usd: [], most_repaired_areas: [], repeat_locations: [], repeat_location_count: 0 };
  const result = await runCityReport({ mode: 'generate', year: 2026, hash: 'test', input });
  expect(result.source).toBe('fallback'); expect(result.summary?.overview).toContain('no completed repairs'); expect(result.stored).toBe(false); expect(result.error).toBe('timeout');
});
