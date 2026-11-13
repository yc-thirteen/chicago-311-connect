import { useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { Play, LoaderCircle, CheckCircle2, XCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { SiteNav } from '@/components/site/SiteNav';
import { AI_JOBS, type AiJobId } from '@/lib/ai/jobs';
import { testAiCapability } from '@/server-fns/ai-test.functions';
export const Route = createFileRoute('/ai-test')({
  head: () => ({ meta: [
    { title: 'AI capability tests — Fix311' },
    { name: 'description', content: 'Live AI capability results for Fix311, with model, timing, raw output and call logging.' },
    { property: 'og:title', content: 'AI capability tests — Fix311' },
    { property: 'og:description', content: 'Live AI capability results for Fix311.' },
    { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary' },
  ] }), component: AiTestPage,
});
type TestResult = Awaited<ReturnType<typeof testAiCapability>>;
function AiTestPage() {
  const [running, setRunning] = useState<AiJobId | null>(null);
  const [results, setResults] = useState<Partial<Record<AiJobId, TestResult>>>({});
  const run = async (job: AiJobId) => {
    setRunning(job);
    try { const result = await testAiCapability({ data: { job } }); setResults(old => ({ ...old, [job]: result })); }
    catch (e) { setResults(old => ({ ...old, [job]: { job, pass: false, model: AI_JOBS.find(j => j.id === job)?.model ?? '', ms: 0, logged: false, raw: null, parsed: null, reportId: '', error: e instanceof Error ? e.message : 'Request failed' } })); }
    finally { setRunning(null); }
  };
  return <div className="min-h-dvh bg-background"><SiteNav /><main className="mx-auto max-w-[1120px] px-4 py-10">
    <h1 className="text-title-1 text-ink">AI capability tests</h1>
    <div className="mt-6 divide-y divide-hairline">{AI_JOBS.map(job => {
      const result = results[job.id];
      return <section key={job.id} className="py-5" aria-label={job.label}>
        <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-body-strong text-ink">{job.label}</h2><p className="mt-1 text-caption text-steel">{job.modelLabel}</p></div>
          <Button variant="outline" disabled={running !== null} onClick={() => void run(job.id)} aria-label={`Test ${job.label}`}>
            {running === job.id ? <LoaderCircle className="animate-spin" /> : <Play />}Test
          </Button></div>
        {result ? <div className="mt-3" data-testid={`result-${job.id}`}>
          <p className="flex flex-wrap items-center gap-2 text-caption" role="status">{result.pass ? <CheckCircle2 className="size-4 text-fixed-green" /> : <XCircle className="size-4 text-flag-red" />}<strong>{result.pass ? 'PASS' : 'FAIL'}</strong><span>{result.model}</span><span>{result.ms.toLocaleString('en-US')} ms</span><span>ai_calls: {result.logged ? 'logged' : 'missing'}</span></p>
          {result.error ? <p className="mt-2 text-caption text-flag-red">{result.error}</p> : null}
          <details className="mt-3" open><summary className="text-caption text-steel">Raw output</summary><pre className="mt-2 max-h-80 overflow-auto whitespace-pre-wrap break-all rounded-button bg-muted p-3 text-[12px]">{typeof result.raw === 'string' ? result.raw : JSON.stringify(result.raw, null, 2)}</pre></details>
          <details className="mt-2"><summary className="text-caption text-steel">Parsed result</summary><pre className="mt-2 whitespace-pre-wrap break-all text-caption">{JSON.stringify(result.parsed, null, 2)}</pre></details>
        </div> : null}
      </section>;
    })}</div>
  </main></div>;
}
