import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { copyFile, mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  BLOCKED_REGISTRY,
  defaultStoreDir,
  formatBytes,
  materializeOfflineDirectory,
} from './offline.mjs';

function executable(name) {
  const command = process.platform === 'win32' ? 'where.exe' : 'which';
  const result = spawnSync(command, [name], { encoding: 'utf8', windowsHide: true, timeout: 5000 });
  if (result.status !== 0) return null;
  const path = String(result.stdout ?? '').split(/\r?\n/).map((line) => line.trim()).find(Boolean);
  return path && existsSync(path) ? path : null;
}

function validProfile(value) {
  const profile = String(value ?? '');
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/.test(profile)) throw new Error('profile 只能包含字母、数字、点、下划线和连字符');
  return profile;
}

function directDesktopInvocation(executablePath) {
  if (!executablePath) return null;
  const installation = dirname(executablePath);
  const asar = join(installation, 'resources', 'app.asar');
  // 系统 Node 无法看见 ASAR 内部文件，只验证外壳；内部 cli 由 Electron 自己加载。
  if (!existsSync(executablePath) || !existsSync(asar)) return null;
  const cli = join(asar, 'dsh', 'node_modules', '@deepseek-ai', 'dsh-desktop-host', 'lib', 'cli.js');
  return {
    command: executablePath,
    args: ['--expose-internals', cli],
    env: { ELECTRON_RUN_AS_NODE: '1' },
  };
}

function resolveDshInvocation() {
  if (process.env.DSH_COMMAND && existsSync(process.env.DSH_COMMAND)) {
    return { command: process.env.DSH_COMMAND, args: [], env: {} };
  }
  const desktop = directDesktopInvocation(process.env.DSH_NODE_EXECUTABLE ?? (process.versions.electron ? process.execPath : null));
  if (desktop) return desktop;

  const onPath = executable('dsh');
  if (onPath) {
    // Desktop 随附的 dsh.cmd：绕开 shell，直接使用同一入口和运行时。
    const candidate = directDesktopInvocation(resolve(dirname(onPath), '..', '..', '..', '..', 'DeepSeek Harness.exe'));
    if (candidate) return candidate;
    return { command: onPath, args: [], env: {} };
  }

  const cli = process.env.DSH_CLI ?? (process.env.DSH_INSTALL_DIR ? join(process.env.DSH_INSTALL_DIR, 'lib', 'bin.js') : null);
  if (cli && existsSync(cli)) return { command: process.execPath, args: [cli], env: process.versions.electron ? { ELECTRON_RUN_AS_NODE: '1' } : {} };
  throw new Error('找不到 DSH。请先安装并运行 DeepSeek Harness，或设置 DSH_COMMAND / DSH_CLI 后重试。');
}

function parseArgs(argv) {
  const result = { profile: null, destination: null, dryRun: false, help: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') result.help = true;
    else if (arg === '--dry-run') result.dryRun = true;
    else if (arg === '--profile') result.profile = validProfile(argv[++i]);
    else if (arg === '--destination') result.destination = argv[++i];
    else throw new Error(`未知参数：${arg}`);
  }
  return result;
}

async function backupProfile(destination, profile) {
  const home = process.env.DSH_HOME ? resolve(process.env.DSH_HOME) : join(homedir(), '.dsh');
  const profileDir = join(home, 'profiles', profile);
  const backup = join(destination, 'backups', new Date().toISOString().replace(/[:.]/g, '-'));
  const copied = [];
  for (const name of ['package.json', 'pnpm-lock.yaml', 'cordis.patch.yml', 'pnpm-workspace.yaml']) {
    const source = join(profileDir, name);
    if (!existsSync(source)) continue;
    await mkdir(backup, { recursive: true });
    await copyFile(source, join(backup, name));
    copied.push(name);
  }
  return copied.length ? backup : null;
}

function targetProfileDirectory(profile) {
  const home = process.env.DSH_HOME ? resolve(process.env.DSH_HOME) : join(homedir(), '.dsh');
  return join(home, 'profiles', profile);
}

async function ensureBundleSelected(profile, name) {
  // Desktop 的保留 profile 在 CLI 中只运行 pnpm；补上 GUI installBundle 会做的选择。
  const directory = targetProfileDirectory(profile);
  const path = join(directory, 'package.json');
  const manifest = JSON.parse(await readFile(path, 'utf8'));
  manifest.dsh ??= {};
  manifest.dsh.profile ??= {};
  const bundles = Array.isArray(manifest.dsh.profile.bundles) ? [...manifest.dsh.profile.bundles] : [];
  if (!bundles.includes(name)) bundles.push(name);
  else return;
  manifest.dsh.profile.bundles = bundles;
  const temporary = join(directory, `.package.json.offline-${process.pid}-${Date.now()}.tmp`);
  try {
    await writeFile(temporary, `${JSON.stringify(manifest, null, 2)}\n`, { flag: 'wx' });
    await rename(temporary, path);
  } finally {
    if (existsSync(temporary)) await rm(temporary, { force: true });
  }
}

