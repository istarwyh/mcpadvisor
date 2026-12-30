# 系统架构

[English](./ARCHITECTURE.md) | [简体中文](./ARCHITECTURE.zh-CN.md)

本指南区分当前实现与拟验证的生产集成方案。原有源码核对基线是 2026-10-25 的
main `94829fd`；Server 级渐进式发现的边界于 2026-12-20 按 main
`8bf53bfade974de0c1af9196694d4343f555ef28` 为
[RFC #60](https://github.com/istarwyh/mcpadvisor/issues/60) 静态核对。
除明确标注为规划的图外，其余图描述当前源码，不代表实际运行或性能验收。
默认、可选能力和历史 npm 包的区别见[README](../README_zh.md)。

## Server 级渐进式发现（Progressive Discovery）

Advisor 发现的是 **Server**，而非下游的单个 Tool。Host 可先判断常驻能力能否完成任务；
不足时在建立目标连接前通过 Advisor 缩小候选范围，再由 Host 的 Tool Search 筛选
所选 Server 内的工具。两层发现互补，均不授予调用权限。

### 拟验证的生产集成（不是已实现的端到端链路）

```mermaid
flowchart LR
    R["Registry / 获批目录（外部）"] -->|"Server 元数据"| A["Advisor（当前：检索、排序、文本候选）"]
    H["Host / Agent（外部）"] -->|"任务及授权范围：拟议契约"| A
    A -->|"候选：当前文本，规划按身份隔离的结构化摘要"| H
    H -->|"可信 ID 解析、按需连接及 tools/list：试点"| T["目标 MCP Server（外部）"]
    T -->|"工具定义"| H
    H -->|"使用 Host 获批凭据 tools/call"| T
    T -->|"校验权限并执行，返回结果"| H
```

Registry 提供目录元数据，Advisor 按任务检索、排序，Host 选择候选、连接并加载相关工具，
目标 Server 校验权限并执行。图中的可信身份及范围传递、稳定 ID 解析和按需连接，
是待验证的集成设计，**不是**当前 Advisor 已具备的运行功能。

| 组件 | 当前能力 / 外部职责 | 试点缺口 |
| --- | --- | --- |
| Registry / 目录管理者 | 已配置的公有、本地及其他来源（含可选 Nacos）；目录管理及新鲜度由外部负责 | 获批的私有目录，提供稳定 ID、来源和更新时间 |
| Advisor | `recommend-mcp-servers` 返回文本，`install-mcp-server` 返回指导 | 机器可读摘要和选中后详情；检索前按可信身份授权过滤、缓存按授权范围隔离 |
| 网关 / Host | Advisor 访问鉴权由外部部署负责；Host 管理可信配置、下游凭据、连接及选择 | 验证真实网关，从可信配置解析获批 ID，按需加载下游 Schema，发现异常时保留常驻工具 |
| 目标 MCP Server | 外部服务负责工具定义、认证、授权及执行 | 两种身份的只读权限与拒绝调用验收 |

当前[工厂](../src/services/core/server/stateless/McpServerFactory.ts)只注册 Advisor 自身的推荐、
安装指导工具及日志读取资源。其 `tools/list` 不是下游工具列表。
[推荐处理器](../src/services/core/server/tools/RecommendMcpServerToolHandler.ts)返回
[格式化 MCP 文本](../src/utils/formatter.ts)（名称、描述、来源 URL、分数或无匹配提示）。
[安装指导处理器](../src/services/core/server/tools/InstallMcpServerToolHandler.ts)基于给定名称和来源 URL
生成文字，不执行安装、不改配置、不验证目标。排序分数或只读关键词不代表信任或权限。

### 生产安全与降级边界

- **身份与范围：** 当前共享 SearchService 接收任务字段，不接收已验证的调用者身份或获批目录范围。
  CLI 并行使用多个来源，包括离线兜底；加 Nacos 或采用本地 stdio / Meilisearch 并不代表仅私有检索。
  程序化 API 支持来源注入，但不是身份隔离契约。试点须把检索和缓存限制在调用者获批范围内，
  检查启动、查询、超时及降级时均无未授权访问，不回退公网或未获批的内置数据。
- **外发与日志：** SearchService 和工具处理器记录任务内容，安装指导可能获取 GitHub README。
  日志资源及 `POST /api/sources` 也须限制访问。试点要验证无未授权外发、日志脱敏，
  并为所有路由和资源配置外部鉴权与网络限制。无状态协议及 Host/Origin 守卫不等于鉴权。
- **选择与执行：** 将目录文字和来源 URL 视作不可信数据。Host 从自己的获批映射解析候选 ID，
  不直接执行推荐中的命令或地址；使用最小权限，下游鉴权、真实只读授权与执行由 Host 和目标服务负责。
  撤权后也不得发现未获批 Server 的名称或详情。
- **降级：** 现有来源失败会被转换为空列表，因此无匹配不能证明目录健康。
  试点需区分无获批匹配和来源故障，覆盖超时、撤权及发现失败时常驻工具仍可使用。

两种身份的场景、评测设计及扩展至 Tool 级检索或编排的门槛详见[路线图](./ROADMAP.md)。

## 架构概述

[CLI](../src/index.ts) 负责配置及装配；传输层处理协议，工具处理器负责参数校验与结果呈现，
SearchService 编排提供者，提供者负责各自数据源，重排组件负责合并和排序。
安装工具只生成指导，不执行安装。

```mermaid
graph TD
    Client["MCP 客户端"] --> Transport["现代 stdio / HTTP /mcp"]
    Transport --> Factory["协议工厂 / 共享工具处理器，HTTP 每请求创建"]
    Factory --> Search["SearchService"]
    Search --> Defaults["Meilisearch / Compass / GetMCP"]
    Search --> Optional["Nacos / Cline，按配置启用"]
    Search --> Offline["默认离线提供者"]
    Search --> Ranking["去重 / 评分 / 过滤 / 排序"]
    Ranking --> Model["可选 FlashRank / 最终条数限制"]
    Model --> Client
```

## 核心组件

### 搜索服务

[SearchService](../src/services/searchService.ts) 的构造参数依次是提供者数组、
`Partial<OfflineConfig>`、可选 `ProfessionalReranker`，不是单一 options 对象。
`search` 接收结构化 `SearchParams`（`taskDescription`，可选 `keywords`、
`capabilities`）及 `SearchOptions`；默认 `limit: 5`、`minSimilarity: 0.4`。
`addProvider` 添加来源。准确可编译示例见[技术参考](./TECHNICAL_REFERENCE.zh-CN.md)。

所有启用的提供者通过 `Promise.all` 并行搜索，包括离线提供者，而非线上全部失败后才搜索离线。
各提供者失败会被记录并转换为空结果，不阻断其他来源。

### 搜索提供者

所有来源实现 `SearchProvider.search(params: SearchParams)`：

- [Meilisearch](../src/services/core/search/MeilisearchSearchProvider.ts)：当前路径组合任务、
  关键词和能力为文本查询，客户端请求最多 10 条结果。支持本地/云配置及失败切换。
  仓库另有向量引擎，但不能据此把当前提供者说成 HNSW 向量搜索。
- [Compass](../src/services/core/search/CompassSearchProvider.ts)：请求
  `COMPASS_API_BASE` 的 `/recommend?description=...`，将 `github_url` 映射为 `sourceUrl`。
- [GetMCP](../src/services/core/search/GetMcpSearchProvider.ts)：下载并缓存目录，在向量引擎索引和检索。
  `GETMCP_API_URL` 默认 `https://getmcp.io/api/servers.json`；这是外部目录，不代表官方注册表或实时更新保证。
- [Nacos](../src/services/core/search/NacosMcpProvider.ts)：CLI 只有同时提供
  `NACOS_SERVER_ADDR`、`NACOS_USERNAME`、`NACOS_PASSWORD` 才初始化，成功后加入。
  CLI 不读取 namespace/group/service-name 环境变量；程序化配置见快速开始。
- [Cline](./cline-marketplace.md)：仅 `CLINE_MARKETPLACE_ENABLED=true` 启用，
  搜索时抓取并缓存市场目录，使用词法匹配；不是语义检索，也不执行目录中的安装命令。
- [离线提供者](../src/services/core/search/OfflineSearchProvider.ts)：默认启用，
  本地数据结合文本匹配和向量检索。模型首次初始化可能联网下载；
  “离线”不保证网络隔离或隐私隔离，CLI 的在线来源仍同时运行。

## 搜索策略与数据流

1. 推荐工具校验结构化参数并调用 SearchService。
2. 启用来源并行召回；具体产品过滤在来源结果汇总后执行。
3. `RerankMcpServer` 按 `sourceUrl` 去重，无 URL 时使用 `title:<title>`。
   重复项优先较高 similarity，相等时按提供者优先级。
4. 现有 score 保留，否则 similarity 乘来源优先级（无非零优先级时因子为 1）；
   过滤阈值为 `minScore ?? minSimilarity`，默认按分数降序，应用条数限制。
5. 若注入 FlashRank，SearchService 另取最多 50 条已去重、过滤的候选调用服务，
   再应用最终 limit。仅正数 limit ≤50、score 排序、至少两候选且查询非空时启用。
   服务失败回退到原排序，详见[重排指南](./professional-reranking.md)。
6. 工具将服务器结果格式化为 MCP 文本内容返回。

旧 `ProfessionalRerankProcessor` 仍是默认关闭的占位器，但不等于整个项目没有模型重排：
真正的可选 FlashRank 集成位于 SearchService。

离线提供者构造权重默认为文本 0.7、向量 0.3，不按查询动态切换。
识别关键词且文本命中时返回文本，后台向量结果只记录；否则并行搜索并按 ID 合并，
重复项取最大加权 similarity 而非相加，再交全局重排。过滤后可以无结果，
不保证固定五条或最低召回量。

来源优先级为 Offline 5、GetMCP 10、Compass 8、Meilisearch 9。
未知类名在去重阶段优先级为 0，在无既有 score 时评分因子回退为 1。
优先级不是独立的“优先级第一”排序。

## 传输与安全边界

[服务器工厂](../src/services/core/server/stateless/McpServerFactory.ts)、
[HTTP 适配器](../src/services/core/server/stateless/StatelessHttpServer.ts)
使用官方 SDK core/server/client 2.3.1、Node 适配器 2.1.1，要求 MCP 2026-07-28。

- stdio 默认启用；诊断输出不能污染 stdout。
- HTTP 固定 `/mcp`，每请求创建协议服务器；业务服务和缓存可以共享。
- 无旧 initialize/initialized 握手、MCP session ID、会话恢复或独立 GET 流。
  `GET` 和 `DELETE /mcp` 返回 405；现代 POST 响应仍可用 SSE 编码。
- 旧 SSE/REST 模式被拒绝，旧 HTTP 路径返回 410。旧代码隔离在 legacy 目录，
  排除于生产编译和导入，保留它不代表当前入口兼容旧协议。
- `GET /health` 和 `POST /api/sources` 是独立应用路由。
- 默认监听 `127.0.0.1`，Host/Origin 守卫不是认证。
  无内置认证或跨源浏览器 CORS；远程暴露需要独立安全措施。
- 传输取消不保证所有业务提供者中止底层任务。

详见[迁移指南](./MCP_2026_MIGRATION.md)与[配置参考](./GETTING_STARTED.zh-CN.md)。
托管相关文档 [PR #40](https://github.com/istarwyh/mcpadvisor/pull/40) 已于
2026-10-31 UTC 合并，但 [#36 验收记录](https://github.com/istarwyh/mcpadvisor/issues/36#issuecomment-6563194508)
仍要求验证真实网关的鉴权、代理及元数据行为、工具调用与回滚。
文档交付和本机协议验证不等于托管部署验收。

## 技术实现与验证边界

[vectorUtils.ts](../src/utils/vectorUtils.ts) 提供 L2 归一化及余弦相似度。
零或非有限模长返回副本；不能据此声称所有后端入库前都进行归一化。

本指南是源码结构说明，不是性能、真实外部服务或模型质量验收。
[搜索质量评估](./search-quality-evaluation.md) 的示意数据也不是生产效果证据。
开发验证与贡献要求见[贡献指南](../CONTRIBUTING.zh-CN.md)。
