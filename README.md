<h1 align="center">market-agent</h1>

<p align="center">
  <b>An AI stock analyst that doesn't make up numbers.</b><br>
  Ask about any US company. Get buy-side analysis, reverse-DCF valuations, charts, and tables built from SEC filings and market data—with every linked figure opening to its sealed source.
</p>

<p align="center">
  <a href="https://xang1234.github.io/market-agent/"><b>Try the Live Demo</b></a>
  &nbsp;·&nbsp;
  <a href="#what-the-analyst-agent-can-do">Agent Capabilities</a>
  &nbsp;·&nbsp;
  <a href="#how-verification-works">How Verification Works</a>
  &nbsp;·&nbsp;
  <a href="#quickstart">Quickstart</a>
  &nbsp;·&nbsp;
  <a href="docs/architecture.md">Architecture</a>
</p>

<p align="center">
  <a href="https://github.com/xang1234/market-agent/actions/workflows/ci.yml"><img src="https://github.com/xang1234/market-agent/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT license"></a>
  <img src="https://img.shields.io/badge/TypeScript-3178c6?logo=typescript&logoColor=white" alt="TypeScript">
  <img src="https://img.shields.io/badge/React-19-149eca?logo=react&logoColor=white" alt="React 19">
  <img src="https://img.shields.io/badge/Node-22.19%2B-339933?logo=node.js&logoColor=white" alt="Node 22.19+">
  <img src="https://img.shields.io/badge/Postgres-15-336791?logo=postgresql&logoColor=white" alt="Postgres 15">
</p>

<p align="center">
  <img src="docs/media/hero.gif" width="92%" alt="Asking the analyst to compare GOOGL, AMZN and MSFT as hyperscalers: a verdict with a decision rule, comparison bars for revenue, income and YTD return, the SEC source behind one figure, and a YTD price chart">
</p>

---

## Why market-agent?

Ask a general-purpose chatbot for a company's free cash flow, net cash, or valuation and you get confident numbers scraped from stale web snippets with no way to audit them.

**market-agent** separates **verified facts** from **analyst judgment**:

- **Zero fabricated figures.** Every metric comes from SEC EDGAR filings and market prices stored in Postgres, computed with exact rational arithmetic (`financial-core`). If a balance-sheet line or filing input cannot be verified, the engine surfaces an explicit gap instead of guessing.
- **Buy-side structure on every answer.** The analyst leads with a clear verdict or trade-off, grounds valuation in a 5-year reverse DCF compared against historical growth base rates, audits earnings quality, and writes distinct falsifiers for the bull and bear cases.
- **Deterministic verification & clickable provenance.** Every cited figure and quoted claim is checked against the turn's dossier and sealed into an evidence snapshot before saving. Click any linked figure to open the docked **Evidence Inspector** and trace it down to its filing, period, and source.

## What the analyst agent can do

Chat runs a prompt-cached **analyst agent** (`services/chat/src/cached-analyst.ts`) over a point-in-time **Company Dossier** and **12 bounded local research tools**—no open-web browsing, no unverified arithmetic.

### Ask real investor questions

- *"Analyze NVDA"* — Verdict, verified KPI strip, margins, FCF conversion, reverse-DCF implied growth vs. historical base rates, and bull/bear falsifiers.
- *"Compare NVDA and AMD YTD"* — Fiscal-calendar-aware comparison, grouped comparison bars with leader badges, and a comparable split-adjusted YTD price chart.
- *"What FCF growth is priced into AAPL at a 12% hurdle rate and 18x–25x exit multiples?"* — Exact-rational 5-year reverse DCF and a value-per-share / margin-of-safety sensitivity grid.
- *"How does MSFT's earnings quality, guidance track record, and recent 8-K activity stack up against its closest peers?"* — Discovers industry peers, auto-hydrates cold peers mid-turn, and audits 8-quarter GAAP vs. non-GAAP reconciliations, guidance hit rates, and recent catalysts.

### Built-in Company Dossier & on-demand cold-ticker hydration

Before the first model token streams, each turn builds a point-in-time **Company Dossier** (`services/chat/src/dossier.ts`):

