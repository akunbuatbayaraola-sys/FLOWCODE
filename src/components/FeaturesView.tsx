import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import type { FeatureStatus, FeaturesResponse } from '../types.ts';

interface FeaturesViewProps {
  data: FeaturesResponse | null;
  loading: boolean;
  error: string | null;
}

type StatusFilter = 'ALL' | FeatureStatus;

export function FeaturesView({ data, loading, error }: FeaturesViewProps) {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    if (!data) return [];
    const q = query.trim().toLowerCase();
    return data.entries.filter((entry) => {
      if (statusFilter !== 'ALL' && entry.status !== statusFilter) return false;
      if (categoryFilter !== 'ALL' && entry.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        entry.id.includes(q) ||
        entry.category.toLowerCase().includes(q) ||
        entry.requirement.toLowerCase().includes(q) ||
        entry.apiDecision.toLowerCase().includes(q)
      );
    });
  }, [data, statusFilter, categoryFilter, query]);

  if (loading) {
    return <div className="h-96 animate-pulse rounded-lg border border-slate-200 bg-white" />;
  }

  if (error || !data) {
    return (
      <div className="rounded-lg border border-red-200 bg-white p-6 text-sm text-red-700">
        {error || 'Unable to load feature matrix.'}
      </div>
    );
  }

  const tabs: { key: StatusFilter; label: string; count: number }[] = [
    { key: 'ALL', label: 'All', count: data.counts.total },
    { key: 'SUPPORTED', label: 'Supported', count: data.counts.supported },
    { key: 'PARTIAL', label: 'Partial', count: data.counts.partial },
    { key: 'DEFERRED', label: 'Deferred', count: data.counts.deferred },
  ];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Feature Matrix</h1>
        <p className="mt-1 text-sm text-slate-600">
          {data.counts.total} entries from doc/FEATURE_MATRIX.md · {data.counts.supported} supported ·{' '}
          {data.counts.partial} partial · {data.counts.deferred} deferred
        </p>
      </div>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-1" role="tablist" aria-label="Feature status filter">
          {tabs.map((tab) => {
            const active = statusFilter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setStatusFilter(tab.key)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 tabular-nums transition-colors ${
                  active
                    ? 'bg-orange-700 text-white'
                    : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                }`}
              >
                {tab.label} ({tab.count})
              </button>
            );
          })}
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filter features by category"
            className="rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-700 focus:border-orange-700"
          >
            <option value="ALL">All categories</option>
            {data.categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          <label className="relative block sm:w-64">
            <span className="sr-only">Search features</span>
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search ID, requirement, API…"
              aria-label="Search feature matrix"
              className="w-full rounded-md border border-slate-200 bg-white py-1.5 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-orange-700"
            />
          </label>
        </div>
      </div>

      <section className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        <div className="border-b border-slate-200 px-5 py-3 text-xs font-medium text-slate-500 tabular-nums">
          Showing {filtered.length} of {data.counts.total} entries
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-500 font-medium">
                <th className="w-16 px-4 py-3">ID</th>
                <th className="w-28 px-4 py-3">Status</th>
                <th className="w-48 px-4 py-3">Category</th>
                <th className="px-4 py-3">Requirement</th>
                <th className="px-4 py-3">API / Decision</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 align-top">
              {filtered.map((entry) => {
                const statusColor =
                  entry.status === 'SUPPORTED'
                    ? 'text-emerald-700'
                    : entry.status === 'PARTIAL'
                      ? 'text-orange-700'
                      : 'text-slate-500';
                return (
                  <tr key={entry.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono font-semibold text-slate-900 tabular-nums">
                      {entry.id}
                    </td>
                    <td className="px-4 py-3 font-medium">
                      <span className={statusColor}>{entry.status}</span>
                    </td>
                    <td className="px-4 py-3 text-slate-600">{entry.category}</td>
                    <td className="px-4 py-3 font-medium text-slate-900">{entry.requirement}</td>
                    <td className="px-4 py-3 text-slate-600 leading-5">{entry.apiDecision}</td>
                  </tr>
                );
              })}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-sm text-slate-500">
                    No features match the current filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
