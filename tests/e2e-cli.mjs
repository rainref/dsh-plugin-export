import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { createOfflineArchive, readOfflineArchive } from '../lib/offline.mjs';
import { importPack, inspectPack } from '../index.js';
import { makeFixtureProfile, runtimeFiles } from './fixtures.mjs';

const packageDir = fileURLToPath(new URL('..', import.meta.url));
const externalArchive = process.argv[2] ? (isAbsolute(process.argv[2]) ? process.argv[2] : resolve(process.argv[2])) : null;
const base = await mkdtemp(join(tmpdir(), 'dsh-offline-e2e-'));

async function unpack(archivePath, unpacked) {
  const parts = readOfflineArchive(await readFile(archivePath));
  for (const [name, data] of parts.files) {
    const target = join(unpacked, ...name.split('/'));
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, data);
  }
  return parts.manifest;
}

async function install(unpacked, targetHome, stable, electron) {
  const env = {
    ...process.env,
    DSH_HOME: targetHome,
    DSH_NODE_EXECUTABLE: electron,
    DSH_OFFLINE_NO_PAUSE: '1',
    ELECTRON_RUN_AS_NODE: '1',
    PATH: process.env.E2E_SYSTEM_NODE === '1' ? process.env.PATH : 'C:\\Windows\\System32',
  };
  if (process.env.E2E_SYSTEM_NODE === '1') {
    delete env.DSH_NODE_EXECUTABLE;
    const fakeNode = join(base, 'old-system-node');
    await mkdir(fakeNode, { recursive: true });
    await writeFile(join(fakeNode, 'node.exe'), 'this is not a usable Node runtime');
    env.PATH = `${fakeNode};${process.env.PATH}`;
  }
  const run = spawnSync(process.env.COMSPEC ?? 'cmd.exe', ['/d', '/c', join(unpacked, 'install.cmd'), '--profile', 'desktop', '--destination', stable], {
    env, encoding: 'utf8', timeout: 180000,
  });
  console.log(run.stdout);
  console.error(run.stderr);
  assert.equal(run.error, undefined);
  assert.equal(run.status, 0, 'install.cmd 应在无 node/pnpm PATH、屏蔽 registry 且强制离线时成功');
}

