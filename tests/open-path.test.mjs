import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { openOutputPath } from '../lib/open-path.mjs';

async function workspace(t) {
  const directory = await mkdtemp(join(tmpdir(), 'dsh-open-path-test-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  return directory;
}

test('打开输出目录可按需创建，zip 输出路径会转为父目录', async (t) => {
  const base = await workspace(t);
  const calls = [];
  const opener = async (path, select) => calls.push({ path, select });
  const directory = join(base, 'nested', 'exports');
  const result = await openOutputPath({ path: directory, create: true }, opener);
  assert.equal(result.opened, 'directory');
  assert.deepEqual(calls, [{ path: directory, select: false }]);
  const zip = join(base, 'another', 'pack.zip');
  const selected = await openOutputPath({ path: zip, create: true }, opener);
  assert.equal(selected.path, dirname(zip));
  assert.equal(calls[1].path, dirname(zip));
});

test('打开导出文件位置要求文件存在且选择文件', async (t) => {
  const base = await workspace(t);
  const file = join(base, 'plugin.zip');
  await writeFile(file, 'zip');
  const calls = [];
  const result = await openOutputPath({ path: file, select: true }, async (path, select) => calls.push({ path, select }));
  assert.equal(result.opened, 'file');
  assert.deepEqual(calls, [{ path: file, select: true }]);
  await assert.rejects(openOutputPath({ path: join(base, 'missing.zip'), select: true }, async () => {}), /不存在/);
});

test('拒绝相对路径、NUL 和把目录当作文件选中', async (t) => {
  const base = await workspace(t);
  await assert.rejects(openOutputPath({ path: 'relative/path' }, async () => {}), /绝对路径/);
  await assert.rejects(openOutputPath({ path: `${base}\0bad` }, async () => {}), /绝对路径/);
  await assert.rejects(openOutputPath({ path: base, select: true }, async () => {}), /不是文件/);
});
