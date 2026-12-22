import { useState } from 'react';
import type { RoadmapResponse } from '../types.ts';

interface RoadmapViewProps {
  data: RoadmapResponse | null;
  loading: boolean;
  error: string | null;
}

export function RoadmapView({ data, loading, error }: RoadmapViewProps) {
  const [view, setView] = useState<'open' | 'done'>('open');

  if (loading) {
    return <div className="h-96 animate-pulse rounded-lg border border-slate-200 bg-white" />;
  }

  if (error || !data) {
    return (
      <div className="rounded-lg border border-red-200 bg-white p-6 text-sm text-red-700">
        {error || 'Unable to load roadmap data.'}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Roadmap & Milestones</h1>
          <p className="mt-1 text-sm text-slate-600">
            Synced live from doc/ROADMAP.md and doc/DONE.md
          </p>
        </div>

        <div className="inline-flex rounded-md border border-slate-200 bg-white p-0.5 self-start sm:self-auto" role="tablist" aria-label="Roadmap view switch">
          <button
            type="button"
            role="tab"
            aria-selected={view === 'open'}
            onClick={() => setView('open')}
            className={`rounded px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 tabular-nums transition-colors ${
              view === 'open' ? 'bg-orange-700 text-white' : 'text-slate-700 hover:bg-slate-100'
            }`}
          >
            Open Roadmap ({data.openInventoryCount})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={view === 'done'}
            onClick={() => setView('done')}
            className={`rounded px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 tabular-nums transition-colors ${
              view === 'done' ? 'bg-orange-700 text-white' : 'text-slate-700 hover:bg-slate-100'
            }`}
          >
            Completed ({data.completedMilestones.length})
          </button>
        </div>
      </div>

      {view === 'open' ? (
        <div className="space-y-5">
          <section className="rounded-lg border border-slate-200 bg-white divide-y divide-slate-200">
            {data.openSections.map((section) => (
              <div key={section.title} className="p-5">
                <h2 className="text-base font-semibold text-slate-900">{section.title}</h2>
                <ul className="mt-3 divide-y divide-slate-100">
                  {section.items.map((item, idx) => (
                    <li key={`${section.title}-${idx}`} className="py-2.5 text-sm">
                      <div className="font-medium text-slate-900">{item.title}</div>
                      {item.detail && (
                        <p className="mt-0.5 text-xs leading-5 text-slate-600">{item.detail}</p>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </section>

          <section className="rounded-lg border border-slate-200 bg-white overflow-hidden">
            <div className="border-b border-slate-200 px-5 py-4">
              <h2 className="text-base font-semibold text-slate-900">
                Remaining Inventory Entries ({data.openInventory.length})
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 font-medium text-slate-500">
                    <th className="w-16 px-5 py-2.5">ID</th>
                    <th className="w-24 px-5 py-2.5">Status</th>
                    <th className="px-5 py-2.5">Entry</th>
                    <th className="px-5 py-2.5">Reason / Residual</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 align-top">
                  {data.openInventory.map((item) => (
                    <tr key={item.id ?? item.title} className="hover:bg-slate-50">
                      <td className="px-5 py-2.5 font-mono font-semibold text-slate-900 tabular-nums">
                        {item.id}
                      </td>
                      <td
                        className={`px-5 py-2.5 font-medium uppercase ${
                          item.status === 'partial' ? 'text-orange-700' : 'text-slate-500'
                        }`}
                      >
                        {item.status}
                      </td>
                      <td className="px-5 py-2.5 font-medium text-slate-900">{item.title}</td>
                      <td className="px-5 py-2.5 text-slate-600 leading-5">{item.detail}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      ) : (
        <section className="rounded-lg border border-slate-200 bg-white divide-y divide-slate-100">
          {data.completedMilestones.map((milestone, idx) => (
            <div key={`${milestone.title}-${idx}`} className="px-5 py-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-sm font-semibold text-slate-900">{milestone.title}</h2>
                <span className="text-xs font-medium text-emerald-700">Completed</span>
              </div>
              {milestone.summary && (
                <p className="mt-1.5 text-xs leading-5 text-slate-600">{milestone.summary}</p>
              )}
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