- **Certified SEC fundamentals & balance sheets:** Annual and quarterly revenue, margins, operating & free cash flow, stock-based compensation, continuing-operations EPS scoping, and balance-sheet cash, debt, and net cash—including XBRL `MetaLinks.json` absence proofs and debt-free 10-K verification.
- **Market & valuation baseline:** 1-year and YTD split-adjusted returns, EV/FCF, EV/EBIT, P/E, reverse-DCF implied FCF growth, and (when `dev-providers` is enabled) dated analyst consensus.
- **Quality & ownership context:** Business-segment revenue, historical guidance vs. actuals, 8-quarter GAAP-to-non-GAAP reconciliations, Form 4 officer/director trades ($100k+), top Form 13F holders, Form 8-K events, and quotable 10-K business/risk claims.
- **Zero pre-warming required:** Ask about any US ticker directly in Chat. Live turns automatically hydrate missing SEC company facts, recent 8-Ks, 10-K segment revenue, a year of daily price bars, and split history within the turn budget—including peers the agent pulls in mid-turn (`services/chat/src/turn-hydration.ts`).

### 12 bounded local research tools

The analyst runs 1–5 model steps (up to 24 local reads) with a stable cached prefix across steps and follow-up turns:

| Area | Tools | What it reads or computes |
|---|---|---|
| **Valuation & scenarios** | `compute_valuation` | Exact-rational 5-year reverse DCF, historical 5-year FCF growth base rates by revenue scale, and value-per-share / margin-of-safety grids for custom hurdle rates, share-count changes, and exit multiples |
| **Peers & dossiers** | `get_peer_set`, `get_company_dossier` | Industry peer lookup and mid-turn dossier expansion (up to 8 companies per turn, auto-hydrating cold peers) |
| **Fundamentals & quality** | `get_segments`, `get_guidance_record`, `get_non_gaap_history` | 10-K business-segment revenue, management guidance vs. actuals with hit rates, and 8-quarter GAAP-to-non-GAAP reconciliations (EPS/margin spreads, SBC share, recurring add-backs) |
| **Catalysts, filings & ownership** | `get_recent_catalysts`, `search_filings`, `get_material_events`, `get_insider_trades`, `get_institutional_holders` | Recent earnings commentary & 10-Q/8-K claims, searchable filings & 10-K business/risk claims, 365-day Form 8-K events, $100k+ Form 4 open-market insider trades, and top Form 13F positions |
| **Price performance** | `get_price_performance` | Comparable split-adjusted week, month, or YTD price return charts with automatic basis disclosures |

### Live streaming, deterministic visuals & multi-provider LLMs

- **Live prose & step transparency:** Answers stream token-by-token as the analyst writes (`live-prose.ts`), while live step indicators show every local read as it runs.
- **Code-built visuals:** Deterministically generated from sealed dossier facts with no model call—**KPI stat strips** for single-company answers, **grouped comparison bars** with leader badges for comparisons (`dossier-visuals.ts`), unified tables, and interactive **split-adjusted price charts** with axes, zero baselines, end values, and legend toggles.
- **Bring any model:** Configure Anthropic, OpenAI, DeepSeek, or any OpenAI-compatible channel with fallback chains, reasoning effort (`CHAT_ANALYST_REASONING=off|minimal|low|medium|high`), and prompt caching. Update models live in **Settings** without restarting.

## Inside the workspace

<table>
  <tr>
    <td width="50%"><img src="docs/media/chat.png" alt="A chat answer comparing NVDA and AMD, with a linked narrative, a side-by-side table, and a price chart"></td>
    <td width="50%"><img src="docs/media/evidence.png" alt="The evidence inspector open on NVDA's FY2026 revenue, showing the SEC EDGAR fact behind it"></td>
  </tr>
  <tr>
    <td><b>Analyst Chat.</b> Multi-turn research threads with live prose streaming, inline citation chips, KPI strips, comparison bars, tables, and interactive price charts.</td>
    <td><b>Evidence Inspector.</b> Click any linked figure or quoted claim to inspect its sealed provenance, exact raw value, period, filing source, and verification label.</td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/media/symbol.png" alt="The NVDA symbol page with a one-year chart, key stats, analyst consensus, and price targets"></td>
    <td width="50%" valign="top">
      <b>Symbol Pages, Watchlists, Review &amp; Settings.</b><br><br>
      <ul>
        <li><b>Symbol pages</b> — Five tabs per company: <b>Overview</b> (performance chart, key stats, consensus, price targets), <b>Financials</b> (as-reported or restated statements &amp; segments), <b>Earnings</b> (8 quarters, consensus, guidance vs. actuals), <b>Holders</b> (13F &amp; Form 4), and <b>Signals</b>.</li>
        <li><b>Watchlists</b> — Persistent sidebar watchlist with live quotes and sparklines.</li>
        <li><b>Review queue</b> — Human-in-the-loop review for low-confidence extracted facts and earnings-release figures; correct, approve as authoritative, or reject.</li>
        <li><b>Settings</b> — Multi-channel LLM routing, per-role models, and fallback chains applied live without restart.</li>
      </ul>
    </td>
  </tr>
