import type {
  CategorySummary,
  FeatureCounts,
  FeatureEntry,
  FeatureStatus,
  MilestoneItem,
  RoadmapItem,
  RoadmapSection,
} from '../types.ts';

export interface Sha256Entry {
  file: string;
  hash: string;
}

export function stripInlineMarkdown(input: string): string {
  return input
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .trim();
}

export function parseSha256Sums(raw: string): Sha256Entry[] {
  const results: Sha256Entry[] = [];
  for (const rawLine of raw.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const match = line.match(/^([0-9a-fA-F]{64})\s+\*?(.+)$/);
    if (!match) continue;
    results.push({
      hash: match[1].toLowerCase(),
      file: match[2].trim(),
    });
  }
  return results;
}

function splitMarkdownRow(line: string): string[] {
  const trimmed = line.trim();
  const withoutOuter = trimmed.replace(/^\|/, '').replace(/\|$/, '');
  return withoutOuter.split('|').map((cell) => cell.trim());
}

export function parseFeatureMatrix(markdown: string): {
  entries: FeatureEntry[];
  counts: FeatureCounts;
  categories: string[];
  categorySummaries: CategorySummary[];
} {
  const entries: FeatureEntry[] = [];
  const counts: FeatureCounts = { total: 0, supported: 0, partial: 0, deferred: 0 };
  const categoryMap = new Map<string, CategorySummary>();

  let inLedger = false;
  for (const rawLine of markdown.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (line.startsWith('## Sheet 3')) {
      inLedger = true;
      continue;
    }
    if (inLedger && line.startsWith('## ')) {
      break;
    }
    if (!inLedger || !line.startsWith('|')) continue;

    const cols = splitMarkdownRow(line);
    if (cols.length < 7) continue;

    const id = cols[0].replace(/`/g, '').trim();
    if (!/^\d{3}$/.test(id)) continue;

    const rawStatus = stripInlineMarkdown(cols[1]);
    let status: FeatureStatus = 'DEFERRED';
    let statusDetail = '';
    if (rawStatus.startsWith('SUPPORTED')) {
      status = 'SUPPORTED';
      counts.supported += 1;
    } else if (rawStatus.startsWith('PARTIAL')) {
      status = 'PARTIAL';
      counts.partial += 1;
    } else {
      status = 'DEFERRED';
      counts.deferred += 1;
    }
    counts.total += 1;

    const dotIndex = rawStatus.indexOf('·');
    if (dotIndex !== -1) {
      statusDetail = rawStatus.slice(dotIndex + 1).trim();
    }

    const category = cols[2].replace(/`/g, '').trim();
    const entry: FeatureEntry = {
      id,
      status,
      statusDetail,
      category,
      requirement: stripInlineMarkdown(cols[3]),
      apiDecision: stripInlineMarkdown(cols[4]),
      dependencies: stripInlineMarkdown(cols[5]),
      evidence: stripInlineMarkdown(cols[6]),
    };
    entries.push(entry);

    const existing = categoryMap.get(category) ?? {
      category,
      supported: 0,
      partial: 0,
      deferred: 0,
      total: 0,
    };
    if (status === 'SUPPORTED') existing.supported += 1;
    else if (status === 'PARTIAL') existing.partial += 1;
    else existing.deferred += 1;
    existing.total += 1;
    categoryMap.set(category, existing);
  }

  const categorySummaries = Array.from(categoryMap.values()).sort(
    (a, b) => b.total - a.total || a.category.localeCompare(b.category),
  );
  const categories = categorySummaries.map((item) => item.category);

  return { entries, counts, categories, categorySummaries };
}

export function parseRoadmapAndDone(
  roadmapMd: string,
  doneMd: string,
): {
  openSections: RoadmapSection[];
  openInventory: RoadmapItem[];
  completedMilestones: MilestoneItem[];
} {
  const openSections: RoadmapSection[] = [];
  const openInventory: RoadmapItem[] = [];

  let currentSection: RoadmapSection | null = null;
  let inInventory = false;

  for (const rawLine of roadmapMd.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (line.startsWith('## ')) {
      const heading = stripInlineMarkdown(line.slice(3));
      if (heading.includes('Remaining Inventory Entries')) {
        inInventory = true;
        currentSection = null;
      } else if (heading.startsWith('Phase ')) {
        inInventory = false;
        currentSection = { title: heading, items: [] };
        openSections.push(currentSection);
      } else {
        inInventory = false;
        currentSection = null;
      }
      continue;
    }

    if (!line.startsWith('- [ ] ')) continue;
    const body = line.slice(6).trim();

    if (inInventory) {
      const invMatch = body.match(/^`(PARTIAL|DEFERRED)`\s+(\d{3})\s+—\s+(.+)$/);
      if (invMatch) {
        const status = invMatch[1] === 'PARTIAL' ? 'partial' : 'deferred';
        const id = invMatch[2];
        const text = stripInlineMarkdown(invMatch[3]);
        const parenIdx = text.indexOf('(');
        const title = parenIdx > 0 ? text.slice(0, parenIdx).trim() : text;
        const detail = parenIdx > 0 ? text.slice(parenIdx + 1).replace(/\)\s*$/, '').trim() : '';
        openInventory.push({ status, id, title, detail });
      }
      continue;
    }

    if (currentSection) {
      const clean = stripInlineMarkdown(body);
      const colonIdx = clean.indexOf(':');
      const dashIdx = clean.indexOf(' — ');
      if (colonIdx > 0 && colonIdx < 95) {
        currentSection.items.push({
          status: 'open',
          title: clean.slice(0, colonIdx).trim(),
          detail: clean.slice(colonIdx + 1).trim(),
        });
      } else if (dashIdx > 0 && dashIdx < 95) {
        currentSection.items.push({
          status: 'open',
          title: clean.slice(0, dashIdx).trim(),
          detail: clean.slice(dashIdx + 3).trim(),
        });
      } else {
        currentSection.items.push({
          status: 'open',
          title: clean,
          detail: '',
        });
      }
    }
  }

  const completedMilestones: MilestoneItem[] = [];
  let inMilestones = false;
  let current: MilestoneItem | null = null;

  for (const rawLine of doneMd.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (line.startsWith('## ')) {
      inMilestones = line.includes('Completed Milestones');
      current = null;
      continue;
    }
    if (!inMilestones) continue;

    if (line.startsWith('- [x] ')) {
      const body = stripInlineMarkdown(line.slice(6).trim());
      const colonIdx = body.indexOf(':');
      if (colonIdx > 0 && colonIdx < 130) {
        current = {
          title: body.slice(0, colonIdx).trim().replace(/:\s*$/, ''),
          summary: body.slice(colonIdx + 1).trim(),
        };
      } else {
        current = { title: body.replace(/:\s*$/, ''), summary: '' };
      }
      completedMilestones.push(current);
      continue;
    }

    if (current && line.startsWith('- ') && current.summary.length < 280) {
      const extra = stripInlineMarkdown(line.slice(2).trim());
      if (extra && !extra.startsWith('(')) {
        current.summary = current.summary ? `${current.summary} ${extra}` : extra;
      }
    }
  }

  return { openSections, openInventory, completedMilestones };
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes).toLocaleString('en-US')} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(2)} MB`;
}

export function truncateHash(hash: string, prefix = 10, suffix = 6): string {
  const clean = hash.trim();
  if (clean.length <= prefix + suffix + 1) return clean;
  return `${clean.slice(0, prefix)}…${clean.slice(-suffix)}`;
}