export async function installWithDsh(materialized, options = {}) {
  const invocation = resolveDshInvocation();
  const profile = validProfile(options.profile ?? materialized.manifest.profile ?? 'desktop');
  const backupPath = await backupProfile(materialized.destination, profile);
  const results = [];
  let restartRequired = false;
  for (const root of materialized.roots) {
    const args = [
      ...invocation.args,
      'plugin', '--profile', profile,
      'add', '--offline', '--ignore-scripts', `link:${root.path}`,
    ];
    const env = {
      ...process.env,
      ...invocation.env,
      PNPM_CONFIG_OFFLINE: 'true',
      PNPM_CONFIG_IGNORE_SCRIPTS: 'true',
      PNPM_CONFIG_PACKAGE_IMPORT_METHOD: 'copy',
      PNPM_CONFIG_STORE_DIR: join(materialized.destination, 'pnpm-store'),
      PNPM_CONFIG_CACHE_DIR: join(materialized.destination, 'pnpm-cache'),
      npm_config_offline: 'true',
      npm_config_ignore_scripts: 'true',
      npm_config_registry: BLOCKED_REGISTRY,
      npm_config_audit: 'false',
      npm_config_fund: 'false',
      DSH_TELEMETRY_DISABLED: '1',
    };
    const run = spawnSync(invocation.command, args, {
      env,
      stdio: options.capture ? 'pipe' : 'inherit',
      encoding: 'utf8',
      windowsHide: false,
      timeout: 600000,
      shell: process.platform === 'win32' && invocation.command.toLowerCase().endsWith('.cmd'),
    });
    const output = `${run.stdout ?? ''}${run.stderr ?? ''}`.trim();
    let ok = run.status === 0 && !run.error;
    let selectionError = null;
    if (ok) {
      try { await ensureBundleSelected(profile, root.name); }
      catch (error) { ok = false; selectionError = error; }
    }
    results.push({ name: root.name, version: root.version, ok, application: ok ? 'restart-required' : 'failed', exitCode: run.status, output: output || undefined, error: ok ? undefined : String(run.error?.message ?? selectionError?.message ?? `dsh 退出码 ${run.status}`) });
    if (!ok) break;
    // 外部 CLI 无法把改动热插入一个已经运行的 Host，明确提示重启。
    restartRequired = true;
  }
  return {
    ok: results.length === materialized.roots.length && results.every((item) => item.ok),
    applied: true,
    profile,
    destination: materialized.destination,
    backupPath,
    results,
    restartRequired,
    warnings: restartRequired ? ['安装已写入目标 profile；请完全退出并重新启动 DSH。'] : [],
  };
}

export async function runInstallerCli(argv = process.argv.slice(2)) {
  const [major, minor] = process.versions.node.split('.').map(Number);
  if (major < 22 || (major === 22 && minor < 12)) {
    throw new Error(`安装器需要 Node >=22.12.0，当前为 ${process.versions.node}；请使用 DSH 随附运行时`);
  }
  const args = parseArgs(argv);
  const source = dirname(fileURLToPath(import.meta.url)).replace(/[\\/]lib$/, '');
  if (args.help) {
    console.log('DSH 离线插件安装器\n\n用法: node install.mjs [--profile desktop] [--destination 目录] [--dry-run]\nWindows 也可双击 install.cmd；macOS/Linux 可运行 sh install.sh。');
    return { ok: true, applied: false };
  }
  const storeRoot = args.destination ? (isAbsolute(args.destination) ? args.destination : resolve(args.destination)) : defaultStoreDir();
  console.log('[1/3] 校验并复制插件及依赖…');
  const materialized = await materializeOfflineDirectory(source, storeRoot);
  console.log(`      ${materialized.manifest.stats.plugins} 个插件，${materialized.manifest.stats.packages} 个包，${formatBytes(materialized.manifest.stats.bytes)}`);
  console.log(`      稳定目录：${materialized.destination}`);
  if (args.dryRun) {
    console.log('[2/3] 已跳过安装（--dry-run）');
    console.log('[3/3] 校验完成。');
    return { ok: true, applied: false, destination: materialized.destination, manifest: materialized.manifest, roots: materialized.roots };
  }
  console.log('[2/3] 通过 DSH 本地安装（强制离线，禁止依赖脚本）…');
  const result = await installWithDsh(materialized, { profile: args.profile });
  console.log('[3/3] 安装结束。');
  for (const item of result.results) console.log(`      ${item.ok ? 'OK' : 'FAIL'} ${item.name}@${item.version}${item.error ? ` — ${item.error}` : ''}`);
  if (result.backupPath) console.log(`      原 profile 文件备份：${result.backupPath}`);
  if (!result.ok) throw new Error('安装失败；已执行项保留，profile 备份可用于人工恢复。');
  console.log('完成。请完全退出并重新启动 DSH。');
  return result;
}
