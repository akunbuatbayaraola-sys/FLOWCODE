import { useEffect, useState } from 'react';
import {
  LayoutDashboard,
  Terminal,
  Table2,
  Map,
  FolderCode,
  ShieldCheck,
  Menu,
  X,
} from 'lucide-react';
import type {
  FeaturesResponse,
  FilesResponse,
  NavTab,
  OverviewResponse,
  RoadmapResponse,
  VerifyResponse,
} from './types.ts';
import { OverviewView } from './components/OverviewView.tsx';
import { ExamplesView } from './components/ExamplesView.tsx';
import { FeaturesView } from './components/FeaturesView.tsx';
import { RoadmapView } from './components/RoadmapView.tsx';
import { ExplorerView } from './components/ExplorerView.tsx';

const NAV_ITEMS: { id: NavTab; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'examples', label: 'Examples', icon: Terminal },
  { id: 'features', label: 'Features', icon: Table2 },
  { id: 'roadmap', label: 'Roadmap', icon: Map },
  { id: 'repository', label: 'Repository', icon: FolderCode },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [overview, setOverview] = useState<OverviewResponse | null>(null);
  const [overviewLoading, setOverviewLoading] = useState(true);
  const [overviewError, setOverviewError] = useState<string | null>(null);

  const [features, setFeatures] = useState<FeaturesResponse | null>(null);
  const [featuresLoading, setFeaturesLoading] = useState(false);
  const [featuresError, setFeaturesError] = useState<string | null>(null);

  const [roadmap, setRoadmap] = useState<RoadmapResponse | null>(null);
  const [roadmapLoading, setRoadmapLoading] = useState(false);
  const [roadmapError, setRoadmapError] = useState<string | null>(null);

  const [files, setFiles] = useState<FilesResponse['files']>([]);
  const [filesLoading, setFilesLoading] = useState(false);
  const [filesError, setFilesError] = useState<string | null>(null);
  const [filesLoaded, setFilesLoaded] = useState(false);

  const [verifyResult, setVerifyResult] = useState<VerifyResponse | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [verifyError, setVerifyError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/overview')
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed to load overview.');
        if (active) setOverview(data as OverviewResponse);
      })
      .catch((err) => {
        if (active) setOverviewError(err instanceof Error ? err.message : 'Unable to reach server.');
      })
      .finally(() => {
        if (active) setOverviewLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if ((activeTab === 'examples' || activeTab === 'repository') && !filesLoaded && !filesLoading) {
      setFilesLoading(true);
      fetch('/api/files')
        .then(async (res) => {
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || 'Failed to load files.');
          setFiles((data as FilesResponse).files);
          setFilesLoaded(true);
        })
        .catch((err) => {
          setFilesError(err instanceof Error ? err.message : 'Unable to load files.');
        })
        .finally(() => setFilesLoading(false));
    }

    if (activeTab === 'features' && !features && !featuresLoading) {
      setFeaturesLoading(true);
      fetch('/api/features')
        .then(async (res) => {
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || 'Failed to load feature matrix.');
          setFeatures(data as FeaturesResponse);
        })
        .catch((err) => {
          setFeaturesError(err instanceof Error ? err.message : 'Unable to load features.');
        })
        .finally(() => setFeaturesLoading(false));
    }

    if (activeTab === 'roadmap' && !roadmap && !roadmapLoading) {
      setRoadmapLoading(true);
      fetch('/api/roadmap')
        .then(async (res) => {
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || 'Failed to load roadmap.');
          setRoadmap(data as RoadmapResponse);
        })
        .catch((err) => {
          setRoadmapError(err instanceof Error ? err.message : 'Unable to load roadmap.');
        })
        .finally(() => setRoadmapLoading(false));
    }
  }, [activeTab, filesLoaded, filesLoading, features, featuresLoading, roadmap, roadmapLoading]);

  async function handleVerify() {
    if (verifying) return;
    setActiveTab('overview');
    setMobileMenuOpen(false);
    setVerifying(true);
    setVerifyError(null);
    try {
      const res = await fetch('/api/verify', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Verification failed.');
      setVerifyResult(data as VerifyResponse);
    } catch (err) {
      setVerifyError(err instanceof Error ? err.message : 'Unable to verify toolchain.');
    } finally {
      setVerifying(false);
    }
  }

  function handleSelectTab(tab: NavTab) {
    setActiveTab(tab);
    setMobileMenuOpen(false);
  }

  const activeLabel = NAV_ITEMS.find((i) => i.id === activeTab)?.label ?? 'Overview';

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      <aside
        className="hidden md:flex md:w-60 md:shrink-0 md:flex-col border-r border-slate-200 bg-white"
        aria-label="Primary sidebar"
      >
        <div className="flex h-14 items-center gap-2.5 border-b border-slate-200 px-5">
          <div className="flex h-7 w-7 items-center justify-center rounded-md bg-orange-700 font-mono text-xs font-bold text-white">
            FC
          </div>
          <span className="font-display text-sm font-bold tracking-tight text-slate-900">
            FlowCode
          </span>
        </div>

        <nav className="flex-1 space-y-1 p-3" aria-label="Workspace navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectTab(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'bg-orange-50 text-orange-800'
                    : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${active ? 'text-orange-700' : 'text-slate-400'}`}
                  aria-hidden="true"
                />
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-200 px-5 py-4 text-xs text-slate-500">
          Linux x86-64 · Self-hosted
        </div>
      </aside>

      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 flex md:hidden">
          <button
            type="button"
            aria-label="Close navigation menu"
            className="fixed inset-0 bg-slate-900/30"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative z-50 flex w-64 flex-col bg-white border-r border-slate-200">
            <div className="flex h-14 items-center justify-between border-b border-slate-200 px-4">
              <div className="flex items-center gap-2">
                <div className="flex h-7 w-7 items-center justify-center rounded-md bg-orange-700 font-mono text-xs font-bold text-white">
                  FC
                </div>
                <span className="font-display text-sm font-bold text-slate-900">FlowCode</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close menu"
                className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <nav className="space-y-1 p-3" aria-label="Mobile workspace navigation">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectTab(item.id)}
                    aria-current={active ? 'page' : undefined}
                    className={`flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium whitespace-nowrap shrink-0 ${
                      active ? 'bg-orange-50 text-orange-800' : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <Icon
                      className={`h-4 w-4 shrink-0 ${active ? 'text-orange-700' : 'text-slate-400'}`}
                      aria-hidden="true"
                    />
                    {item.label}
                  </button>
                );
              })}
            </nav>
          </div>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 md:hidden"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>
            <span className="truncate text-sm font-medium text-slate-900">
              <span className="hidden sm:inline text-slate-500">FlowCode Workbench</span>
              <span className="hidden sm:inline mx-2 text-slate-300">/</span>
              <span>{activeLabel}</span>
            </span>
          </div>

          <button
            type="button"
            onClick={handleVerify}
            disabled={verifying}
            className="inline-flex items-center gap-1.5 rounded-md bg-orange-700 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-orange-800 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            {verifying ? 'Verifying…' : 'Verify Toolchain'}
          </button>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 p-4 sm:p-6">
          {activeTab === 'overview' && (
            <OverviewView
              overview={overview}
              loading={overviewLoading}
              error={overviewError}
              verifyResult={verifyResult}
              verifying={verifying}
              verifyError={verifyError}
              onVerify={handleVerify}
              onNavigate={handleSelectTab}
            />
          )}
          {activeTab === 'examples' && (
            <ExamplesView files={files} loading={filesLoading} error={filesError} />
          )}
          {activeTab === 'features' && (
            <FeaturesView data={features} loading={featuresLoading} error={featuresError} />
          )}
          {activeTab === 'roadmap' && (
            <RoadmapView data={roadmap} loading={roadmapLoading} error={roadmapError} />
          )}
          {activeTab === 'repository' && (
            <ExplorerView files={files} loading={filesLoading} error={filesError} />
          )}
        </main>
      </div>
    </div>
  );
}
