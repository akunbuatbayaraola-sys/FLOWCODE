import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import dotenv from 'dotenv';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import type {
  BinaryInfo,
  FileContentResponse,
  OverviewResponse,
  RepoFileEntry,
  RunExampleResponse,
  VerifyResponse,
} from './src/types.ts';
import {
  parseFeatureMatrix,
  parseRoadmapAndDone,
  parseSha256Sums,
} from './src/utils/parsers.ts';

dotenv.config();

const execFileAsync = promisify(execFile);

const WORKSPACE_ROOT = process.cwd();
const FLOW_ROOT = path.resolve(WORKSPACE_ROOT, 'FLOW-CODE');
const FLOW_REAL_ROOT = fs.realpathSync(FLOW_ROOT);
const EXAMPLES_REAL_ROOT = fs.realpathSync(path.join(FLOW_ROOT, 'examples'));
const FLOW_BIN = path.join(FLOW_ROOT, 'bin', 'flow');
const SHA256_SUMS_PATH = path.join(FLOW_ROOT, 'bin', 'SHA256SUMS');
const PORT = Number.parseInt(process.env.PORT || '3000', 10);
const MAX_FILE_BYTES = 300_000;
const RUN_TIMEOUT_MS = 8_000;
const VERIFY_TIMEOUT_MS = 15_000;

const IGNORED_DIRS = new Set(['.git', 'node_modules', 'dist', 'target', '__pycache__', '.playwright-cli']);
const IGNORED_EXTS = new Set(['.pem', '.key', '.der', '.p12', '.pfx', '.kdbx', '.jks']);
const IGNORED_FILES = new Set(['credentials.json', 'secrets.json', '.DS_Store']);

let commandRunning = false;

function isSafeFilename(name: string): boolean {
  if (IGNORED_FILES.has(name)) return false;
  if (name === '.env' || name.startsWith('.env.')) return false;
  const ext = path.extname(name).toLowerCase();
  if (IGNORED_EXTS.has(ext)) return false;
  return true;
}

function isInsideRoot(candidate: string, root: string): boolean {
  const rel = path.relative(root, candidate);
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}

function resolveSafeFlowPath(relPath: string): { absPath: string; normalized: string } | null {
  if (!relPath || typeof relPath !== 'string' || relPath.includes('\0')) return null;
  if (path.isAbsolute(relPath)) return null;
  const normalized = path.posix.normalize(relPath.replace(/\\/g, '/'));
  if (normalized.startsWith('..') || normalized.includes('/../') || normalized === '.') return null;

  const segments = normalized.split('/');
  for (const seg of segments) {
    if (IGNORED_DIRS.has(seg)) return null;
  }
  if (!isSafeFilename(segments[segments.length - 1])) return null;

  const joined = path.resolve(FLOW_ROOT, normalized);
  if (!isInsideRoot(joined, FLOW_REAL_ROOT)) return null;

  let real: string;
  try {
    real = fs.realpathSync(joined);
  } catch {
    return null;
  }
  if (!isInsideRoot(real, FLOW_REAL_ROOT)) return null;
  return { absPath: real, normalized };
}

function walkRepoFiles(dir: string, acc: RepoFileEntry[]): void {
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }

  for (const entry of entries) {
    if (entry.isSymbolicLink()) continue;
    if (entry.isDirectory()) {
      if (IGNORED_DIRS.has(entry.name)) continue;
      walkRepoFiles(path.join(dir, entry.name), acc);
      continue;
    }
    if (!entry.isFile()) continue;
    if (!isSafeFilename(entry.name)) continue;

    const fullPath = path.join(dir, entry.name);
    let stat: fs.Stats;
    try {
      stat = fs.statSync(fullPath);
    } catch {
      continue;
    }
    const rel = path.relative(FLOW_REAL_ROOT, fullPath).split(path.sep).join('/');
    const topDir = rel.includes('/') ? rel.split('/')[0] : '(root)';
    const parts = rel.split('/');
    const isExample = topDir === 'examples' && rel.endsWith('.flow');
    const exampleCategory = isExample ? (parts.length > 2 ? parts[1] : 'general') : undefined;

    acc.push({
      path: rel,
      group: topDir,
      sizeBytes: stat.size,
      isExample,
      exampleCategory,
    });
  }
}

function listAllSafeFiles(): RepoFileEntry[] {
  const files: RepoFileEntry[] = [];
  walkRepoFiles(FLOW_REAL_ROOT, files);
  files.sort((a, b) => a.path.localeCompare(b.path));
  return files;
}

