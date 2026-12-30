import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  createOfflineArchive,
  materializeOfflineArchive,
  nativeCompatibility,
  materializeGraph,
  findInstalledPackage,
  readOfflineArchive,
  validateIntegrity,
  validateManifest,
  verifyPackIntegrity,
} from '../lib/offline.mjs';
import { createZip } from '../lib/zip.mjs';
import { makeFixtureProfile, put, runtimeFiles } from './fixtures.mjs';

const packageDir = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');

async function workspace(t) {
  const path = await mkdtemp(join(tmpdir(), 'dsh-offline-core-test-'));
  t.after(() => rm(path, { recursive: true, force: true }));
  return path;
}

test('自包含导出保留私有传递依赖、循环图并排除凭据', async (t) => {
  const base = await workspace(t);
  const { profile } = await makeFixtureProfile(base);
  const output = join(base, 'fixture.dsh-offline.zip');
  const exported = await createOfflineArchive({
    name: 'Fixture', version: '1.0.0', profile: 'desktop', dshVersion: '0.4.0-rc.2', profileDir: profile,
    roots: [{ name: 'fixture-offline-root', version: '1.0.0' }],
    runtimeFiles: await runtimeFiles(packageDir), output, installRoot: null,
  });
  assert.equal(exported.manifest.stats.plugins, 1);
  assert.equal(exported.manifest.stats.packages, 3);
  assert.equal(exported.manifest.stats.native, false);
  assert.equal(exported.manifest.nodes.find((node) => node.id === 'p0').hostDependencies[0].name, '@deepseek-ai/dsh-host-peer');
  const archive = await readFile(output);
  const parts = readOfflineArchive(archive);
  assert.deepEqual(verifyPackIntegrity(parts), { ok: true, files: exported.manifest.stats.files });
  assert.equal([...parts.files.keys()].some((name) => name.endsWith('/.env')), false);
  const b = parts.manifest.nodes.find((node) => node.name === 'fixture-private-b');
  assert.ok(b.dependencies['fixture-private-a']);

  const installed = await materializeOfflineArchive(archive, join(base, 'stable'));
  const module = await import(pathToFileURL(join(installed.roots[0].path, 'index.js')).href);
  assert.equal(module.result, 'offline-ok');
  const reused = await materializeOfflineArchive(archive, join(base, 'stable'));
  assert.equal(reused.reused, true);
  assert.equal(reused.destination, installed.destination);
});

test('篡改任一 payload 文件会拒绝安装', async (t) => {
  const base = await workspace(t);
  const { profile } = await makeFixtureProfile(base);
  const output = join(base, 'fixture.zip');
  await createOfflineArchive({ profileDir: profile, roots: [{ name: 'fixture-offline-root', version: '1.0.0' }], output, installRoot: null });
  const parts = readOfflineArchive(await readFile(output));
  const node = parts.manifest.nodes.find((item) => item.name === 'fixture-private-b');
  const target = parts.integrity.files.find((item) => item.path === `store/${node.id}/index.js`);
  parts.files.set(target.path, Buffer.from('export const suffix = "tampered";'));
  const tampered = createZip([...parts.files].map(([name, data]) => ({ name, data })));
  await assert.rejects(materializeOfflineArchive(tampered, join(base, 'stable')), /完整性校验失败/);
});

test('原生模块平台检查明确拒绝异构目标', async (t) => {
  const base = await workspace(t);
  const { profile } = await makeFixtureProfile(base, { native: true });
  const output = join(base, 'native.zip');
  const result = await createOfflineArchive({ profileDir: profile, roots: [{ name: 'fixture-offline-root', version: '1.0.0' }], output, installRoot: null });
  assert.equal(result.manifest.stats.native, true);
  assert.equal(nativeCompatibility(result.manifest, 'not-windows', 'not-arch').compatible, false);
  assert.equal(nativeCompatibility(result.manifest).compatible, true);
});

test('缺失普通依赖会使导出失败，缺失 Host peer 可记录后导出', async (t) => {
  const base = await workspace(t);
  const { profile } = await makeFixtureProfile(base, { missing: true });
  await assert.rejects(createOfflineArchive({
    profileDir: profile, roots: [{ name: 'fixture-offline-root', version: '1.0.0' }], output: join(base, 'bad.zip'), installRoot: null,
  }), /缺少必需依赖/);
});

test('optional peer 未安装时不再误判为必需依赖', async (t) => {
  const base = await workspace(t);
  const { profile, root } = await makeFixtureProfile(base);
  const manifestPath = join(root, 'package.json');
  const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
  manifest.peerDependencies = { ...manifest.peerDependencies, bufferutil: '^4.0.1', 'utf-8-validate': '>=5.0.2' };
  manifest.peerDependenciesMeta = { bufferutil: { optional: true }, 'utf-8-validate': { optional: true } };
  await writeFile(manifestPath, JSON.stringify(manifest));
  const result = await createOfflineArchive({
    profileDir: profile, roots: [{ name: 'fixture-offline-root', version: '1.0.0' }], output: join(base, 'optional.zip'), installRoot: null,
  });
  assert.deepEqual(result.manifest.nodes[0].optionalMissing.map((item) => item.name), ['bufferutil', 'utf-8-validate']);
  assert.equal(result.manifest.stats.optionalMissing, 2);
  assert.equal(result.manifest.stats.downloaded, 0);
  manifest.dependencies = { ...manifest.dependencies, bufferutil: '^4.0.1' };
  await writeFile(manifestPath, JSON.stringify(manifest));
  await assert.rejects(createOfflineArchive({
    profileDir: profile, roots: [{ name: 'fixture-offline-root', version: '1.0.0' }], output: join(base, 'required-wins.zip'), installRoot: null,
  }), /bufferutil.*停止导出/);
});

