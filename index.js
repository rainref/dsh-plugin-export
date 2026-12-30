import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { copyFile, mkdir, readFile, stat } from 'node:fs/promises';
import { homedir } from 'node:os';
import { basename, dirname, extname, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  BLOCKED_REGISTRY,
  createOfflineArchive,
  defaultStoreDir,
  formatBytes,
  materializeOfflineArchive,
  nativeCompatibility,
  readOfflineArchive,
  slugify,
  verifyPackIntegrity,
} from './lib/offline.mjs';
import { createDependencyDownloader } from './lib/download.mjs';
import { openOutputPath } from './lib/open-path.mjs';

export const name = 'dsh-offline-export';
export const inject = ['tools'];

const PKG = 'dsh-offline-export';
const ROUTE = '/offline-export';
const MAX_REQUEST_BYTES = 540 * 1024 * 1024;
const selfDir = dirname(fileURLToPath(import.meta.url));

function pnpmInvocation(ctx) {
  const provided = service(ctx, 'profileContext')?.packageManager;
  if (provided?.command) return provided;
  try {
    const cli = join(process.resourcesPath, 'runtime', 'primary-runtime', 'dependencies', 'pnpm', 'bin', 'pnpm.cjs');
    if (existsSync(cli)) return { command: process.execPath, args: [cli], env: { ELECTRON_RUN_AS_NODE: '1' } };
  } catch { /* 非 Desktop */ }
  return null;
}

async function configuredRegistry(ctx) {
  try {
    const registries = await service(ctx, 'pluginManager')?.registries?.();
    return registries?.resolved ?? registries?.registry ?? null;
  } catch { return null; }
}

function service(ctx, key) {
  try { return ctx.get(key); } catch { return undefined; }
}

function profileName(ctx) {
  return process.env.DSH_PROFILE ?? service(ctx, 'profileContext')?.name ?? 'desktop';
}

function profileDirectory(ctx) {
  if (process.env.DSH_PROFILE_DIR) return process.env.DSH_PROFILE_DIR;
  return join(homedir(), '.dsh', 'profiles', profileName(ctx));
}

function dshVersion(ctx) {
  const runtime = service(ctx, 'profileContext')?.runtimeVersion;
  if (runtime) return String(runtime);
  try {
    const path = join(process.env.DSH_INSTALL_DIR, 'package.json');
    return JSON.parse(readFileSync(path, 'utf8')).version ?? null;
  } catch { return null; }
}

export async function profileState(ctx) {
  const manager = service(ctx, 'pluginManager');
  if (!manager?.listBundles) throw new Error('当前 DSH 没有 pluginManager 服务');
  const [bundles, live] = await Promise.all([
    manager.listBundles(),
    manager.listPlugins?.() ?? Promise.resolve([]),
  ]);
  const liveByEntry = new Map((live ?? []).map((row) => [row.entryId, row]));
  const plugins = [];
  for (const bundle of bundles ?? []) {
    if (bundle.availability !== 'profile' || bundle.installed === false || !bundle.name || !bundle.version) continue;
    const source = String(bundle.source ?? bundle.installTarget?.spec ?? '');
    plugins.push({
      name: bundle.name,
      version: bundle.version,
      description: String(bundle.description ?? ''),
      source,
      local: /^(?:link|file):/i.test(source),
      enabled: bundle.enabled !== false,
      rows: (bundle.rows ?? []).map((row) => ({
        patchId: row.rowId,
        moduleName: row.moduleName,
        enabled: row.entryId ? liveByEntry.get(row.entryId)?.enabled !== false : true,
      })),
    });
  }
  plugins.sort((a, b) => a.name.localeCompare(b.name));
  return {
    ok: true,
    profile: profileName(ctx),
    dshVersion: dshVersion(ctx),
    outDir: join(homedir(), '.dsh', 'plugin-exports'),
    platform: process.platform,
    arch: process.arch,
    plugins,
    stats: { total: plugins.length, local: plugins.filter((item) => item.local).length },
  };
}

function workingDirectory(ctx, exec) {
  try {
    const session = exec?.agent?.session;
    const result = session && service(ctx, 'workingDirectory')?.get?.(session);
    if (typeof result === 'string' && result) return result;
  } catch { /* 使用进程目录 */ }
  return process.cwd();
}

