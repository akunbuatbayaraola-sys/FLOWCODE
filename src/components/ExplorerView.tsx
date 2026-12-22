import { useEffect, useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import type { FileContentResponse, RepoFileEntry } from '../types.ts';
import { formatBytes } from '../utils/parsers.ts';

interface ExplorerViewProps {
  files: RepoFileEntry[];
  loading: boolean;
  error: string | null;
}

export function ExplorerView({ files, loading, error }: ExplorerViewProps) {
  const groups = useMemo(() => {
    const counts = new Map<string, number>();
    for (const file of files) {
      counts.set(file.group, (counts.get(file.group) ?? 0) + 1);
    }
    return Array.from(counts.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [files]);

  const [selectedGroup, setSelectedGroup] = useState('ALL');
  const [query, setQuery] = useState('');
  const [selectedPath, setSelectedPath] = useState<string>('');
  const [preview, setPreview] = useState<FileContentResponse | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return files.filter((file) => {
      if (selectedGroup !== 'ALL' && file.group !== selectedGroup) return false;
      if (q && !file.path.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [files, selectedGroup, query]);

  useEffect(() => {
    if (!selectedPath && files.length > 0) {
      const preferred =
        files.find((f) => f.path === 'doc/RELEASE_MANIFEST.md') ??
        files.find((f) => f.path === 'README.md') ??
        files[0];
      setSelectedPath(preferred.path);
    }
  }, [files, selectedPath]);

  useEffect(() => {
    if (!selectedPath) return;
    let active = true;
    setPreviewLoading(true);
    setPreviewError(null);

    fetch(`/api/file?path=${encodeURIComponent(selectedPath)}`)
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed to read file.');
        if (active) setPreview(data as FileContentResponse);
      })
      .catch((err) => {
        if (active) setPreviewError(err instanceof Error ? err.message : 'Unable to load file.');
      })
      .finally(() => {
        if (active) setPreviewLoading(false);
      });

    return () => {
      active = false;
    };
  }, [selectedPath]);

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
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Repository Explorer</h1>
        <p className="mt-1 text-sm text-slate-600">
          Browse {files.length} safe files inside FLOW-CODE/ (secrets, keys, and binary payloads excluded from text preview)
        </p>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <select
          value={selectedGroup}
          onChange={(e) => setSelectedGroup(e.target.value)}
          aria-label="Filter repository files by folder"
          className="rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-700 focus:border-orange-700 sm:w-56"
        >
          <option value="ALL">All folders ({files.length})</option>
          {groups.map(([name, count]) => (
            <option key={name} value={name}>
              {name} ({count})
            </option>
          ))}
        </select>

        <label className="relative block sm:w-72">
          <span className="sr-only">Search repository files</span>
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by path…"
            aria-label="Search repository files"
            className="w-full rounded-md border border-slate-200 bg-white py-1.5 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-orange-700"
          />
        </label>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="rounded-lg border border-slate-200 bg-white lg:col-span-4">
          <div className="border-b border-slate-200 px-4 py-3 text-xs font-medium text-slate-500 tabular-nums">
            {filtered.length} files
          </div>
          <div className="max-h-[520px] overflow-y-auto divide-y divide-slate-100">
            {filtered.map((file) => {
              const active = file.path === selectedPath;
              return (
                <button
                  key={file.path}
                  type="button"
                  onClick={() => setSelectedPath(file.path)}
                  className={`flex w-full items-center justify-between gap-2 px-4 py-2.5 text-left text-xs transition-colors ${
                    active
                      ? 'bg-orange-50 font-semibold text-orange-800'
                      : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span className="truncate font-mono">{file.path}</span>
                  <span className="shrink-0 font-mono text-[11px] text-slate-400 tabular-nums">
                    {formatBytes(file.sizeBytes)}
                  </span>
                </button>
              );
            })}
            {filtered.length === 0 && (
              <div className="px-4 py-8 text-center text-sm text-slate-500">
                No files match that path filter.
              </div>
            )}
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white lg:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3">
            <span className="truncate font-mono text-xs font-semibold text-slate-900">
              {selectedPath || 'Select a file'}
            </span>
            {preview && (
              <span className="font-mono text-xs text-slate-500 tabular-nums shrink-0">
                {formatBytes(preview.sizeBytes)}
                {preview.truncated ? ' · truncated at 300 KB' : ''}
              </span>
            )}
          </div>
          {previewLoading ? (
            <div className="p-6 text-sm text-slate-500">Loading file…</div>
          ) : previewError ? (
            <div className="p-6 text-sm text-red-700">{previewError}</div>
          ) : (
            <pre className="max-h-[520px] overflow-auto bg-slate-50 p-4 font-mono text-xs leading-5 text-slate-800">
              {preview?.content || ''}
            </pre>
          )}
        </div>
      </div>
    </div>
  );
}
