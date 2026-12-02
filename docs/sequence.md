# Sequence diagrams

Rendered on demand in the web app ("Show sequence diagram") and by GitHub.

## Runtime request: create a credit (allowed path)
```mermaid
sequenceDiagram
  autonumber
  actor U as Caller (persona)
  participant API as Next.js REST API
  participant FGA as Okta FGA
  participant DB as In-memory DB (CDH stand-in)
  U->>API: POST /api/credits (X-Demo-User)
  API->>FGA: Check(user, can_manage_credits, store)
  FGA-->>API: allowed = true
  API->>DB: insert credit request
  API->>FGA: Write tuples (parent_store, requester)
  FGA-->>API: ok
  API->>DB: audit entry (check + tuple change)
  API-->>U: 201 Created
```

## Runtime request: denied path
```mermaid
sequenceDiagram
  autonumber
  actor U as Caller (persona)
  participant API as Next.js REST API
  participant FGA as Okta FGA
  participant DB as In-memory DB (CDH stand-in)
  U->>API: POST /api/credits
  API->>FGA: Check(user, can_manage_credits, store)
  FGA-->>API: allowed = false (no persona, or restriction wins)
  API->>DB: audit entry (DENIED)
  API-->>U: 403 Forbidden (no data change, no tuple written)
  Note over API,FGA: If FGA is unreachable the API fails CLOSED (503)
```

## Bulk load (initial CDH -> FGA)
```mermaid
sequenceDiagram
  autonumber
  participant CDH as CDH seed (source of truth)
  participant L as Bulk loader
  participant FGA as Okta FGA
  CDH->>L: users, stores, groups, brands, customers, assignments
  L->>L: project to tuples (seedTuples)
  loop batches of <= 100
    L->>FGA: Write (idempotent: ignore duplicates)
  end
  FGA-->>L: ok
  L->>L: audit "N tuples loaded"
```

## Delegated access with expiry
```mermaid
sequenceDiagram
  autonumber
  actor A as Store GM
  actor D as Delegate (associate)
  participant API as REST API
  participant FGA as Okta FGA
  A->>API: POST /api/delegations
  API->>FGA: Check(GM, can_grant_credits, store)
  FGA-->>API: true
  API->>FGA: Write delegate tuple + not_expired condition
  D->>API: POST /api/credits (within window)
  API->>FGA: Check(delegate, can_manage_credits, store, current_time)
  FGA-->>API: true
  D->>API: POST /api/credits (after expiry)
  API->>FGA: Check(...)
  FGA-->>API: false (condition expired, tuple inert)
```
