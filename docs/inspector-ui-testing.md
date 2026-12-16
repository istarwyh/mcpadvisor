# Inspector v2 UI validation

Both UI runners use the official `@modelcontextprotocol/inspector@2.18.0`
package and launch with
`--protocol-era modern` because MCPAdvisor's source server supports MCP
`2026-07-28`, not the Inspector's default legacy initialize handshake.
No global `mcp-inspector` installation is required. This release requires
Node.js 22.23.4+, 24.22.1+, or 26.12.1+ on the respective supported release
lines. The application has a separate Node.js floor. First use downloads the
pinned package through npm.

Install the repository's frozen dependencies with pnpm 8.15.9. If dependencies
were installed with `--ignore-scripts`, rebuild the existing `sharp` dependency
before starting the real server (`pnpm rebuild sharp`). Install this repository's
Playwright Chromium (`pnpm exec playwright install chromium`). These steps do not
require changing the lockfile or adding a similarly named third-party package.

Run the migrated Inspector suite:

```sh
pnpm run test:e2e headless tests/e2e/mcp-inspector.spec.ts
```

Without a test path, the runner retains Playwright's default complete test
selection. Extra arguments after the mode are forwarded unchanged. The migrated
suite requires authentication rather than silently skipping when no token is set.
It checks modern connection/discovery and tool enumeration, the three existing
recommendation queries, installation guidance, client-side empty-input prevention and the existing
30-second response bound. The helper observes actual Inspector SSE responses and
matches each tool call by request ID; it does not replace responses. It also checks
that returned content is rendered in the UI.

These checks do not prove online provider coverage, ranking quality, deployment,
or installation of an MCP server. The installation tool generates guidance only.
The automatic **Inspector Chromium and disposable Meilisearch** job is separate.
It starts two Inspector sessions against the repository's real MCP search-provider
fixture: the first must return the expected catalog marker from its own disposable
Meilisearch index (also verified by a separate Meilisearch query); the second uses
a loopback port with no listener and must not return the marker or create an index
on the positive server. Each session receives explicit fixture environment settings
before the MCP child starts. The CI job uses only a synthetic key and disables
Playwright trace, video and screenshot artifacts. The older environment-switching
suite is not the CI acceptance for Inspector 2.18.

To repeat the isolated gate, use Linux with a disposable Meilisearch 1.15 instance
at 127.0.0.1:7700 configured with the synthetic key
`mcpadvisor-inspector-ci-fixture-only`. Keep 7701 and 6274 free, build MCPAdvisor,
and install the pinned Inspector and the Chromium browser as above. Set
`MCP_TEST_INSPECTOR_BIN` to the absolute path of the pinned launcher and run
`node scripts/e2e/e2e.meilisearch-inspector.mjs`. Do not use a shared or production
Meilisearch instance. Continue running the independent protocol, evaluation, type,
lint, build and unit-test gates.

Inspector secrets use memory-only storage. `mcp-inspector.log` is mode 0600 but
contains a short-lived authentication token. Playwright traces and error reports
can also include the authenticated URL. Keep those artifacts local, redact tokens
before sharing, and do not upload raw traces as CI artifacts.

Official documentation:
- https://github.com/modelcontextprotocol/inspector/blob/main/docs/mcp-server-configuration.md
- https://github.com/modelcontextprotocol/inspector/blob/main/docs/v1-to-v2-migration.md
