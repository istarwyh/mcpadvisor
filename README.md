# MCP Advisor

[English](README.md) | [简体中文](README_zh.md)

**MCP Advisor is an MCP server that helps agents discover other MCP servers.**
It applies **Progressive Discovery at the server level**: describe a task in
natural language, get a shortlist from multiple sources, then request setup
guidance for the server you choose.

[Try locally](#try-one-task-locally) · [Production pilot](#production-pilot-help-us-validate-the-design)

## Why discover servers first?

Tool Search helps an agent select tools without putting every tool schema into
its model context. But there is an earlier decision: **which servers are worth
connecting to for this task?** If a host must first connect to every server,
authorize access and fetch `tools/list`, deferring schema loading only saves part
of the cost. Server-level discovery aims to narrow that set before connection
and complements host-side Tool Search. See MCP's
[Dynamic Server Management](https://modelcontextprotocol.io/docs/2026-07-28/develop/clients/client-best-practices#dynamic-server-management).

For production agents, tasks, caller permissions, catalogs and server versions
can vary between requests. A shared Advisor could let different hosts reuse
task retrieval, ranking and evaluation rather than each building a discovery
system. Fewer unnecessary connections, smaller contexts and faster correct
calls are hypotheses to measure, not established savings. For a small, fixed
workflow, configure known tools directly; another discovery round is unnecessary.

## Try one task locally

Find servers that can inspect a PostgreSQL database's table schema without
writing data. Start Advisor using [the current source or pinned npm package](#choose-a-runtime).
With an MCP 2026-07-28 client, discover Advisor's tools and call
`recommend-mcp-servers` with these tool arguments (not a JSON-RPC envelope):

```json
{
  "taskDescription": "Find MCP servers for read-only inspection of PostgreSQL table schemas",
  "keywords": ["PostgreSQL"],
  "capabilities": ["schema inspection", "read-only"]
}
```

The [SDK example](docs/MCP_2026_MIGRATION.md#connect-with-the-official-sdk)
shows how to list tools and make the call over loopback HTTP (or substitute
the documented stdio transport): replace the `advisor.callTool` arguments with
the JSON above and run `TEST_SEARCH=true node verify-mcp.mjs`. The current tool returns
MCP text content with candidate titles, descriptions, source URLs and ranking
scores, or a no-match message. Actual results depend on the enabled catalogs and
availability; the example is a reproducible request, not a captured response or
proof that a candidate enforces read-only access. Local stdio may access online
sources and download an embedding model: use a non-sensitive task.

| | Developer setup — available today | Production agent — proposed pilot |
| --- | --- | --- |
| When | Setting up a development environment | A new task needs capabilities beyond resident tools |
| Discover | Candidate projects from configured catalogs | Candidates within the caller's approved catalog, matching the read-only requirement |
| Next | Choose a candidate, request `install-mcp-server` with `mcpName` and `sourceUrl`, review and connect manually | Host resolves a stable candidate ID using trusted configuration, connects on demand, checks tool definitions and calls with authorized credentials |
| No match | Refine the task or check source health | Report no authorized match or source failure; never silently fall back to public services |

**Discovery does not grant invocation rights.** Today Advisor returns
recommendation text and setup guidance; it does not install software, mutate
client configuration, attest to target safety or reachability, load downstream
tool schemas on demand, or proxy/execute target tools. Per-caller catalog
authorization and a private-only retrieval path are pilot requirements, not
existing guarantees.

## Production pilot: help us validate the design

We are looking for 2–3 teams already operating agents with an internal MCP
catalog. Start with one team, an approved catalog and a reference host in a
read-only test; do not use the default CLI with sensitive internal tasks.
The [pilot roadmap](docs/ROADMAP.md) defines isolation and success criteria.
Share your host type, approximate catalog size, current selection method and
one sanitized example of a wrong or missed selection in
[RFC #60](https://github.com/istarwyh/mcpadvisor/issues/60).
Do not share internal URLs, credentials or business data. The proposed pilot
will not report real queries by default.

## Start here

1. **Use the current source:** follow the [Quick Start](docs/GETTING_STARTED.md)
   for MCP 2026-07-28 clients, stdio, or HTTP.
2. **Install from npm:** use `@xiaohui-wang/mcpadvisor@2.0.1` with a client
   configured for MCP 2026-07-28.
3. **Develop or diagnose:** read [Contributing](CONTRIBUTING.md),
   [Architecture](docs/ARCHITECTURE.md), and [Technical Reference](docs/TECHNICAL_REFERENCE.md).
   For current protocol failures, start with the [migration guide](docs/MCP_2026_MIGRATION.md).

### Award and project background

MCP Advisor is developed by the `mcpadvisor` team, which won second prize at the
inaugural OceanBase AI Hackathon in 2025 (首届 OceanBase AI 黑客松大赛).
The [organizer's May 19 event report](https://www.modb.pro/db/1924452526657646592)
names the team and describes its MCP search and recommendation project; the event
concluded in Guangzhou on May 17, 2025.
The [author's OceanBase community post](https://ask.oceanbase.com/t/topic/35625183)
connects that project to this repository. This is historical recognition, not a
benchmark or endorsement of every current feature.

## What is available?

| Capability | Current-source status |
| --- | --- |
| `recommend-mcp-servers` | Task-based recommendations with optional keywords/capabilities |
| `install-mcp-server` | Installation guidance/configuration text only; no automatic installation |
| Meilisearch, Compass, GetMCP | Constructed by the CLI; external availability/configuration still matters |
| Local catalog / offline provider | Enabled by SearchService by default; embeddings can require a model download |
| Nacos discovery | Opt-in; CLI requires address, username **and** password |
| Cline Marketplace | Implemented, opt-in via `CLINE_MARKETPLACE_ENABLED=true` |
| FlashRank reranking | Implemented, default off; separately started Python service and model |
| Search-quality evaluation | Evaluation tooling and illustrative fixtures; not proof of production quality |
| Automatic installation / downstream connection and invocation / quality guarantees | Not implemented / not established |
| Private-only, identity-scoped catalog / machine-readable candidate summaries | Planned production pilot; not implemented by the CLI |

The active Meilisearch provider uses text search. Offline retrieval combines text
and vectors; this is not universal vector search, adaptive query weighting, or a
guarantee of five results. Online providers still run alongside offline data.

## Choose a runtime

### Current source (modern protocol)

Use Node.js 20+ for the application; [Inspector 2.18.0](./docs/inspector-ui-testing.md)
has separate development-tool requirements. Use the pinned pnpm 8.15.9 from `package.json`.

```sh
git clone https://github.com/istarwyh/mcpadvisor.git
cd mcpadvisor
corepack enable
pnpm install --frozen-lockfile
pnpm run build
node build/index.js
```

The default is stdio. Diagnostics must not go to stdout. For local HTTP:

```sh
TRANSPORT_TYPE=http SERVER_HOST=127.0.0.1 SERVER_PORT=3000 node build/index.js
```

Connect a compatible MCP 2026-07-28 client to `http://127.0.0.1:3000/mcp`.
See the [official SDK client example](docs/MCP_2026_MIGRATION.md#connect-with-the-official-sdk).
HTTP is stateless, with a fresh protocol server per request; provider caches can
remain process-scoped. Old SSE/REST modes are rejected and old HTTP paths return
410. Modern POST responses may still use SSE encoding. There is no built-in
authentication or cross-origin browser CORS: keep loopback binding unless you
provide an independently secured gateway. Hosting acceptance is not implied.

### npm package

```sh
npx -y @xiaohui-wang/mcpadvisor@2.0.1
```

Version 2 requires an MCP 2026-07-28 client. The command starts a stdio
server and waits for a client. See the [migration guide](docs/MCP_2026_MIGRATION.md)
before upgrading an older setup. For a legacy client that cannot upgrade, the
historical rollback artifact is pinned to `@xiaohui-wang/mcpadvisor@1.0.5`
with its matching legacy client/endpoint configuration; it is not the modern
runtime. The pinned version in this guide is not a claim of a new release or
third-party hosted deployment.

### Third-party installers

Marketplace/Smithery listings and their installers are independently maintained.
Check the selected artifact/version, permissions, and transport before running
them. This guide does not certify that they deliver the current modern source.

## Configure and extend

The CLI does not read `SEARCH_PROVIDER`, `SEARCH_LIMIT`, or
`SEARCH_MIN_SIMILARITY`. Provider injection and `SearchOptions` belong to the
programmatic SearchService API, not invented environment flags.
Do not import SearchService from the npm root: the package entry is a CLI with
startup side effects. See the [source-checkout API examples](docs/TECHNICAL_REFERENCE.md).

| Topic | Guide |
| --- | --- |
| CLI, HTTP, Nacos credentials and programmatic options | [Quick Start](docs/GETTING_STARTED.md) |
| Local Meilisearch lifecycle | [Local Meilisearch](docs/MEILISEARCH_LOCAL.md) |
| Text-search behavior | [Full-text search](docs/full-text-search.md) |
| Optional Cline source | [Cline Marketplace](docs/cline-marketplace.md) |
| Optional local model service, failure fallback and privacy | [FlashRank](docs/professional-reranking.md) |
| Judgments, metrics and illustrative-data limits | [Search-quality evaluation](docs/search-quality-evaluation.md) |
| Inspector prerequisites and focused browser checks | [Inspector UI testing](docs/inspector-ui-testing.md) |
| Modern protocol and rollback boundaries | [MCP migration](docs/MCP_2026_MIGRATION.md) |
| Operational diagnostics | [Troubleshooting](docs/TROUBLESHOOTING.md) |

The hosting-related documentation [PR #40](https://github.com/istarwyh/mcpadvisor/pull/40)
was merged on 2026-10-31 UTC. This is documentation delivery, not a hosted
migration: [#36's acceptance update](https://github.com/istarwyh/mcpadvisor/issues/36#issuecomment-6563194508)
keeps real gateway authentication, proxy/metadata behavior, tool calls and
rollback open. Use the migration guide and [hosting status](docs/CHATMCP_HOSTING.md)
for current boundaries. Search quality remains tracked separately in
[#13](https://github.com/istarwyh/mcpadvisor/issues/13).

## Validate a change

```sh
pnpm run check
pnpm test
pnpm run build
pnpm run test:protocol
```

These cover lint/format, Vitest, production compilation, and focused offline
protocol/startup checks respectively. They do not prove live provider availability
or ranking quality. The aggregate Playwright suite is `pnpm run test:e2e`
(`scripts/e2e/e2e.run.sh`); it needs its documented browser/service prerequisites.
A selected Inspector spec is not the aggregate suite. See
[Contributing](CONTRIBUTING.md) and [Inspector UI testing](docs/inspector-ui-testing.md).

## Project direction and documentation

The [Roadmap](docs/ROADMAP.md) prioritizes validating production server-level
discovery. It preserves the original vision of finding and choosing from many
MCPs, feedback and learning, dynamic planning/orchestration, SDKs and ecosystem
expansion as historical proposals, not delivery dates. Enterprise discovery
continues alongside developer setup. Cline and FlashRank are implemented optional
features, not open implementation TODOs. Expand the scope only with evidence
from real tasks, safety tests and independently reviewed evaluation.

The [documentation review record](docs/DOCUMENTATION_REVIEW.md) identifies the
source baseline, verification boundaries, and language-mirror policy.
Contributions are welcome through an issue and a focused, tested pull request.
