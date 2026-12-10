import { test } from 'node:test';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL, URL } from 'node:url';
import process from 'node:process';
import { startRawClient } from './helpers/raw-stdio-client.mjs';

const execFileAsync = promisify(execFile);
const root = fileURLToPath(new URL('../../', import.meta.url));
const fixture = fileURLToPath(
  new URL('./fixtures/offline-stdio-server.mjs', import.meta.url),
);
const catalog = JSON.parse(
  await readFile(
    new URL('../../data/mcp_server_list.json', import.meta.url),
    'utf8',
  ),
);

for (const mode of ['default', 'console', 'main']) {
  test(
    `default offline MCP keeps every stdout line protocol-only (${mode} logging)`,
    { timeout: 45000 },
    async () => {
      const logsDir = await mkdtemp(join(tmpdir(), 'mcp-offline-stdio-'));
      const client = startRawClient(fixture, {
        cwd: root,
        env: {
          PATH: process.env.PATH,
          MCP_COMPASS_MAIN: String(mode === 'main'),
          ENABLE_CONSOLE_LOGGING: String(mode === 'console'),
          ENABLE_FILE_LOGGING: 'false',
          LOG_LEVEL: 'debug',
          LOGS_DIR: logsDir,
        },
      });
      try {
        const discovered = await client.request('server/discover');
        assert.deepEqual(discovered.result.supportedVersions, ['2026-07-28']);
        assert.equal(discovered.result.resultType, 'complete');
        assert.equal(discovered.result.cacheScope, 'private');
        const tools = await client.request('tools/list');
        assert.ok(
          tools.result.tools.some(
            tool => tool.name === 'recommend-mcp-servers',
          ),
        );
        const search = taskDescription =>
          client.request('tools/call', {
            name: 'recommend-mcp-servers',
            arguments: { taskDescription },
          });
        const results = await Promise.all(
          ['GitHub', 'PostgreSQL', 'Slack', 'Filesystem'].map(search),
        );
        for (const response of results) {
          assert.equal(response.result.isError, false);
          assert.ok(
            response.result.content.some(
              item => item.type === 'text' && item.text.includes('Title:'),
            ),
          );
        }
        assert.deepEqual(
          (await search('GitHub')).result,
          results[0].result,
          'warm search preserves the response',
        );
        assert.equal((await search(42)).result.isError, true);
        assert.ok((await client.request('tools/list')).result.tools.length > 0);
      } finally {
        await client.close();
        await rm(logsDir, { recursive: true, force: true });
      }
      assert.equal(client.report.messages.length, 9);
      assert.deepEqual(
        client.report.violations,
        [],
        'every stdout line must be valid JSON-RPC',
      );
      assert.match(client.report.stderr, /Loading fallback data from:/);
      assert.match(
        client.report.stderr,
        new RegExp(`Successfully added ${catalog.length} fallback entries`),
      );
      assert.equal(
        (
          client.report.stderr.match(
            /Successfully added \d+ fallback entries/g,
          ) || []
        ).length,
        1,
      );
      assert.match(client.report.stderr, /Text search - query keywords:/);
      if (mode !== 'default') {
        assert.match(
          client.report.stderr,
          /ServerService initialized successfully/,
        );
        assert.match(client.report.stderr, /Server running on stdio/);
      }
    },
  );
}

