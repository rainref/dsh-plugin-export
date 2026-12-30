import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { inspectPack, runExport, importPack } from '../index.js';
import { makeFixtureProfile } from './fixtures.mjs';
import { BLOCKED_REGISTRY } from '../lib/offline.mjs';

test('Host 导出、预览和导入共用同一操作并使用 link:', async (t) => {
  const base = await mkdtemp(join(tmpdir(), 'dsh-offline-host-test-'));
  t.after(() => rm(base, { recursive: true, force: true }));
  const { profile } = await makeFixtureProfile(base);
  const oldDir = process.env.DSH_PROFILE_DIR;
  const oldProfile = process.env.DSH_PROFILE;
  process.env.DSH_PROFILE_DIR = profile;
  process.env.DSH_PROFILE = 'desktop';
  t.after(() => {
    if (oldDir === undefined) delete process.env.DSH_PROFILE_DIR; else process.env.DSH_PROFILE_DIR = oldDir;
    if (oldProfile === undefined) delete process.env.DSH_PROFILE; else process.env.DSH_PROFILE = oldProfile;
  });
  let installed = true;
  const calls = [];
  const manager = {
    async listBundles() {
      return [{ name: 'fixture-offline-root', version: '1.0.0', description: 'fixture', availability: 'profile', installed, enabled: true, source: 'fixture-offline-root@1.0.0', rows: [] }];
    },
    async listPlugins() { return []; },
    async installBundle(spec, options) {
      calls.push({ spec, options });
      installed = true;
      return { application: 'applied', changed: true };
    },
  };
  const ctx = {
    get(key) {
      if (key === 'pluginManager') return manager;
      if (key === 'profileContext') return { runtimeVersion: '0.4.0-rc.2' };
      return undefined;
    },
  };
  const output = join(base, 'host-fixture.zip');
  const exported = await runExport(ctx, { include: ['fixture-offline-root'], output, name: 'Host test' });
  assert.equal(exported.ok, true);
  assert.equal(exported.manifest.stats.packages, 3);
  installed = false;
  const plan = await inspectPack(ctx, { path: output });
  assert.equal(plan.plugins[0].status, 'missing');
  assert.equal(plan.nativeCompatible, true);
  const preview = await importPack(ctx, { path: output });
  assert.equal(preview.applied, false);
  assert.equal(calls.length, 0);
  await assert.rejects(importPack(ctx, {
    path: output, apply: true, expectedSha256: '0'.repeat(64), destination: join(base, 'stable'),
  }), /SHA-256 与预览不一致/);
  assert.equal(calls.length, 0);
  const result = await importPack(ctx, { path: output, apply: true, expectedSha256: plan.sha256, destination: join(base, 'stable') });
  assert.equal(result.ok, true);
  assert.equal(result.results[0].application, 'applied');
  assert.equal(calls.length, 1);
  assert.ok(calls[0].spec.startsWith('link:'));
  assert.equal(calls[0].options.registry, BLOCKED_REGISTRY);
  assert.deepEqual(calls[0].options.expected, { name: 'fixture-offline-root', version: '1.0.0' });
  assert.ok(result.backupPath);
  assert.ok(await readFile(join(result.backupPath, 'package.json'), 'utf8'));
});
