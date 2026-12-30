import { createHash, randomBytes } from 'node:crypto';
import {
  cp,
  chmod,
  lstat,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  realpath,
  rename,
  rm,
  stat,
  symlink,
  writeFile,
} from 'node:fs/promises';
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { createZip, readZip } from './zip.mjs';

export const FORMAT = 'dsh-offline-plugins';
export const FORMAT_VERSION = 1;
export const BLOCKED_REGISTRY = 'http://127.0.0.1:9/';
const MAX_PATH = 24000;

export function slugify(value) {
  return String(value ?? '')
    .normalize('NFKD')
    .replace(/[^A-Za-z0-9._-]+/g, '-')
    .replace(/^[-.]+|[-.]+$/g, '')
    .slice(0, 64)
    .toLowerCase() || 'plugins';
}

export function formatBytes(value) {
  const n = Number(value) || 0;
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KiB`;
  return `${(n / 1024 / 1024).toFixed(2)} MiB`;
}

export function defaultStoreDir() {
  return join(homedir(), '.dsh', 'offline-packages');
}

function sha256(data) {
  return createHash('sha256').update(data).digest('hex');
}

function safeRelative(path) {
  return typeof path === 'string' && path.length > 0 && path.length <= MAX_PATH
    && !path.includes('\\') && !path.includes('\0') && !path.startsWith('/')
    && !/^[A-Za-z]:/.test(path) && !path.split('/').some((part) => !part || part === '.' || part === '..');
}

function inside(root, candidate) {
  const rel = relative(root, candidate);
  return rel === '' || (!rel.startsWith(`..${sep}`) && rel !== '..' && !isAbsolute(rel));
}

function validPackageName(name) {
  if (typeof name !== 'string' || !name.length || name.length > 214 || name.includes('\\') || name.includes('\0')) return false;
  const scoped = name.startsWith('@');
  const parts = scoped ? name.slice(1).split('/') : [name];
  if (parts.length > 2 || (scoped && parts.length !== 2)) return false;
  return parts.every((part) => part !== '.' && part !== '..' && /^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(part));
}

async function readJson(path) {
  return JSON.parse(await readFile(path, 'utf8'));
}

function readJsonSync(path) {
  return JSON.parse(readFileSync(path, 'utf8'));
}

function packageDirFromProfile(profileDir, name) {
  return join(profileDir, 'node_modules', ...name.split('/'));
}

/** Node 的最近 node_modules 查找；直接读 package.json，不受 exports 限制。 */
export function findInstalledPackage(fromDir, name) {
  let cursor = fromDir;
  for (let i = 0; i < 80; i += 1) {
    const candidate = join(cursor, 'node_modules', ...name.split('/'));
    const manifest = join(candidate, 'package.json');
    if (existsSync(manifest)) {
      try {
        const real = realpathSync(candidate);
        const json = readJsonSync(manifest);
        if (json.name === name || json.name) return { dir: real, manifest: readJsonSync(join(real, 'package.json')) };
      } catch {
        return null;
      }
    }
    const parent = dirname(cursor);
    if (parent === cursor) break;
    cursor = parent;
  }
  return null;
}

function dependencyRanges(manifest) {
  const dependencies = { ...(manifest.dependencies ?? {}) };
  const optional = { ...(manifest.optionalDependencies ?? {}) };
  const peers = { ...(manifest.peerDependencies ?? {}) };
  const optionalPeers = new Set(Object.keys(peers).filter((name) => manifest.peerDependenciesMeta?.[name]?.optional === true));
  const names = new Set([...Object.keys(dependencies), ...Object.keys(optional), ...Object.keys(peers)]);
  return { dependencies, optional, peers, optionalPeers, names: [...names].sort() };
}

const HOST_PEER_NAMES = new Set(['react', 'react-dom', 'electron']);

function sensitiveName(name) {
  const lower = name.toLowerCase();
  return lower === '.env' || lower.startsWith('.env.') || lower === 'id_rsa' || lower === 'id_ed25519'
    || lower === 'credentials.json' || lower === 'credentials.toml' || lower === 'secrets.json'
    || lower.endsWith('_rsa') || lower.endsWith('.pem') || lower.endsWith('.p12') || lower.endsWith('.pfx');
}

async function copyPackageFiles(source, destination, excluded) {
  const sourceReal = await realpath(source);
  await cp(sourceReal, destination, {
    recursive: true,
    dereference: true,
    verbatimSymlinks: false,
    filter(sourcePath) {
      if (sourcePath === sourceReal) return true;
      const rel = relative(sourceReal, sourcePath);
      const parts = rel.split(sep);
      const base = parts.at(-1) ?? '';
      if (parts.includes('node_modules') || parts.includes('.git') || parts.includes('.svn')) return false;
      if (base === '.DS_Store' || base === '.cache' || sensitiveName(base)) {
        excluded.push(rel.split(sep).join('/'));
        return false;
      }
      try {
        const real = realpathSync(sourcePath);
        if (!inside(sourceReal, real)) {
          excluded.push(`${rel.split(sep).join('/')} (external symlink)`);
          return false;
        }
      } catch {
        excluded.push(`${rel.split(sep).join('/')} (broken symlink)`);
        return false;
      }
      return true;
    },
  });
}

async function walkFiles(root) {
  const result = [];
  async function visit(directory) {
    const entries = await readdir(directory, { withFileTypes: true });
    entries.sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      const path = join(directory, entry.name);
      if (entry.isDirectory()) await visit(path);
      else if (entry.isFile()) result.push(path);
      else if (entry.isSymbolicLink()) {
        // cp(dereference:true) 后通常没有链接；安装器稍后会创建依赖链接，校验只处理实体文件。
        const info = await stat(path);
        if (info.isFile()) result.push(path);
      }
    }
  }
  if (existsSync(root)) await visit(root);
  return result;
}

function nativeFile(path) {
  return /\.(?:node|dll|so(?:\.\d+)*|dylib|exe)$/i.test(path);
}

function detectInstallRoot() {
  const dir = process.env.DSH_INSTALL_DIR;
  if (!dir) return null;
  try {
    return resolve(dir, '..', '..', '..');
  } catch {
    return null;
  }
}

export function validateManifest(value) {
  if (!value || value.format !== FORMAT || value.formatVersion !== FORMAT_VERSION) {
    throw new Error('不是受支持的 DSH 离线插件包（formatVersion=1）');
  }
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{2,159}$/.test(value.id ?? '')) throw new Error('迁移包 id 非法');
  if (!Array.isArray(value.nodes) || !value.nodes.length || value.nodes.length > 10000) throw new Error('迁移包依赖节点为空或过多');
  if (!Array.isArray(value.roots) || !value.roots.length) throw new Error('迁移包没有根插件');
  const ids = new Set();
  for (const node of value.nodes) {
    if (!/^p\d{1,7}$/.test(node.id ?? '') || ids.has(node.id)) throw new Error('依赖节点 id 非法或重复');
    if (!validPackageName(node.name) || typeof node.version !== 'string') throw new Error('依赖节点缺少有效名称或版本');
    if (!node.dependencies || typeof node.dependencies !== 'object' || Array.isArray(node.dependencies)) throw new Error('依赖图非法');
    ids.add(node.id);
  }
  for (const node of value.nodes) {
    for (const [name, id] of Object.entries(node.dependencies)) {
      if (validPackageName(name) && ids.has(id)) continue;
      throw new Error(`依赖图引用无效：${name} -> ${id}`);
    }
  }
  const rootIds = new Set();
  for (const root of value.roots) {
    if (!validPackageName(root.name) || typeof root.version !== 'string' || !ids.has(root.rootId) || rootIds.has(root.name)) {
      throw new Error('根插件记录非法或重复');
    }
    rootIds.add(root.name);
  }
  return value;
}

export function validateIntegrity(value) {
  if (!value || value.algorithm !== 'sha256' || !Array.isArray(value.files) || !value.files.length) {
    throw new Error('迁移包缺少 SHA-256 完整性清单');
  }
  const paths = new Set();
  for (const file of value.files) {
    if (!safeRelative(file.path) || !file.path.startsWith('store/') || paths.has(file.path)) throw new Error(`完整性清单路径非法或重复：${file.path}`);
    if (!/^[a-f0-9]{64}$/.test(file.sha256 ?? '') || !Number.isSafeInteger(file.size) || file.size < 0) {
      throw new Error(`完整性记录非法：${file.path}`);
    }
    paths.add(file.path);
  }
  return value;
}

export function nativeCompatibility(manifest, platform = process.platform, arch = process.arch) {
  const native = manifest?.stats?.native === true;
  return {
    native,
    compatible: !native || (manifest.requires?.platform === platform && manifest.requires?.arch === arch),
    required: native ? { platform: manifest.requires?.platform, arch: manifest.requires?.arch } : null,
    actual: { platform, arch },
  };
}

export async function createOfflineArchive(options) {
  const {
    name = 'DSH offline plugins', version = '1.0.0', profile = 'desktop', profileDir,
    roots, runtimeFiles = [], output, installRoot = detectInstallRoot(), dshVersion = null, fetchDependency = null,
  } = options;
  if (!profileDir || !Array.isArray(roots) || !roots.length) throw new Error('没有可导出的根插件');
  const createdAt = new Date().toISOString();
  const id = `${slugify(name)}-${slugify(version)}-${createdAt.replace(/\D/g, '').slice(0, 14)}-${randomBytes(3).toString('hex')}`;
  const staging = await mkdtemp(join(tmpdir(), 'dsh-offline-export-'));
  const warnings = [];
  const downloads = [];
  try {
    const store = join(staging, 'store');
    await mkdir(store, { recursive: true });
    const nodes = [];
    const bySource = new Map();
    let sequence = 0;

    async function addPackage(sourceDirectory, downloaded = false) {
      const source = await realpath(sourceDirectory);
      const known = bySource.get(source);
      if (known) return known;
      const nodeId = `p${sequence++}`;
      bySource.set(source, nodeId);
      const destination = join(store, nodeId);
      const excluded = [];
      await copyPackageFiles(source, destination, excluded);
      const manifest = await readJson(join(destination, 'package.json'));
      if (!manifest.name || !manifest.version) throw new Error(`${source} 不是有效 npm 包`);
      const node = { id: nodeId, name: manifest.name, version: manifest.version, dependencies: {}, hostDependencies: [], optionalMissing: [], excluded };
      if (downloaded) node.acquired = 'registry';
      nodes.push(node);
      const ranges = dependencyRanges(manifest);
      for (const dependencyName of ranges.names) {
        const range = ranges.dependencies[dependencyName] ?? ranges.optional[dependencyName] ?? ranges.peers[dependencyName];
        let found = findInstalledPackage(source, dependencyName);
        const knownHostPeer = dependencyName in ranges.peers && (HOST_PEER_NAMES.has(dependencyName) || /^@deepseek-ai\//.test(dependencyName));
        const isOptional = dependencyName in ranges.optional
          || (!(dependencyName in ranges.dependencies) && ranges.optionalPeers.has(dependencyName));
        if (!found && fetchDependency && !knownHostPeer && !/^@deepseek-ai\/(?:dsh|cordis)/.test(dependencyName)) {
          try {
            const downloadedPackage = await fetchDependency({ name: dependencyName, range: String(range ?? '*'), requester: manifest.name });
            found = { dir: downloadedPackage.dir, manifest: downloadedPackage.manifest, downloaded: true };
            if (!downloadedPackage.cached) {
              downloads.push({
                name: dependencyName,
                packageName: found.manifest.name,
                version: found.manifest.version,
                range: String(range ?? '*'),
                requester: manifest.name,
              });
            }
          } catch (error) {
            if (isOptional) {
              node.optionalMissing.push({ name: dependencyName, range: String(range ?? '*') });
              warnings.push(`${manifest.name} 的可选依赖 ${dependencyName} 自动下载失败，已跳过：${String(error?.message ?? error)}`);
              continue;
            }
            throw new Error(`无法补齐 ${manifest.name} 的依赖 ${dependencyName}@${String(range)}：${String(error?.message ?? error)}`);
          }
        }
        if (!found) {
          if (isOptional) {
            node.optionalMissing.push({ name: dependencyName, range: String(range ?? '*') });
            continue;
          }
          if (knownHostPeer || /^@deepseek-ai\/(?:dsh|cordis)/.test(dependencyName)) {
            node.hostDependencies.push({ name: dependencyName, range: String(range ?? '*'), unresolved: true });
            continue;
          }
          throw new Error(`${manifest.name} 缺少必需依赖或未解析的 peer ${dependencyName}@${String(range)}；为保证自包含，已停止导出`);
        }
        if (found.manifest.name !== dependencyName && !String(range ?? '').startsWith('npm:')) {
          throw new Error(`${manifest.name} 的依赖 ${dependencyName} 实际解析成了 ${found.manifest.name}，已停止导出`);
        }
        if (installRoot && inside(installRoot, found.dir)) {
          node.hostDependencies.push({ name: dependencyName, range: String(range ?? '*'), version: found.manifest.version });
          continue;
        }
        node.dependencies[dependencyName] = await addPackage(found.dir, found.downloaded === true);
      }
      return nodeId;
    }

    const manifestRoots = [];
    for (const selected of roots) {
      const rootDir = packageDirFromProfile(profileDir, selected.name);
      if (!existsSync(join(rootDir, 'package.json'))) throw new Error(`找不到已安装插件：${selected.name}`);
      const rootId = await addPackage(rootDir);
      const node = nodes.find((item) => item.id === rootId);
      if (node.name !== selected.name || (selected.version && node.version !== selected.version)) {
        throw new Error(`插件 ${selected.name} 的版本在导出期间发生变化，请刷新后重试`);
      }
      if (node.excluded.length) warnings.push(`${selected.name} 排除了 ${node.excluded.length} 个配置/凭据/外部链接文件。`);
      manifestRoots.push({
        name: node.name,
        version: node.version,
        description: String(selected.description ?? ''),
        enabled: selected.enabled !== false,
        rootId,
      });
    }

    const files = [];
    const integrityFiles = [];
    let totalBytes = 0;
    let native = false;
    const nativeNodes = new Set();
    for (const path of await walkFiles(store)) {
      const pathInArchive = relative(staging, path).split(sep).join('/');
      if (!safeRelative(pathInArchive)) throw new Error(`无法打包路径：${pathInArchive}`);
      const data = await readFile(path);
      const info = await stat(path);
      const mode = info.mode & 0o777;
      const item = { path: pathInArchive, size: data.length, sha256: sha256(data), mode };
      integrityFiles.push(item);
      files.push({ name: pathInArchive, data, mode: 0o100000 | mode });
      totalBytes += data.length;
      if (nativeFile(path)) {
        native = true;
        nativeNodes.add(pathInArchive.split('/')[1]);
      }
    }
    if (!integrityFiles.length) throw new Error('没有收集到插件文件');

    for (const node of nodes.filter((item) => item.acquired === 'registry' && !nativeNodes.has(item.id))) {
      const downloadedManifest = await readJson(join(store, node.id, 'package.json'));
      const scripts = downloadedManifest.scripts ?? {};
      if (scripts.preinstall || scripts.install || scripts.postinstall) {
        node.buildWarning = true;
        warnings.push(`${node.name}@${node.version} 已下载，但含安装/构建脚本且未发现预编译二进制；已禁止脚本，若它要求本地编译，相关功能可能不可用。`);
      }
    }

    const manifest = validateManifest({
      format: FORMAT,
      formatVersion: FORMAT_VERSION,
      id,
      name: String(name),
      version: String(version),
      createdAt,
      profile: String(profile || 'desktop'),
      requires: {
        dshVersion: dshVersion ?? process.env.DSH_VERSION ?? null,
        platform: process.platform,
        arch: process.arch,
        node: process.version,
        nodeAbi: process.versions.modules ?? null,
      },
      roots: manifestRoots,
      nodes,
      stats: {
        plugins: manifestRoots.length,
        packages: nodes.length,
        files: files.length,
        bytes: totalBytes,
        native,
        downloaded: downloads.length,
        buildWarnings: nodes.filter((node) => node.buildWarning === true).length,
        optionalMissing: nodes.reduce((count, node) => count + node.optionalMissing.length, 0),
      },
      downloads,
      warnings,
    });
    const integrity = validateIntegrity({ algorithm: 'sha256', files: integrityFiles });
    const allFiles = [
      { name: 'README.md', data: renderPackReadme(manifest) },
      { name: 'manifest.json', data: `${JSON.stringify(manifest, null, 2)}\n` },
      { name: 'integrity.json', data: `${JSON.stringify(integrity, null, 2)}\n` },
      ...runtimeFiles,
      ...files,
    ];
    const archive = createZip(allFiles, { mtime: new Date(createdAt) });
    const temporaryOutput = `${output}.tmp-${process.pid}-${randomBytes(3).toString('hex')}`;
    try {
      await writeFile(temporaryOutput, archive, { flag: 'wx' });
      await rename(temporaryOutput, output);
    } finally {
      await rm(temporaryOutput, { force: true });
    }
    return { manifest, integrity, bytes: archive.length, sha256: sha256(archive), path: output, warnings };
  } finally {
    await rm(staging, { recursive: true, force: true });
  }
}

export function renderPackReadme(manifest) {
  return `# ${manifest.name}\n\n` +
    `自包含 DSH 离线插件包，版本 ${manifest.version}，导出于 ${manifest.createdAt}。\n\n` +
    `包含 ${manifest.stats.plugins} 个插件、${manifest.stats.packages} 个包、${manifest.stats.files} 个实体文件（${formatBytes(manifest.stats.bytes)}）。\n\n` +
    '## 一键安装\n\n' +
    '1. 将整个 ZIP 解压到一个普通目录。\n' +
    '2. Windows：双击 `install.cmd`。macOS / Linux：在终端运行 `sh install.sh`。\n' +
    `3. 默认安装到 profile \`${manifest.profile}\`；可执行 \`node install.mjs --profile 其他名称\`。\n` +
    '4. 完全退出并重新启动 DSH。\n\n' +
    '安装器只使用目标电脑已有的 DSH / Node 运行时，不访问 npm。插件与依赖会复制到 `~/.dsh/offline-packages/<包 id>`，然后以 `link:` 安装；不要删除这个稳定目录。\n\n' +
    '先校验不安装：`node install.mjs --dry-run`。指定迁移文件保存位置：`node install.mjs --destination "D:\\DSH-offline"`。\n\n' +
    `导出环境：DSH ${manifest.requires.dshVersion ?? '未知'}，${manifest.requires.platform}/${manifest.requires.arch}，Node ${manifest.requires.node}。\n\n` +
    (manifest.stats.native ? '**此包含原生模块，只能安装到相同操作系统和 CPU 架构；Node/Electron ABI 差异仍可能需要重新构建。**\n\n' : '未检测到原生二进制；目标插件自身的 DSH engines 声明仍会在安装时检查。\n\n') +
    '只迁移插件代码与运行依赖，不迁移账号、密钥、插件配置或会话。SHA-256 用于检测损坏；它不能代替对包来源的信任。安装会执行 DSH 插件代码，但包管理阶段禁止依赖安装脚本。\n';
}

