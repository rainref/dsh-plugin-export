#!/usr/bin/env node
import { runInstallerCli } from './lib/install-cli.mjs';

try {
  const result = await runInstallerCli();
  if (!result.ok) process.exitCode = 1;
} catch (error) {
  console.error(`离线安装失败：${String(error?.message ?? error)}`);
  process.exitCode = 1;
}
