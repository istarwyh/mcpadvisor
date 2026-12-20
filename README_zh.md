# MCP Advisor

[English](README.md) | [简体中文](README_zh.md)

**MCP Advisor 是一个帮 Agent 发现其他 MCP Server 的 MCP Server。**
它将渐进式发现（Progressive Discovery）用在选择 Server 这一步：用自然语言描述任务，
从多个来源获得候选，选定后再按需获取安装与配置指导。

[本地示例](#本地试一个任务) · [生产试点](#生产试点一起验证这个方向)

## 为什么先发现 Server？

Tool Search 帮助 Agent 选工具，而不必把所有 Tool Schema 都放入模型上下文。
但还有一个更早的决策：**这次任务值得连接哪些 Server？** 如果 Host 必须先连接所有
Server、授权并获取 `tools/list`，延迟加载 Schema 只能省掉其中一部分成本。
Server 级发现旨在连接前缩小候选范围，与 Host 的 Tool Search 互补。
参见 MCP 的 [Dynamic Server Management](https://modelcontextprotocol.io/docs/2026-07-28/develop/clients/client-best-practices#dynamic-server-management)。

线上 Agent 的任务、调用者权限、可用目录和 Server 版本可能随请求变化。
共享 Advisor 有望让不同 Host 复用任务检索、候选排序和评测能力，而无需分别建设发现系统。
减少无效连接、上下文占用及首次正确调用耗时，是待验证的价值，而非已经测得的收益。
工具少且固定的工作流可以直接配置常驻工具，无需增加一次发现调用。

## 本地试一个任务

查找能够只读查看 PostgreSQL 表结构的 MCP Server。
按[当前源码或固定 npm 版本的说明](#选择运行方式)启动 Advisor。
使用支持 MCP 2026-07-28 的客户端发现 Advisor 的工具，并调用
`recommend-mcp-servers`，参数如下（工具参数，并非完整 JSON-RPC 请求）：

```json
{
  "taskDescription": "查找能只读查看 PostgreSQL 表结构的 MCP 服务器",
  "keywords": ["PostgreSQL"],
  "capabilities": ["schema inspection", "read-only"]
}
```

[SDK 示例](docs/MCP_2026_MIGRATION.md#connect-with-the-official-sdk)演示本机 HTTP 调用（也可按示例切换 stdio）：
将 `advisor.callTool` 的工具参数替换为上述 JSON，执行 `TEST_SEARCH=true node verify-mcp.mjs`。
当前工具返回 MCP 文本内容，包含候选名称、描述、来源 URL 和排序分数，也可能提示无匹配。
实际结果取决于启用的目录与可用性；这是可复现的请求示例，不是实测响应，
也不证明候选真正具备只读权限。即使本地 stdio 也可能访问在线来源及下载嵌入模型，请使用非敏感任务。

| | 个人开发者 · 现在可用 | 生产 Agent · 拟验证 |
| --- | --- | --- |
| 何时发现 | 配置开发环境时 | 任务到来，常驻工具无法满足时 |
| 发现什么 | 从已配置目录获取候选项目 | 从调用者获批的目录中筛选符合只读要求的候选 |
| 下一步 | 选定候选，向 `install-mcp-server` 提供 `mcpName` 和 `sourceUrl`，自行核验并接入 | Host 从可信配置解析稳定候选 ID，按需连接、检查工具定义并使用获批凭据调用 |
| 找不到时 | 补充任务约束或核查来源状态 | 明确无获批匹配或来源故障，不擅自回退公网服务 |

**发现结果不授予调用权限。** 当前 Advisor 返回推荐文本和接入指导，
不会自动安装、改写客户端配置、认证目标服务的安全性或可达性、按需加载下游 Tool Schema，
也不会代理或执行目标工具。按调用者授权过滤目录和仅私有来源检索是试点要求，而不是当前保证。

## 生产试点：一起验证这个方向

我们希望和 2–3 个已有内部 MCP 目录、正在运营 Agent 的团队共同验证。
从一个团队、一份批准目录和一个参考 Host 的只读测试开始；不要把敏感内部任务交给默认 CLI。
[试点路线图](docs/ROADMAP.md)列出隔离要求及效果验收标准。
欢迎在 [RFC #60](https://github.com/istarwyh/mcpadvisor/issues/60) 反馈：
Host 类型、目录规模区间、现有选法，以及一个脱敏的误选或漏选案例。
请勿贴内网地址、凭证或业务数据。拟议试点默认不上报真实查询。

## 从这里开始

1. **使用当前源码**：[快速开始](docs/GETTING_STARTED.zh-CN.md) 介绍 MCP 2026-07-28、
   stdio 和 HTTP。
2. **通过 npm 安装**：使用 `@xiaohui-wang/mcpadvisor@2.0.1`，客户端需要支持 MCP 2026-07-28。
3. **开发与排障**：阅读[贡献指南](CONTRIBUTING.zh-CN.md)、
   [系统架构](docs/ARCHITECTURE.zh-CN.md)和[技术参考](docs/TECHNICAL_REFERENCE.zh-CN.md)。
   当前协议问题优先看[迁移指南（英文）](docs/MCP_2026_MIGRATION.md)。

### 获奖背景

据[主办方 2025 年 5 月 19 日报道](https://www.modb.pro/db/1924452526657646592)，
MCP Advisor 由 `mcpadvisor` 团队开发，该团队获得了 **2025 年首届 OceanBase AI 黑客松大赛二等奖**。
报道介绍了团队的 MCP 搜索推荐项目；赛事于 2025 年 5 月 17 日在广州收官。
[作者在 OceanBase 社区的介绍](https://ask.oceanbase.com/t/topic/35625183)
将该项目与本仓库关联。这是历史获奖记录，不是当前所有功能的质量测评或背书。

## 当前能力

| 能力 | 当前源码状态 |
| --- | --- |
| `recommend-mcp-servers` | 按任务推荐，可传关键词和能力要求 |
| `install-mcp-server` | 仅返回安装指导及配置文字，不执行安装 |
| Meilisearch、Compass、GetMCP | CLI 默认构造；仍依赖外部服务可用性与配置 |
| 本地目录 / 离线提供者 | SearchService 默认启用；嵌入模型可能需要联网下载 |
| Nacos 发现 | 可选；CLI 必须同时配置地址、用户名、密码 |
| Cline Marketplace | 已实现，`CLINE_MARKETPLACE_ENABLED=true` 显式启用 |
| FlashRank 重排 | 已实现、默认关闭；需独立启动 Python 服务及模型 |
| 搜索质量评估 | 有工具和示意数据，不代表生产质量已获验证 |
| 自动安装 / 下游连接和执行 / 质量保证 | 未实现 / 未建立 |
| 仅私有来源、按身份隔离的目录 / 机器可读候选摘要 | 生产试点规划；当前 CLI 未实现 |

当前 Meilisearch 提供者使用文本搜索；离线检索结合文本和向量。没有通用向量检索、
按查询动态调权或固定返回五条结果的保证。离线数据也不意味着 CLI 不会访问在线来源。

## 选择运行方式

### 当前源码（现代协议）

应用要求 Node.js 20+；[Inspector 2.18.0](./docs/inspector-ui-testing.md) 有单独的开发工具要求。
使用 `package.json` 固定的 pnpm 8.15.9。

```sh
git clone https://github.com/istarwyh/mcpadvisor.git
cd mcpadvisor
corepack enable
pnpm install --frozen-lockfile
pnpm run build
node build/index.js
```

默认使用 stdio，诊断信息不能写入 stdout。本机 HTTP：

```sh
TRANSPORT_TYPE=http SERVER_HOST=127.0.0.1 SERVER_PORT=3000 node build/index.js
```

使用兼容 MCP 2026-07-28 的客户端连接 `http://127.0.0.1:3000/mcp`。
参见[官方 SDK 客户端示例（英文）](docs/MCP_2026_MIGRATION.md#connect-with-the-official-sdk)。
HTTP 每次请求创建协议服务器，提供者缓存仍可由进程共享。旧 SSE/REST 模式被拒绝、
旧 HTTP 路径返回 410；现代 POST 的响应仍可能采用 SSE 编码。
没有内置认证或跨源浏览器 CORS，默认保持回环绑定；远程开放需要独立安全网关，
文档不代表托管验收通过。

### npm 安装

```sh
npx -y @xiaohui-wang/mcpadvisor@2.0.1
```

2.x 需要支持 MCP 2026-07-28 的客户端。此命令启动 stdio 服务并等待客户端连接。
升级旧配置前请看[迁移指南](docs/MCP_2026_MIGRATION.md)。
无法升级的旧客户端可使用历史回滚制品 `@xiaohui-wang/mcpadvisor@1.0.5` 并恢复匹配的
旧客户端和端点配置；它不是现代运行时。此处固定的包版本不代表本次发布新版本或上线第三方托管。

### 第三方安装器

市场或 Smithery 的条目与安装器独立维护。执行前检查其实际版本、权限及传输支持；
本指南不保证它们提供当前现代协议源码。

## 配置与专题入口

CLI 不读取 `SEARCH_PROVIDER`、`SEARCH_LIMIT`、`SEARCH_MIN_SIMILARITY`；
提供者注入和 `SearchOptions` 是程序化 API，不是环境变量。
不要从 npm 包根导入 SearchService：包入口是有启动副作用的 CLI。
参见[源码 API 示例](docs/TECHNICAL_REFERENCE.zh-CN.md)。

| 主题 | 文档 |
| --- | --- |
| CLI、HTTP、Nacos 三项凭据与程序化参数 | [快速开始](docs/GETTING_STARTED.zh-CN.md) |
| 本地 Meilisearch 生命周期 | [本地 Meilisearch（英文）](docs/MEILISEARCH_LOCAL.md) |
| 文本检索 | [全文搜索（英文）](docs/full-text-search.md) |
| 可选 Cline 来源 | [Cline Marketplace（英文）](docs/cline-marketplace.md) |
| 独立模型服务、失败回退和隐私 | [FlashRank（英文）](docs/professional-reranking.md) |
| 标注、指标及示意数据边界 | [搜索质量评估（英文）](docs/search-quality-evaluation.md) |
| 浏览器与 Inspector 检查前置条件 | [Inspector（英文）](docs/inspector-ui-testing.md) |
| 现代协议与回滚边界 | [迁移指南（英文）](docs/MCP_2026_MIGRATION.md) |
| 运行排障资料 | [故障排除](docs/TROUBLESHOOTING.zh-CN.md) |

托管相关文档 [PR #40](https://github.com/istarwyh/mcpadvisor/pull/40) 已于
2026-10-31 UTC 合并；文档交付不等于托管迁移完成。据
[#36 验收记录](https://github.com/istarwyh/mcpadvisor/issues/36#issuecomment-6563194508)，
真实网关鉴权、代理及元数据行为、工具调用与回滚仍待验收。
当前边界见迁移指南和[托管状态（英文）](docs/CHATMCP_HOSTING.md)。
推荐质量仍由 [#13](https://github.com/istarwyh/mcpadvisor/issues/13) 单独验收。

## 验证修改

```sh
pnpm run check
pnpm test
pnpm run build
pnpm run test:protocol
```

以上分别覆盖 lint/格式、Vitest、生产编译及离线协议/启动检查，不证明真实外部来源可用或排序质量。
Playwright 聚合套件是 `pnpm run test:e2e`（`scripts/e2e/e2e.run.sh`），
需要其浏览器及服务前置条件；只跑 Inspector 单个 spec 不等于完整端到端测试。
详见[贡献指南](CONTRIBUTING.zh-CN.md)。

## 后续方向

[路线图](docs/ROADMAP.md) 优先验证生产 Agent 的 Server 级发现价值，并保留从海量 MCP 中
发现与选择、反馈学习、动态规划与编排、SDK 和生态扩展的原有愿景及历史计划，
不承诺原定日期。企业内部发现与个人开发环境接入继续并存。
Cline 和 FlashRank 已是可选实现，不能继续列为未实现 TODO。
依据真实任务、安全隔离测试和独立评测结果决定是否继续扩展。

[文档核对记录（英文）](docs/DOCUMENTATION_REVIEW.md) 说明源码基线、验证边界及语言镜像规则。
欢迎通过明确的 issue 与经过验证的小范围 PR 贡献。
