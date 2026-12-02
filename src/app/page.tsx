"use client";
import { useCallback, useEffect, useState } from "react";
import SequenceModal from "./SequenceModal";

type Persona = { id: string; name: string; title: string; note: string; isSystem?: boolean };
type Tab = "stores" | "admin" | "tests" | "audit";
const j = (r: Response) => r.json();

export default function Home() {
  const [personas, setPersonas] = useState<Persona[]>([]);
  const [me, setMe] = useState("u_dave");
  const [tab, setTab] = useState<Tab>("stores");
  const [showSeq, setShowSeq] = useState(false);
  const [status, setStatus] = useState<{ fgaConfigured: boolean; bulkLoaded: boolean } | null>(null);
  const [out, setOut] = useState<any>(null); // last API response, shown verbatim to teach

  const api = useCallback(async (method: string, path: string, body?: unknown) => {
    const r = await fetch(path, { method, headers: { "content-type": "application/json", "x-demo-user": me }, body: body ? JSON.stringify(body) : undefined });
    const data = await r.json().catch(() => ({}));
    setOut({ request: `${method} ${path} as ${me}`, status: r.status, ...data });
    return { status: r.status, data };
  }, [me]);

  const refreshStatus = () => fetch("/api/status").then(j).then(setStatus);
  useEffect(() => { fetch("/api/personas").then(j).then(setPersonas); refreshStatus(); }, []);
  const persona = personas.find((p) => p.id === me);

  return (
    <>
      <header>
        <h1>McLane360 Customer Credits - Okta FGA Proof of Value</h1>
        <div className="right">
          <button onClick={() => setShowSeq(true)}>Show sequence diagram</button>
          <label>Acting as&nbsp;
            <select value={me} onChange={(e) => { setMe(e.target.value); setOut(null); }}>
              {personas.map((p) => <option key={p.id} value={p.id}>{p.name} - {p.title}</option>)}
            </select>
          </label>
        </div>
      </header>
      <nav>{(["stores", "admin", "tests", "audit"] as Tab[]).map((t) => <button key={t} className={tab === t ? "on" : ""} onClick={() => setTab(t)}>{{ stores: "Stores & Credits", admin: "Delegation & Restrictions", tests: "Test Runner", audit: "Audit & FGA Changes" }[t]}</button>)}</nav>
      <main>
        {status && !status.fgaConfigured && <div className="banner">FGA is not configured. Copy <code>.env.example</code> to <code>.env.local</code>, fill it in, run <code>npm run fga:setup</code>, restart. See README.</div>}
        {status?.fgaConfigured && !status.bulkLoaded && <div className="banner">No bulk load yet this session. Switch to <b>CDH Sync</b> and click "Bulk load" (Delegation & Restrictions tab), or run <code>npm run fga:bulk-load</code>.</div>}
        {persona && <p className="muted"><b>{persona.name}</b>: {persona.note}</p>}
        {tab === "stores" && <Stores me={me} api={api} />}
        {tab === "admin" && <Admin me={me} api={api} personas={personas} onChanged={refreshStatus} />}
        {tab === "tests" && <Tests />}
        {tab === "audit" && <Audit />}
        {out && tab !== "tests" && <div className="result">{JSON.stringify(out, null, 2)}</div>}
      </main>
      {showSeq && <SequenceModal onClose={() => setShowSeq(false)} />}
    </>
  );
}

type ApiFn = (m: string, p: string, b?: unknown) => Promise<{ status: number; data: any }>;