function uniquePath(path) {
  if (!existsSync(path)) return path;
  const extension = path.toLowerCase().endsWith('.dsh-offline.zip') ? '.dsh-offline.zip' : extname(path);
  const stem = path.slice(0, path.length - extension.length);
  for (let i = 2; i < 10000; i += 1) {
    const candidate = `${stem}-${i}${extension}`;
    if (!existsSync(candidate)) return candidate;
  }
  throw new Error('无法分配唯一输出文件名');
}

async function outputPath(ctx, exec, input, name, version) {
  const fileName = `${slugify(name)}-${slugify(version)}.dsh-offline.zip`;
  const raw = String(input ?? '').trim();
  let file;
  if (!raw) file = join(homedir(), '.dsh', 'plugin-exports', fileName);
  else {
    const absolute = isAbsolute(raw) ? raw : resolve(workingDirectory(ctx, exec), raw);
    file = absolute.toLowerCase().endsWith('.zip') ? absolute : join(absolute, fileName);
  }
  await mkdir(dirname(file), { recursive: true });
  return uniquePath(file);
}

async function archiveRuntimeFiles() {
  const names = ['install.mjs', 'install.cmd', 'install.sh', 'lib/zip.mjs', 'lib/offline.mjs', 'lib/install-cli.mjs', 'LICENSE', 'THIRD_PARTY_NOTICES.md'];
  const files = [];
  for (const name of names) {
    let data = await readFile(join(selfDir, ...name.split('/')));
    if (name.endsWith('.cmd')) data = Buffer.from(data.toString('utf8').replace(/\r?\n/g, '\r\n'));
    files.push({ name, data, mode: name.endsWith('.sh') || name.endsWith('.mjs') ? 0o100755 : 0o100644 });
  }
  return files;
}

export async function runExport(ctx, args, exec) {
  const state = await profileState(ctx);
  const include = Array.isArray(args?.include) && args.include.length ? new Set(args.include.map(String)) : null;
  const selected = state.plugins.filter((item) => !include || include.has(item.name));
  if (!selected.length) throw new Error('没有选中任何已安装插件');
  if (include) {
    const found = new Set(selected.map((item) => item.name));
    const missing = [...include].filter((item) => !found.has(item));
    if (missing.length) throw new Error(`以下插件未安装或不可导出：${missing.join('、')}`);
  }
  const packName = String(args?.name ?? '').trim() || 'DSH 离线插件包';
  const packVersion = String(args?.version ?? '').trim() || '1.0.0';
  const output = await outputPath(ctx, exec, args?.output ?? args?.outputDir, packName, packVersion);
  // 默认只在本机确实缺包时联网；下载器 lazily 创建临时目录，并在成功/失败后都清理。
  const downloader = args?.downloadMissing === false ? null : createDependencyDownloader({
    invocation: pnpmInvocation(ctx),
    registry: args?.registry ?? await configuredRegistry(ctx),
  });
  let result;
  try {
    result = await createOfflineArchive({
      name: packName,
      version: packVersion,
      profile: state.profile,
      dshVersion: state.dshVersion,
      profileDir: profileDirectory(ctx),
      roots: selected,
      fetchDependency: downloader?.fetchDependency,
      runtimeFiles: await archiveRuntimeFiles(),
      output,
    });
  } finally {
    await downloader?.close();
  }
  return {
    ok: true,
    path: result.path,
    fileName: basename(result.path),
    bytes: result.bytes,
    sha256: result.sha256,
    manifest: result.manifest,
    downloads: result.manifest.downloads ?? [],
    warnings: result.warnings,
  };
}

async function archiveInput(ctx, exec, args) {
  if (Buffer.isBuffer(args?.buffer)) return args.buffer;
  const raw = String(args?.path ?? '').trim();
  if (!raw) throw new Error('请提供离线包 path');
  const path = isAbsolute(raw) ? raw : resolve(workingDirectory(ctx, exec), raw);
  const info = await stat(path);
  if (!info.isFile() || info.size > MAX_REQUEST_BYTES) throw new Error('离线包不是文件或超过 540 MiB 请求上限');
  return readFile(path);
}

