import { AI_JOBS, type AiJobId } from './jobs';
import { callClaude, parseJsonText, type ClaudeRequest } from './anthropic.server';
import { callJev, readNoul, readScore, readChoice, readScoreAs } from './jev.server';
import { INTAKE_SYSTEM, INTAKE_JSON_SCHEMA, REQUEST_TYPES_BLOCK, IntakeResultSchema } from './intake';
import { VERIFY_SYSTEM, VERIFY_JSON_SCHEMA, VerifyOutputSchema } from './verify';
import { DRAFT_SYSTEM, DRAFT_JSON_SCHEMA, UNIT_LIST_BLOCK, DraftAiSchema, priceDraft } from './draft';
import { CITY_REPORT_SYSTEM, CITY_REPORT_JSON_SCHEMA, CityReportOutputSchema } from './city-report';
import { BRIEF_SYSTEM, BRIEF_JSON_SCHEMA, BriefOutputSchema } from './brief';
import { SAFETY_QUESTION, SAFETY_CRITERIA } from './safety';
import { DUPLICATE_QUESTION } from './duplicate';
import { VOICE_QUESTIONS, URGENCY_CRITERIA, URGENCY_VALUES } from '@/lib/voice/classify.server';
import { VOICE_CATEGORIES } from '@/lib/voice/rules';
import { adminTable } from './db.server';
import { imageBlockFromUrl } from './images.server';
import { PHOTOS } from '@/lib/demo-content';

