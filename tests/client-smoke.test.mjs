import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { runInNewContext } from 'node:vm';

const here = dirname(fileURLToPath(import.meta.url));
const source = readFileSync(join(here, '..', 'client.js'), 'utf8');

/** Minimal hook-aware React substitute. It never creates or requires a DOM. */
function makeReact() {
  const hooks = [];
  let cursor = 0;
  const reset = () => {
    cursor = 0;
  };
  const React = {
    createElement(type, props, ...children) {
      return { type, props: { ...(props || {}), children } };
    },
    Component: class Component {
      constructor(props) {
        this.props = props;
      }
    },
    useState(initial) {
      const index = cursor++;
      if (!(index in hooks)) hooks[index] = typeof initial === 'function' ? initial() : initial;
      return [hooks[index], (next) => {
        hooks[index] = typeof next === 'function' ? next(hooks[index]) : next;
      }];
    },
    useRef(initial) {
      const index = cursor++;
      if (!(index in hooks)) hooks[index] = { current: initial };
      return hooks[index];
    },
    useEffect() {
      cursor += 1;
    },
    useMemo(factory) {
      cursor += 1;
      return factory();
    },
    useCallback(callback) {
      cursor += 1;
      return callback;
    },
  };
  return { React, reset };
}

function textContent(node) {
  if (node === null || node === undefined || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textContent).join(' ');
  if (node.type === 'style') return '';
  if (node.props && typeof node.type === 'function') return textContent(node.type(node.props));
  if (node.props) return textContent(node.props.children);
  return '';
}

