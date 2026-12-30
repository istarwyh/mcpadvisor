import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { URL } from 'node:url';

const catalog = JSON.parse(
  await readFile(
    new URL('../../data/mcp_server_list.json', import.meta.url),
    'utf8',
  ),
);

test('catalog keeps Qwen discovery without an unverified installation recipe', () => {
  const qwen = catalog.find(server => server.id === 'qwen-max');
  const chart = catalog.find(server => server.id === 'quickchart');
  assert.ok(qwen, 'Qwen discovery metadata must not be removed');
  assert.match(qwen.repository.url, /MCP-server-Qwen_Max$/i);
  assert.ok(qwen.arguments.DASHSCOPE_API_KEY.required);
  // The upstream README documents a source build and Smithery, not a
  // verified direct npm executable for this catalog entry.
  assert.equal(qwen.installations?.npm, undefined);
  assert.deepEqual(chart?.installations.npm.args, [
    '-y',
    '@gongrzhe/quickchart-mcp-server',
  ]);
});