export async function inspectPack(ctx, args, exec) {
  const buffer = await archiveInput(ctx, exec, args);
  const parts = readOfflineArchive(buffer);
  verifyPackIntegrity(parts);
  const state = await profileState(ctx);
  const installed = new Map(state.plugins.map((item) => [item.name, item]));
  const plugins = parts.manifest.roots.map((root) => {
    const current = installed.get(root.name);
    return {
      name: root.name,
      version: root.version,
      status: !current ? 'missing' : current.version === root.version ? 'installed-same' : 'installed-different',
      installedVersion: current?.version ?? null,
    };
  });
  const compatibility = nativeCompatibility(parts.manifest);
  const warnings = [...(parts.manifest.warnings ?? [])];
  if (!compatibility.compatible) warnings.push(`原生模块平台不匹配：需要 ${compatibility.required.platform}/${compatibility.required.arch}。`);
  return {
    ok: true,
    manifest: parts.manifest,
    plugins,
    warnings,
    nativeCompatible: compatibility.compatible,
    compatibility,
    bytes: buffer.length,
    sha256: createHash('sha256').update(buffer).digest('hex'),
  };
}

async function backupCurrentProfile(ctx, destination) {
  const source = profileDirectory(ctx);
  const backup = join(destination, 'backups', new Date().toISOString().replace(/[:.]/g, '-'));
  let count = 0;
  for (const name of ['package.json', 'pnpm-lock.yaml', 'cordis.patch.yml', 'pnpm-workspace.yaml']) {
    if (!existsSync(join(source, name))) continue;
    await mkdir(backup, { recursive: true });
    await copyFile(join(source, name), join(backup, name));
    count += 1;
  }
  return count ? backup : null;
}

export async function importPack(ctx, args, exec) {
  // 同一份 bytes 同时用于预览和安装，避免路径内容在两次读取之间被替换。
  const buffer = await archiveInput(ctx, exec, args);
  const plan = await inspectPack(ctx, { ...args, buffer }, exec);
  if (args?.expectedSha256 && String(args.expectedSha256).toLowerCase() !== plan.sha256) {
    throw new Error('离线包 SHA-256 与预览不一致，文件可能已被替换；请重新检查');
  }
  if (args?.apply !== true) return { ok: true, applied: false, plan, results: [], destination: null, restartRequired: false, warnings: plan.warnings };
  if (!plan.nativeCompatible) throw new Error('原生模块与当前系统 / CPU 架构不兼容，已拒绝导入');
  const materialized = await materializeOfflineArchive(buffer, args?.destination ? resolve(args.destination) : defaultStoreDir());
  const manager = service(ctx, 'pluginManager');
  if (!manager?.installBundle) throw new Error('pluginManager 服务不可用');
  const backupPath = await backupCurrentProfile(ctx, materialized.destination);
  const installed = new Map(plan.plugins.map((item) => [item.name, item]));
  const results = [];
  let restartRequired = false;
  const warnings = [...plan.warnings];
  const replacements = materialized.roots.filter((root) => installed.get(root.name)?.status === 'installed-different');
  if (replacements.length) {
    // 当前 HMR manager 对任何已存在包都返回 already-installed。走同一安装器的
    // 严格离线 CLI 替换，不预先删除旧版本；此路径需要重启，而不是伪报热更新成功。
    let outcome;
    try {
      const { installWithDsh } = await import('./lib/install-cli.mjs');
      outcome = await installWithDsh({ ...materialized, roots: replacements }, { profile: profileName(ctx), capture: true });
    } catch (error) {
      outcome = {
        ok: false,
        restartRequired: false,
        results: [{ name: replacements[0].name, version: replacements[0].version, ok: false, application: 'failed', error: String(error?.message ?? error) }],
        warnings: [],
      };
    }
    results.push(...outcome.results);
    restartRequired ||= outcome.restartRequired === true;
    warnings.push(...(outcome.warnings ?? []));
    if (!outcome.ok) {
      return { ok: false, applied: true, results, destination: materialized.destination, backupPath, restartRequired, warnings };
    }
  }
  for (const root of materialized.roots) {
    if (installed.get(root.name)?.status === 'installed-same') {
      results.push({ name: root.name, version: root.version, ok: true, application: 'already-installed' });
      continue;
    }
    if (installed.get(root.name)?.status === 'installed-different') continue;
    try {
      // link: 保留随包完整依赖树；不可达 registry 是最后一道防联网保险。
      const outcome = await manager.installBundle(`link:${root.path}`, {
        enabled: true,
        saveExact: true,
        expected: { name: root.name, version: root.version },
        registry: BLOCKED_REGISTRY,
      });
      const ok = outcome.application === 'applied' || outcome.application === 'restart-required';
      if (outcome.application === 'restart-required') restartRequired = true;
      results.push({
        name: root.name,
        version: root.version,
        ok,
        application: outcome.application,
        warnings: outcome.warnings,
        error: ok ? undefined : String(outcome.error?.diagnostic ?? outcome.error?.code ?? outcome.packageResult?.output ?? '安装失败'),
      });
      if (!ok) break;
    } catch (error) {
      results.push({ name: root.name, version: root.version, ok: false, application: 'failed', error: String(error?.message ?? error) });
      break;
    }
  }
  return {
    ok: results.length === materialized.roots.length && results.every((item) => item.ok),
    applied: true,
    results,
    destination: materialized.destination,
    backupPath,
    restartRequired,
    warnings,
  };
}

