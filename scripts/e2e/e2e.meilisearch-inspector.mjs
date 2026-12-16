// Browser gate for Inspector 2.18 + the real Meilisearch provider.
// The target and key are intentionally fixed to a disposable test service.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import console from 'node:console';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { createConnection } from 'node:net';
import process from 'node:process';
import { fileURLToPath, URL } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';

const root = fileURLToPath(new URL('../../', import.meta.url));
const fixture = fileURLToPath(
  new URL('../../tests/e2e/fixtures/fulltext-server.mjs', import.meta.url),
);
const inspector = 'http://127.0.0.1:6274';
const meili = 'http://127.0.0.1:7700';
const dead = 'http://127.0.0.1:7701';
const key = 'mcpadvisor-inspector-ci-fixture-only';
const marker = 'https://github.com/example/filesystem';
const processes = new Set();

function launch(command, args, env, stdio) {
  const child = spawn(command, args, { cwd: root, env, stdio, detached: true });
  const closed = new Promise((resolve, reject) => {
    child.once('error', reject);
    child.once('close', resolve);
  });
  // A launch can fail before its owner has reached the await below.
  void closed.catch(() => {});
  const proc = { child, closed };
  processes.add(proc);
  return proc;
}

async function stop(proc) {
  if (!proc) return;
  const { child, closed } = proc;
  const send = signal => {
    if (!child.pid) return;
    try {
      process.kill(-child.pid, signal);
    } catch (error) {
      if (error.code !== 'ESRCH') throw error;
    }
  };
  send('SIGTERM');
  // Also signal the process group if the launcher exited before its children.
  await Promise.race([closed.catch(() => {}), delay(1000)]);
  send('SIGKILL');
  await Promise.race([closed.catch(() => {}), delay(1000)]);
  processes.delete(proc);
}

async function waitFor(check, message) {
  for (let n = 0; n < 120; n++) {
    const value = await check();
    if (value) return value;
    await delay(250);
  }
  throw new Error(message);
}

async function closedPort(port) {
  const socket = createConnection({ host: '127.0.0.1', port });
  socket.setTimeout(1000, () => socket.destroy());
  try {
    const result = await Promise.race([
      once(socket, 'connect').then(() => false),
      once(socket, 'close').then(() => false),
    ]);
    return result;
  } catch (error) {
    return error.code === 'ECONNREFUSED';
  } finally {
    socket.destroy();
  }
}

function getMeili(path, options = {}) {
  return globalThis.fetch(meili + path, {
    ...options,
    redirect: 'error',
    signal: globalThis.AbortSignal.timeout(5000),
    headers: {
      Authorization: 'Bearer ' + key,
      'Content-Type': 'application/json',
    },
  });
}

const inherited = {
  PATH: process.env.PATH,
  HOME: process.env.HOME,
  CI: '1',
  PLAYWRIGHT_BROWSERS_PATH: process.env.PLAYWRIGHT_BROWSERS_PATH,
  NO_PROXY: '127.0.0.1,localhost',
};
const bin = process.env.MCP_TEST_INSPECTOR_BIN;
assert(bin, 'Set MCP_TEST_INSPECTOR_BIN to the pinned Inspector 2.18.0 launcher');
const shaPrefix = 'inspector_ci_' + randomUUID().replaceAll('-', '');

try {
  assert(await closedPort(6274), 'Inspector port is already in use');
  assert(await closedPort(7701), 'Negative-control port must have no listener');
  const service = await getMeili('/indexes?limit=1');
  assert(service.ok, 'Disposable Meilisearch on port 7700 did not accept the fixture key');

  for (const variant of ['positive', 'negative']) {
    const index = shaPrefix + '_' + variant;
    const stdioEnv = {
      MEILI_FULLTEXT_TEST_HOST: variant === 'positive' ? meili : dead,
      MEILI_FULLTEXT_TEST_KEY: key,
      MCP_PROTOCOL_INDEX: index,
      MCP_COMPASS_MAIN: 'false',
      ENABLE_CONSOLE_LOGGING: 'false',
      ENABLE_FILE_LOGGING: 'false',
    };
    const explicit = Object.entries(stdioEnv).flatMap(([name, value]) => [
      '-e',
      name + '=' + value,
    ]);
    const proxy = launch(
      bin,
      [
        '--protocol-era',
        'modern',
        ...explicit,
        process.execPath,
        fixture,
      ],
      {
        ...inherited,
        HOST: '127.0.0.1',
        BROWSER: 'none',
        MCP_INSPECTOR_SECRET_STORE: 'memory',
      },
      ['ignore', 'pipe', 'pipe'],
    );
    let receipt = '';
    for (const stream of [proxy.child.stdout, proxy.child.stderr]) {
      stream.setEncoding('utf8');
      stream.on('data', chunk => {
        receipt = (receipt + chunk).slice(-16384);
      });
    }
    try {
      const token = await waitFor(() => {
        if (proxy.child.exitCode !== null || proxy.child.signalCode !== null)
          throw new Error('Inspector exited before its authentication receipt');
        return receipt.match(
          /http:\/\/127\.0\.0\.1:6274\/?\?MCP_INSPECTOR_API_TOKEN=([a-f0-9]+)/,
        )?.[1];
      }, 'No loopback Inspector authentication receipt');
      await waitFor(
        () =>
          globalThis.fetch(inspector + '/health', {
            redirect: 'error',
            signal: globalThis.AbortSignal.timeout(1000),
          }).then(r => r.ok, () => false),
        'Inspector health check did not pass',
      );
      const browser = launch(
        process.execPath,
        ['node_modules/playwright/cli.js', 'test', '--config=tests/inspector-ci/playwright.config.ts'],
        {
          ...inherited,
          MCP_INSPECTOR_URL: inspector,
          MCP_AUTH_TOKEN: token,
          MCP_TEST_MEILI_VARIANT: variant,
        },
        ['ignore', 'pipe', 'pipe'],
      );
      // Only copy complete lines so a split log chunk cannot expose the token.
      for (const stream of [browser.child.stdout, browser.child.stderr]) {
        stream.setEncoding('utf8');
        let pending = '';
        const emit = line => console.log(line.replaceAll(token, '[redacted]'));
        stream.on('data', chunk => {
          const lines = (pending + chunk).split('\n');
          pending = lines.pop() ?? '';
          for (const line of lines) emit(line);
        });
        stream.on('end', () => {
          if (pending) emit(pending);
        });
      }
      assert.equal(await browser.closed, 0, 'Inspector browser test failed: ' + variant);
      processes.delete(browser);

      if (variant === 'positive') {
        const search = await getMeili('/indexes/' + index + '/search', {
          method: 'POST',
          body: JSON.stringify({ q: 'Filesystem' }),
        });
        assert(search.ok, 'Independent query of the selected Meilisearch index failed');
        const { hits } = await search.json();
        assert(hits.some(hit => JSON.stringify(hit).includes(marker)), 'Marker not present in target index');
      } else {
        assert(await closedPort(7701), 'Negative-control port gained a listener');
        assert.equal((await getMeili('/indexes/' + index)).status, 404, 'Negative control wrote to the positive backend');
      }
      console.log('Verified Inspector browser and independent Meilisearch evidence: ' + variant);
    } finally {
      await stop(proxy);
      if (variant === 'positive') await getMeili('/indexes/' + index, { method: 'DELETE' }).catch(() => {});
    }
    await waitFor(() => closedPort(6274), 'Inspector did not release its port');
  }
} finally {
  for (const proc of processes) await stop(proc);
}
