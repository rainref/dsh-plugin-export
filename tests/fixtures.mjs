import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

export async function put(path, content) {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, content);
}

export async function makeFixtureProfile(base, { native = false, missing = false, version = '1.0.0' } = {}) {
  const profile = join(base, 'home', 'profiles', 'desktop');
  const root = join(profile, 'node_modules', 'fixture-offline-root');
  await put(join(profile, 'package.json'), JSON.stringify({ name: 'dsh-profile-desktop', private: true, dependencies: {} }, null, 2));
  await put(join(root, 'package.json'), JSON.stringify({
    name: 'fixture-offline-root', version, type: 'module',
    exports: { '.': './index.js' }, dsh: { bundle: { patch: './cordis.patch.yml' } },
    dependencies: { 'fixture-private-a': '1.0.0', ...(missing ? { 'missing-required-package': '1.0.0' } : {}) },
    peerDependencies: { '@deepseek-ai/dsh-host-peer': '^0.4.0-rc.2' },
  }, null, 2));
  await put(join(root, 'index.js'), `import { value } from 'fixture-private-a';\nexport const result = value;\nexport const fixtureVersion = '${version}';\nexport function apply() {}\n`);
  await put(join(root, 'cordis.patch.yml'), '- insert:\n    - id: fixture-offline\n      name: fixture-offline-root\n');
  await put(join(root, '.env'), 'DO_NOT_EXPORT=this-must-not-leak\n');
  await put(join(root, 'README.md'), '# private fixture\n');

  const a = join(root, 'node_modules', 'fixture-private-a');
  await put(join(a, 'package.json'), JSON.stringify({
    name: 'fixture-private-a', version: '1.0.0', type: 'module', exports: { '.': './index.js' },
    dependencies: { 'fixture-private-b': '2.0.0' },
  }));
  await put(join(a, 'index.js'), `import { suffix } from 'fixture-private-b';\nexport const value = 'offline-' + suffix;\n`);
  const b = join(a, 'node_modules', 'fixture-private-b');
  await put(join(b, 'package.json'), JSON.stringify({
    name: 'fixture-private-b', version: '2.0.0', type: 'module', exports: { '.': './index.js' },
    dependencies: { 'fixture-private-a': '1.0.0' },
  }));
  await put(join(b, 'index.js'), `export const suffix = 'ok';\n`);
  if (native) await put(join(b, 'addon.node'), Buffer.from([0, 1, 2, 3]));
  return { profile, root };
}

export async function runtimeFiles(packageDir) {
  const result = [];
  for (const name of ['install.mjs', 'install.cmd', 'install.sh', 'lib/zip.mjs', 'lib/offline.mjs', 'lib/install-cli.mjs']) {
    let data = await readFile(join(packageDir, ...name.split('/')));
    if (name.endsWith('.cmd')) data = Buffer.from(data.toString('utf8').replace(/\r?\n/g, '\r\n'));
    result.push({ name, data, mode: name.endsWith('.mjs') || name.endsWith('.sh') ? 0o100755 : 0o100644 });
  }
  return result;
}