function readPackParts(files) {
  const manifest = validateManifest(JSON.parse(files.get('manifest.json')?.toString('utf8') ?? 'null'));
  const integrity = validateIntegrity(JSON.parse(files.get('integrity.json')?.toString('utf8') ?? 'null'));
  const listed = new Set(integrity.files.map((item) => item.path));
  for (const name of files.keys()) {
    if (name.startsWith('store/') && !listed.has(name)) throw new Error(`压缩包包含未登记的文件：${name}`);
  }
  for (const item of integrity.files) if (!files.has(item.path)) throw new Error(`压缩包缺少文件：${item.path}`);
  return { manifest, integrity };
}

export function readOfflineArchive(buffer) {
  const files = readZip(buffer);
  return { files, ...readPackParts(files) };
}

export function verifyPackIntegrity(parts) {
  for (const item of parts.integrity.files) {
    const data = parts.files.get(item.path);
    if (!data || data.length !== item.size || sha256(data) !== item.sha256) {
      throw new Error(`文件完整性校验失败：${item.path}`);
    }
  }
  return { ok: true, files: parts.integrity.files.length };
}

async function verifyPayload(item, data) {
  if (data.length !== item.size || sha256(data) !== item.sha256) throw new Error(`文件完整性校验失败：${item.path}`);
}

