# Architecture

```mermaid
flowchart LR
  subgraph Browser
    UI[Web app: persona picker top-right,<br/>stores, delegation, test runner,<br/>sequence diagram modal]
  end
  subgraph "Next.js (localhost:3100)"
    API[REST API route handlers<br/>authorize -> mutate DB -> write tuple -> audit]
    PDP[AuthZEN-style PDP facade<br/>/api/access/v1/evaluation]
    FGAMOD[lib/fga.ts<br/>ONLY module that calls FGA<br/>pinned model id, retry, fail-closed]
    DB[(In-memory DB<br/>CDH stand-in + audit)]
  end
  FGA[(Okta FGA tenant<br/>store + pinned model)]
  PM[Postman collection] --> API
  UI --> API
  API --> FGAMOD
  PDP --> FGAMOD
  API --> DB
  FGAMOD -->|Check / BatchCheck / ListObjects / Write / ReadChanges| FGA
  DB -. bulk load projects CDH data into tuples .-> FGAMOD
```

Key rules: the UI never decides access; only `lib/fga.ts` talks to FGA (swap the PDP later, ADR-007);
the database stays the system of record and FGA holds the authorization projection of it.