test('缺失依赖可通过注入下载器递归补齐并随包安装', async (t) => {
  const base = await workspace(t);
  const { profile } = await makeFixtureProfile(base, { missing: true });
  const requests = [];
  const fetchDependency = async ({ name, range, requester }) => {
    requests.push({ name, range, requester });
    const dir = join(base, 'downloaded', name);
    const manifest = {
      name, version: name === 'missing-required-package' ? '1.2.3' : '2.1.0', type: 'module', exports: { '.': './index.js' },
      ...(name === 'missing-required-package' ? { scripts: { install: 'node-gyp rebuild' } } : {}),
      ...(name === 'missing-required-package' ? { dependencies: { 'downloaded-transitive': '^2.0.0' } } : {}),
    };
    await put(join(dir, 'package.json'), JSON.stringify(manifest));
    await put(join(dir, 'index.js'), 'export const ok = true;\n');
    return { dir, manifest, cached: false };
  };
  const result = await createOfflineArchive({
    profileDir: profile, roots: [{ name: 'fixture-offline-root', version: '1.0.0' }], output: join(base, 'download.zip'), installRoot: null, fetchDependency,
  });
  assert.deepEqual(requests, [
    { name: 'missing-required-package', range: '1.0.0', requester: 'fixture-offline-root' },
    { name: 'downloaded-transitive', range: '^2.0.0', requester: 'missing-required-package' },
  ]);
  assert.equal(result.manifest.stats.downloaded, 2);
  assert.equal(result.manifest.downloads[0].version, '1.2.3');
  assert.equal(result.manifest.nodes.find((node) => node.name === 'missing-required-package').acquired, 'registry');
  assert.match(result.warnings.join('\n'), /未发现预编译二进制/);
  const installed = await materializeOfflineArchive(await readFile(join(base, 'download.zip')), join(base, 'stable'));
  const direct = findInstalledPackage(installed.roots[0].path, 'missing-required-package');
  assert.equal(direct.manifest.version, '1.2.3');
  assert.equal(findInstalledPackage(direct.dir, 'downloaded-transitive').manifest.version, '2.1.0');
});

test('可选依赖下载失败会警告并跳过，必需依赖下载失败会终止', async (t) => {
  const base = await workspace(t);
  const { profile, root } = await makeFixtureProfile(base);
  const manifestPath = join(root, 'package.json');
  const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
  manifest.peerDependencies = { bufferutil: '^4.0.1' };
  manifest.peerDependenciesMeta = { bufferutil: { optional: true } };
  await writeFile(manifestPath, JSON.stringify(manifest));
  const fetchDependency = async () => { throw new Error('registry unreachable'); };
  const optional = await createOfflineArchive({
    profileDir: profile, roots: [{ name: 'fixture-offline-root', version: '1.0.0' }], output: join(base, 'optional-fail.zip'), installRoot: null, fetchDependency,
  });
  assert.match(optional.warnings[0], /可选依赖 bufferutil 自动下载失败/);
  const missing = await makeFixtureProfile(join(base, 'required'), { missing: true });
  await assert.rejects(createOfflineArchive({
    profileDir: missing.profile, roots: [{ name: 'fixture-offline-root', version: '1.0.0' }], output: join(base, 'required-fail.zip'), installRoot: null, fetchDependency,
  }), /无法补齐.*registry unreachable/s);
});

test('完整性清单拒绝路径穿越和重复路径', () => {
  assert.throws(() => validateIntegrity({ algorithm: 'sha256', files: [{ path: '../x', size: 0, sha256: '0'.repeat(64) }] }), /路径非法/);
  assert.throws(() => validateIntegrity({ algorithm: 'sha256', files: [
    { path: 'store/p0/a', size: 0, sha256: '0'.repeat(64) },
    { path: 'store/p0/a', size: 0, sha256: '0'.repeat(64) },
  ] }), /重复/);
});

test('恶意依赖名不能通过清单或在物化时越过目标目录', async () => {
  const manifest = {
    format: 'dsh-offline-plugins', formatVersion: 1, id: 'safe-pack', roots: [{ name: 'safe', version: '1.0.0', rootId: 'p0' }],
    nodes: [{ id: 'p0', name: 'safe', version: '1.0.0', dependencies: { '../../../../outside': 'p1' } }, { id: 'p1', name: 'dep', version: '1.0.0', dependencies: {} }],
  };
  assert.throws(() => validateManifest(manifest), /依赖图引用无效/);
  await assert.rejects(materializeGraph(tmpdir(), manifest), /非法依赖名称|越过目标目录/);
});

test('合法 scoped 包名通过，盘符和空段被拒绝', () => {
  const manifest = {
    format: 'dsh-offline-plugins', formatVersion: 1, id: 'safe-pack', roots: [{ name: '@scope/plugin', version: '1.0.0', rootId: 'p0' }],
    nodes: [{ id: 'p0', name: '@scope/plugin', version: '1.0.0', dependencies: { '@other/dep': 'p1' } }, { id: 'p1', name: '@other/dep', version: '1.0.0', dependencies: {} }],
  };
  assert.equal(validateManifest(manifest), manifest);
  for (const name of ['C:/evil', '@/missing', '@scope/', 'a//b', '.hidden']) {
    const copy = structuredClone(manifest);
    copy.nodes[0].dependencies = { [name]: 'p1' };
    assert.throws(() => validateManifest(copy), /依赖图引用无效/);
  }
});