</table>

## How verification works

```mermaid
flowchart LR
  Q[Question] --> R[1. Canonical Resolver<br/>SubjectRef UUIDs]
  R --> H[2. Turn Hydration & Dossier<br/>SEC EDGAR + Polygon → Postgres<br/>Exact-rational financial-core]
  H --> A[3. Prompt-Cached Analyst<br/>1–5 steps · 12 local tools<br/>Live prose + tags]
  A --> C[4. Citation Resolver & Visuals<br/>Deterministic check & correction<br/>KPI strip · Bars · Charts]
  C --> S[5. Snapshot Seal<br/>Verify bindings & disclosures<br/>Clickable Evidence Inspector]
```

1. **Resolve canonical identity.** Each company or share class you name resolves to a canonical `SubjectRef` UUID. Ambiguous names ask a clarifying question instead of guessing.
2. **Hydrate & assemble the dossier.** Live turns fetch missing SEC filings, 8-Ks, 10-K segments, 1-year daily bars, and split history into Postgres. Exact rational arithmetic (`services/financial-core`) computes ratios, net cash (verifying omitted balance lines against XBRL `MetaLinks.json`), and reverse-DCF baselines at a single point-in-time `as_of` cutoff—recording anything unprovable as an explicit gap.
3. **Run the prompt-cached analyst loop.** The analyst reads the dossier and invokes up to 24 bounded local reads across 1–5 steps, streaming live prose and tagging every figure (`[F#]`, `[D#]`, `[P#]`) and claim (`[C#]`).
4. **Check citations & render visuals deterministically.** The citation resolver (`citation-resolver.ts`) checks every numeric tag against the dossier—correcting any figure that drifts beyond half its last written decimal place and dropping unknown tags—while code builds KPI strips, comparison bars, and price charts directly from sealed refs.
5. **Seal the snapshot.** The snapshot service (`services/snapshot`) verifies every fact binding, claim, document, and price series against the turn's logged tool calls, attaches required disclosures (such as delayed or end-of-day ex-dividend pricing), and seals the manifest before saving.

See [Architecture](docs/architecture.md) for the service map and full data flow.

## Quickstart

### 1. Try it in your browser (zero install)

