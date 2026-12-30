import { spawn } from 'node:child_process';
import { mkdir, stat } from 'node:fs/promises';
import { dirname, isAbsolute, resolve } from 'node:path';

async function systemOpen(path, select) {
  if (process.versions.electron) {
    let electron = null;
    try { electron = await import('electron'); } catch { /* 使用系统命令 */ }
    if (select && electron?.shell?.showItemInFolder) {
      electron.shell.showItemInFolder(path);
      return;
    }
    if (!select && electron?.shell?.openPath) {
      const error = await electron.shell.openPath(path);
      if (error) throw new Error(error);
      return;
    }
  }
  const [command, args] = process.platform === 'win32'
    ? ['explorer.exe', [select ? `/select,${path}` : path]]
    : process.platform === 'darwin'
      ? ['open', [...(select ? ['-R'] : []), path]]
      : ['xdg-open', [select ? dirname(path) : path]];
  await new Promise((resolveOpen, reject) => {
    const child = spawn(command, args, { detached: true, stdio: 'ignore', windowsHide: false });
    child.once('error', reject);
    child.once('spawn', () => {
      child.unref();
      resolveOpen();
    });
  });
}

export async function openOutputPath(options, opener = systemOpen) {
  const raw = String(options?.path ?? '').trim();
  if (!raw || raw.includes('\0') || raw.length > 32767 || !isAbsolute(raw)) throw new Error('请提供有效的绝对路径');
  const select = options?.select === true;
  let path = resolve(raw);
  // 输出框允许填写 .zip 文件；“打开输出目录”应打开其父目录，而不是创建同名目录。
  if (!select && options?.create === true && /\.zip$/i.test(path)) path = dirname(path);
  if (options?.create === true && !select) await mkdir(path, { recursive: true });
  let info;
  try { info = await stat(path); }
  catch (error) {
    if (error?.code === 'ENOENT') throw new Error(select ? '导出文件不存在' : '输出目录不存在');
    throw error;
  }
  if (select && !info.isFile()) throw new Error('导出文件不存在或不是文件');
  if (!select && !info.isDirectory()) throw new Error('输出位置不是目录');
  await opener(path, select);
  return { ok: true, path, opened: select ? 'file' : 'directory' };
}
