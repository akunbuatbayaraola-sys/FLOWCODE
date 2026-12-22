export type NavTab = 'overview' | 'examples' | 'features' | 'roadmap' | 'repository';

export type FeatureStatus = 'SUPPORTED' | 'PARTIAL' | 'DEFERRED';

export interface BinaryInfo {
  name: string;
  relPath: string;
  sizeBytes: number;
  sha256: string;
  exists: boolean;
}

export interface FeatureCounts {
  total: number;
  supported: number;
  partial: number;
  deferred: number;
}

export interface CategorySummary {
  category: string;
  supported: number;
  partial: number;
  deferred: number;
  total: number;
}

export interface FeatureEntry {
  id: string;
  status: FeatureStatus;
  statusDetail: string;
  category: string;
  requirement: string;
  apiDecision: string;
  dependencies: string;
  evidence: string;
}

export interface RoadmapItem {
  status: 'open' | 'partial' | 'deferred';
  id?: string;
  title: string;
  detail: string;
}

export interface RoadmapSection {
  title: string;
  items: RoadmapItem[];
}

export interface MilestoneItem {
  title: string;
  summary: string;
}

export interface OverviewResponse {
  version: string;
  latestMilestone: string;
  binaries: BinaryInfo[];
  totalBinaryBytes: number;
  featureCounts: FeatureCounts;
  categorySummaries: CategorySummary[];
  counts: {
    totalFiles: number;
    compilerFiles: number;
    exampleFiles: number;
    docFiles: number;
    binFiles: number;
  };
  openRoadmapPhases: number;
  openInventoryCount: number;
  completedMilestonesCount: number;
}

export interface VerifyResponse {
  ok: boolean;
  exitCode: number;
  durationMs: number;
  version: string;
  lines: string[];
  stderr: string;
}

export interface FeaturesResponse {
  counts: FeatureCounts;
  categories: string[];
  entries: FeatureEntry[];
}

export interface RoadmapResponse {
  openSections: RoadmapSection[];
  openInventory: RoadmapItem[];
  completedMilestones: MilestoneItem[];
  openInventoryCount: number;
}

export interface RepoFileEntry {
  path: string;
  group: string;
  sizeBytes: number;
  isExample: boolean;
  exampleCategory?: string;
}

export interface FilesResponse {
  files: RepoFileEntry[];
}

export interface FileContentResponse {
  path: string;
  sizeBytes: number;
  truncated: boolean;
  content: string;
}

export interface RunExampleResponse {
  command: string;
  mode: 'run' | 'check';
  path: string;
  stdout: string;
  stderr: string;
  exitCode: number;
  timedOut: boolean;
  durationMs: number;
}