test('client smoke: module, localized settings section, and DOM-free first frame', async () => {
  const { React, reset } = makeReact();
  let definition = null;
  const navigator = { language: 'zh-CN', clipboard: { writeText: async () => {} } };
  let fetchHandler = async () => ({
    ok: true,
    status: 200,
    json: async () => ({
      ok: true,
      profile: 'desktop',
      dshVersion: '0.4.0-rc.2',
      outDir: 'C:/offline',
      platform: 'win32',
      arch: 'x64',
      plugins: [],
    }),
  });
  const fetch = (...args) => fetchHandler(...args);

  runInNewContext(source, {
    window: {
      __ModuleLoader__: {
        load(value) {
          definition = value;
        },
      },
    },
    navigator,
    fetch,
    console,
    AbortController,
    setTimeout,
    clearTimeout,
    document: undefined,
  });

  assert.ok(definition, 'module loader registration was called');
  assert.equal(definition.id, 'dsh-offline-export');
  const mod = definition.factory((id) => {
    if (id === 'react') return React;
    throw new Error(`unexpected require: ${id}`);
  });
  assert.equal(mod.name, 'offline-export');
  assert.deepEqual(Array.from(mod.inject), ['slots']);

  assert.equal(mod.isExportable({ name: 'registry-plugin', local: false }), true);
  assert.equal(mod.isExportable({ name: 'local-plugin', local: true, enabled: false }), true);
  assert.equal(mod.isExportable({ name: '', local: false }), false);
  assert.equal(mod.isExportable(null), false);
  assert.equal(mod.formatBytes(0), '0 B');
  assert.equal(mod.formatBytes(1536), '1.5 KB');
  assert.equal(mod.formatBytes(-1), '');

  let registered = null;
  const ctx = {
    slots: {
      inject(channel, callback) {
        assert.equal(channel, 'settings.section');
        callback();
        return () => {};
      },
      register(options, Panel) {
        registered = { options, Panel };
        return () => {};
      },
    },
    inject(services, callback) {
      assert.deepEqual(Array.from(services), ['locale']);
      callback({ get: () => undefined });
      return () => {};
    },
  };
  mod.apply(ctx);

  assert.ok(registered, 'settings section was registered');
  assert.equal(registered.options.name, 'settings.section');
  assert.equal(registered.options.id, 'offline-export');
  assert.equal(registered.options.order, 43);
  assert.equal(registered.options.locale, 'offline-export');
  assert.equal(registered.options.label(), '离线迁移');
  assert.equal(registered.options.inject().t('privacyNote'), '只迁移插件与运行依赖，不迁移账号、密钥、配置或会话。');
  const t = registered.options.inject().t;
  const legacyExtension = '.dsh' + 'pack';
  assert.match(t('dropHint'), /\.dsh-offline\.zip/);
  assert.equal(t('dropHint').includes(legacyExtension), false);
  assert.match(t('pathPlaceholder'), /plugins\.dsh-offline\.zip/);
  assert.equal(t('importIncomplete'), '导入未完成');
  assert.equal(t('downloadMissing'), '联网补齐缺失依赖');
  assert.equal(t('downloadMissingHint'), '只在当前源电脑缺包时从 DSH 配置的 npm registry 下载；不执行依赖安装脚本，不修改现有插件。目标电脑仍完全离线。关闭后可选 peer 会跳过，必需依赖缺失会报错。');
  assert.match(t('exporting'), /联网下载/);
  assert.equal(t('chooseDirectory'), '选择目录');
  assert.equal(t('openDirectory'), '打开目录');
  assert.equal(t('openExportLocation'), '打开所在目录');
  assert.equal(t('openedPath', { path: 'C:/offline' }), '已打开：C:/offline');
  assert.match(t('exportStats', {
    plugins: 1,
    packages: 2,
    files: 3,
    bytes: '1.5 KB',
    native: t('nativeYes'),
    downloaded: 0,
  }), /原生模块：是/);
  assert.match(t('exportStats', {
    plugins: 1,
    packages: 2,
    files: 3,
    bytes: '1.5 KB',
    native: t('nativeNo'),
    downloaded: 2,
  }), /原生模块：否/);
  assert.match(t('exportStats', {
    plugins: 1,
    packages: 2,
    files: 3,
    bytes: '1.5 KB',
    native: t('nativeNo'),
    downloaded: 2,
  }), /源机补齐 2/);
  assert.equal(t('downloadsDone', { count: 2 }), '已在源机补齐 2 个依赖');
  assert.equal(source.includes(legacyExtension), false);

  const defaultExportBody = mod._test.buildExportBody({
    name: '  Offline pack  ',
    version: '  1.0.0  ',
    output: '',
  }, ['dsh-a']);
  assert.deepEqual(JSON.parse(JSON.stringify(defaultExportBody)), {
    include: ['dsh-a'],
    name: 'Offline pack',
    version: '1.0.0',
    downloadMissing: true,
  });
  const offlineExportBody = mod._test.buildExportBody({
    name: 'Offline pack',
    version: '1.0.0',
    output: '  C:/offline/plugins.dsh-offline.zip  ',
    downloadMissing: false,
  }, ['dsh-a', 'dsh-b']);
  assert.deepEqual(JSON.parse(JSON.stringify(offlineExportBody)), {
    include: ['dsh-a', 'dsh-b'],
    name: 'Offline pack',
    version: '1.0.0',
    downloadMissing: false,
    output: 'C:/offline/plugins.dsh-offline.zip',
  });
  assert.deepEqual(JSON.parse(JSON.stringify(mod._test.buildOpenBody('', { select: false, create: true }))), {
    path: '',
    select: false,
    create: true,
  });
  assert.deepEqual(JSON.parse(JSON.stringify(mod._test.buildOpenBody('  C:/offline/plugins.dsh-offline.zip  ', { select: true, create: false }))), {
    path: 'C:/offline/plugins.dsh-offline.zip',
    select: true,
    create: false,
  });

  navigator.language = 'en-US';
  assert.equal(registered.options.label(), 'Offline migration');
  assert.equal(t('chooseDirectory'), 'Choose directory');
  assert.equal(t('openExportLocation'), 'Open file location');
  navigator.language = 'zh-CN';

  reset();
  const safePanel = registered.Panel();
  assert.ok(safePanel && typeof safePanel === 'object');
  const manager = safePanel.props.children[0];
  assert.ok(manager, 'error boundary wraps the manager');
  reset();
  const firstFrame = manager.type();
  const text = textContent(firstFrame);
  assert.match(text, /离线迁移/);
  assert.match(text, /正在读取插件状态/);
  assert.equal(text.includes('包内容预览'), false, 'archive preview is absent before inspection');

  const partial = {
    ok: false,
    applied: true,
    results: [
      { name: 'dsh-a', ok: true, application: 'applied' },
      { name: 'dsh-b', ok: false, application: 'failed', error: 'install failed' },
    ],
    destination: 'C:/offline/imported',
    restartRequired: true,
    warnings: [],
  };
  let request = null;
  fetchHandler = async (url, options) => {
    request = { url, options };
    return { ok: true, status: 200, json: async () => partial };
  };
  const imported = await mod._test.importArchive({ kind: 'path', path: 'C:/offline/plugins.dsh-offline.zip' }, undefined, 'a'.repeat(64));
  assert.equal(imported.ok, false, 'HTTP 200 partial import retains its result body');
  assert.equal(imported.results[1].error, 'install failed');
  assert.equal(request.url, '/offline-export/import');
  assert.deepEqual(JSON.parse(request.options.body), { path: 'C:/offline/plugins.dsh-offline.zip', apply: true, expectedSha256: 'a'.repeat(64) });

  const file = { name: 'plugins.dsh-offline.zip' };
  await mod._test.importArchive({ kind: 'file', file }, undefined, 'b'.repeat(64));
  assert.equal(request.url, `/offline-export/import?apply=1&sha256=${'b'.repeat(64)}`);
  assert.equal(request.options.headers['content-type'], 'application/zip');
  assert.equal(request.options.body, file);

  fetchHandler = async () => ({
    ok: true,
    status: 200,
    json: async () => ({ ok: false, error: 'invalid archive' }),
  });
  await assert.rejects(
    () => mod._test.importArchive({ kind: 'path', path: 'C:/offline/invalid.zip' }),
    /invalid archive/,
  );

  fetchHandler = async () => ({
    ok: false,
    status: 400,
    json: async () => partial,
  });
  await assert.rejects(
    () => mod._test.importArchive({ kind: 'path', path: 'C:/offline/plugins.dsh-offline.zip' }),
    /HTTP 400/,
    'HTTP errors still reject even when the body contains results',
  );
});