function Stores({ me, api }: { me: string; api: ApiFn }) {
  const [stores, setStores] = useState<any[]>([]);
  const [credits, setCredits] = useState<any[]>([]);
  const load = useCallback(async () => {
    const s = await api("GET", "/api/stores"); setStores(Array.isArray(s.data) ? s.data : []);
    const c = await api("GET", "/api/credits"); setCredits(Array.isArray(c.data) ? c.data : []);
  }, [api]);
  useEffect(() => { load(); }, [load]);
  const request = async (storeId: string) => { await api("POST", "/api/credits", { storeId, amount: 25, reason: "Damaged goods" }); const c = await api("GET", "/api/credits"); setCredits(Array.isArray(c.data) ? c.data : []); };
  // Also offer stores the user can't see, to prove FGA (not the UI) is the gatekeeper.
  const all = ["s_1001", "s_1002", "s_2001", "s_3001", "s_3002"];
  return (
    <>
      <h3>Stores visible to {me} (FGA ListObjects: can_view_delivery)</h3>
      <table><thead><tr><th>Store</th><th>Can view delivery</th><th>Can request credits</th><th>Can delegate</th><th></th></tr></thead><tbody>
        {stores.map((s) => (<tr key={s.id}><td>{s.name}</td><td className="ok">yes</td><td className={s.canManageCredits ? "ok" : "no"}>{s.canManageCredits ? "yes" : "no"}</td><td className={s.canGrantCredits ? "ok" : "no"}>{s.canGrantCredits ? "yes" : "no"}</td><td><button className="primary" onClick={() => request(s.id)}>Request credit</button></td></tr>))}
      </tbody></table>
      <div className="row"><span className="muted">Try a store you cannot see (should be denied by FGA, not hidden by the UI):</span>
        {all.filter((id) => !stores.some((s) => s.id === id)).map((id) => <button key={id} onClick={() => request(id)}>Request on {id}</button>)}
      </div>
      <h3>Credit requests you may view (per-resource Check: can_view)</h3>
      <table><thead><tr><th>ID</th><th>Store</th><th>By</th><th>Amount</th></tr></thead><tbody>{credits.map((c) => <tr key={c.id}><td>{c.id}</td><td>{c.storeId}</td><td>{c.requestedBy}</td><td>{c.amount}</td></tr>)}</tbody></table>
    </>
  );
}

