import { useEffect, useMemo, useState } from 'react';
import { Play, Check, Search } from 'lucide-react';
import type { FileContentResponse, RepoFileEntry, RunExampleResponse } from '../types.ts';
import { formatBytes } from '../utils/parsers.ts';

interface ExamplesViewProps {
  files: RepoFileEntry[];
  loading: boolean;
  error: string | null;
}

const FILTER_ORDER = ['all', 'phase1', 'phase2', 'phase3', 'phase4', 'kernel', 'security'];

export function ExamplesView({ files, loading, error }: ExamplesViewProps) {
  const examples = useMemo(() => files.filter((f) => f.isExample), [files]);
  const categories = useMemo(() => {
    const present = new Set(examples.map((e) => e.exampleCategory || 'general'));
    const ordered = FILTER_ORDER.filter((c) => c === 'all' || present.has(c));
    for (const c of Array.from(present).sort()) {
      if (!ordered.includes(c)) ordered.push(c);
    }
    return ordered;
  }, [examples]);

  const [category, setCategory] = useState('all');
  const [query, setQuery] = useState('');
  const [selectedPath, setSelectedPath] = useState<string>('');
  const [source, setSource] = useState<FileContentResponse | null>(null);
  const [sourceLoading, setSourceLoading] = useState(false);
  const [sourceError, setSourceError] = useState<string | null>(null);
  const [runResult, setRunResult] = useState<RunExampleResponse | null>(null);
  const [runningMode, setRunningMode] = useState<'run' | 'check' | null>(null);
  const [runError, setRunError] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return examples.filter((item) => {
      if (category !== 'all' && (item.exampleCategory || 'general') !== category) return false;
      if (q && !item.path.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [examples, category, query]);

  useEffect(() => {
    if (!selectedPath && examples.length > 0) {
      const preferred =
        examples.find((e) => e.path.endsWith('01-hello.flow')) ?? examples[0];
      setSelectedPath(preferred.path);
    }
  }, [examples, selectedPath]);

  useEffect(() => {
    if (!selectedPath) return;
    let active = true;
    setSourceLoading(true);
    setSourceError(null);
    setRunResult(null);
    setRunError(null);

    fetch(`/api/file?path=${encodeURIComponent(selectedPath)}`)
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed to read example source.');
        if (active) setSource(data as FileContentResponse);
      })
      .catch((err) => {
        if (active) setSourceError(err instanceof Error ? err.message : 'Unable to load source.');
      })
      .finally(() => {
        if (active) setSourceLoading(false);
      });

    return () => {
      active = false;
    };
  }, [selectedPath]);

  async function execute(mode: 'run' | 'check') {
    if (!selectedPath || runningMode) return;
    setRunningMode(mode);
    setRunError(null);
    try {
      const res = await fetch('/api/run-example', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: selectedPath, mode }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Execution failed.');
      setRunResult(data as RunExampleResponse);
    } catch (err) {
      setRunError(err instanceof Error ? err.message : 'Failed to execute example.');
    } finally {
      setRunningMode(null);
    }
  }

  if (loading) {
    return <div className="h-96 animate-pulse rounded-lg border border-slate-200 bg-white" />;
  }

  if (error) {
    return (
      <div className="rounded-lg border border-red-200 bg-white p-6 text-sm text-red-700">
        {error}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Example Runner</h1>
        <p className="mt-1 text-sm text-slate-600">
          Inspect, type-check, and run {examples.length} real .flow programs using FLOW-CODE/bin/flow
        </p>
      </div>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-1" role="tablist" aria-label="Example categories">
          {categories.map((cat) => {
            const active = category === cat;
            return (
              <button
                key={cat}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setCategory(cat)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium capitalize whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'bg-orange-700 text-white'
                    : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>

        <label className="relative block w-full lg:w-64">
          <span className="sr-only">Search examples</span>
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search .flow files…"
            aria-label="Search example files"
            className="w-full rounded-md border border-slate-200 bg-white py-1.5 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-orange-700"
          />
        </label>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="rounded-lg border border-slate-200 bg-white lg:col-span-4">
          <div className="border-b border-slate-200 px-4 py-3 text-xs font-medium text-slate-500 tabular-nums">
            {filtered.length} matching files
          </div>
          <div className="max-h-[460px] overflow-y-auto divide-y divide-slate-100">
            {filtered.map((file) => {
              const isActive = file.path === selectedPath;
              const shortPath = file.path.replace(/^examples\//, '');
              return (
                <button
                  key={file.path}
                  type="button"
                  onClick={() => setSelectedPath(file.path)}
                  className={`flex w-full items-center justify-between gap-2 px-4 py-2.5 text-left text-xs transition-colors ${
                    isActive
                      ? 'bg-orange-50 text-orange-800 font-semibold'
                      : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span className="truncate font-mono">{shortPath}</span>
                  <span className="shrink-0 font-mono text-[11px] text-slate-400 tabular-nums">
                    {formatBytes(file.sizeBytes)}
                  </span>
                </button>
              );
            })}
            {filtered.length === 0 && (
              <div className="px-4 py-8 text-center text-sm text-slate-500">
                No matching example files.
              </div>
            )}
          </div>
        </div>

        <div className="space-y-4 lg:col-span-8">
          <div className="rounded-lg border border-slate-200 bg-white">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
              <div className="min-w-0">
                <div className="truncate font-mono text-xs font-semibold text-slate-900">
                  {selectedPath || 'Select an example'}
                </div>
                {source && (
                  <div className="text-xs text-slate-500 tabular-nums">
                    {source.sizeBytes.toLocaleString('en-US')} B
                    {source.truncated ? ' · truncated preview' : ''}
                  </div>
                )}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => execute('check')}
                  disabled={!selectedPath || runningMode !== null}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  {runningMode === 'check' ? 'Checking…' : 'Check'}
                </button>
                <button
                  type="button"
                  onClick={() => execute('run')}
                  disabled={!selectedPath || runningMode !== null}
                  className="inline-flex items-center gap-1.5 rounded-md bg-orange-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-orange-800 disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  <Play className="h-3.5 w-3.5" aria-hidden="true" />
                  {runningMode === 'run' ? 'Running…' : 'Run'}
                </button>
              </div>
            </div>

            {sourceLoading ? (
              <div className="p-6 text-sm text-slate-500">Loading source…</div>
            ) : sourceError ? (
              <div className="p-6 text-sm text-red-700">{sourceError}</div>
            ) : (
              <pre className="max-h-72 overflow-auto bg-slate-950 p-4 font-mono text-xs leading-5 text-slate-100">
                {source?.content || ''}
              </pre>
            )}
          </div>

          <div className="rounded-lg border border-slate-200 bg-white">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3">
              <span className="text-xs font-semibold text-slate-900">Execution Output</span>
              {runResult && (
                <span className="font-mono text-xs text-slate-500 tabular-nums">
                  exit {runResult.exitCode} · {runResult.durationMs} ms
                  {runResult.timedOut ? ' · timed out' : ''}
                </span>
              )}
            </div>
            <div className="p-4">
              {runError && <p className="text-sm text-red-700">{runError}</p>}
              {!runError && !runResult && (
                <p className="text-xs text-slate-500">
                  Click Run or Check to execute this file with the native FlowCode CLI.
                </p>
              )}
              {runResult && (
                <div className="space-y-2">
                  <div className="font-mono text-[11px] text-slate-500">
                    $ {runResult.command}
                  </div>
                  {runResult.stdout && (
                    <pre className="max-h-48 overflow-auto rounded-md border border-slate-200 bg-slate-50 p-3 font-mono text-xs leading-5 text-slate-900">
                      {runResult.stdout}
                    </pre>
                  )}
                  {runResult.stderr && (
                    <pre className="max-h-40 overflow-auto rounded-md border border-red-200 bg-red-50 p-3 font-mono text-xs leading-5 text-red-800">
                      {runResult.stderr}
                    </pre>
                  )}
                  {!runResult.stdout && !runResult.stderr && (
                    <div className="font-mono text-xs text-slate-600">
                      Completed with exit code {runResult.exitCode} (no stdout/stderr).
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