export async function materializeGraph(destination, manifest) {
  const nodes = new Map(manifest.nodes.map((node) => [node.id, node]));
  for (const node of manifest.nodes) {
    const packagePath = join(destination, 'store', node.id);
    for (const [dependencyName, dependencyId] of Object.entries(node.dependencies)) {
      if (!nodes.has(dependencyId)) throw new Error(`缺少依赖节点 ${dependencyId}`);
      if (!validPackageName(dependencyName)) throw new Error(`非法依赖名称：${dependencyName}`);
      const target = join(destination, 'store', dependencyId);
      const link = join(packagePath, 'node_modules', ...dependencyName.split('/'));
      if (!inside(packagePath, link) || !inside(join(destination, 'store'), target)) throw new Error(`依赖链接越过目标目录：${dependencyName}`);
      await mkdir(dirname(link), { recursive: true });
      try {
        const existing = await lstat(link);
        if (existing.isSymbolicLink() || existing.isDirectory()) {
          const actual = await realpath(link);
          if (actual === await realpath(target)) continue;
        }
        throw new Error(`依赖路径已被其他内容占用：${link}`);
      } catch (error) {
        if (error?.code !== 'ENOENT') throw error;
      }
      if (process.platform === 'win32') await symlink(target, link, 'junction');
      else await symlink(relative(dirname(link), target), link, 'dir');
    }
  }
}

