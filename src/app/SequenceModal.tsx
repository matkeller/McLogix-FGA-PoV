"use client";
import { useEffect, useRef, useState } from "react";

// Renders docs/sequence.md diagrams on demand. Mermaid is loaded lazily so it
// never weighs down the initial page.
export default function SequenceModal({ onClose }: { onClose: () => void }) {
  const [diagrams, setDiagrams] = useState<{ title: string; source: string }[]>([]);
  const [i, setI] = useState(0);
  const [err, setErr] = useState("");
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => { fetch("/api/docs/sequence").then((r) => r.json()).then(setDiagrams).catch((e) => setErr(String(e))); }, []);
  useEffect(() => {
    if (!diagrams[i] || !host.current) return;
    let live = true;
    (async () => {
      const mermaid = (await import("mermaid")).default;
      mermaid.initialize({ startOnLoad: false, theme: "default" });
      try {
        const { svg } = await mermaid.render(`seq-${i}-${Date.now()}`, diagrams[i].source);
        if (live && host.current) host.current.innerHTML = svg;
      } catch (e) { setErr(String(e)); }
    })();
    return () => { live = false; };
  }, [diagrams, i]);

  return (
    <div className="modal" onClick={onClose}>
      <div className="box" onClick={(e) => e.stopPropagation()}>
        <div className="row">
          <strong>Sequence diagrams</strong>
          <select value={i} onChange={(e) => setI(Number(e.target.value))}>{diagrams.map((d, k) => <option key={k} value={k}>{d.title}</option>)}</select>
          <button onClick={onClose} style={{ marginLeft: "auto" }}>Close</button>
        </div>
        {err && <div className="banner">{err}</div>}
        <div ref={host} />
      </div>
    </div>
  );
}
