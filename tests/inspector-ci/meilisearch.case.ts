import { test, expect } from '@playwright/test';
import { ModernInspector } from '../helpers/modern-inspector.js';

test('Inspector reads the selected disposable Meilisearch, not a fallback', async ({ page }) => {
  const origin = process.env.MCP_INSPECTOR_URL;
  const variant = process.env.MCP_TEST_MEILI_VARIANT;
  expect(origin).toBe('http://127.0.0.1:6274');
  expect(variant === 'positive' || variant === 'negative').toBe(true);
  await page.route('**/*', route =>
    new URL(route.request().url()).origin === origin
      ? route.continue()
      : route.abort(),
  );

  const inspector = new ModernInspector(page);
  await inspector.connect();
  const { message, text } = await inspector.call('recommend-mcp-servers', {
    taskDescription: 'Filesystem',
  });
  expect(message.error).toBeUndefined();
  expect(message.result?.resultType).toBe('complete');
  expect(message.result?.isError).toBe(false);

  const marker = 'https://github.com/example/filesystem';
  if (variant === 'positive') {
    expect(text).toContain('Title: Filesystem');
    expect(text).toContain(marker);
  } else {
    expect(text).toMatch(/No matching MCP servers found/);
    expect(text).not.toContain(marker);
  }
});