try {
  let archivePath = externalArchive;
  if (!archivePath) {
    const { profile } = await makeFixtureProfile(join(base, 'source'));
    archivePath = join(base, 'fixture.dsh-offline.zip');
    await createOfflineArchive({
      name: 'E2E offline', version: '1.0.0', profile: 'desktop', dshVersion: '0.4.0-rc.2', profileDir: profile,
      roots: [{ name: 'fixture-offline-root', version: '1.0.0' }], runtimeFiles: await runtimeFiles(packageDir), output: archivePath, installRoot: null,
    });
  }
  const archiveManifest = await unpack(archivePath, join(base, 'unpacked'));
  const root = archiveManifest.roots[0];
  const targetHome = join(base, 'target-home');
  const stable = join(base, 'stable');
  const targetProfile = join(targetHome, 'profiles', 'desktop');
  await mkdir(targetProfile, { recursive: true });
  await writeFile(join(targetProfile, 'package.json'), JSON.stringify({ name: 'dsh-profile-desktop', private: true, dependencies: {}, dsh: { profile: { bundles: [] } } }, null, 2));
  await writeFile(join(targetProfile, 'cordis.yml'), '[]\n');
  const electron = process.env.DSH_NODE_EXECUTABLE;
  if (!electron) throw new Error('需要 Desktop 的 DSH_NODE_EXECUTABLE 才能运行此端到端测试');
  await install(join(base, 'unpacked'), targetHome, stable, electron);
  const manifest = JSON.parse(await readFile(join(targetProfile, 'package.json'), 'utf8'));
  assert.ok(String(manifest.dependencies[root.name]).startsWith('link:'));
  assert.ok(manifest.dsh.profile.bundles.includes(root.name));
  const installedRoot = join(targetProfile, 'node_modules', ...root.name.split('/'));
  const rootNode = archiveManifest.nodes.find((node) => node.id === root.rootId);
  let module = null;
  if (!externalArchive || rootNode.hostDependencies.length === 0) {
    const entry = createRequire(join(targetProfile, 'package.json')).resolve(root.name);
    module = await import(pathToFileURL(entry).href);
    assert.equal(typeof (module.apply ?? module.default?.apply), 'function');
  } else {
    console.log(`HOST-AWARE LOAD: ${root.name} 的 ${rootNode.hostDependencies.length} 个 Host 能力保持外置，裸 Node 导入不适用`);
  }
  const wsNode = archiveManifest.nodes.find((node) => node.name === 'ws');
  if (wsNode && archiveManifest.downloads?.some((item) => item.name === 'bufferutil')) {
    const wsDir = join(stable, archiveManifest.id, 'store', wsNode.id);
    // 原生 DLL 在 Windows 会锁定到进程退出；独立进程验证后，父进程才能清理临时目录。
    const childSource = `
      import assert from 'node:assert/strict';
      import { createRequire } from 'node:module';
      import { pathToFileURL } from 'node:url';
      import { join } from 'node:path';
      const wsDir = ${JSON.stringify(wsDir)};
      const wsRequire = createRequire(join(wsDir, 'index.js'));
      const ws = await import(pathToFileURL(join(wsDir, 'index.js')).href);
      assert.equal(typeof (ws.WebSocket ?? ws.default), 'function');
      const bufferutil = wsRequire('bufferutil');
      const utf8 = wsRequire('utf-8-validate');
      assert.equal(typeof bufferutil.mask, 'function');
      assert.equal(typeof bufferutil.unmask, 'function');
      assert.ok(typeof utf8 === 'function' || typeof utf8.isValidUTF8 === 'function');
      console.log('WS PASS: ws、bufferutil、utf-8-validate 均从随包依赖图加载，原生模块可用');
    `;
    const verified = spawnSync(process.execPath, ['--input-type=module', '-e', childSource], { encoding: 'utf8', timeout: 30000 });
    console.log(verified.stdout);
    console.error(verified.stderr);
    assert.equal(verified.error, undefined);
    assert.equal(verified.status, 0, 'ws 与自动下载的原生模块应可加载');
  }
  if (!externalArchive) {
    assert.equal(module.result, 'offline-ok');
    const { profile } = await makeFixtureProfile(join(base, 'source-v2'), { version: '2.0.0' });
    const replacement = join(base, 'fixture-v2.dsh-offline.zip');
    await createOfflineArchive({
      name: 'E2E offline', version: '2.0.0', profile: 'desktop', dshVersion: '0.4.0-rc.2', profileDir: profile,
      roots: [{ name: 'fixture-offline-root', version: '2.0.0' }], runtimeFiles: await runtimeFiles(packageDir), output: replacement, installRoot: null,
    });
    const manager = {
      async listBundles() {
        const current = JSON.parse(await readFile(join(installedRoot, 'package.json'), 'utf8'));
        return [{ name: root.name, version: current.version, description: '', availability: 'profile', installed: true, enabled: true, source: 'link:old', rows: [] }];
      },
      async listPlugins() { return []; },
      async installBundle() { throw new Error('HMR already-installed: replacement must use the offline CLI branch'); },
    };
    const ctx = { get(key) { return key === 'pluginManager' ? manager : key === 'profileContext' ? { runtimeVersion: '0.4.0-rc.2' } : undefined; } };
    const oldEnvironment = { home: process.env.DSH_HOME, dir: process.env.DSH_PROFILE_DIR, profile: process.env.DSH_PROFILE };
    process.env.DSH_HOME = targetHome;
    process.env.DSH_PROFILE_DIR = targetProfile;
    process.env.DSH_PROFILE = 'desktop';
    try {
      const inspected = await inspectPack(ctx, { path: replacement });
      assert.equal(inspected.plugins[0].status, 'installed-different');
      const imported = await importPack(ctx, { path: replacement, apply: true, expectedSha256: inspected.sha256, destination: stable });
      assert.equal(imported.ok, true);
      assert.equal(imported.restartRequired, true);
      assert.equal(imported.results[0].application, 'restart-required');
    } finally {
      for (const [key, value] of Object.entries({ DSH_HOME: oldEnvironment.home, DSH_PROFILE_DIR: oldEnvironment.dir, DSH_PROFILE: oldEnvironment.profile })) {
        if (value === undefined) delete process.env[key]; else process.env[key] = value;
      }
    }
    const updated = JSON.parse(await readFile(join(targetProfile, 'package.json'), 'utf8'));
    assert.ok(String(updated.dependencies[root.name]).includes('2.0.0'), '现有 link 必须切换到 2.0 稳定目录');
    assert.equal(updated.dsh.profile.bundles.filter((name) => name === root.name).length, 1);
    assert.equal(JSON.parse(await readFile(join(installedRoot, 'package.json'), 'utf8')).version, '2.0.0');
    console.log('REPLACEMENT PASS: installed 1.0.0 then replaced it with 2.0.0 without pre-removal');
  }
  console.log(`E2E PASS: ${root.name}@${root.version} installed; isolated profile ${targetProfile}`);
} finally {
  await rm(base, { recursive: true, force: true });
}