**[Open the live demo](https://xang1234.github.io/market-agent/)**—replays a recorded 3-turn conversation in your browser so you can explore the analyst output and click linked figures to open the Evidence Inspector.

### 2. Run offline locally (no Docker, no API keys)

Requires Node 22.19+ and npm.

```bash
git clone https://github.com/xang1234/market-agent.git
cd market-agent
cp .env.dev.example .env.dev
DEV_PROFILE=chat DEV_MODE=ui ./scripts/dev-shell.sh up
```

Open <http://localhost:5173>. Dev mode signs you in as a mock user and lands on **Chat**. Start a thread and ask these three questions in order:

1. `Analyze NVDA`
2. `Compare it with AMD YTD`
3. `Explain the differences and show the evidence`

### 3. Run on live data

Live data requires Docker for Postgres, plus a Polygon key, an SEC EDGAR contact string, and an LLM key in `.env.dev`:

```bash
# in .env.dev
POLYGON_API_KEY=...                                 # tickers, quotes, bars, and splits
SEC_EDGAR_USER_AGENT="market-agent you@example.com" # SEC EDGAR filings & company facts
LLM_CHANNELS=anthropic                              # or openai / any openai-compatible endpoint
LLM_ANTHROPIC_PROTOCOL=anthropic
LLM_ANTHROPIC_API_KEY=...
LLM_ANTHROPIC_MODELS=claude-sonnet-5-5,claude-haiku-5-5
LITELLM_MODEL=anthropic/claude-sonnet-5-5
# Optional:
# AGENT_LITELLM_MODEL=anthropic/claude-sonnet-5-5   # dedicated model for the chat analyst
# CHAT_ANALYST_REASONING=low                        # off | minimal | low | medium | high
```

```bash
./scripts/dev-shell.sh up   # installs packages, migrates, seeds, and starts Postgres + single-process app
```

Then ask about **any US public company** in Chat—live turns automatically hydrate its SEC filings, recent 8-Ks, 10-K segments, 1-year daily bars, and split history on demand.

- **Default (`DEV_PROFILE=chat`)** runs Postgres and one process (`services/app`) serving web, chat, resolver, dev-api, watchlists, market, and fundamentals.
- **`DEV_PROFILE=full`** runs those services as separate HTTP processes and adds the `evidence` service and MinIO.
- **`ENABLE_UNOFFICIAL_DEV_PROVIDERS=true`** adds the optional Python `dev-providers` sidecar for yfinance and Finviz consensus fallback.

| Dev mode | Command | Model | Data | Best for |
|---|---|---|---|---|
| **UI** | `DEV_PROFILE=chat DEV_MODE=ui ./scripts/dev-shell.sh up` | Replayed | Replayed | Frontend & block work (no Docker or keys) |
| **No keys** | `DEV_PROFILE=chat DEV_NO_KEYS=true ./scripts/dev-shell.sh up` | Recorded | Frozen DB | Offline end-to-end & smoke testing |
| **Analyst** | `DEV_PROFILE=chat DEV_MODE=analyst ./scripts/dev-shell.sh up` | Live LLM | Frozen DB | Prompt, citation & reasoning iteration |
| **Data** | `DEV_MODE=data ./scripts/dev-shell.sh up` | Live LLM | Live APIs | Full live research & golden-live checks |

See [Configuration](docs/configuration.md) for all keys, model channels, and free fallback sources, and [Development](docs/development.md) for testing, recapturing fixtures, and daily earnings-release runs.

## Documentation

| Guide | What it covers |
|---|---|
| [Architecture](docs/architecture.md) | Answer lifecycle, verification flow, service map, and repo layout |
| [Configuration](docs/configuration.md) | API keys, LLM channels, reasoning models, daily releases, and fallback data sources |
| [Development](docs/development.md) | Dev profiles, offline/live modes, golden conversation recapture, and test suites |
| [User guide](docs/guide.md) | Page-by-page walkthrough and explicit non-goals |
| [Domain context](CONTEXT.md) | Canonical definitions (`SubjectRef`, filings, insiders, institutional holdings) |
| [Design decisions](docs/adr/) | Architecture Decision Records, including [The Call](docs/adr/0005-the-call-opinion-layer.md) and its [valuation model](docs/adr/0006-valuation-model-for-the-call.md) |

## Roadmap

- [ ] Balance-sheet debt and securities coverage across complex 10-K presentations ([#809](https://github.com/xang1234/market-agent/issues/809), [#886](https://github.com/xang1234/market-agent/issues/886))
- [ ] Dated analyst estimate ranges as attributed forward context ([#225](https://github.com/xang1234/market-agent/issues/225))
- [ ] User-assumption scenario models and thesis hurdle tracking from The Call ([#785](https://github.com/xang1234/market-agent/issues/785), [#786](https://github.com/xang1234/market-agent/issues/786), [#787](https://github.com/xang1234/market-agent/issues/787))
- [ ] Disclosed comparison basis, peer rationale, and exclusions ([#209](https://github.com/xang1234/market-agent/issues/209))
- [ ] Expanded research-quality evaluation and head-to-head analyst benchmarks ([#283](https://github.com/xang1234/market-agent/issues/283), [#781](https://github.com/xang1234/market-agent/issues/781))
- [ ] Non-US issuer support ([#788](https://github.com/xang1234/market-agent/issues/788))

Tracked under epics [#190](https://github.com/xang1234/market-agent/issues/190) and [#205](https://github.com/xang1234/market-agent/issues/205).

## Contributing

Issues and pull requests are welcome. Work is tracked in [GitHub Issues](https://github.com/xang1234/market-agent/issues). Start with [Development](docs/development.md). If you use a coding agent, point it at [`AGENTS.md`](AGENTS.md) and [`CLAUDE.md`](CLAUDE.md).

## Disclaimer

market-agent is a research tool. It is not financial advice and it does not place trades. Verify primary filings and sources before acting on anything it shows you.

## License

[MIT](LICENSE).