function readBinaries(): { binaries: BinaryInfo[]; totalBinaryBytes: number } {
  let rawSums = '';
  try {
    rawSums = fs.readFileSync(SHA256_SUMS_PATH, 'utf8');
  } catch {
    return { binaries: [], totalBinaryBytes: 0 };
  }

  const parsed = parseSha256Sums(rawSums);
  let totalBinaryBytes = 0;
  const binaries: BinaryInfo[] = parsed.map((entry) => {
    const cleanRel = entry.file.replace(/^FLOW-CODE\//, '');
    const fullPath = path.resolve(FLOW_REAL_ROOT, cleanRel);
    let exists = false;
    let sizeBytes = 0;
    if (isInsideRoot(fullPath, FLOW_REAL_ROOT)) {
      try {
        const stat = fs.statSync(fullPath);
        if (stat.isFile()) {
          exists = true;
          sizeBytes = stat.size;
          totalBinaryBytes += stat.size;
        }
      } catch {
        exists = false;
      }
    }
    return {
      name: path.basename(cleanRel),
      relPath: cleanRel,
      sizeBytes,
      sha256: entry.hash,
      exists,
    };
  });

  return { binaries, totalBinaryBytes };
}

async function readFlowVersion(): Promise<string> {
  try {
    const { stdout, stderr } = await execFileAsync(FLOW_BIN, ['version'], {
      cwd: WORKSPACE_ROOT,
      timeout: 5_000,
      maxBuffer: 64 * 1024,
    });
    const text = `${stdout}\n${stderr}`.trim().split(/\r?\n/)[0] || 'flow (unknown)';
    return text;
  } catch {
    return 'flow (unavailable)';
  }
}

function readDocs(): {
  featureMatrix: ReturnType<typeof parseFeatureMatrix>;
  roadmap: ReturnType<typeof parseRoadmapAndDone>;
} {
  const fmRaw = fs.readFileSync(path.join(FLOW_REAL_ROOT, 'doc', 'FEATURE_MATRIX.md'), 'utf8');
  const rmRaw = fs.readFileSync(path.join(FLOW_REAL_ROOT, 'doc', 'ROADMAP.md'), 'utf8');
  const dnRaw = fs.readFileSync(path.join(FLOW_REAL_ROOT, 'doc', 'DONE.md'), 'utf8');
  return {
    featureMatrix: parseFeatureMatrix(fmRaw),
    roadmap: parseRoadmapAndDone(rmRaw, dnRaw),
  };
}

function isTextBuffer(buf: Buffer): boolean {
  const sample = buf.subarray(0, Math.min(buf.length, 4096));
  for (let i = 0; i < sample.length; i += 1) {
    if (sample[i] === 0) return false;
  }
  return true;
}

async function startServer(): Promise<void> {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '64kb' }));

  app.use('/api', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  app.get('/api/overview', async (_req, res) => {
    try {
      const files = listAllSafeFiles();
      const { binaries, totalBinaryBytes } = readBinaries();
      const { featureMatrix, roadmap } = readDocs();
      const version = await readFlowVersion();

      const latestWave =
        [...roadmap.completedMilestones]
          .reverse()
          .find((m) => m.title.startsWith('Wave '))?.title ??
        roadmap.completedMilestones[roadmap.completedMilestones.length - 1]?.title ??
        'Verified toolchain';

      const payload: OverviewResponse = {
        version,
        latestMilestone: latestWave,
        binaries,
        totalBinaryBytes,
        featureCounts: featureMatrix.counts,
        categorySummaries: featureMatrix.categorySummaries,
        counts: {
          totalFiles: files.length,
          compilerFiles: files.filter((f) => f.group === 'compiler_fc').length,
          exampleFiles: files.filter((f) => f.isExample).length,
          docFiles: files.filter((f) => f.group === 'doc').length,
          binFiles: binaries.length,
        },
        openRoadmapPhases: roadmap.openSections.length,
        openInventoryCount: roadmap.openInventory.length,
        completedMilestonesCount: roadmap.completedMilestones.length,
      };
      res.json(payload);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to load repository overview';
      res.status(500).json({ error: message });
    }
  });

  app.get('/api/features', (_req, res) => {
    try {
      const { featureMatrix } = readDocs();
      res.json({
        counts: featureMatrix.counts,
        categories: featureMatrix.categories,
        entries: featureMatrix.entries,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to read feature matrix';
      res.status(500).json({ error: message });
    }
  });

  app.get('/api/roadmap', (_req, res) => {
    try {
      const { roadmap } = readDocs();
      res.json({
        openSections: roadmap.openSections,
        openInventory: roadmap.openInventory,
        completedMilestones: roadmap.completedMilestones,
        openInventoryCount: roadmap.openInventory.length,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to read roadmap';
      res.status(500).json({ error: message });
    }
  });

  app.get('/api/files', (_req, res) => {
    try {
      const files = listAllSafeFiles();
      res.json({ files });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to list files';
      res.status(500).json({ error: message });
    }
  });

  app.get('/api/file', (req, res) => {
    const rawPath = typeof req.query.path === 'string' ? req.query.path : '';
    const resolved = resolveSafeFlowPath(rawPath);
    if (!resolved) {
      res.status(400).json({ error: 'Invalid or disallowed path.' });
      return;
    }

    try {
      const stat = fs.statSync(resolved.absPath);
      if (!stat.isFile()) {
        res.status(400).json({ error: 'Requested path is not a regular file.' });
        return;
      }

      const fd = fs.openSync(resolved.absPath, 'r');
      const readLen = Math.min(stat.size, MAX_FILE_BYTES);
      const buf = Buffer.alloc(readLen);
      try {
        fs.readSync(fd, buf, 0, readLen, 0);
      } finally {
        fs.closeSync(fd);
      }

      if (!isTextBuffer(buf)) {
        const binaryPayload: FileContentResponse = {
          path: resolved.normalized,
          sizeBytes: stat.size,
          truncated: false,
          content: `Binary file (${stat.size.toLocaleString('en-US')} bytes). Text preview is disabled.`,
        };
        res.json(binaryPayload);
        return;
      }

      const payload: FileContentResponse = {
        path: resolved.normalized,
        sizeBytes: stat.size,
        truncated: stat.size > MAX_FILE_BYTES,
        content: buf.toString('utf8'),
      };
      res.json(payload);
    } catch {
      res.status(404).json({ error: 'File could not be read.' });
    }
  });

  app.post('/api/verify', async (_req, res) => {
    if (commandRunning) {
      res.status(429).json({ error: 'Another toolchain command is already running.' });
      return;
    }

    commandRunning = true;
    const started = Date.now();
    try {
      const version = await readFlowVersion();
      let stdout = '';
      let stderr = '';
      let exitCode = 0;

      try {
        const result = await execFileAsync('sha256sum', ['-c', 'FLOW-CODE/bin/SHA256SUMS'], {
          cwd: WORKSPACE_ROOT,
          timeout: VERIFY_TIMEOUT_MS,
          maxBuffer: 256 * 1024,
        });
        stdout = result.stdout;
        stderr = result.stderr;
      } catch (err) {
        const execErr = err as { code?: number; stdout?: string; stderr?: string; message?: string };
        exitCode = typeof execErr.code === 'number' ? execErr.code : 1;
        stdout = execErr.stdout ?? '';
        stderr = execErr.stderr ?? execErr.message ?? 'Verification failed.';
      }

      const lines = stdout
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean);

      const payload: VerifyResponse = {
        ok: exitCode === 0,
        exitCode,
        durationMs: Date.now() - started,
        version,
        lines,
        stderr: stderr.trim(),
      };
      res.json(payload);
    } finally {
      commandRunning = false;
    }
  });

  app.post('/api/run-example', async (req, res) => {
    if (commandRunning) {
      res.status(429).json({ error: 'Another toolchain command is already running.' });
      return;
    }

    const body = req.body as { path?: unknown; mode?: unknown } | undefined;
    const reqPath = typeof body?.path === 'string' ? body.path : '';
    const mode = body?.mode === 'check' ? 'check' : body?.mode === 'run' ? 'run' : null;

    if (!mode) {
      res.status(400).json({ error: 'Mode must be "run" or "check".' });
      return;
    }

    const resolved = resolveSafeFlowPath(reqPath);
    if (
      !resolved ||
      !resolved.normalized.startsWith('examples/') ||
      !resolved.normalized.endsWith('.flow') ||
      !isInsideRoot(resolved.absPath, EXAMPLES_REAL_ROOT)
    ) {
      res.status(400).json({ error: 'Only .flow files inside FLOW-CODE/examples/ can be executed.' });
      return;
    }

    commandRunning = true;
    const started = Date.now();
    try {
      const cliTarget = path.join('FLOW-CODE', resolved.normalized);
      const command = `./FLOW-CODE/bin/flow ${mode} ${cliTarget}`;
      let stdout = '';
      let stderr = '';
      let exitCode = 0;
      let timedOut = false;

      try {
        const result = await execFileAsync(FLOW_BIN, [mode, resolved.absPath], {
          cwd: FLOW_REAL_ROOT,
          timeout: RUN_TIMEOUT_MS,
          maxBuffer: 256 * 1024,
        });
        stdout = result.stdout;
        stderr = result.stderr;
      } catch (err) {
        const execErr = err as {
          code?: number | string;
          killed?: boolean;
          signal?: string;
          stdout?: string;
          stderr?: string;
          message?: string;
        };
        timedOut = Boolean(execErr.killed && execErr.signal === 'SIGTERM');
        exitCode = typeof execErr.code === 'number' ? execErr.code : timedOut ? 124 : 1;
        stdout = execErr.stdout ?? '';
        stderr = execErr.stderr ?? execErr.message ?? 'Execution failed.';
      }

      const payload: RunExampleResponse = {
        command,
        mode,
        path: resolved.normalized,
        stdout,
        stderr,
        exitCode,
        timedOut,
        durationMs: Date.now() - started,
      };
      res.json(payload);
    } finally {
      commandRunning = false;
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(WORKSPACE_ROOT, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`FlowCode Workbench listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start FlowCode Workbench server:', err);
  process.exit(1);
});
