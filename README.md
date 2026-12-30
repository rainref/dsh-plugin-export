# dsh-plugin-export

将dsh插件导出为离线安装包

> 仓库：[rainref/dsh-plugin-export](https://github.com/rainref/dsh-plugin-export) · 插件包名：`dsh-offline-export` · MIT

把当前 DSH profile 中已安装的插件导出为**真正自包含**的 `.dsh-offline.zip`：插件本体、非 Host 运行依赖、依赖图、逐文件 SHA-256 和一键安装器都在包内。优先使用本机已安装依赖；只有实际缺包且开启“联网补齐”时，才在源机访问 npm。不会执行第三方打包或依赖安装脚本。

## 使用

1. 安装本插件后打开 **设置 → 离线迁移**。
2. 勾选插件（注册表安装和本地 `link:` 插件均可），填写包名和版本，点击 **导出离线包**。
   - “输出路径”旁可用 **选择目录** 打开系统原生目录选择器；**打开目录** 会显示当前输出位置（不存在时先创建）。导出完成后可用 **打开所在目录** 在文件管理器中定位生成的 ZIP。
   - **联网补齐缺失依赖**默认开启：例如 `ws` 缺少的 `bufferutil` / `utf-8-validate` 会从 DSH 配置的 registry 下载到隔离临时目录，再递归打包其依赖。
   - 下载只发生在当前源电脑，不修改当前 profile。关闭后，optional peer（如上述 `ws` 加速模块）会记录并跳过，必需依赖缺失仍会报错。
   - 导出结果的“已在源机补齐”列表和 `manifest.json` 的 `downloads` 记录实际下载版本。
3. 把 ZIP 复制到目标电脑。目标电脑需已安装兼容的 DSH；Desktop 保留 profile 至少初始化一次。
4. 在断网电脑上：
   - **Windows 一键安装**：完整解压 ZIP，双击 `install.cmd`；找不到 Node 时会使用 Desktop 自带的 Electron / pnpm。若安装位置非标准，先启动一次 DSH 让安装器识别它。
   - **macOS / Linux**：完整解压后运行 `sh install.sh`。
   - 已安装本插件时，也可在 **设置 → 离线迁移 → 检查并导入** 中选择 ZIP，核对清单后确认。
5. 外部脚本安装后完全退出并重启 DSH。插件内导入会显示热更新结果或重启要求。

只校验不安装：

```sh
node install.mjs --dry-run
```

指定 profile 和稳定存储位置：

```sh
node install.mjs --profile desktop --destination "D:\DSH-offline"
```

## 为什么断网也能装

- 导出的是本机实际运行的文件，不是 `name@version` 下载命令。
- 普通依赖、已安装 optional dependencies 和可解析 peer dependencies 会递归进入共享 `store/`；相同依赖只保存一次，循环依赖有明确图边。
- 自动下载使用 DSH 自带/注入的 pnpm，在独立临时 npm 项目中完成；始终启用 `--ignore-scripts`，成功或失败后都清理临时目录。optional peer 下载失败可跳过，必需依赖下载失败会终止并显示原因。
- 安装器校验所有 payload 的大小和 SHA-256，把实体文件复制到 `~/.dsh/offline-packages/<包 id>`，再建立依赖链接。Windows 使用 junction，不需要管理员权限。
- 通过 `link:` 让 DSH 安装永久目录；不会像 `file:` 目录那样丢弃嵌套 `node_modules`。
- 外部安装器同时传递 `--offline --ignore-scripts`，并设置 `PNPM_CONFIG_OFFLINE`、独立 store/cache、不可达 registry。即使兼容性恢复流程另起 pnpm，也继承离线环境。
- 修改前备份目标 profile 的 `package.json`、lockfile 与 patch 文件。Desktop 外部 CLI 只运行 pnpm 时，安装器会补齐 bundle 选择并原子写回。

**稳定目录不能删除。** 删除最初用于解压的目录没关系，但 `~/.dsh/offline-packages/<包 id>` 是已安装插件的实际运行位置。

## 安全与迁移边界

- 默认不迁移账号、API key、登录状态、插件配置或会话。常见 `.env`、私钥和凭据文件会被排除，外部链接和损坏链接也不会被带到包外读取；界面会列出排除警告。
- 未开启联网补齐时，缺少必需依赖或非可选的未知 peer 会停止导出。DSH / Cordis、React、Electron 等明确的 Host 能力保持外置，由目标 DSH 提供。
- 原生 `.node` / `.dll` / `.so` / `.dylib` / 可执行二进制会触发平台与 CPU 架构检查。相同 OS/架构仍可能因 Node/Electron ABI 差异需要重新构建；本插件不会在断网机上运行安装脚本伪装成已解决。
- SHA-256 检测损坏，不证明来源可信。安装 Host 插件会执行其中代码，只导入可信来源的包。
- 不执行插件的 prepack/postinstall。需要构建的插件应先在源机构建，再导出构建产物。
- 当前 ZIP 实现不支持 ZIP64/加密包，实体文件总量上限 512 MiB，HTTP 导入请求上限 540 MiB。

## Agent 工具

```json
{ "tool": "offline_plugin_list" }
{ "tool": "offline_plugin_export", "include": ["dsh-modpack"], "name": "我的离线包" }
{ "tool": "offline_plugin_export", "include": ["dsh-codex-subscription"], "downloadMissing": true }
{ "tool": "offline_plugin_inspect", "path": "C:/packs/my.dsh-offline.zip" }
{ "tool": "offline_plugin_import", "path": "C:/packs/my.dsh-offline.zip" }
```

`offline_plugin_import` 默认只预览；只有 `apply:true` 才修改当前 profile。含不同版本时会在确认后通过严格离线的 CLI 替换（不预删旧版本），并要求重启；新插件仍可由 Host 热更新。遇到首个失败即停止并保留逐条结果。

## 包结构

```text
manifest.json       插件、共享依赖节点、源 DSH/平台、统计
integrity.json      每个实体文件的 size / SHA-256 / 权限
store/p0/...        根插件与去重后的依赖包
install.mjs         跨平台 Node 安装器
install.cmd         Windows 双击入口
install.sh          POSIX 入口
lib/                安装器自身的零依赖运行代码
README.md           随包说明
```

## 开发验证

```sh
node --check index.js
node --test tests/*.test.mjs
# Desktop Windows：在隔离 DSH_HOME 中执行真实 install.cmd 端到端测试
node tests/e2e-cli.mjs
```

## License

MIT。ZIP 工具的来源见 `THIRD_PARTY_NOTICES.md`；被导出插件仍遵循各自许可证。