async function verifyExisting(destination, integrity) {
  for (const item of integrity.files) {
    const data = await readFile(join(destination, ...item.path.split('/')));
    await verifyPayload(item, data);
  }
}

async function materializePack(parts, storeRoot) {
  const { manifest, integrity, files } = parts;
  const compatibility = nativeCompatibility(manifest);
  if (!compatibility.compatible) {
    throw new Error(`此包含原生模块，仅支持 ${compatibility.required.platform}/${compatibility.required.arch}；当前为 ${process.platform}/${process.arch}`);
  }
  await mkdir(storeRoot, { recursive: true });
  const destination = join(storeRoot, manifest.id);
  if (existsSync(destination)) {
    await verifyExisting(destination, integrity);
    await materializeGraph(destination, manifest);
    return { manifest, destination, reused: true, roots: rootPaths(destination, manifest) };
  }
  const temporary = await mkdtemp(join(storeRoot, `.${manifest.id}-`));
  try {
    for (const item of integrity.files) {
      const data = files.get(item.path);
      await verifyPayload(item, data);
      const output = join(temporary, ...item.path.split('/'));
      if (!inside(temporary, output)) throw new Error(`非法输出路径：${item.path}`);
      await mkdir(dirname(output), { recursive: true });
      await writeFile(output, data, { flag: 'wx', mode: item.mode });
      if (process.platform !== 'win32' && item.mode !== 0o644) await chmod(output, item.mode);
    }
    await writeFile(join(temporary, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
    await writeFile(join(temporary, 'integrity.json'), `${JSON.stringify(integrity, null, 2)}\n`);
    await rename(temporary, destination);
    try {
      // Windows junction 保存绝对目标；必须等目录获得最终名称后再建链接。
      await materializeGraph(destination, manifest);
    } catch (error) {
      await rm(destination, { recursive: true, force: true });
      throw error;
    }
    return { manifest, destination, reused: false, roots: rootPaths(destination, manifest) };
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
}

function rootPaths(destination, manifest) {
  return manifest.roots.map((root) => ({ ...root, path: join(destination, 'store', root.rootId) }));
}

export async function materializeOfflineArchive(buffer, storeRoot = defaultStoreDir()) {
  return materializePack(readOfflineArchive(buffer), storeRoot);
}

export async function readOfflineDirectory(sourceDirectory) {
  const source = resolve(sourceDirectory);
  const manifest = validateManifest(await readJson(join(source, 'manifest.json')));
  const integrity = validateIntegrity(await readJson(join(source, 'integrity.json')));
  const files = new Map();
  for (const item of integrity.files) {
    const path = join(source, ...item.path.split('/'));
    if (!inside(source, path)) throw new Error(`非法输入路径：${item.path}`);
    files.set(item.path, await readFile(path));
  }
  files.set('manifest.json', Buffer.from(`${JSON.stringify(manifest, null, 2)}\n`));
  files.set('integrity.json', Buffer.from(`${JSON.stringify(integrity, null, 2)}\n`));
  return { files, manifest, integrity };
}

export async function materializeOfflineDirectory(sourceDirectory, storeRoot = defaultStoreDir()) {
  return materializePack(await readOfflineDirectory(sourceDirectory), storeRoot);
}