for (const mode of ['default', 'console', 'file', 'main']) {
  test(`config, installation and every enabled log level stay off stdout (${mode})`, async () => {
    const directory = await mkdtemp(join(tmpdir(), 'mcp-diagnostic-'));
    const configFile = join(directory, 'config.json');
    await writeFile(configFile, JSON.stringify({ stdioRegression: true }));
    try {
      const { stdout, stderr } = await execFileAsync(
        process.execPath,
        [
          fileURLToPath(
            new URL('./fixtures/runtime-diagnostics.mjs', import.meta.url),
          ),
        ],
        {
          cwd: root,
          env: {
            PATH: process.env.PATH,
            CONFIG_FILE: configFile,
            MCP_COMPASS_MAIN: String(mode === 'main'),
            ENABLE_CONSOLE_LOGGING: String(mode === 'console'),
            ENABLE_FILE_LOGGING: String(mode === 'file'),
            LOG_LEVEL: 'debug',
            LOGS_DIR: directory,
          },
          timeout: 10000,
        },
      );
      assert.equal(stdout, '');
      assert.match(stderr, /Loading custom config from:/);
      assert.match(stderr, /Found MCP configuration headings:/);
      assert.match(stderr, /Best matching heading:/);
      for (const level of ['error', 'warn', 'info', 'http', 'debug']) {
        if (mode === 'console' || mode === 'main')
          assert.ok(stderr.includes(`STDIO_LOG_LEVEL_${level}`));
        else assert.ok(!stderr.includes(`STDIO_LOG_LEVEL_${level}`));
      }
      if (mode === 'file' || mode === 'main') {
        const log = await readFile(join(directory, 'all.log'), 'utf8');
        for (const level of ['error', 'warn', 'info', 'http', 'debug'])
          assert.ok(log.includes(`STDIO_LOG_LEVEL_${level}`));
      }
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });
}

test(
  'default offline MCP does not recommend unrelated products for an explicit specific request',
  { timeout: 45000 },
  async () => {
    const client = startRawClient(fixture, {
      cwd: root,
      env: {
        PATH: process.env.PATH,
        ENABLE_CONSOLE_LOGGING: 'false',
        ENABLE_FILE_LOGGING: 'false',
      },
    });
    try {
      await client.request('server/discover');
      const search = taskDescription =>
        client.request('tools/call', {
          name: 'recommend-mcp-servers',
          arguments: { taskDescription },
        });
      for (const query of [
        'I need a NeverKnown-specific database tool',
        '需要 neverknown-specific 数据库工具',
      ]) {
        const response = await search(query);
        assert.equal(response.result.isError, false);
        assert.ok(
          response.result.content.some(
            item =>
              item.type === 'text' &&
              item.text.includes('No matching MCP servers found') &&
              !item.text.includes('Title:'),
          ),
        );
      }
      const known = await search('I need a GitHub-specific MCP tool');
      assert.equal(known.result.isError, false);
      assert.ok(
        known.result.content.some(
          item => item.type === 'text' && item.text.includes('Title: GitHub'),
        ),
      );
      const generic = await search('I need a task-specific database tool');
      assert.equal(generic.result.isError, false);
      assert.ok(
        generic.result.content.some(
          item => item.type === 'text' && item.text.includes('Title:'),
        ),
      );
    } finally {
      await client.close();
    }
    assert.equal(client.report.messages.length, 5);
    assert.deepEqual(client.report.violations, []);
  },
);

test(
  'offline MCP reads its catalog from an unrelated working directory',
  { timeout: 45000 },
  async () => {
    const cwd = await mkdtemp(join(tmpdir(), 'mcp-offline-cwd-'));
    const client = startRawClient(fixture, {
      cwd,
      env: {
        PATH: process.env.PATH,
        ENABLE_CONSOLE_LOGGING: 'false',
        ENABLE_FILE_LOGGING: 'false',
      },
    });
    try {
      await client.request('server/discover');
      const { result } = await client.request('tools/call', {
        name: 'recommend-mcp-servers',
        arguments: {
          taskDescription:
            'Find MCP servers for reading GitHub repositories and issues',
          keywords: ['GitHub'],
        },
      });
      assert.equal(result.isError, false);
      assert.ok(
        result.content.some(
          item =>
            item.type === 'text' &&
            item.text
              .split(/\n(?=Server \d+:)/)
              .some(
                block =>
                  /^Title: GitHub$/m.test(block) &&
                  /^Source URL: https:\/\/github\.com\/modelcontextprotocol\/servers$/m.test(
                    block,
                  ),
              ),
        ),
        'the offline result includes GitHub and its source, not an empty match',
      );
      assert.deepEqual(client.report.violations, []);
    } finally {
      await client.close();
      await rm(cwd, { recursive: true, force: true });
    }
  },
);


test(
  'npm tarball CLI loads the packaged offline catalog from both working directories',
  { timeout: 360000 },
  async () => {
    const temp = await mkdtemp(join(tmpdir(), 'mcp-packed-offline-'));
    const prefix = join(temp, 'install');
    const empty = join(temp, 'empty');
    const preload = join(temp, 'no-network.mjs');
    try {
      await mkdir(prefix);
      await mkdir(empty);
      // Exercise the actual distribution, not the source tree or a fixture server.
      const { stdout } = await execFileAsync(
        'npm',
        ['pack', '--ignore-scripts', '--json', '--pack-destination', temp],
        { cwd: root, timeout: 60000, maxBuffer: 4 * 1024 * 1024 },
      );
      const [packed] = JSON.parse(stdout);
      assert.ok(packed.files.some(file => file.path === 'data/mcp_server_list.json'));
      // The installed CLI loads native dependencies whose install scripts prepare
      // their binaries. Leave the pack step script-free, but install normally.
      await execFileAsync(
        'npm',
        [
          'install', '--prefix', prefix, '--ignore-scripts=false', '--no-audit',
          '--no-fund', '--no-package-lock', join(temp, packed.filename),
        ],
        { cwd: prefix, timeout: 240000, maxBuffer: 4 * 1024 * 1024 },
      );
      const installed = join(prefix, 'node_modules', '@xiaohui-wang', 'mcpadvisor');
      const manifest = JSON.parse(await readFile(join(installed, 'package.json'), 'utf8'));
      const cli = join(installed, manifest.bin.mcpadvisor);
      const installedCatalog = JSON.parse(
        await readFile(join(installed, 'data', 'mcp_server_list.json'), 'utf8'),
      );
      assert.deepEqual(installedCatalog, catalog);

      // Fail network requests at the transport boundary before importing the
      // real CLI. Providers, catalog, ranking and protocol remain unmodified.
      await writeFile(preload, [
        "import http from 'node:http';",
        "import https from 'node:https';",
        "import { syncBuiltinESMExports } from 'node:module';",
        "const offline = () => { throw new Error('Network disabled for packed offline regression'); };",
        "globalThis.fetch = async () => offline();",
        "http.request = http.get = https.request = https.get = offline;",
        "syncBuiltinESMExports();",
      ].join('\n'));
      const env = {
        PATH: process.env.PATH,
        HOME: temp,
        NODE_OPTIONS: '--import=' + pathToFileURL(preload).href,
        ENABLE_CONSOLE_LOGGING: 'false',
        ENABLE_FILE_LOGGING: 'false',
      };

      for (const cwd of [empty, prefix]) {
        const client = startRawClient(cli, { cwd, env });
        try {
          const discovery = await client.request('server/discover');
          assert.deepEqual(discovery.result.supportedVersions, ['2026-07-28']);
          const { result } = await client.request('tools/call', {
            name: 'recommend-mcp-servers',
            arguments: {
              taskDescription: 'Find MCP servers for reading GitHub repositories and issues',
              keywords: ['GitHub'],
            },
          });
          assert.equal(result.isError, false, cwd);
          assert.ok(
            result.content.some(item =>
              item.type === 'text' &&
              item.text.split(/\n(?=Server \d+:)/).some(block =>
                /^Title: GitHub$/m.test(block) &&
                /^Source URL: https:\/\/github\.com\/modelcontextprotocol\/servers$/m.test(block),
              ),
            ),
            'packaged GitHub recommendation and source missing from ' + cwd,
          );
        } finally {
          await client.close();
        }
        assert.deepEqual(client.report.violations, []);
        assert.match(
          client.report.stderr,
          new RegExp('Successfully added ' + installedCatalog.length + ' fallback entries'),
        );
      }

      // Explicit paths must still beat the bundled catalog, including paths
      // relative to the caller's cwd and the existing setter API.
      const custom = [{
        id: 'custom-catalog-regression',
        name: 'Custom catalog regression',
        repository: { url: 'https://example.invalid/custom-catalog' },
      }];
      await writeFile(join(empty, 'custom.json'), JSON.stringify(custom));
      const loader = pathToFileURL(join(
        installed, 'build', 'services', 'providers', 'offline', 'offlineDataLoader.js',
      )).href;
      await execFileAsync(process.execPath, [
        '--input-type=module', '--eval', [
          "import assert from 'node:assert/strict';",
          "const { OfflineDataLoader } = await import(process.argv[1]);",
          "const expected = ['custom-catalog-regression'];",
          "const explicit = new OfflineDataLoader('custom.json');",
          "assert.deepEqual((await explicit.loadFallbackData()).map(x => x.id), expected);",
          "const changed = new OfflineDataLoader();",
          "changed.setFallbackDataPath('custom.json');",
          "assert.deepEqual((await changed.loadFallbackData()).map(x => x.id), expected);",
          "const missing = new OfflineDataLoader('absent.json', { disableFallbackPaths: true });",
          "assert.deepEqual(await missing.loadFallbackData(), []);",
        ].join('\n'), loader,
      ], { cwd: empty, env, timeout: 30000 });
    } finally {
      await rm(temp, { recursive: true, force: true });
    }
  },
);
