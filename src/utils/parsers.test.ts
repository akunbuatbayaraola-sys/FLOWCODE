import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  formatBytes,
  parseFeatureMatrix,
  parseRoadmapAndDone,
  parseSha256Sums,
  truncateHash,
} from './parsers.ts';

const repoRoot = path.resolve(import.meta.dirname, '..', '..', 'FLOW-CODE');

test('parseSha256Sums parses live FLOW-CODE/bin/SHA256SUMS', () => {
  const raw = fs.readFileSync(path.join(repoRoot, 'bin', 'SHA256SUMS'), 'utf8');
  const entries = parseSha256Sums(raw);
  assert.equal(entries.length, 8);
  assert.ok(entries.some((e) => e.file === 'FLOW-CODE/bin/flowc' && e.hash.length === 64));
  assert.ok(entries.some((e) => e.file === 'FLOW-CODE/bin/flow_freestanding'));
});

test('parseFeatureMatrix extracts all 221 live entries with exact counts', () => {
  const md = fs.readFileSync(path.join(repoRoot, 'doc', 'FEATURE_MATRIX.md'), 'utf8');
  const parsed = parseFeatureMatrix(md);
  assert.equal(parsed.counts.total, 221);
  assert.equal(parsed.counts.supported, 163);
  assert.equal(parsed.counts.partial, 0);
  assert.equal(parsed.counts.deferred, 58);
  const partialIds = parsed.entries.filter((e) => e.status === 'PARTIAL').map((e) => e.id);
  assert.deepEqual(partialIds, []);
});

test('parseRoadmapAndDone extracts open phases, 58 inventory entries, and Wave 25', () => {
  const roadmapMd = fs.readFileSync(path.join(repoRoot, 'doc', 'ROADMAP.md'), 'utf8');
  const doneMd = fs.readFileSync(path.join(repoRoot, 'doc', 'DONE.md'), 'utf8');
  const parsed = parseRoadmapAndDone(roadmapMd, doneMd);
  assert.ok(parsed.openSections.length >= 4);
  assert.equal(parsed.openInventory.length, 58);
  assert.ok(parsed.completedMilestones.some((m) => m.title.includes('Wave 25')));
});

test('formatBytes and truncateHash format cleanly', () => {
  assert.equal(formatBytes(512), '512 B');
  assert.equal(formatBytes(16864), '16.5 KB');
  assert.equal(formatBytes(1425603), '1.36 MB');
  assert.equal(
    truncateHash('b1b6f34783041cfc7428928c6982782ef9017eec0fd4edb9c0c080e7100fc882'),
    'b1b6f34783…0fc882',
  );
});
