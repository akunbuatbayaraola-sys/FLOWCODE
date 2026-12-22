import { CheckCircle2, XCircle, ArrowRight, ShieldCheck } from 'lucide-react';
import type { NavTab, OverviewResponse, VerifyResponse } from '../types.ts';
import { formatBytes, truncateHash } from '../utils/parsers.ts';

interface OverviewViewProps {
  overview: OverviewResponse | null;
  loading: boolean;
  error: string | null;
  verifyResult: VerifyResponse | null;
  verifying: boolean;
  verifyError: string | null;
  onVerify: () => void;
  onNavigate: (tab: NavTab) => void;
}

export function OverviewView({
  overview,
  loading,
  error,
  verifyResult,
  verifying,
  verifyError,
  onVerify,
  onNavigate,
}: OverviewViewProps) {
  if (loading) {
    return (
      <div className="space-y-6" aria-busy="true">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="h-24 animate-pulse rounded-lg border border-slate-200 bg-white p-5"
            />
          ))}
        </div>
        <div className="h-72 animate-pulse rounded-lg border border-slate-200 bg-white" />
      </div>
    );
  }

  if (error || !overview) {
    return (
      <div className="rounded-lg border border-red-200 bg-white p-6 text-sm text-red-700">
        {error || 'Unable to load FlowCode overview.'}
      </div>
    );
  }

  const supportedPct =
    overview.featureCounts.total > 0
      ? ((overview.featureCounts.supported / overview.featureCounts.total) * 100).toFixed(1)
      : '0.0';

  const shortMilestone = overview.latestMilestone.includes('—')
    ? overview.latestMilestone.split('—')[0].trim()
    : overview.latestMilestone.replace(/:\s*$/, '').trim();

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Toolchain Overview</h1>
          <p className="mt-1 text-sm text-slate-600">
            {overview.version} ·{' '}
            <span title={overview.latestMilestone.replace(/:\s*$/, '')}>{shortMilestone}</span> ·{' '}
            {overview.counts.totalFiles} indexed files
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('examples')}
          className="inline-flex items-center gap-1.5 self-start text-sm font-medium text-orange-700 hover:text-orange-800 whitespace-nowrap shrink-0 sm:self-auto"
        >
          Run examples
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <section
        aria-label="Key repository metrics"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium uppercase tracking-wide text-slate-500">
            Native Binaries
          </div>
          <div className="mt-2 flex items-baseline gap-2 tabular-nums">
            <span className="text-2xl font-bold text-slate-900">{overview.binaries.length}</span>
            <span className="text-sm text-slate-500">{formatBytes(overview.totalBinaryBytes)}</span>
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium uppercase tracking-wide text-slate-500">
            Feature Matrix
          </div>
          <div className="mt-2 flex items-baseline gap-2 tabular-nums">
            <span className="text-2xl font-bold text-slate-900">
              {overview.featureCounts.supported} / {overview.featureCounts.total}
            </span>
            <span className="text-sm text-slate-500">{supportedPct}%</span>
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium uppercase tracking-wide text-slate-500">
            Flow Examples
          </div>
          <div className="mt-2 flex items-baseline gap-2 tabular-nums">
            <span className="text-2xl font-bold text-slate-900">
              {overview.counts.exampleFiles}
            </span>
            <span className="text-sm text-slate-500">.flow scripts</span>
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium uppercase tracking-wide text-slate-500">
            Open Inventory
          </div>
          <div className="mt-2 flex items-baseline gap-2 tabular-nums">
            <span className="text-2xl font-bold text-slate-900">{overview.openInventoryCount}</span>
            <span className="text-sm text-slate-500">
              {overview.featureCounts.partial} partial · {overview.featureCounts.deferred} deferred
            </span>
          </div>
        </div>
      </section>

      {(verifyResult || verifyError || verifying) && (
        <section
          aria-label="Toolchain verification output"
          className="rounded-lg border border-slate-200 bg-white p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              {verifying ? (
                <ShieldCheck className="h-4 w-4 text-orange-700" aria-hidden="true" />
              ) : verifyResult?.ok ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-700" aria-hidden="true" />
              ) : (
                <XCircle className="h-4 w-4 text-red-700" aria-hidden="true" />
              )}
              <h2 className="text-sm font-semibold text-slate-900">
                {verifying
                  ? 'Verifying SHA-256 checksums…'
                  : verifyResult?.ok
                    ? `Checksum verification passed (${verifyResult.lines.length} binaries)`
                    : 'Checksum verification failed'}
              </h2>
            </div>
            {verifyResult && (
              <span className="font-mono text-xs text-slate-500 tabular-nums">
                exit {verifyResult.exitCode} · {verifyResult.durationMs} ms
              </span>
            )}
          </div>

          {verifyError && (
            <p className="mt-3 text-sm text-red-700">{verifyError}</p>
          )}

          {verifyResult && (
            <pre className="mt-3 max-h-56 overflow-auto rounded-md border border-slate-200 bg-slate-50 p-3 font-mono text-xs leading-5 text-slate-800">
              {verifyResult.lines.join('\n') || verifyResult.stderr || 'No output.'}
            </pre>
          )}
        </section>
      )}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <section className="rounded-lg border border-slate-200 bg-white xl:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Verified Binaries</h2>
              <p className="text-xs text-slate-500">
                Live file sizes paired with FLOW-CODE/bin/SHA256SUMS
              </p>
            </div>
            <button
              type="button"
              onClick={onVerify}
              disabled={verifying}
              className="text-xs font-medium text-orange-700 hover:text-orange-800 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              {verifying ? 'Checking…' : 'Run checksum check'}
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                  <th className="px-5 py-3">Binary</th>
                  <th className="px-5 py-3 text-right">Size</th>
                  <th className="px-5 py-3">SHA-256</th>
                  <th className="px-5 py-3 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {overview.binaries.map((bin) => (
                  <tr key={bin.relPath} className="hover:bg-slate-50">
                    <td className="px-5 py-3 font-mono text-xs font-medium text-slate-900">
                      {bin.name}
                    </td>
                    <td className="px-5 py-3 text-right font-mono text-xs text-slate-700 tabular-nums">
                      {bin.sizeBytes.toLocaleString('en-US')} B
                    </td>
                    <td
                      className="px-5 py-3 font-mono text-xs text-slate-600 tabular-nums"
                      title={bin.sha256}
                    >
                      {truncateHash(bin.sha256, 12, 8)}
                    </td>
                    <td className="px-5 py-3 text-right text-xs font-medium">
                      <span className={bin.exists ? 'text-emerald-700' : 'text-red-700'}>
                        {bin.exists ? 'Present' : 'Missing'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="rounded-lg border border-slate-200 bg-white">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
            <h2 className="text-base font-semibold text-slate-900">Coverage by Category</h2>
            <button
              type="button"
              onClick={() => onNavigate('features')}
              className="text-xs font-medium text-orange-700 hover:text-orange-800 whitespace-nowrap shrink-0"
            >
              View all
            </button>
          </div>
          <div className="divide-y divide-slate-100 px-5 py-2">
            {overview.categorySummaries.slice(0, 7).map((cat) => {
              const pct = cat.total > 0 ? Math.round((cat.supported / cat.total) * 100) : 0;
              return (
                <div key={cat.category} className="py-3">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="truncate font-medium text-slate-800">{cat.category}</span>
                    <span className="font-mono text-slate-500 tabular-nums shrink-0">
                      {cat.supported}/{cat.total} ({pct}%)
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-orange-700"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
