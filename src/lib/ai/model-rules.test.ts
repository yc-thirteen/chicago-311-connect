import { describe, expect, it, vi } from 'vitest';
import { AI_TIMEOUT_MS, INTAKE_MODEL, INTAKE_RETRY_MODEL, INTAKE_MIN_CONFIDENCE, JEV_MODEL, VERIFY_MODEL, DRAFT_MODEL, DRAFT_TIMEOUT_MS, CITY_REPORT_MODEL, BRIEF_MODEL } from './models';
const mock = vi.hoisted(() => ({ callJev: vi.fn() }));
vi.mock('./jev.server', () => ({ callJev: mock.callJev, readNoul: () => 0.9, scrubPersonal: (x: string) => x }));
import { runDuplicateCheck } from './duplicate.server';
describe('requested model rules', () => {
  it('photo form starts with Claude Haiku 4.5', () => expect(INTAKE_MODEL).toBe('anthropic/claude-haiku-4-5'));
  it('photo retry uses Sonnet 5 below 0.6', () => { expect(INTAKE_RETRY_MODEL).toBe('anthropic/claude-sonnet-5'); expect(INTAKE_MIN_CONFIDENCE).toBe(0.6); });
  it('typed decisions use Jev 1.13', () => expect(JEV_MODEL).toBe('typesafe/jev-1.13'));
  it('before/after comparison uses Sonnet 5', () => expect(VERIFY_MODEL).toBe('anthropic/claude-sonnet-5'));
  it('repair costs use Sonnet 5', () => expect(DRAFT_MODEL).toBe('anthropic/claude-sonnet-5'));
  it('annual summary uses Sonnet 5', () => expect(CITY_REPORT_MODEL).toBe('anthropic/claude-sonnet-5'));
  it('why urgent uses Haiku 4.5', () => expect(BRIEF_MODEL).toBe('anthropic/claude-haiku-4-5'));
  it('every job has an eight-second timeout', () => { expect(AI_TIMEOUT_MS).toBe(8000); expect(DRAFT_TIMEOUT_MS).toBe(8000); });
  it('distance rejects distant candidates without calling Jev', async () => {
    mock.callJev.mockClear();
    const result = await runDuplicateCheck({ category: 'pothole', description: 'hole', candidate: { id: 'm1', category: 'pothole', description: 'hole' }, distance_m: 51, radius_m: 50 });
    expect(result.probability).toBe(0); expect(mock.callJev).not.toHaveBeenCalled();
  });
  it('nearby candidates call Jev and retain yes/no probability', async () => {
    mock.callJev.mockResolvedValue({ ok: true, value: 0.9, call: null });
    const result = await runDuplicateCheck({ category: 'pothole', description: 'hole', candidate: { id: 'm1', category: 'pothole', description: 'hole' }, distance_m: 12, radius_m: 50 });
    expect(result.probability).toBe(0.9); expect(mock.callJev).toHaveBeenCalledTimes(1);
  });
});

it('duplicate timeout returns the existing nearby-match fallback', async () => {
  mock.callJev.mockResolvedValue({ ok: false, error: 'timeout', call: null });
  const result = await runDuplicateCheck({ category: 'pothole', description: 'hole', candidate: { id: 'm1', category: 'pothole', description: 'hole' }, distance_m: 12, radius_m: 50 });
  expect(result.source).toBe('fallback'); expect(result.probability).toBe(1);
});