function safeJson(value) {
  return JSON.parse(JSON.stringify(value));
}

function exportText(result) {
  return [
    `离线包已导出：${result.path}`,
    `大小：${formatBytes(result.bytes)}；SHA-256：${result.sha256}`,
    `插件 ${result.manifest.stats.plugins} 个，依赖包共 ${result.manifest.stats.packages} 个，文件 ${result.manifest.stats.files} 个。`,
    ...(result.downloads?.length ? [`源机已联网补齐 ${result.downloads.length} 个依赖：${result.downloads.map((item) => `${item.name}@${item.version}`).join('、')}`] : []),
    '断网电脑解压后运行 install.cmd（Windows）或 sh install.sh（macOS/Linux），然后重启 DSH。',
    ...(result.warnings.length ? ['注意：', ...result.warnings.map((item) => `- ${item}`)] : []),
  ].join('\n');
}

function inspectText(result) {
  return [
    `离线包：${result.manifest.name} ${result.manifest.version}`,
    `源环境：DSH ${result.manifest.requires.dshVersion ?? '未知'} / ${result.manifest.requires.platform} ${result.manifest.requires.arch}`,
    `内容：${result.manifest.stats.plugins} 个插件，${result.manifest.stats.packages} 个依赖包；完整性校验通过。`,
    ...result.plugins.map((item) => `- [${item.status}] ${item.name}@${item.version}${item.installedVersion ? `（本机 ${item.installedVersion}）` : ''}`),
    ...(result.warnings.length ? ['注意：', ...result.warnings.map((item) => `- ${item}`)] : []),
  ].join('\n');
}

function jsonResponse(res, code, value) {
  const body = JSON.stringify(value);
  res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  res.end(body);
}

