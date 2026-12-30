import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

function cleanRegistry(value) {
  if (!value) return null;
  try {
    const url = new URL(String(value));
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    url.username = '';
    url.password = '';
    return url.href;
  } catch { return null; }
}

function errorText(error) {
  const output = `${error?.stderr ?? ''}\n${error?.stdout ?? ''}`.trim();
  return String(output || error?.message || error).slice(-6000);
}

/** 源机专用：在临时 npm 项目中解析依赖，绝不写当前 DSH profile。 */
export function createDependencyDownloader(options = {}) {
  const invocation = options.invocation;
  const registry = cleanRegistry(options.registry);
  const cache = new Map();
  let workspacePromise = null;
  let workspace = null;

  async function ensureWorkspace() {
    if (!invocation?.command) throw new Error('当前 DSH 没有可用的 pnpm 运行时，无法自动下载依赖');
    workspace = await mkdtemp(join(tmpdir(), 'dsh-offline-download-'));
    await writeFile(join(workspace, 'package.json'), `${JSON.stringify({ name: 'dsh-offline-dependency-resolver', private: true }, null, 2)}\n`);
    return workspace;
  }

  return {
    async fetchDependency({ name, range, requester }) {
      const key = `${name}@${String(range ?? '*')}`;
      if (cache.has(key)) return { ...cache.get(key), cached: true };
      const directory = await (workspacePromise ??= ensureWorkspace());
      const spec = `${name}@${String(range ?? '*')}`;
      const args = [...(invocation.args ?? []), 'add', spec, '--ignore-scripts', '--save-exact'];
      if (registry) args.push('--registry', registry);
      try {
        await execFileAsync(invocation.command, args, {
          cwd: directory,
          env: {
            ...process.env,
            ...(invocation.env ?? {}),
            PNPM_CONFIG_IGNORE_SCRIPTS: 'true',
            PNPM_CONFIG_PACKAGE_IMPORT_METHOD: 'copy',
            npm_config_ignore_scripts: 'true',
            npm_config_audit: 'false',
            npm_config_fund: 'false',
          },
          timeout: 180000,
          maxBuffer: 8 * 1024 * 1024,
          windowsHide: true,
        });
      } catch (error) {
        throw new Error(`pnpm 下载 ${spec} 失败：${errorText(error)}`);
      }
      const packageDir = join(directory, 'node_modules', ...name.split('/'));
      if (!existsSync(join(packageDir, 'package.json'))) throw new Error(`下载后仍找不到 ${name}`);
      const dir = await realpath(packageDir);
      const manifest = JSON.parse(await readFile(join(dir, 'package.json'), 'utf8'));
      const result = { dir, manifest, name, range: String(range ?? '*'), requester, downloaded: true };
      cache.set(key, result);
      return { ...result, cached: false };
    },
    async close() {
      if (workspace) await rm(workspace, { recursive: true, force: true });
      cache.clear();
    },
  };
}
