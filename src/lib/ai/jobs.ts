import { INTAKE_MODEL, INTAKE_RETRY_MODEL, JEV_MODEL, VERIFY_MODEL, DRAFT_MODEL, CITY_REPORT_MODEL, BRIEF_MODEL } from './models';
export const AI_JOBS = [
  { id: 'analyze-photo', label: 'Photo → form', model: INTAKE_MODEL, modelLabel: 'Claude Haiku 4.5 → Claude Sonnet 5 if confidence < 0.6' },
  { id: 'duplicate-check', label: 'Duplicate check', model: JEV_MODEL, modelLabel: 'typesafe/jev-1.13' },
  { id: 'safety-score', label: 'Safety score', model: JEV_MODEL, modelLabel: 'typesafe/jev-1.13' },
  { id: 'voice-report', label: 'Voice category + urgency', model: JEV_MODEL, modelLabel: 'typesafe/jev-1.13' },
  { id: 'verify-photo', label: 'Still broken? Photo comparison', model: VERIFY_MODEL, modelLabel: 'Claude Sonnet 5' },
  { id: 'draft-work-order', label: 'Repair cost estimate from photos', model: DRAFT_MODEL, modelLabel: 'Claude Sonnet 5 · precomputed and saved' },
  { id: 'city-report', label: 'City Report summary', model: CITY_REPORT_MODEL, modelLabel: 'Claude Sonnet 5 · once per year, saved' },
  { id: 'priority-brief', label: 'Why urgent?', model: BRIEF_MODEL, modelLabel: 'Claude Haiku 4.5' },
] as const;
export type AiJobId = typeof AI_JOBS[number]['id'];
export const PHOTO_RETRY_MODEL = INTAKE_RETRY_MODEL;