function Admin({ me, api, personas, onChanged }: { me: string; api: ApiFn; personas: Persona[]; onChanged: () => void }) {
  const [store, setStore] = useState("s_1001");
  const [delegate, setDelegate] = useState("u_alice");
  const [hours, setHours] = useState(1);
  const [scopeType, setScopeType] = useState("brand");
  const [scopeId, setScopeId] = useState("b_acme_express");
  const [dg, setDg] = useState<any[]>([]);
  const [rs, setRs] = useState<any[]>([]);
  const reload = useCallback(() => { fetch("/api/delegations").then(j).then(setDg); fetch("/api/restrictions").then(j).then(setRs); onChanged(); }, [onChanged]);
  useEffect(() => { reload(); }, [reload]);
  const act = async (m: string, p: string, b?: unknown) => { await api(m, p, b); reload(); };
  return (
    <>
      <h3>Path 1: Bulk load (CDH Sync identity only)</h3>
      <div className="row"><button onClick={() => act("POST", "/api/admin/bulk-load")}>Bulk load CDH seed into FGA</button><button onClick={() => act("POST", "/api/admin/reset")}>Reset runtime state</button><span className="muted">Acting as {me}. Try it as Dave to see a 403.</span></div>
      <h3>Path 2: Runtime updates</h3>
      <div className="row"><b>Delegate credits access</b>
        <select value={store} onChange={(e) => setStore(e.target.value)}>{["s_1001", "s_1002", "s_2001", "s_3001", "s_3002"].map((s) => <option key={s}>{s}</option>)}</select>
        to <select value={delegate} onChange={(e) => setDelegate(e.target.value)}>{personas.filter((p) => !p.isSystem).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
        for <input type="number" min={0.1} step={0.5} value={hours} onChange={(e) => setHours(Number(e.target.value))} style={{ width: 70 }} /> h
        <button className="primary" onClick={() => act("POST", "/api/delegations", { storeId: store, delegateId: delegate, hours })}>Delegate</button></div>
      <table><thead><tr><th>ID</th><th>Store</th><th>By</th><th>To</th><th>Expires</th><th></th></tr></thead><tbody>{dg.map((d) => <tr key={d.id}><td>{d.id}</td><td>{d.storeId}</td><td>{d.grantedBy}</td><td>{d.delegateId}</td><td>{new Date(Date.parse(d.grantTime) + d.durationSec * 1000).toLocaleTimeString()}</td><td><button onClick={() => act("DELETE", `/api/delegations/${d.id}`)}>Revoke</button></td></tr>)}</tbody></table>
      <div className="row"><b>Restrict credits</b>
        <select value={scopeType} onChange={(e) => setScopeType(e.target.value)}><option>customer</option><option>brand</option><option>store</option></select>
        <input value={scopeId} onChange={(e) => setScopeId(e.target.value)} placeholder="c_acme / b_acme_express / s_1001" />
        <button className="primary" onClick={() => act("POST", "/api/restrictions", { scopeType, scopeId, target: "*" })}>Block everyone in scope</button></div>
      <table><thead><tr><th>ID</th><th>Scope</th><th>Target</th><th>By</th><th></th></tr></thead><tbody>{rs.map((r) => <tr key={r.id}><td>{r.id}</td><td>{r.scopeType}:{r.scopeId}</td><td>{r.target}</td><td>{r.createdBy}</td><td><button onClick={() => act("DELETE", `/api/restrictions/${r.id}`)}>Lift</button></td></tr>)}</tbody></table>
    </>
  );
}

function Tests() {
  const [res, setRes] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const run = async () => { setBusy(true); setRes(await fetch("/api/tests/run", { method: "POST" }).then(j)); setBusy(false); };
  return (
    <>
      <div className="row"><button className="primary" disabled={busy} onClick={run}>{busy ? "Running (throttled)..." : "Run all good & bad test cases"}</button><span className="muted">Runs through the real REST API as different personas (~30 sequential FGA-backed calls).</span></div>
      {res?.error && <div className="banner">{res.error}</div>}
      {res?.results && <><h3>{res.passed}/{res.total} matched expectations</h3>
        <table><thead><tr><th></th><th>Case</th><th>Persona</th><th>Expected</th><th>Actual</th><th>Why FGA decided this</th></tr></thead><tbody>
          {res.results.map((r: any, i: number) => <tr key={i}><td className={r.pass ? "ok" : "no"}>{r.pass ? "PASS" : "FAIL"}</td><td>{r.title}<br /><code>{r.request}</code></td><td>{r.user}</td><td>{r.expected}</td><td>{r.actual}</td><td>{r.why}{r.fgaCheck && <><br /><code>{r.fgaCheck}</code></>}</td></tr>)}
        </tbody></table></>}
    </>
  );
}

function Audit() {
  const [audit, setAudit] = useState<any[]>([]);
  const [changes, setChanges] = useState<any>(null);
  const load = () => { fetch("/api/audit").then(j).then(setAudit); fetch("/api/fga/changes").then(j).then(setChanges); };
  useEffect(load, []);
  return (
    <>
      <div className="row"><button onClick={load}>Refresh</button></div>
      <h3>App audit log (who asked, what FGA said, what tuple changed)</h3>
      <table><thead><tr><th>Time</th><th>Actor</th><th>Action</th><th>Decision</th><th>FGA check / tuple change</th></tr></thead><tbody>
        {audit.map((a, i) => <tr key={i}><td>{new Date(a.at).toLocaleTimeString()}</td><td>{a.actor}</td><td>{a.action}</td><td className={a.allowed ? "ok" : "no"}>{a.allowed ? "allowed" : "denied"}</td><td><code>{a.fgaCheck}</code> {a.tupleChange && <code>{a.tupleChange}</code>}</td></tr>)}
      </tbody></table>
      <h3>FGA's own change feed (ReadChanges)</h3>
      <div className="result">{changes ? JSON.stringify(changes, null, 1) : "..."}</div>
    </>
  );
}
