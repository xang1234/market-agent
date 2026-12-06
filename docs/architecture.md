# Architecture

market-agent is a TypeScript monorepo: a React 19 web app, 14 Node packages and one Python package under `services/`, Postgres 15, and MinIO for raw document blobs. Each Node package has its own `package.json` and test suite. In development, `scripts/dev-shell.sh up` runs one process, `services/app`, which serves the web app with chat, resolver, dev-api, watchlists, market and fundamentals in-process. `DEV_PROFILE=full` runs the web app, those services and evidence as separate HTTP processes, and `ENABLE_UNOFFICIAL_DEV_PROVIDERS=true` adds `dev-providers`. The rest are libraries or command-line tools.

```mermaid
flowchart LR
  subgraph Sources
    polygon[Polygon]
    sec[SEC EDGAR]
    free[Free fallbacks<br/>Nasdaq, OpenFIGI, GLEIF, Stooq]
  end

  subgraph Ingestion
    resolver
    market
    fundamentals
    evidence
  end

  db[(Postgres)]
  chat[chat<br/>cached analyst]
  snapshot
  llm[llm<br/>model channels]
  web[web<br/>React 19 + Vite]
  api[dev-api<br/>inspector, settings]

  polygon --> resolver & market
  sec --> fundamentals & evidence
  free --> resolver & market
  resolver & market & fundamentals & evidence --> db
  db --> chat
  chat --> llm
  chat --> snapshot --> db
  web --> chat & resolver & market & fundamentals & watchlists & api
  watchlists & api --> db
```

## How a chat answer is built

Chat answers from stored facts, not from the web or the model's memory. A chat turn works like this:

1. The resolver turns each company in the question into a canonical `SubjectRef`, a typed UUID. An ambiguous name becomes a clarifying question instead of a guess.
2. Chat reads only facts stored in Postgres: SEC company facts, Polygon prices, and extracted filing claims. Before it reads them, a live turn stores SEC filings for a company with none on file and daily bars for a listing with none stored (`services/chat/src/turn-hydration.ts`). A frozen data mode fetches nothing.
3. The coordinator (`services/chat/src/coordinator.ts`) settles the turn's companies: those the message names, beside those the thread's previous answer covered (#206). A thread opened from a ticker page must resolve its subject. Past five companies it asks which to keep, and a turn that names none is asked to name one.
4. The analyst agent (`services/chat/src/cached-analyst.ts`) reads each company's Company Dossier (`services/chat/src/dossier-loaders.ts`, `services/chat/src/dossier.ts`), then answers in Markdown in one prompt-cached conversation of one to five model calls, with up to 24 local reads through its tools. Each figure it cites carries the dossier tag it came from. The citation resolver (`services/chat/src/citation-resolver.ts`) seals each tag as a fact, claim or price-series ref. A figure that does not match its tag's value within half its own last written place shows the dossier's value instead, and a tag the dossier does not hold is dropped.
5. The snapshot service stages a manifest of every fact, claim, document, and series the answer cites. It checks each one against the logged tool-call results, adds required disclosures such as delayed pricing, and seals the manifest. A quoted claim that is no longer citable, or that another session is changing, is left out of the saved answer (#557).
6. Chat saves the message after the seal, and then shows it.
7. The web app renders blocks, never raw Markdown. A block that makes a claim about its values is labelled verified, source-linked, or not verified. Figures are linked to their fact or price series where one can be sealed. Clicking a linked figure opens the evidence inspector on its sealed provenance.

## Services

| Service | Owns |
|---|---|
| `web` | The React app: chat, the symbol pages, the fact review queue, and settings |
| `app` | One process that serves the web app and the chat-profile services, and replays recorded traffic in UI mode |
| `dev-api` | The local backend-for-frontend: the evidence inspector, dev service discovery, and the LLM settings routes |
| `resolver` | Identity: issuers, instruments, and listings |
| `market` | Quotes, bars, adjusted price series, and price selection |
| `fundamentals` | SEC company-facts ingestion, statement normalization, the CIK fill, and the issuer-split repair |
| `evidence` | Documents, claims, events, facts, XBRL and non-GAAP extraction, the daily earnings-release run, and the fact review queue |
| `chat` | Thread storage, the per-thread turn coordinator, the cached analyst and its Company Dossier, the citation resolver, and the SSE stream |
| `llm` | Model channels, fallbacks, the tool loop, and the Settings-page config file |
| `snapshot` | Evidence manifest staging, verification, sealing, disclosures, and block proofs |
| `financial-core` | Pure financial semantics: exact arithmetic, periods, and metric definitions |
| `watchlists` | User watchlists behind `/v1/watchlists` |
| `summary`, `observability`, `shared` | Shared libraries: thread titles, run activity and tool-call logs, and HTTP, JSON and subject-ref helpers |
| `dev-providers` | An optional yfinance and Finviz fallback for local development (Python) |

## Repository layout

| Path | Holds |
|---|---|
| `web/` | The React app and its Playwright tests in `web/e2e/` |
| `services/` | The packages in the table above |
| `db/` | The schema pack, migrations, and seeds |
| `spec/` | The product spec, the database schema, the OpenAPI contract, the block schema, the tool registry, and the financial plan and result schemas |
| `scripts/` | `dev-shell.sh`, the research-quality eval, and repo-wide contract tests |
| `docker-compose.dev.yml` | Postgres 15 and MinIO for development |
| `.env.dev.example` | The main settings, with comments |

## Further reading

- [`docs/adr/`](adr/) holds the design decisions, such as [session coordinator hosting](adr/0004-session-coordinator-hosting.md) and the [filing extraction boundary](adr/0003-filing-extraction-boundary.md).
- [`CONTEXT.md`](../CONTEXT.md) defines the domain terms.
- [`docs/engineering/`](engineering/) holds working notes and the research-quality eval.