function requestBody(req) {
  return new Promise((resolveBody, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_REQUEST_BYTES) {
        reject(new Error('请求超过 540 MiB 上限'));
        req.destroy();
      } else chunks.push(chunk);
    });
    req.on('end', () => resolveBody(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

export function apply(ctx) {
  const handler = async (req, res) => {
    try {
      const url = new URL(req.url ?? '/', 'http://dsh.local');
      const action = url.pathname.replace(/\/+$/, '').split('/').pop();
      if (req.method === 'GET' && action === 'state') return jsonResponse(res, 200, await profileState(ctx));
      if (req.method !== 'POST') return jsonResponse(res, 405, { ok: false, error: 'method_not_allowed' });
      const raw = await requestBody(req);
      const zip = String(req.headers['content-type'] ?? '').includes('application/zip');
      const body = zip ? { buffer: raw } : JSON.parse(raw.toString('utf8') || '{}');
      if (action === 'export') return jsonResponse(res, 200, await runExport(ctx, body, null));
      if (action === 'open') {
        body.path = String(body.path ?? '').trim() || join(homedir(), '.dsh', 'plugin-exports');
        return jsonResponse(res, 200, await openOutputPath(body));
      }
      if (action === 'inspect') return jsonResponse(res, 200, await inspectPack(ctx, body, null));
      if (action === 'import') {
        body.apply = zip ? url.searchParams.get('apply') === '1' : body.apply === true;
        if (zip && url.searchParams.get('sha256')) body.expectedSha256 = url.searchParams.get('sha256');
        return jsonResponse(res, 200, await importPack(ctx, body, null));
      }
      return jsonResponse(res, 404, { ok: false, error: 'not_found' });
    } catch (error) {
      ctx.logger?.warn?.(`[dsh-offline-export] ${String(error?.message ?? error)}`);
      return jsonResponse(res, 400, { ok: false, error: String(error?.message ?? error) });
    }
  };

  ctx.inject(['webServer'], (scope) => {
    scope.effect(() => scope.webServer.register({
      kind: 'prefix',
      path: ROUTE,
      handler(req, res) { void handler(req, res); },
    }));
  });

  const register = (definition) => ctx.effect(() => ctx.tools.register(definition));
  const output = (render) => ({ schema: { type: 'object', additionalProperties: true }, render: (_args, value) => [{ type: 'text', text: render(value) }] });

  register({
    name: 'offline_plugin_list',
    description: '列出当前 DSH profile 可离线迁移的已安装插件，包括注册表和本地链接插件。不访问网络。',
    parameters: { type: 'object', additionalProperties: false, properties: {} },
    output: output((value) => JSON.stringify(value, null, 2)),
    async execute() {
      try { return safeJson(await profileState(ctx)); } catch (error) { return { ok: false, error: String(error?.message ?? error) }; }
    },
  });

  register({
    name: 'offline_plugin_export',
    description: '把选中的已安装 DSH 插件及全部非 Host 运行依赖导出为自包含 .dsh-offline.zip。默认 downloadMissing=true：源机缺少依赖时从 DSH 配置的 registry 隔离下载并随包携带，禁止安装脚本且不改当前 profile；false 时跳过可选依赖、缺少必需依赖会失败。不导出账号、密钥、配置或会话。',
    parameters: {
      type: 'object', additionalProperties: false,
      properties: {
        include: { type: 'array', items: { type: 'string' }, description: '插件包名；省略或空数组表示全部。可先用 offline_plugin_list。' },
        name: { type: 'string', description: '迁移包名称。' },
        version: { type: 'string', description: '迁移包版本，默认 1.0.0。' },
        output: { type: 'string', description: '输出目录或 .zip 文件；相对路径按当前会话工作目录解析。默认 ~/.dsh/plugin-exports。' },
        downloadMissing: { type: 'boolean', description: '是否在联网源机自动下载缺失依赖，默认 true。只有实际缺包时才访问网络。' },
        registry: { type: 'string', description: '可选：自动下载使用的 npm registry；默认沿用 DSH 配置。' },
      },
    },
    output: output((value) => value.text ?? value.error ?? JSON.stringify(value)),
    timeoutMs: 600000,
    async execute(args, exec) {
      try { const result = await runExport(ctx, args ?? {}, exec); return safeJson({ ...result, text: exportText(result) }); }
      catch (error) { return { ok: false, error: String(error?.message ?? error) }; }
    },
  });

  register({
    name: 'offline_plugin_inspect',
    description: '读取并完整校验离线插件包，列出插件版本与本机差异、源 DSH 和原生模块平台要求。只读，不安装。',
    parameters: { type: 'object', additionalProperties: false, required: ['path'], properties: { path: { type: 'string', description: '.dsh-offline.zip 文件路径。' } } },
    output: output((value) => value.text ?? value.error ?? JSON.stringify(value)),
    timeoutMs: 600000,
    async execute(args, exec) {
      try { const result = await inspectPack(ctx, args ?? {}, exec); return safeJson({ ...result, text: inspectText(result) }); }
      catch (error) { return { ok: false, error: String(error?.message ?? error) }; }
    },
  });

  register({
    name: 'offline_plugin_import',
    description: '导入自包含离线插件包。默认只预览；apply=true 才校验并复制到稳定目录，再通过 DSH pluginManager 以 link: 安装。会执行第三方插件代码，只能导入可信包。同版本跳过，不同版本替换；原生模块平台不匹配会拒绝。',
    parameters: {
      type: 'object', additionalProperties: false, required: ['path'],
      properties: {
        path: { type: 'string', description: '.dsh-offline.zip 文件路径。' },
        apply: { type: 'boolean', description: 'false 仅预览；true 确认修改当前 profile。' },
        expectedSha256: { type: 'string', description: '可选：绑定先前 offline_plugin_inspect 返回的 SHA-256；不一致会拒绝导入。' },
        destination: { type: 'string', description: '稳定迁移文件保存根目录，默认 ~/.dsh/offline-packages。' },
      },
    },
    output: output((value) => value.applied ? JSON.stringify(value, null, 2) : value.plan ? inspectText(value.plan) : value.error ?? JSON.stringify(value)),
    timeoutMs: 600000,
    async execute(args, exec) {
      try { return safeJson(await importPack(ctx, args ?? {}, exec)); }
      catch (error) { return { ok: false, error: String(error?.message ?? error) }; }
    },
  });
}
