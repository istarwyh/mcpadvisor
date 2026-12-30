# Roadmap and historical vision

## Current priority — 2026-12-20: server-level Progressive Discovery

[RFC #60](https://github.com/istarwyh/mcpadvisor/issues/60) refines the project's
[original question](https://ask.oceanbase.com/t/topic/35625183): how to discover,
choose and start using the right MCP among many. Enterprise discovery was
already part of the [earlier user stories](https://github.com/istarwyh/mcpadvisor/blob/94829fdb5dd40d84976ea767236627d70829d30c/README_zh.md#用户故事). Continue serving individual
developers with recommendations and setup guidance; prioritize validating
on-demand server selection for teams with a catalog and an existing production
agent. Host-side Tool Search is complementary, not a replacement for deciding
which servers to connect to in the first place. See
[MCP Dynamic Server Management](https://modelcontextprotocol.io/docs/2026-07-28/develop/clients/client-best-practices#dynamic-server-management).

### Source checkpoint and boundaries

Reviewed against main `8bf53bfade974de0c1af9196694d4343f555ef28` for this
documentation proposal. The current source has text-based server recommendations,
installation/configuration guidance, multi-source retrieval (including local
data, optional Nacos/Cline), optional FlashRank, and stateless MCP 2026-07-28
stdio / Streamable HTTP `/mcp`. It does not automatically install or execute
target servers, load downstream tools, enforce caller-specific catalog
authorization, guarantee private-only retrieval, or establish business ranking
quality. Stateless transport alone is not authentication. See
[Architecture](ARCHITECTURE.md) and [中文架构](ARCHITECTURE.zh-CN.md).

The following stages are validation gates, not dated delivery commitments or
claims that the production pilot is already implemented.

### 1. Product positioning — documentation only (#60)

- Align [English README](../README.md) and [中文 README](../README_zh.md):
  server-level discovery, a local PostgreSQL schema-inspection example,
  individual and production paths, existing capabilities and explicit limits.
- Describe Registry → Advisor → Host → target Server responsibilities in the
  architecture and preserve the exact English compatibility mirror.
- Update the roadmap and retain the dated historical vision below. The document
  review changes no runtime, dependency, workflow, deployment or release behavior.

### 2. Validate a self-hosted, read-only production sample (planned)

Start with one team, one approved catalog, one reference host, synthetic data
and a protected test environment. Use the existing stateless HTTP `/mcp`
behind an authenticated, network-restricted gateway; keep TLS appropriate to
the deployment. Advisor has no built-in authentication. Reuse
[#36](https://github.com/istarwyh/mcpadvisor/issues/36) to verify the actual gateway
contract, authentication, proxy/metadata handling, tool calls and rollback.
Documentation PR [#40](https://github.com/istarwyh/mcpadvisor/pull/40) is merged
(2026-10-31 UTC); real hosted-gateway acceptance remains open.

- **Private-only retrieval:** Prove the approved catalog is the only permitted
  source, including startup, query, timeout and degradation; never fall back to
  public or unapproved bundled data. The current CLI fans out to several
  providers and logs queries. Redact sensitive logs, restrict log resources and
  source management, and verify outbound traffic. This capability is not
  established by local stdio, local Meilisearch or Nacos alone.
- **Candidate contract:** Keep the existing text response compatible. Add a
  machine-readable shortlist with stable IDs, capabilities, match evidence,
  source and update time, followed by details only on selection. Restrict
  retrieval to verified identity's approved scope before ranking and partition
  caches by authorization scope. The host resolves IDs from trusted
  configuration and uses its own credentials; never execute recommendation
  content or treat a recommendation as authorization.
- **Two identities, one task:** Use a synthetic PostgreSQL schema catalog.
  The first identity can discover and perform a read-only call; the second
  cannot see unapproved server names/details or invoke them. Verify no match,
  unavailable catalog/timeout, revocation and stale-cache invalidation, and
  retain already configured resident tools if discovery fails. Distinguish
  absence of authorized matches from source failure.

### 3. Measure value, then decide whether to expand (planned)

Recruit 2–3 existing-catalog teams via [RFC #60](https://github.com/istarwyh/mcpadvisor/issues/60).
Collect host type, catalog size range, current selection method and sanitized
wrong/missed selection cases. Provide a runnable local comparison; do not
collect/report real queries by default or solicit private URLs, credentials or
business data in public.

Reuse [#13](https://github.com/istarwyh/mcpadvisor/issues/13)'s
[independent judgment and search evaluation tooling](search-quality-evaluation.md).
Compare the current host selection method against server-first Advisor discovery
with the same frozen catalog, authorization scope, tasks and model. Start with
offline replay and independently labeled results; then run authorized read-only
calls in a test environment. Existing illustrative fixtures or search scores
do not establish production task success.

| Measure | Acceptance evidence to collect |
| --- | --- |
| Primary: first-attempt correct selection and successful invocation rate | Successful first correct calls / all tasks with an approved correct answer; missed selections count as failure |
| Retrieval | Recall@K and nDCG@K on independently judged candidates |
| Connection cost | Actual number of target connections, including unnecessary connections |
| Model cost and latency | Total tokens including discovery rounds; end-to-end p95 latency |
| Safety and failure | Report no-match, unauthorized access/disclosure and unauthorized egress separately, plus catalog failure/revocation outcomes |

Publish reproducible sanitized results and failure cases, not predetermined
percentage savings. Every isolation test must pass before expanding. Then
expand only if the primary success rate improves, or holds steady with a
material cost or latency improvement. Define what constitutes a material
improvement with pilot participants before the comparison. If host Tool Search
already suffices, document the boundary and avoid an unnecessary always-on
dependency for simple workflows. Only after these gates consider additional
catalogs, Tool-level discovery, feedback-based ranking, and the broader historical
learning and orchestration vision. #13 and #36 keep their own acceptance tracks.

## Historical implementation checkpoint — 2026-10-25

At that checkpoint the source implemented opt-in [Cline Marketplace](cline-marketplace.md)
and [FlashRank reranking](professional-reranking.md), plus
[search-quality evaluation tooling](search-quality-evaluation.md). They do not
establish production ranking quality or automatic installation. The
[README](../README.md) distinguishes defaults, opt-ins, and runtime artifacts.

## Historical vision (not delivery commitments)

The original dated phases below are retained as design history. Their dates are
not current deadlines; inclusion does not mean implementation or authorization.
Agent orchestration, learning, and personalization remain proposals unless a
separate accepted issue and source implementation establish otherwise.

**Original roadmap: The Future of MCP Advisor**

The original roadmap envisioned MCP Advisor evolving from a recommendation
system to an intelligent agent orchestration platform: a system that recommends
the right MCP servers, learns from interactions, and helps agents dynamically
plan and execute complex tasks. This remains a historical long-term vision,
not current product scope or an implementation claim.

### Phase 1: Intelligence Layer (2025 Q2-Q3)

#### Feedback Collection System
- **User Feedback API**: Capture explicit feedback on MCP recommendations
- **Implicit Feedback Tracking**: Monitor which MCPs are actually used after recommendation
- **Success Metrics**: Track task completion rates with recommended MCPs
- **A/B Testing Framework**: Compare different recommendation strategies

#### Agent Interaction Analytics
- **Interaction Logging**: Record detailed agent-MCP interactions
- **Performance Metrics**: Measure response times, success rates, and error frequencies
- **Conversation Analysis**: Extract patterns from agent-MCP conversations
- **Cross-MCP Analytics**: Compare effectiveness across different MCP types

#### Usage Pattern Recognition
- **Task Classification**: Automatically categorize tasks that benefit from specific MCPs
- **Query Intent Analysis**: Identify underlying intent beyond keyword matching
- **Sequential Pattern Mining**: Discover common MCP usage sequences
- **User Profiling**: Build profiles based on MCP usage patterns

### Phase 2: Learning Systems (2025 Q4 - 2026 Q1)

#### Reinforcement Learning Framework
- **State Representation**: Model the agent's context and task requirements
- **Action Space**: Define MCP selection and configuration options
- **Reward Function**: Design multi-objective rewards balancing accuracy, efficiency, and user satisfaction
- **Policy Optimization**: Implement algorithms like PPO or SAC for policy learning

#### Contextual Bandit Implementation
- **Context Extraction**: Identify relevant features from queries and agent state
- **Exploration Strategies**: Balance exploration vs. exploitation with Thompson sampling
- **Online Learning**: Update models in real-time based on interaction outcomes
- **Cold Start Handling**: Strategies for new MCPs with limited usage data

#### Multi-Agent Reward Modeling
- **Collaborative Rewards**: Design reward structures for multi-agent scenarios
- **Preference Learning**: Learn from human preferences between different MCP selections
- **Inverse Reinforcement Learning**: Infer reward functions from expert demonstrations
- **Long-term Value Estimation**: Model delayed rewards for complex task chains

### Phase 3: Advanced Features (2026 Q1-Q2)

#### Task Decomposition Engine
- **Hierarchical Task Analysis**: Break complex tasks into subtasks
- **MCP Capability Matching**: Map subtasks to appropriate MCPs
- **Dependency Tracking**: Manage dependencies between subtasks
- **Parallel Execution Planning**: Identify opportunities for concurrent MCP usage

#### Dynamic Planning System
- **Goal-Oriented Planning**: Generate plans to achieve specific objectives
- **Adaptive Replanning**: Adjust plans based on intermediate results
- **Resource Optimization**: Balance performance vs. cost in MCP selection
- **Uncertainty Handling**: Plan robustly under incomplete information

#### Adaptive MCP Orchestration
- **Workflow Automation**: Create and execute multi-MCP workflows
- **Context Preservation**: Maintain context across MCP transitions
- **Failure Recovery**: Implement fallback strategies for MCP failures
- **Performance Optimization**: Dynamically adjust MCP parameters based on feedback

### Phase 4: Ecosystem Expansion (2026 Q3-Q4)

#### Developer SDK & API
- **Custom Integration API**: Allow developers to integrate their own MCPs
- **Analytics Dashboard**: Provide insights into MCP usage and performance
- **Simulation Environment**: Test MCP orchestration in controlled environments
- **Extension Framework**: Enable community-developed plugins

#### Custom MCP Training Tools
- **MCP Effectiveness Metrics**: Standardized evaluation framework
- **Performance Benchmarking**: Compare MCPs against standard tasks
- **Automated Testing**: Generate test cases for MCP validation
- **Improvement Recommendations**: Suggest enhancements based on usage patterns

#### Enterprise Integration Framework
- **Security & Compliance**: Enterprise-grade security features
- **Custom Deployment Options**: On-premise and private cloud deployment
- **Team Collaboration**: Multi-user access and role management
- **Integration with Enterprise Systems**: Connect with existing workflows and tools