export async function runAiCapabilityTest(jobId: AiJobId, origin: string) {
  const job = AI_JOBS.find(j => j.id === jobId);
  if (!job) throw new Error('Unknown job');
  const reportId = `ai-test:${crypto.randomUUID()}`;
  let raw: unknown = null;
  let parsed: unknown = null;
  let valid = false;
  let res;
  if (jobId === 'duplicate-check' || jobId === 'safety-score' || jobId === 'voice-report') {
    const questions = jobId === 'duplicate-check' ? { same_problem: DUPLICATE_QUESTION }
      : jobId === 'safety-score' ? { safety_risk: SAFETY_QUESTION } : VOICE_QUESTIONS;
    const state = jobId === 'duplicate-check'
      ? { incoming: { category: 'pothole', description: 'Deep pothole in the curb bike lane' }, existing: { category: 'pothole', description: 'Same deep pothole next to the curb' }, distance_m: 12 }
      : jobId === 'safety-score'
        ? { problem: 'pothole', photo_severity_1_to_5: 4, most_at_risk: 'people on bikes', in_bike_lane: true, nearby_within_150_m: ['school (40 m)'], days_open: 23, neighbors_reporting: 8 }
        : { spoken_report: 'There is a deep pothole in the bike lane that could hurt someone.' };
    res = await callJev({ fn: jobId, reportId, questions, state, parse: answers => {
      raw = answers;
      parsed = jobId === 'duplicate-check' ? readNoul(answers, 'same_problem')
        : jobId === 'safety-score' ? readScore(answers, 'safety_risk', SAFETY_CRITERIA)
          : { category: readChoice(answers, 'category', VOICE_CATEGORIES), urgency: readScoreAs(answers, 'urgency', URGENCY_CRITERIA, URGENCY_VALUES) };
      valid = jobId === 'voice-report'
        ? readChoice(answers, 'category', VOICE_CATEGORIES) != null && readScoreAs(answers, 'urgency', URGENCY_CRITERIA, URGENCY_VALUES) != null
        : parsed != null;
      return valid ? parsed : null;
    } });
  } else {
    const image = ['analyze-photo', 'verify-photo', 'draft-work-order'].includes(jobId)
      ? await imageBlockFromUrl(PHOTOS.tilePothole.src, [origin]) : null;
    if (['analyze-photo', 'verify-photo', 'draft-work-order'].includes(jobId) && !image)
      return { job: jobId, pass: false, model: job.model, ms: 0, raw: "null", parsed: "null", logged: false, error: 'Test photo unavailable', reportId };
    const request: ClaudeRequest = { fn: jobId, reportId, model: job.model, maxTokens: 2048, system: [], content: [] };
    let validator;
    if (jobId === 'analyze-photo') {
      request.system = [{ type: 'text', text: INTAKE_SYSTEM }, { type: 'text', text: REQUEST_TYPES_BLOCK, cache_control: { type: 'ephemeral' } }];
      request.schema = INTAKE_JSON_SCHEMA;
      request.content = [...(image ? [image] : []), { type: 'text', text: 'Chicago, lat 41.79227, lng -87.59434.' }];
      validator = IntakeResultSchema;
    } else if (jobId === 'verify-photo') {
      request.system = [{ type: 'text', text: VERIFY_SYSTEM }]; request.schema = VERIFY_JSON_SCHEMA;
      const after = await imageBlockFromUrl(PHOTOS.neighbor1.src, [origin]);
      request.content = [...(image ? [image] : []), ...(after ? [after] : []), { type: 'text', text: 'First image: original pothole. Second: neighbor photo. Is the pothole still visible?' }];
      validator = VerifyOutputSchema;
    } else if (jobId === 'draft-work-order') {
      request.system = [{ type: 'text', text: DRAFT_SYSTEM }, { type: 'text', text: UNIT_LIST_BLOCK }]; request.schema = DRAFT_JSON_SCHEMA;
      request.effort = 'low';
      request.content = [...(image ? [image] : []), { type: 'text', text: 'S Woodlawn Ave, one block, 17 pothole reports, four previous patches. Bike lane. Estimate treatment and quantities for this road repair.' }];
      validator = DraftAiSchema;
    } else if (jobId === 'city-report') {
      request.system = [{ type: 'text', text: CITY_REPORT_SYSTEM }]; request.schema = CITY_REPORT_JSON_SCHEMA;
      request.effort = 'low';
      request.content = [{ type: 'text', text: JSON.stringify({ year: 2026, year_to_date: true, through: '2026-11-13', totals: { repairs: 12, spent_usd: 112000, avg_days_on_site: 3, avg_days_report_to_verified: 25, verified_by_residents_pct: 65 }, previous_year: { repairs: 10, spent_usd: 100000, avg_days_on_site: 4, avg_days_report_to_verified: 30, verified_by_residents_pct: 60 }, by_type: [{ type: 'Potholes', repairs: 12, spent_usd: 112000, avg_days_on_site: 3, prev_avg_days_on_site: 4 }], monthly_spend_usd: [], most_repaired_areas: [{ place: 'Hyde Park', repairs: 12, spent_usd: 112000 }], repeat_locations: [{ place: 'S Woodlawn Ave', repairs_in_2_years: 4, types: ['Potholes'] }], repeat_location_count: 1 }) }];
      validator = CityReportOutputSchema;
    } else {
      request.system = [{ type: 'text', text: BRIEF_SYSTEM }]; request.schema = BRIEF_JSON_SCHEMA;
      request.content = [{ type: 'text', text: JSON.stringify({ title: 'Deep pothole in bike lane', urgent_because: ['City said fixed, 3 neighbors say no', 'Open 23 days'], reasons_in_order: ['Risk to bikes near school'] }) }];
      validator = BriefOutputSchema;
    }
    const started = Date.now();
    res = await callClaude(request);
    if (res.ok) {
      raw = res.text;
      let output = validator.safeParse(parseJsonText(res.text));
      if (jobId === 'analyze-photo') {
        const intake = IntakeResultSchema.safeParse(parseJsonText(res.text));
        if (intake.success && intake.data.confidence < 0.6) {
          const retry = await callClaude({ ...request, model: 'anthropic/claude-sonnet-5', timeoutMs: Math.max(1, 8000 - (Date.now() - started)) });
          raw = { haiku: res.text, sonnet: retry.ok ? retry.text : retry.error };
          res = retry;
          output = validator.safeParse(retry.ok ? parseJsonText(retry.text) : null);
        }
      }
      valid = output.success;
      parsed = output.success ? output.data : output.error.issues;
      if (jobId === 'draft-work-order' && output.success) {
        const draft = DraftAiSchema.safeParse(output.data);
        if (draft.success) parsed = priceDraft(draft.data);
      }
    }
  }
  const table = await adminTable('ai_calls');
  const rows = table ? await table.select<{ model: string; ok: boolean; ms: number }[]>('model,ok,ms').eq('report_id', reportId) : null;
  const logged = !rows?.error && (rows?.data?.length ?? 0) > 0;
  return { job: jobId, pass: res.ok && valid && logged, model: res.call?.model ?? job.model, ms: res.call?.ms ?? 0, raw: typeof raw === "string" ? raw : JSON.stringify(raw), parsed: JSON.stringify(parsed), logged, error: res.ok ? valid ? logged ? null : 'ai_calls log missing' : 'Invalid output' : res.error, reportId };
}
