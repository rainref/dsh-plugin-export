/**
 * dsh-offline-export browser client.
 *
 * A single-column settings page for exporting installed plugins as an offline
 * archive and explicitly inspecting an archive before importing it. The Host
 * owns archive creation, validation, and profile changes.
 */
window.__ModuleLoader__.load({
  id: 'dsh-offline-export',
  factory(require) {
    const React = require('react');
    const h = React.createElement;

    const NS = 'offline-export';
    const API = '/offline-export';

    const zh = {
      tab: '离线迁移',
      title: '离线迁移',
      lead: '选择已安装的插件并导出离线包；换机后先检查包内容与环境，再由你确认导入。',
      privacyNote: '只迁移插件与运行依赖，不迁移账号、密钥、配置或会话。',
      refresh: '刷新',
      loadingState: '正在读取插件状态…',
      stateFailed: '读取插件状态失败：',
      retry: '重试',
      unknown: '—',
      statusLine: '{profile} · DSH {dsh} · {platform}/{arch}',
      outputDir: '默认输出目录',
      statsLine: '{total} 个插件 · 已选 {selected} · {local} 个本机链接',
      exportTitle: '导出离线包',
      exportLead: '所有列出的插件都可导出，本机链接插件也会包含在包内。',
      pluginsLabel: '选择插件',
      selectAll: '全选',
      clearSelection: '清空选择',
      noPlugins: '当前 profile 没有可显示的第三方插件。',
      localTag: '本机链接',
      disabledTag: '未启用',
      includePlugin: '导出 {name}',
      fieldName: '包名称',
      fieldVersion: '包版本',
      fieldOutput: '输出路径（可选）',
      chooseDirectory: '选择目录',
      pickingDirectory: '正在选择…',
      openDirectory: '打开目录',
      openExportLocation: '打开所在目录',
      openingDirectory: '正在打开…',
      pickDirectoryFailed: '选择目录失败：',
      directoryPickerUnavailable: '当前环境不支持系统目录选择。',
      openDirectoryFailed: '打开目录失败：',
      openedPath: '已打开：{path}',
      namePlaceholder: '我的 DSH 离线包',
      outputHint: '留空则使用上方默认输出目录。',
      defaultName: 'DSH 离线迁移包',
      exportAction: '导出离线包',
      exporting: '正在打包，启用补齐时可能联网下载缺失依赖，请稍候…',
      downloadMissing: '联网补齐缺失依赖',
      downloadMissingHint: '只在当前源电脑缺包时从 DSH 配置的 npm registry 下载；不执行依赖安装脚本，不修改现有插件。目标电脑仍完全离线。关闭后可选 peer 会跳过，必需依赖缺失会报错。',
      selectOne: '请至少选择一个插件。',
      requiredFields: '请填写包名称和版本。',
      exportFailed: '导出失败：',
      exportDone: '导出完成',
      fileName: '文件名',
      filePath: '导出路径',
      fileSize: '大小',
      sha256: 'SHA-256',
      copyPath: '复制路径',
      copyHash: '复制哈希',
      copied: '已复制',
      copyFailed: '复制失败，请手动选择文本复制。',
      warnings: '警告与提示',
      exportStats: '{plugins} 个插件 · {packages} 个依赖包 · {files} 个文件 · {bytes} · 原生模块：{native} · 源机补齐 {downloaded}',
      downloadsDone: '已在源机补齐 {count} 个依赖',
      nativeYes: '是',
      nativeNo: '否',
      exportTarget: '目标环境：DSH {dsh} · {platform}/{arch}',
      importTitle: '检查并导入',
      importLead: '选择本机 zip 文件，或填写 DSH 主机上的包路径。检查成功后才可确认导入。',
      dropHere: '把离线包拖到这里',
      dropHint: '支持 .dsh-offline.zip 和 .zip；不会自动导入。',
      chooseFile: '选择 zip 文件',
      selectedFile: '已选文件',
      orPath: '或使用主机路径',
      pathLabel: 'DSH 主机上的离线包路径',
      pathPlaceholder: '例如 C:\\Users\\me\\Desktop\\plugins.dsh-offline.zip',
      inspectAction: '检查离线包',
      inspecting: '正在读取清单并检查运行环境…',
      needArchive: '请先选择 zip 文件或填写主机路径。',
      inspectFailed: '检查失败：',
      clear: '清除',
      previewTitle: '包内容预览',
      packageName: '包名称',
      packageVersion: '包版本',
      sourceDsh: '源 DSH',
      sourcePlatform: '源平台',
      fileCount: '文件数',
      packageStats: '内容统计',
      pluginStatus: '逐插件状态',
      statusMissing: '未安装',
      statusSame: '已装同版本',
      statusDifferent: '已装不同版本',
      statusUnknown: '未知状态',
      installedVersion: '当前版本 {version}',
      nativeBlocked: '包内原生模块与当前平台或架构不兼容，已禁止导入。请在匹配的环境中使用此包。',
      confirmImport: '确认导入',
      importing: '正在安装插件与运行依赖，请勿关闭页面…',
      importFailed: '导入失败：',
      importIncomplete: '导入未完成',
      importDone: '导入完成',
      importNothing: '没有需要变更的插件。',
      destination: '安装位置',
      restartRequired: '部分改动需要重启 DSH 后才会全部生效。',
      results: '导入结果',
      resultOk: '成功',
      resultFailed: '失败',
      noResults: '没有逐插件结果。',
      crashTitle: '离线迁移页面渲染出错',
      crashHint: '请关闭设置后重新打开；详细错误已写入控制台。',
    };

    const en = {
      tab: 'Offline migration',
      title: 'Offline migration',
      lead: 'Export installed plugins as an offline archive, then inspect its contents and environment before confirming an import.',
      privacyNote: 'Only plugins and runtime dependencies are migrated. Accounts, secrets, configuration, and sessions are never migrated.',
      refresh: 'Refresh',
      loadingState: 'Reading plugin state…',
      stateFailed: 'Cannot read plugin state: ',
      retry: 'Retry',
      unknown: '—',
      statusLine: '{profile} · DSH {dsh} · {platform}/{arch}',
      outputDir: 'Default output directory',
      statsLine: '{total} plugins · {selected} selected · {local} local links',
      exportTitle: 'Export offline archive',
      exportLead: 'Every listed plugin can be exported, including plugins linked from this machine.',
      pluginsLabel: 'Select plugins',
      selectAll: 'Select all',
      clearSelection: 'Clear selection',
      noPlugins: 'This profile has no third-party plugins to display.',
      localTag: 'local link',
      disabledTag: 'disabled',
      includePlugin: 'Export {name}',
      fieldName: 'Archive name',
      fieldVersion: 'Archive version',
      fieldOutput: 'Output path (optional)',
      chooseDirectory: 'Choose directory',
      pickingDirectory: 'Choosing…',
      openDirectory: 'Open directory',
      openExportLocation: 'Open file location',
      openingDirectory: 'Opening…',
      pickDirectoryFailed: 'Cannot choose a directory: ',
      directoryPickerUnavailable: 'The system directory picker is unavailable in this environment.',
      openDirectoryFailed: 'Cannot open the directory: ',
      openedPath: 'Opened: {path}',
      namePlaceholder: 'My DSH offline archive',
      outputHint: 'Leave empty to use the default output directory above.',
      defaultName: 'DSH offline migration',
      exportAction: 'Export archive',
      exporting: 'Packing plugins and dependencies; downloads may occur when online completion is enabled. Please wait…',
      downloadMissing: 'Download missing dependencies online',
      downloadMissingHint: 'Download from the npm registry configured for DSH only when packages are missing on this source computer. Dependency install scripts are not executed and existing plugins are not changed. The destination computer remains fully offline. If disabled, optional peers are skipped and missing required dependencies cause an error.',
      selectOne: 'Select at least one plugin.',
      requiredFields: 'Enter an archive name and version.',
      exportFailed: 'Export failed: ',
      exportDone: 'Export finished',
      fileName: 'File name',
      filePath: 'Export path',
      fileSize: 'Size',
      sha256: 'SHA-256',
      copyPath: 'Copy path',
      copyHash: 'Copy hash',
      copied: 'Copied',
      copyFailed: 'Copy failed. Select and copy the text manually.',
      warnings: 'Warnings and notes',
      exportStats: '{plugins} plugins · {packages} dependency packages · {files} files · {bytes} · native modules: {native} · downloaded on source: {downloaded}',
      downloadsDone: 'Downloaded {count} missing dependencies on the source computer',
      nativeYes: 'yes',
      nativeNo: 'no',
      exportTarget: 'Target: DSH {dsh} · {platform}/{arch}',
      importTitle: 'Inspect and import',
      importLead: 'Choose a local zip file or enter an archive path on the DSH host. Import is enabled only after a successful inspection.',
      dropHere: 'Drop an offline archive here',
      dropHint: 'Accepts .dsh-offline.zip and .zip. Nothing is imported automatically.',
      chooseFile: 'Choose zip file',
      selectedFile: 'Selected file',
      orPath: 'Or use a host path',
      pathLabel: 'Offline archive path on the DSH host',
      pathPlaceholder: 'For example C:\\Users\\me\\Desktop\\plugins.dsh-offline.zip',
      inspectAction: 'Inspect archive',
      inspecting: 'Reading the manifest and checking the runtime environment…',
      needArchive: 'Choose a zip file or enter a host path first.',
      inspectFailed: 'Inspection failed: ',
      clear: 'Clear',
      previewTitle: 'Archive preview',
      packageName: 'Archive name',
      packageVersion: 'Archive version',
      sourceDsh: 'Source DSH',
      sourcePlatform: 'Source platform',
      fileCount: 'Files',
      packageStats: 'Contents',
      pluginStatus: 'Per-plugin status',
      statusMissing: 'Not installed',
      statusSame: 'Same version installed',
      statusDifferent: 'Different version installed',
      statusUnknown: 'Unknown status',
      installedVersion: 'Installed version {version}',
      nativeBlocked: 'Native modules in this archive are incompatible with the current platform or architecture. Import is disabled; use a matching environment.',
      confirmImport: 'Confirm import',
      importing: 'Installing plugins and runtime dependencies. Do not close this page…',
      importFailed: 'Import failed: ',
      importIncomplete: 'Import incomplete',
      importDone: 'Import finished',
      importNothing: 'No plugins needed changes.',
      destination: 'Destination',
      restartRequired: 'Some changes take effect only after restarting DSH.',
      results: 'Import results',
      resultOk: 'Succeeded',
      resultFailed: 'Failed',
      noResults: 'No per-plugin results.',
      crashTitle: 'The offline migration page failed to render',
      crashHint: 'Close and reopen Settings. Details are available in the console.',
    };

    function safeGet(ctx, service) {
      try {
        return ctx.get(service);
      } catch (error) {
        return undefined;
      }
    }

    const T = {
      bg1: 'var(--dsw-alias-bg-layer-1)',
      bg2: 'var(--dsw-alias-bg-layer-2)',
      border1: 'var(--dsw-alias-border-l1)',
      border2: 'var(--dsw-alias-border-l2)',
      brand: 'var(--dsw-alias-brand-primary)',
      label: 'var(--dsw-alias-label-primary)',
      labelInvert: 'var(--dsw-alias-label-primary-foreground)',
      muted: 'var(--dsw-alias-label-secondary)',
      dimmed: 'var(--dsw-alias-label-tertiary)',
      hover: 'var(--dsw-alias-interactive-bg-hover)',
      error: 'var(--dsw-alias-label-error)',
      success: 'var(--dsw-alias-state-success-primary)',
      warn: 'var(--dsw-alias-state-warn-label)',
      codeBg: 'var(--dsw-alias-markdown-code-block)',
    };

    const CSS = `
      .dsh-offline-export,
      .dsh-offline-export * { box-sizing: border-box; }
      .dsh-offline-export__button {
        appearance: none;
        border: 1px solid var(--dsw-alias-border-l2);
        background: var(--dsw-alias-bg-layer-1);
        color: var(--dsw-alias-label-primary);
        border-radius: 7px;
        padding: 5px 11px;
        min-height: 30px;
        font: inherit;
        font-size: 12px;
        line-height: 18px;
        cursor: pointer;
        transition: background 160ms ease-out, opacity 160ms ease-out;
      }
      .dsh-offline-export__button:hover:not(:disabled) {
        background: var(--dsw-alias-interactive-bg-hover);
      }
      .dsh-offline-export__button--primary {
        border-color: var(--dsw-alias-brand-primary);
        background: var(--dsw-alias-brand-primary);
        color: var(--dsw-alias-label-primary-foreground);
        font-weight: 600;
        padding: 6px 16px;
      }
      .dsh-offline-export__button--primary:hover:not(:disabled) {
        background: var(--dsw-alias-brand-primary);
        opacity: 0.88;
      }
      .dsh-offline-export__button:disabled {
        cursor: not-allowed;
        opacity: 0.48;
      }
      .dsh-offline-export__button:focus-visible,
      .dsh-offline-export__input:focus-visible,
      .dsh-offline-export__checkbox:focus-visible {
        outline: 2px solid var(--dsw-alias-brand-primary);
        outline-offset: 2px;
      }
      .dsh-offline-export__input {
        width: 100%;
        min-width: 0;
        border: 1px solid var(--dsw-alias-border-l1);
        border-radius: 7px;
        background: var(--dsw-alias-bg-layer-1);
        color: var(--dsw-alias-label-primary);
        caret-color: var(--dsw-alias-brand-primary);
        padding: 6px 10px;
        font: inherit;
        font-size: 12px;
        line-height: 18px;
      }
      .dsh-offline-export__input::placeholder {
        color: var(--dsw-alias-label-tertiary);
      }
      .dsh-offline-export__input:disabled { opacity: 0.58; }
      .dsh-offline-export__field {
        display: grid;
        grid-template-columns: minmax(112px, 156px) minmax(0, 1fr);
        align-items: center;
        gap: 10px;
      }
      .dsh-offline-export__field-hint { grid-column: 2; }
      .dsh-offline-export__plugin {
        display: flex;
        align-items: flex-start;
        gap: 10px;
        padding: 8px 10px;
        border-radius: 8px;
        cursor: pointer;
        transition: background 160ms ease-out;
      }
      .dsh-offline-export__plugin:hover,
      .dsh-offline-export__plugin:focus-within {
        background: var(--dsw-alias-interactive-bg-hover);
      }
      .dsh-offline-export__checkbox {
        appearance: auto;
        accent-color: var(--dsw-alias-brand-primary);
        width: 16px;
        height: 16px;
        margin: 2px 0 0;
        flex: 0 0 auto;
        cursor: pointer;
      }
      .dsh-offline-export__progress-track {
        width: 100%;
        height: 5px;
        overflow: hidden;
        border-radius: 999px;
        background: var(--dsw-alias-bg-layer-2);
      }
      .dsh-offline-export__progress-bar {
        width: 32%;
        height: 100%;
        border-radius: 999px;
        background: var(--dsw-alias-brand-primary);
        animation: dsh-offline-export-progress 1.35s cubic-bezier(0.16, 1, 0.3, 1) infinite;
      }
      .dsh-offline-export__visually-hidden {
        position: absolute;
        width: 1px;
        height: 1px;
        padding: 0;
        margin: -1px;
        overflow: hidden;
        clip: rect(0, 0, 0, 0);
        white-space: nowrap;
        border: 0;
      }
      @keyframes dsh-offline-export-progress {
        from { transform: translateX(-110%); }
        to { transform: translateX(330%); }
      }
      @media (prefers-reduced-motion: reduce) {
        .dsh-offline-export__button,
        .dsh-offline-export__plugin { transition: none; }
        .dsh-offline-export__progress-bar {
          animation: none;
          transform: translateX(105%);
        }
      }
      @media (max-width: 560px) {
        .dsh-offline-export__header { flex-direction: column; }
        .dsh-offline-export__field { grid-template-columns: minmax(0, 1fr); gap: 4px; }
        .dsh-offline-export__field-hint { grid-column: 1; }
        .dsh-offline-export__summary-row { grid-template-columns: minmax(0, 1fr); gap: 2px; }
        .dsh-offline-export__plugin-tags { flex-basis: 100%; }
      }
    `;

    const S = {
      root: {
        width: '100%',
        maxWidth: 820,
        minWidth: 0,
        padding: '2px 0 18px',
        color: T.label,
        display: 'flex',
        flexDirection: 'column',
        gap: 18,
        fontSize: 12,
        lineHeight: '18px',
      },
      title: { margin: 0, fontSize: 18, fontWeight: 600, lineHeight: '26px', color: T.label },
      sectionTitle: { margin: 0, fontSize: 14, fontWeight: 600, lineHeight: '22px', color: T.label },
      lead: { margin: 0, maxWidth: '70ch', color: T.muted, fontSize: 12, lineHeight: '19px' },
      hint: { color: T.dimmed, fontSize: 11, lineHeight: '17px' },
      section: {
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
        paddingTop: 16,
        borderTop: `1px solid ${T.border1}`,
      },
      mono: { fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace' },
      code: {
        display: 'block',
        minWidth: 0,
        padding: '7px 9px',
        borderRadius: 7,
        background: T.codeBg,
        color: T.label,
        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
        fontSize: 11,
        lineHeight: '17px',
        overflowWrap: 'anywhere',
        userSelect: 'text',
      },
      tag: {
        display: 'inline-flex',
        alignItems: 'center',
        minHeight: 20,
        padding: '1px 7px',
        borderRadius: 5,
        background: T.bg2,
        color: T.muted,
        fontSize: 11,
        lineHeight: '17px',
        whiteSpace: 'nowrap',
      },
      error: { color: T.error, fontSize: 12, lineHeight: '18px', overflowWrap: 'anywhere' },
      warning: { color: T.warn, fontSize: 11, lineHeight: '17px', overflowWrap: 'anywhere' },
    };

    function interpolate(template, params) {
      let text = String(template);
      if (!params) return text;
      for (const name of Object.keys(params)) {
        text = text.split(`{${name}}`).join(String(params[name]));
      }
      return text;
    }

    function safeMessage(cause) {
      if (!cause) return 'unknown error';
      if (typeof cause === 'string') return cause;
      if (cause.message) return String(cause.message);
      return String(cause);
    }

    function isAbort(cause, signal) {
      return Boolean((signal && signal.aborted) || (cause && cause.name === 'AbortError'));
    }

    function isExportable(plugin) {
      return Boolean(plugin && typeof plugin.name === 'string' && plugin.name.trim());
    }

    function formatBytes(value) {
      let n = Number(value);
      if (!Number.isFinite(n) || n < 0) return '';
      if (n < 1024) return `${n} B`;
      const units = ['KB', 'MB', 'GB', 'TB'];
      let unit = units[0];
      for (let index = 0; index < units.length && n >= 1024; index += 1) {
        n /= 1024;
        unit = units[index];
      }
      return `${n.toFixed(n >= 100 ? 0 : 1)} ${unit}`;
    }

    function buildExportBody(form, selectedNames) {
      const body = {
        include: selectedNames.slice(),
        name: form.name.trim(),
        version: form.version.trim(),
        downloadMissing: form.downloadMissing !== false,
      };
      if (form.output.trim()) body.output = form.output.trim();
      return body;
    }

    function buildOpenBody(path, options) {
      return {
        path: String(path || '').trim(),
        select: Boolean(options && options.select),
        create: Boolean(options && options.create),
      };
    }

    function copyText(text) {
      const value = String(text === undefined || text === null ? '' : text);
      try {
        if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          return Promise.resolve(navigator.clipboard.writeText(value));
        }
      } catch (error) {
        return Promise.reject(error);
      }
      return Promise.reject(new Error('clipboard unavailable'));
    }

    async function fetchJson(path, options, preserveOperationResults) {
      const response = await fetch(`${API}${path}`, options || {});
      let body = null;
      try {
        body = await response.json();
      } catch (error) {
        body = null;
      }
      const operationFailure = preserveOperationResults === true && response.ok && body && body.ok === false && Array.isArray(body.results);
      if (!response.ok || (body && body.ok === false && !operationFailure)) {
        const detail = body && (body.error || body.message);
        throw new Error(detail ? safeMessage(detail) : `HTTP ${response.status}`);
      }
      return body || { ok: true };
    }

    function getState(signal) {
      return fetchJson('/state', { method: 'GET', signal });
    }

    function postJson(path, value, signal, preserveOperationResults) {
      return fetchJson(path, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(value || {}),
        signal,
      }, preserveOperationResults);
    }

    function inspectArchive(source, signal) {
      if (source.kind === 'file') {
        return fetchJson('/inspect', {
          method: 'POST',
          headers: { 'content-type': 'application/zip' },
          body: source.file,
          signal,
        });
      }
      return postJson('/inspect', { path: source.path }, signal);
    }

    function importArchive(source, signal, expectedSha256) {
      if (source.kind === 'file') {
        const query = expectedSha256 ? `&sha256=${encodeURIComponent(expectedSha256)}` : '';
        return fetchJson(`/import?apply=1${query}`, {
          method: 'POST',
          headers: { 'content-type': 'application/zip' },
          body: source.file,
          signal,
        }, true);
      }
      return postJson('/import', { path: source.path, apply: true, expectedSha256 }, signal, true);
    }

    function Progress(props) {
      return h('div', {
        role: 'status',
        'aria-live': 'polite',
        style: { display: 'flex', flexDirection: 'column', gap: 7, width: '100%' },
      }, [
        h('div', {
          key: 'track',
          className: 'dsh-offline-export__progress-track',
          role: 'progressbar',
          'aria-label': props.label,
          'aria-valuetext': props.label,
        }, h('div', { className: 'dsh-offline-export__progress-bar' })),
        h('div', { key: 'label', style: { color: T.muted, fontSize: 12 } }, props.label),
      ]);
    }

    function buildPanel(ctx, t) {
      function useLocaleRevision() {
        const [, setTick] = React.useState(0);
        React.useEffect(() => {
          const locale = safeGet(ctx, 'locale');
          if (!locale || typeof locale.subscribe !== 'function') return undefined;
          return locale.subscribe(() => setTick((n) => n + 1));
        }, []);
      }

      class Boundary extends React.Component {
        constructor(props) {
          super(props);
          this.state = { error: null };
        }

        static getDerivedStateFromError(error) {
          return { error };
        }

        componentDidCatch(error) {
          console.error('[offline-export] settings page crashed:', error);
        }

        render() {
          if (this.state.error) {
            return h('div', { role: 'alert', style: { display: 'flex', flexDirection: 'column', gap: 5, padding: '16px 0' } }, [
              h('div', { key: 'title', style: { color: T.error, fontSize: 13, fontWeight: 600 } }, t('crashTitle')),
              h('div', { key: 'hint', style: S.hint }, t('crashHint')),
            ]);
          }
          return this.props.children;
        }
      }

      function Manager() {
        useLocaleRevision();

        const alive = React.useRef(true);
        const stateController = React.useRef(null);
        const exportController = React.useRef(null);
        const inspectController = React.useRef(null);
        const importController = React.useRef(null);
        const pathAction = React.useRef(null);
        const copyTimer = React.useRef(null);
        const fileInput = React.useRef(null);

        const [snapshot, setSnapshot] = React.useState(null);
        const [refreshing, setRefreshing] = React.useState(false);
        const [loadError, setLoadError] = React.useState('');
        const [selected, setSelected] = React.useState(null);
        const [form, setForm] = React.useState({ name: t('defaultName'), version: '1.0.0', output: '', downloadMissing: true });
        const [exporting, setExporting] = React.useState(false);
        const [exportResult, setExportResult] = React.useState(null);
        const [exportError, setExportError] = React.useState('');
        const [copyFeedback, setCopyFeedback] = React.useState(null);
        const [pickingDirectory, setPickingDirectory] = React.useState(false);
        const [openingPath, setOpeningPath] = React.useState(false);
        const [pathError, setPathError] = React.useState('');
        const [pathNotice, setPathNotice] = React.useState('');

        const [selectedFile, setSelectedFile] = React.useState(null);
        const [pathInput, setPathInput] = React.useState('');
        const [dragOver, setDragOver] = React.useState(false);
        const [inspecting, setInspecting] = React.useState(false);
        const [inspectError, setInspectError] = React.useState('');
        const [preview, setPreview] = React.useState(null);
        const [previewSource, setPreviewSource] = React.useState(null);
        const [importing, setImporting] = React.useState(false);
        const [importResult, setImportResult] = React.useState(null);
        const [importError, setImportError] = React.useState('');

        React.useEffect(() => {
          alive.current = true;
          return () => {
            alive.current = false;
            for (const ref of [stateController, exportController, inspectController, importController]) {
              if (ref.current) ref.current.abort();
              ref.current = null;
            }
            if (pathAction.current && pathAction.current.controller) pathAction.current.controller.abort();
            pathAction.current = null;
            if (copyTimer.current) clearTimeout(copyTimer.current);
            copyTimer.current = null;
          };
        }, []);

        const loadState = React.useCallback(async () => {
          if (stateController.current) stateController.current.abort();
          const controller = new AbortController();
          stateController.current = controller;
          if (alive.current) {
            setRefreshing(true);
            setLoadError('');
          }
          try {
            const data = await getState(controller.signal);
            if (!alive.current || controller.signal.aborted || stateController.current !== controller) return;
            setSnapshot(data);
          } catch (cause) {
            if (!alive.current || isAbort(cause, controller.signal) || stateController.current !== controller) return;
            setLoadError(safeMessage(cause));
          } finally {
            if (stateController.current === controller) {
              stateController.current = null;
              if (alive.current) setRefreshing(false);
            }
          }
        }, []);

        React.useEffect(() => {
          loadState();
        }, [loadState]);

        const plugins = snapshot && Array.isArray(snapshot.plugins)
          ? snapshot.plugins.filter(isExportable)
          : [];

        React.useEffect(() => {
          if (!snapshot) return;
          const names = plugins.map((plugin) => plugin.name);
          setSelected((previous) => {
            if (previous === null) return names;
            const allowed = new Set(names);
            return previous.filter((name) => allowed.has(name));
          });
        }, [snapshot]);

        const selectedSet = React.useMemo(() => new Set(selected || []), [selected]);
        const selectedNames = plugins.map((plugin) => plugin.name).filter((name) => selectedSet.has(name));
        const localCount = plugins.filter((plugin) => plugin.local === true).length;
        const busy = exporting || inspecting || importing || pickingDirectory || openingPath;

        const showCopyFeedback = (kind, ok) => {
          if (!alive.current) return;
          if (copyTimer.current) clearTimeout(copyTimer.current);
          setCopyFeedback({ kind, ok });
          copyTimer.current = setTimeout(() => {
            if (alive.current) setCopyFeedback(null);
            copyTimer.current = null;
          }, 1800);
        };

        const handleCopy = (kind, text) => {
          copyText(text)
            .then(() => showCopyFeedback(kind, true))
            .catch(() => showCopyFeedback(kind, false));
        };

        const togglePlugin = (name, checked) => {
          setSelected((previous) => {
            const next = new Set(previous || []);
            if (checked) next.add(name);
            else next.delete(name);
            return plugins.map((plugin) => plugin.name).filter((candidate) => next.has(candidate));
          });
        };

        const updateForm = (key, value) => {
          if (key === 'output') {
            setPathError('');
            setPathNotice('');
          }
          setForm((previous) => Object.assign({}, previous, { [key]: value }));
        };

        const pickOutputDirectory = async () => {
          if (busy || pathAction.current || exportController.current || inspectController.current || importController.current) return;
          const operation = { kind: 'pick' };
          pathAction.current = operation;
          setPickingDirectory(true);
          setPathError('');
          setPathNotice('');
          try {
            const workspace = safeGet(ctx, 'uiWorkspace');
            if (!workspace || typeof workspace.pickDirectory !== 'function') throw new Error(t('directoryPickerUnavailable'));
            const directory = await workspace.pickDirectory();
            if (!alive.current || pathAction.current !== operation) return;
            if (directory) updateForm('output', String(directory));
          } catch (cause) {
            if (!alive.current || pathAction.current !== operation) return;
            setPathError(t('pickDirectoryFailed') + safeMessage(cause));
          } finally {
            if (pathAction.current === operation) {
              pathAction.current = null;
              if (alive.current) setPickingDirectory(false);
            }
          }
        };

        const openOutputPath = async (path, select) => {
          if (busy || pathAction.current || exportController.current || inspectController.current || importController.current) return;
          const controller = new AbortController();
          const operation = { kind: 'open', controller };
          pathAction.current = operation;
          setOpeningPath(true);
          setPathError('');
          setPathNotice('');
          try {
            const body = buildOpenBody(path, { select: select === true, create: select !== true });
            const data = await postJson('/open', body, controller.signal);
            if (!alive.current || controller.signal.aborted || pathAction.current !== operation) return;
            const opened = data && data.path ? String(data.path) : String(path || snapshot.outDir || '');
            setPathNotice(t('openedPath', { path: opened || t('unknown') }));
          } catch (cause) {
            if (!alive.current || isAbort(cause, controller.signal) || pathAction.current !== operation) return;
            setPathError(t('openDirectoryFailed') + safeMessage(cause));
          } finally {
            if (pathAction.current === operation) {
              pathAction.current = null;
              if (alive.current && !controller.signal.aborted) setOpeningPath(false);
            }
          }
        };

        const doExport = async () => {
          if (busy || pathAction.current || exportController.current || inspectController.current || importController.current || !snapshot) return;
          if (!form.name.trim() || !form.version.trim()) {
            setExportError(t('requiredFields'));
            setExportResult(null);
            return;
          }
          if (!selectedNames.length) {
            setExportError(t('selectOne'));
            setExportResult(null);
            return;
          }
          const body = buildExportBody(form, selectedNames);

          const controller = new AbortController();
          exportController.current = controller;
          setExporting(true);
          setExportError('');
          setExportResult(null);
          setPathError('');
          setPathNotice('');
          try {
            const data = await postJson('/export', body, controller.signal);
            if (!alive.current || controller.signal.aborted) return;
            setExportResult(data);
          } catch (cause) {
            if (!alive.current || isAbort(cause, controller.signal)) return;
            setExportError(safeMessage(cause));
          } finally {
            if (exportController.current === controller) exportController.current = null;
            if (alive.current && !controller.signal.aborted) setExporting(false);
          }
        };

        const clearInspection = () => {
          setPreview(null);
          setPreviewSource(null);
          setInspectError('');
          setImportResult(null);
          setImportError('');
        };

        const onFile = (file) => {
          if (!file || busy) return;
          setSelectedFile(file);
          setPathInput('');
          clearInspection();
        };

        const onPathInput = (value) => {
          if (busy) return;
          setPathInput(value);
          if (selectedFile) setSelectedFile(null);
          if (fileInput.current) fileInput.current.value = '';
          clearInspection();
        };

        const clearImport = () => {
          if (busy) return;
          setSelectedFile(null);
          setPathInput('');
          setDragOver(false);
          if (fileInput.current) fileInput.current.value = '';
          clearInspection();
        };

        const currentSource = () => {
          if (selectedFile) return { kind: 'file', file: selectedFile, name: selectedFile.name || 'archive.zip' };
          const path = pathInput.trim();
          return path ? { kind: 'path', path, name: path } : null;
        };

        const doInspect = async () => {
          if (busy || pathAction.current || exportController.current || inspectController.current || importController.current) return;
          const source = currentSource();
          if (!source) {
            setInspectError(t('needArchive'));
            setPreview(null);
            setPreviewSource(null);
            return;
          }
          const controller = new AbortController();
          inspectController.current = controller;
          setInspecting(true);
          clearInspection();
          try {
            const data = await inspectArchive(source, controller.signal);
            if (!alive.current || controller.signal.aborted) return;
            setPreview(data);
            setPreviewSource(source);
          } catch (cause) {
            if (!alive.current || isAbort(cause, controller.signal)) return;
            setPreview(null);
            setPreviewSource(null);
            setInspectError(safeMessage(cause));
          } finally {
            if (inspectController.current === controller) inspectController.current = null;
            if (alive.current && !controller.signal.aborted) setInspecting(false);
          }
        };

        const doImport = async () => {
          if (!preview || !previewSource || preview.nativeCompatible === false) return;
          if (busy || pathAction.current || exportController.current || importController.current || inspectController.current || importResult) return;
          const controller = new AbortController();
          importController.current = controller;
          setImporting(true);
          setImportError('');
          setImportResult(null);
          try {
            const data = await importArchive(previewSource, controller.signal, preview.sha256);
            if (!alive.current || controller.signal.aborted) return;
            setImportResult(data);
            loadState();
          } catch (cause) {
            if (!alive.current || isAbort(cause, controller.signal)) return;
            setImportError(safeMessage(cause));
          } finally {
            if (importController.current === controller) importController.current = null;
            if (alive.current && !controller.signal.aborted) setImporting(false);
          }
        };

        const tag = (key, text, tone) => h('span', {
          key,
          style: Object.assign({}, S.tag, tone ? { color: tone } : {}),
        }, text);

        const warningsBlock = (key, warnings) => {
          const lines = Array.isArray(warnings) ? warnings.filter(Boolean) : [];
          if (!lines.length) return null;
          return h('div', { key, style: { display: 'flex', flexDirection: 'column', gap: 4 } }, [
            h('div', { key: 'title', style: { color: T.warn, fontSize: 12, fontWeight: 600 } }, t('warnings')),
            h('ul', { key: 'list', style: { margin: 0, paddingLeft: 19, display: 'flex', flexDirection: 'column', gap: 3 } },
              lines.map((line, index) => h('li', { key: index, style: S.warning }, String(line)))),
          ]);
        };

        const summaryRow = (key, label, value, mono) => h('div', {
          key,
          className: 'dsh-offline-export__summary-row',
          style: { display: 'grid', gridTemplateColumns: 'minmax(100px, 136px) minmax(0, 1fr)', gap: 10 },
        }, [
          h('dt', { key: 'label', style: { color: T.muted } }, label),
          h('dd', {
            key: 'value',
            style: Object.assign({ margin: 0, minWidth: 0, overflowWrap: 'anywhere', color: T.label }, mono ? S.mono : {}),
          }, value === undefined || value === null || value === '' ? t('unknown') : String(value)),
        ]);

        const copyRow = (key, label, value, kind, action) => h('div', {
          key,
          style: { display: 'flex', flexDirection: 'column', gap: 5 },
        }, [
          h('div', { key: 'head', style: { display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' } }, [
            h('span', { key: 'label', style: { color: T.muted, fontWeight: 600 } }, label),
            h('button', {
              key: 'copy',
              type: 'button',
              className: 'dsh-offline-export__button',
              'aria-label': action,
              onClick: () => handleCopy(kind, value),
            }, copyFeedback && copyFeedback.kind === kind && copyFeedback.ok ? t('copied') : action),
            copyFeedback && copyFeedback.kind === kind && !copyFeedback.ok
              ? h('span', { key: 'failed', role: 'status', style: S.error }, t('copyFailed'))
              : null,
          ]),
          h('code', { key: 'value', style: S.code }, value),
        ]);

        const field = (key, label, control, hint) => h('div', { key, className: 'dsh-offline-export__field' }, [
          h('label', { key: 'label', htmlFor: `offline-export-${key}`, style: { color: T.muted } }, label),
          control,
          hint ? h('div', { key: 'hint', className: 'dsh-offline-export__field-hint', style: S.hint }, hint) : null,
        ]);

        const textInput = (key, value, placeholder, required) => h('input', {
          key: 'input',
          id: `offline-export-${key}`,
          className: 'dsh-offline-export__input',
          type: 'text',
          value,
          placeholder,
          required: Boolean(required),
          spellCheck: false,
          autoComplete: 'off',
          disabled: busy,
          onChange: (event) => updateForm(key, event.target.value),
        });

        const outputControl = h('div', {
          key: 'input',
          style: { display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', minWidth: 0 },
        }, [
          h('div', { key: 'field', style: { flex: '1 1 220px', minWidth: 0 } },
            textInput('output', form.output, snapshot && snapshot.outDir ? String(snapshot.outDir) : '', false)),
          h('button', {
            key: 'choose',
            type: 'button',
            className: 'dsh-offline-export__button',
            disabled: busy,
            'aria-label': t('chooseDirectory'),
            onClick: pickOutputDirectory,
          }, pickingDirectory ? t('pickingDirectory') : t('chooseDirectory')),
          h('button', {
            key: 'open',
            type: 'button',
            className: 'dsh-offline-export__button',
            disabled: busy,
            'aria-label': t('openDirectory'),
            onClick: () => openOutputPath(form.output, false),
          }, openingPath ? t('openingDirectory') : t('openDirectory')),
        ]);

        const header = h('div', {
          key: 'header',
          className: 'dsh-offline-export__header',
          style: { display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16 },
        }, [
          h('div', { key: 'text', style: { flex: '1 1 auto', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 6 } }, [
            h('h1', { key: 'title', style: S.title }, t('title')),
            h('p', { key: 'lead', style: S.lead }, t('lead')),
            h('div', { key: 'privacy', style: { color: T.muted, fontSize: 12, lineHeight: '18px', maxWidth: '70ch' } }, t('privacyNote')),
            snapshot
              ? h('div', { key: 'status', style: Object.assign({}, S.mono, { color: T.dimmed, fontSize: 11, overflowWrap: 'anywhere' }) }, t('statusLine', {
                  profile: snapshot.profile || t('unknown'),
                  dsh: snapshot.dshVersion || t('unknown'),
                  platform: snapshot.platform || t('unknown'),
                  arch: snapshot.arch || t('unknown'),
                }))
              : null,
            snapshot && snapshot.outDir
              ? h('div', { key: 'out', style: { minWidth: 0 } }, [
                  h('span', { key: 'label', style: S.hint }, `${t('outputDir')}: `),
                  h('code', { key: 'value', style: Object.assign({}, S.mono, { color: T.muted, fontSize: 11, overflowWrap: 'anywhere' }) }, String(snapshot.outDir)),
                ])
              : null,
          ]),
          h('button', {
            key: 'refresh',
            type: 'button',
            className: 'dsh-offline-export__button',
            disabled: refreshing || busy,
            onClick: loadState,
            style: { flex: '0 0 auto' },
          }, refreshing ? t('loadingState') : t('refresh')),
        ]);

        if (!snapshot) {
          return h('div', { className: 'dsh-offline-export', style: S.root }, [
            h('style', { key: 'style' }, CSS),
            header,
            loadError
              ? h('div', { key: 'error', role: 'alert', style: { display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 9 } }, [
                  h('div', { key: 'message', style: S.error }, t('stateFailed') + loadError),
                  h('button', { key: 'retry', type: 'button', className: 'dsh-offline-export__button', onClick: loadState }, t('retry')),
                ])
              : h(Progress, { key: 'loading', label: t('loadingState') }),
          ]);
        }

        const pluginRows = plugins.length
          ? plugins.map((plugin, index) => {
              const name = String(plugin.name);
              const description = plugin.description || plugin.source || name;
              return h('label', {
                key: `${name}-${index}`,
                className: 'dsh-offline-export__plugin',
                title: String(description),
              }, [
                h('input', {
                  key: 'checkbox',
                  className: 'dsh-offline-export__checkbox',
                  type: 'checkbox',
                  checked: selectedSet.has(name),
                  disabled: busy,
                  'aria-label': t('includePlugin', { name }),
                  onChange: (event) => togglePlugin(name, event.target.checked === true),
                }),
                h('span', { key: 'body', style: { flex: '1 1 auto', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 3 } }, [
                  h('span', { key: 'line', style: { display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', minWidth: 0 } }, [
                    h('span', { key: 'name', style: { fontWeight: 600, color: T.label, overflowWrap: 'anywhere' } }, name),
                    h('span', { key: 'tags', className: 'dsh-offline-export__plugin-tags', style: { display: 'contents' } }, [
                      plugin.version ? tag('version', String(plugin.version), T.brand) : null,
                      plugin.local === true ? tag('local', t('localTag')) : null,
                      plugin.enabled === false ? tag('disabled', t('disabledTag')) : null,
                    ]),
                  ]),
                  h('span', { key: 'description', style: { color: T.muted, fontSize: 11, lineHeight: '17px', overflowWrap: 'anywhere' } }, String(description)),
                ]),
              ]);
            })
          : [h('div', { key: 'empty', style: { padding: '10px 0', color: T.muted } }, t('noPlugins'))];

        const exportManifest = exportResult && exportResult.manifest ? exportResult.manifest : null;
        const exportStats = exportManifest && exportManifest.stats ? exportManifest.stats : null;
        const exportRequires = exportManifest && exportManifest.requires ? exportManifest.requires : null;
        const exportPath = exportResult && exportResult.path ? String(exportResult.path) : '';
        const exportHash = exportResult && exportResult.sha256 ? String(exportResult.sha256) : '';
        const exportDownloads = exportResult && Array.isArray(exportResult.downloads) ? exportResult.downloads : [];

        const exportSection = h('section', { key: 'export', 'aria-labelledby': 'offline-export-export-title', style: S.section }, [
          h('div', { key: 'head', style: { display: 'flex', flexDirection: 'column', gap: 5 } }, [
            h('h2', { key: 'title', id: 'offline-export-export-title', style: S.sectionTitle }, t('exportTitle')),
            h('p', { key: 'lead', style: S.lead }, t('exportLead')),
          ]),
          h('div', { key: 'selection-head', style: { display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' } }, [
            h('span', { key: 'label', style: { fontWeight: 600 } }, t('pluginsLabel')),
            h('span', { key: 'count', style: S.hint }, t('statsLine', { total: plugins.length, selected: selectedNames.length, local: localCount })),
            h('span', { key: 'space', style: { marginLeft: 'auto' } }),
            h('button', {
              key: 'all',
              type: 'button',
              className: 'dsh-offline-export__button',
                  disabled: busy || !plugins.length || selectedNames.length === plugins.length,
              onClick: () => setSelected(plugins.map((plugin) => plugin.name)),
            }, t('selectAll')),
            h('button', {
              key: 'none',
              type: 'button',
              className: 'dsh-offline-export__button',
                  disabled: busy || !selectedNames.length,
              onClick: () => setSelected([]),
            }, t('clearSelection')),
          ]),
          h('div', { key: 'plugins', style: { display: 'flex', flexDirection: 'column', gap: 2 } }, pluginRows),
          h('form', {
            key: 'form',
            style: { display: 'flex', flexDirection: 'column', gap: 10, marginTop: 2 },
            onSubmit: (event) => {
              event.preventDefault();
              doExport();
            },
          }, [
            field('name', t('fieldName'), textInput('name', form.name, t('namePlaceholder'), true)),
            field('version', t('fieldVersion'), textInput('version', form.version, '1.0.0', true)),
            field('output', t('fieldOutput'), outputControl, t('outputHint')),
            h('div', { key: 'download-missing', style: { display: 'flex', flexDirection: 'column', gap: 4 } }, [
              h('label', {
                key: 'row',
                htmlFor: 'offline-export-download-missing',
                style: { display: 'flex', alignItems: 'center', gap: 8, color: T.label, cursor: busy ? 'not-allowed' : 'pointer' },
              }, [
                h('input', {
                  key: 'checkbox',
                  id: 'offline-export-download-missing',
                  className: 'dsh-offline-export__checkbox',
                  type: 'checkbox',
                  checked: form.downloadMissing === true,
                  disabled: busy,
                  'aria-describedby': 'offline-export-download-missing-hint',
                  onChange: (event) => updateForm('downloadMissing', event.target.checked === true),
                }),
                h('span', { key: 'label' }, t('downloadMissing')),
              ]),
              h('div', {
                key: 'hint',
                id: 'offline-export-download-missing-hint',
                style: Object.assign({}, S.hint, { maxWidth: '70ch', paddingLeft: 24 }),
              }, t('downloadMissingHint')),
            ]),
            h('div', { key: 'actions', style: { display: 'flex', alignItems: 'center', gap: 9, flexWrap: 'wrap', marginTop: 2 } }, [
              h('button', {
                key: 'submit',
                type: 'submit',
                className: 'dsh-offline-export__button dsh-offline-export__button--primary',
                disabled: busy || !selectedNames.length || !form.name.trim() || !form.version.trim(),
              }, exporting ? t('exporting') : t('exportAction')),
              !selectedNames.length ? h('span', { key: 'select-hint', style: S.hint }, t('selectOne')) : null,
            ]),
          ]),
          exporting ? h(Progress, { key: 'progress', label: t('exporting') }) : null,
          exportError ? h('div', { key: 'error', role: 'alert', style: S.error }, t('exportFailed') + exportError) : null,
          exportResult
            ? h('div', { key: 'result', style: { display: 'flex', flexDirection: 'column', gap: 10 } }, [
                h('div', { key: 'done', role: 'status', style: { color: T.success, fontWeight: 600 } }, t('exportDone')),
                exportResult.fileName ? summaryRow('file-name', t('fileName'), String(exportResult.fileName), true) : null,
                exportResult.bytes !== undefined ? summaryRow('file-size', t('fileSize'), formatBytes(exportResult.bytes), false) : null,
                exportPath ? copyRow('path', t('filePath'), exportPath, 'path', t('copyPath')) : null,
                exportPath
                  ? h('button', {
                      key: 'open-export',
                      type: 'button',
                      className: 'dsh-offline-export__button',
                      disabled: busy,
                      'aria-label': t('openExportLocation'),
                      onClick: () => openOutputPath(exportPath, true),
                      style: { alignSelf: 'flex-start' },
                    }, openingPath ? t('openingDirectory') : t('openExportLocation'))
                  : null,
                exportHash ? copyRow('hash', t('sha256'), exportHash, 'hash', t('copyHash')) : null,
                exportStats
                  ? h('div', { key: 'stats', style: S.hint }, t('exportStats', {
                      plugins: Number(exportStats.plugins) || 0,
                      packages: Number(exportStats.packages) || 0,
                      files: Number(exportStats.files) || 0,
                      bytes: formatBytes(exportStats.bytes) || t('unknown'),
                      native: exportStats.native === true ? t('nativeYes') : t('nativeNo'),
                      downloaded: Number(exportStats.downloaded) || 0,
                    }))
                  : null,
                exportDownloads.length
                  ? h('div', { key: 'downloads', style: { display: 'flex', flexDirection: 'column', gap: 6 } }, [
                      h('div', { key: 'title', role: 'status', style: { color: T.success, fontWeight: 600 } }, t('downloadsDone', { count: exportDownloads.length })),
                      h('ul', {
                        key: 'list',
                        style: { margin: 0, paddingLeft: 19, maxHeight: 180, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 3 },
                      }, exportDownloads.map((entry, index) => {
                        const name = entry && entry.name ? String(entry.name) : t('unknown');
                        const version = entry && entry.version ? String(entry.version) : t('unknown');
                        const detail = [entry && entry.range, entry && entry.requester].filter(Boolean).join(' · ');
                        return h('li', {
                          key: `${name}@${version}-${index}`,
                          title: detail || undefined,
                          style: Object.assign({}, S.mono, { color: T.label, fontSize: 11, overflowWrap: 'anywhere' }),
                        }, `${name}@${version}`);
                      })),
                    ])
                  : null,
                exportRequires
                  ? h('div', { key: 'requires', style: S.hint }, t('exportTarget', {
                      dsh: exportRequires.dshVersion || t('unknown'),
                      platform: exportRequires.platform || t('unknown'),
                      arch: exportRequires.arch || t('unknown'),
                    }))
                  : null,
                warningsBlock('warnings', exportResult.warnings),
              ])
            : null,
          pathError ? h('div', { key: 'path-error', role: 'alert', style: S.error }, pathError) : null,
          pathNotice ? h('div', { key: 'path-notice', role: 'status', style: Object.assign({}, S.hint, { overflowWrap: 'anywhere' }) }, pathNotice) : null,
        ]);

        const manifest = preview && preview.manifest ? preview.manifest : {};
        const stats = manifest && manifest.stats ? manifest.stats : {};
        const requires = manifest && manifest.requires ? manifest.requires : {};
        const previewName = manifest.name || manifest.packageName || (preview && preview.name) || (previewSource && previewSource.name) || t('unknown');
        const previewVersion = manifest.version || (preview && preview.version) || t('unknown');
        const nativeBlocked = Boolean(preview && preview.nativeCompatible === false);
        const previewPlugins = preview && Array.isArray(preview.plugins) ? preview.plugins : [];
        const statusText = (status) => {
          if (status === 'missing') return t('statusMissing');
          if (status === 'installed-same') return t('statusSame');
          if (status === 'installed-different') return t('statusDifferent');
          return t('statusUnknown');
        };
        const statusTone = (status) => {
          if (status === 'installed-same') return T.success;
          if (status === 'installed-different') return T.warn;
          if (status === 'missing') return T.muted;
          return T.error;
        };

        const previewBlock = preview
          ? h('div', { key: 'preview', style: { display: 'flex', flexDirection: 'column', gap: 12 } }, [
              h('h3', { key: 'title', style: Object.assign({}, S.sectionTitle, { fontSize: 13 }) }, t('previewTitle')),
              h('dl', { key: 'summary', style: { margin: 0, display: 'flex', flexDirection: 'column', gap: 7 } }, [
                summaryRow('name', t('packageName'), previewName, false),
                summaryRow('version', t('packageVersion'), previewVersion, true),
                summaryRow('dsh', t('sourceDsh'), requires.dshVersion || manifest.dshVersion, true),
                summaryRow('platform', t('sourcePlatform'), `${requires.platform || manifest.platform || t('unknown')}/${requires.arch || manifest.arch || t('unknown')}`, true),
                summaryRow('files', t('fileCount'), stats.files, false),
                summaryRow('size', t('fileSize'), formatBytes(stats.bytes), false),
                summaryRow('stats', t('packageStats'), t('exportStats', {
                  plugins: Number(stats.plugins) || 0,
                  packages: Number(stats.packages) || 0,
                  files: Number(stats.files) || 0,
                  bytes: formatBytes(stats.bytes) || t('unknown'),
                  native: stats.native === true ? t('nativeYes') : t('nativeNo'),
                  downloaded: Number(stats.downloaded) || 0,
                }), false),
              ]),
              h('div', { key: 'plugins', style: { display: 'flex', flexDirection: 'column', gap: 5 } }, [
                h('div', { key: 'label', style: { color: T.muted, fontWeight: 600 } }, t('pluginStatus')),
                previewPlugins.length
                  ? h('div', { key: 'rows', style: { display: 'flex', flexDirection: 'column' } }, previewPlugins.map((plugin, index) => {
                      const name = plugin && plugin.name ? String(plugin.name) : t('unknown');
                      const status = plugin && plugin.status;
                      return h('div', {
                        key: `${name}-${index}`,
                        style: { display: 'flex', alignItems: 'baseline', gap: 7, flexWrap: 'wrap', padding: '7px 2px', borderTop: index ? `1px solid ${T.border1}` : 'none' },
                      }, [
                        h('span', { key: 'name', style: Object.assign({}, S.mono, { color: T.label, overflowWrap: 'anywhere' }) }, name),
                        plugin && plugin.version ? tag('version', String(plugin.version), T.brand) : null,
                        tag('status', statusText(status), statusTone(status)),
                        plugin && plugin.installedVersion
                          ? h('span', { key: 'installed', style: S.hint }, t('installedVersion', { version: String(plugin.installedVersion) }))
                          : null,
                      ]);
                    }))
                  : h('div', { key: 'empty', style: S.hint }, t('noResults')),
              ]),
              warningsBlock('warnings', preview.warnings),
              nativeBlocked ? h('div', { key: 'native', role: 'alert', style: S.error }, t('nativeBlocked')) : null,
              h('div', { key: 'actions', style: { display: 'flex', alignItems: 'center', gap: 9, flexWrap: 'wrap' } }, [
                h('button', {
                  key: 'import',
                  type: 'button',
                  className: 'dsh-offline-export__button dsh-offline-export__button--primary',
                  disabled: nativeBlocked || busy || Boolean(importResult),
                  title: nativeBlocked ? t('nativeBlocked') : undefined,
                  onClick: doImport,
                }, importing ? t('importing') : t('confirmImport')),
              ]),
            ])
          : null;

        const importSection = h('section', { key: 'import', 'aria-labelledby': 'offline-export-import-title', style: S.section }, [
          h('div', { key: 'head', style: { display: 'flex', flexDirection: 'column', gap: 5 } }, [
            h('h2', { key: 'title', id: 'offline-export-import-title', style: S.sectionTitle }, t('importTitle')),
            h('p', { key: 'lead', style: S.lead }, t('importLead')),
          ]),
          h('div', {
            key: 'drop',
            onDragEnter: (event) => {
              event.preventDefault();
              if (!busy) setDragOver(true);
            },
            onDragOver: (event) => {
              event.preventDefault();
              if (!busy && !dragOver) setDragOver(true);
            },
            onDragLeave: (event) => {
              event.preventDefault();
              if (dragOver) setDragOver(false);
            },
            onDrop: (event) => {
              event.preventDefault();
              setDragOver(false);
              if (busy) return;
              const files = event.dataTransfer && event.dataTransfer.files;
              if (files && files.length) onFile(files[0]);
            },
            style: {
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 5,
              padding: '18px 16px',
              border: `1px dashed ${dragOver ? T.brand : T.border2}`,
              borderRadius: 9,
              background: dragOver ? T.bg2 : T.bg1,
              textAlign: 'center',
            },
          }, [
            h('div', { key: 'title', style: { fontWeight: 600 } }, t('dropHere')),
            h('div', { key: 'hint', style: S.hint }, t('dropHint')),
            h('button', {
              key: 'choose',
              type: 'button',
              className: 'dsh-offline-export__button',
              disabled: busy,
              onClick: () => {
                if (fileInput.current) fileInput.current.click();
              },
              style: { marginTop: 4 },
            }, t('chooseFile')),
            h('input', {
              key: 'file',
              ref: fileInput,
              className: 'dsh-offline-export__visually-hidden',
              type: 'file',
              accept: '.zip,.dsh-offline.zip,application/zip',
              'aria-label': t('chooseFile'),
              tabIndex: -1,
              disabled: busy,
              onChange: (event) => {
                const files = event.target.files;
                if (files && files.length) onFile(files[0]);
              },
            }),
            selectedFile
              ? h('div', { key: 'selected', style: { marginTop: 4, maxWidth: '100%' } }, [
                  h('span', { key: 'label', style: S.hint }, `${t('selectedFile')}: `),
                  h('code', { key: 'name', style: Object.assign({}, S.mono, { color: T.label, overflowWrap: 'anywhere' }) }, selectedFile.name || 'archive.zip'),
                ])
              : null,
          ]),
          h('form', {
            key: 'path-form',
            style: { display: 'flex', flexDirection: 'column', gap: 8 },
            onSubmit: (event) => {
              event.preventDefault();
              doInspect();
            },
          }, [
            h('div', { key: 'or', style: { color: T.muted, fontSize: 11 } }, t('orPath')),
            h('div', { key: 'path', style: { display: 'flex', flexDirection: 'column', gap: 4 } }, [
              h('label', { key: 'label', htmlFor: 'offline-export-archive-path', style: { color: T.muted } }, t('pathLabel')),
              h('input', {
                key: 'input',
                id: 'offline-export-archive-path',
                className: 'dsh-offline-export__input',
                style: S.mono,
                type: 'text',
                value: pathInput,
                placeholder: t('pathPlaceholder'),
                spellCheck: false,
                autoComplete: 'off',
                disabled: busy,
                onChange: (event) => onPathInput(event.target.value),
              }),
            ]),
            h('div', { key: 'actions', style: { display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' } }, [
              h('button', {
                key: 'inspect',
                type: 'submit',
                className: 'dsh-offline-export__button dsh-offline-export__button--primary',
                disabled: busy || (!selectedFile && !pathInput.trim()),
              }, inspecting ? t('inspecting') : t('inspectAction')),
              h('button', {
                key: 'clear',
                type: 'button',
                className: 'dsh-offline-export__button',
                disabled: busy || (!selectedFile && !pathInput && !preview && !importResult),
                onClick: clearImport,
              }, t('clear')),
            ]),
          ]),
          inspecting ? h(Progress, { key: 'inspect-progress', label: t('inspecting') }) : null,
          inspectError ? h('div', { key: 'inspect-error', role: 'alert', style: S.error }, t('inspectFailed') + inspectError) : null,
          previewBlock,
          importing ? h(Progress, { key: 'import-progress', label: t('importing') }) : null,
          importError ? h('div', { key: 'import-error', role: 'alert', style: S.error }, t('importFailed') + importError) : null,
          importResult
            ? h('div', { key: 'import-result', style: { display: 'flex', flexDirection: 'column', gap: 9, paddingTop: 10, borderTop: `1px solid ${T.border1}` } }, [
                h('div', {
                  key: 'done',
                  role: importResult.ok === false ? 'alert' : 'status',
                  style: { color: importResult.ok === false ? T.error : importResult.applied === false ? T.muted : T.success, fontWeight: 600 },
                }, importResult.ok === false ? t('importIncomplete') : importResult.applied === false ? t('importNothing') : t('importDone')),
                importResult.destination
                  ? h('div', { key: 'destination', style: { overflowWrap: 'anywhere' } }, [
                      h('span', { key: 'label', style: S.hint }, `${t('destination')}: `),
                      h('code', { key: 'value', style: Object.assign({}, S.mono, { fontSize: 11 }) }, String(importResult.destination)),
                    ])
                  : null,
                importResult.restartRequired ? h('div', { key: 'restart', style: S.warning }, t('restartRequired')) : null,
                warningsBlock('warnings', importResult.warnings),
                h('div', { key: 'results-label', style: { color: T.muted, fontWeight: 600 } }, t('results')),
                Array.isArray(importResult.results) && importResult.results.length
                  ? h('div', { key: 'results', style: { display: 'flex', flexDirection: 'column', gap: 6 } }, importResult.results.map((entry, index) => {
                      const ok = !entry || entry.ok !== false;
                      return h('div', { key: `${entry && entry.name ? entry.name : 'result'}-${index}`, style: { display: 'flex', alignItems: 'baseline', gap: 7, flexWrap: 'wrap' } }, [
                        h('span', { key: 'name', style: Object.assign({}, S.mono, { color: T.label, overflowWrap: 'anywhere' }) }, entry && entry.name ? String(entry.name) : t('unknown')),
                        entry && entry.application ? tag('application', String(entry.application), ok ? T.success : T.error) : tag('application', ok ? t('resultOk') : t('resultFailed'), ok ? T.success : T.error),
                        entry && entry.error ? h('span', { key: 'error', style: S.error }, String(entry.error)) : null,
                      ]);
                    }))
                  : h('div', { key: 'no-results', style: S.hint }, t('noResults')),
              ])
            : null,
        ]);

        return h('div', { className: 'dsh-offline-export', style: S.root }, [
          h('style', { key: 'style' }, CSS),
          header,
          loadError ? h('div', { key: 'load-error', role: 'alert', style: S.error }, t('stateFailed') + loadError) : null,
          exportSection,
          importSection,
        ]);
      }

      return function OfflineMigrationPanel() {
        return h(Boundary, null, h(Manager));
      };
    }

    return {
      name: NS,
      inject: ['slots'],
      isExportable,
      formatBytes,
      _test: { importArchive, buildExportBody, buildOpenBody },
      apply(ctx) {
        const dict = { zh, en };
        const localeBox = { current: undefined };
        const builtinDict = () => {
          try {
            return String(navigator.language || '').toLowerCase().startsWith('zh') ? zh : en;
          } catch (error) {
            return zh;
          }
        };
        const t = (key, params) => {
          const bound = localeBox.current;
          if (typeof bound === 'function') {
            try {
              const value = bound(key, params);
              if (typeof value === 'string' && value !== key) return value;
            } catch (error) {
              // Fall back to the bundled dictionary when a locale entry is absent.
            }
          }
          const table = builtinDict();
          const value = table[key];
          return typeof value === 'string' ? interpolate(value, params) : key;
        };

        const Panel = buildPanel(ctx, t);

        try {
          ctx.inject(['locale'], (scope) => {
            const locale = safeGet(scope, 'locale');
            if (!locale || typeof locale.register !== 'function') return undefined;
            const off = locale.register(NS, dict);
            localeBox.current = typeof locale.bind === 'function' ? locale.bind(NS) : undefined;
            return () => {
              localeBox.current = undefined;
              if (typeof off === 'function') off();
            };
          });
        } catch (error) {
          console.error('[offline-export] late-bind locale failed:', error);
        }

        try {
          ctx.slots.inject('settings.section', () => ctx.slots.register({
            name: 'settings.section',
            id: NS,
            order: 43,
            label: () => t('tab'),
            locale: NS,
            inject: () => ({ t }),
          }, Panel));
        } catch (error) {
          console.error('[offline-export] register settings.section failed:', error);
        }
      },
    };
  },
});
