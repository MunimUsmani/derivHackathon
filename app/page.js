"use client";

import { useEffect, useMemo, useState } from "react";

function fmt(ms) {
  if (ms == null) return "—";
  if (ms < 1000) return `${ms} ms`;
  return `${(ms/1000).toFixed(1)} s`;
}

function Badge({ children }) {
  return <span className="badge">{children}</span>;
}

export default function Home() {
  const [runs, setRuns] = useState([]);
  const [targetUrl, setTargetUrl] = useState("http://localhost:3000/mock-signup");
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState("");

  async function loadRuns() {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/runs", { cache: "no-store" });
      const data = await res.json();
      setRuns(data.runs || []);
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { loadRuns(); }, []);

  async function runShopper() {
    setRunning(true);
    setError("");
    try {
      const res = await fetch("/api/run", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ targetUrl }) });
      const data = await res.json();
      // poll until completed or timeout
      const runId = data.runId;
      const start = Date.now();
      while (Date.now() - start < 60000) {
        const r = await fetch(`/api/runs/${runId}`, { cache: "no-store" });
        const d = await r.json();
        if (d?.run?.status === "complete") break;
        await new Promise((r) => setTimeout(r, 1200));
      }
      await loadRuns();
      // auto-open latest run
      window.location.href = `/runs/${runId}`;
    } catch (e) {
      setError(String(e));
    } finally {
      setRunning(false);
    }
  }

  const sorted = useMemo(() => {
    return [...runs].sort((a,b) => (b.startedAt || "").localeCompare(a.startedAt || ""));
  }, [runs]);

  return (
    <div className="grid" style={{ gap: 16 }}>
      <div className="row" style={{ justifyContent: "space-between" }}>
        <div>
          <div className="h1">AI Mystery Shopper</div>
          <div className="muted">
            Runs a Playwright agent on <span className="code">/mock-signup</span>, detects friction, generates report.
          </div>
        </div>
        <div className="row">
          <div className="row" style={{ alignItems: "stretch" }}>
  <input
    value={targetUrl}
    onChange={(e) => setTargetUrl(e.target.value)}
    placeholder="Target signup URL"
    style={{
      minWidth: 360,
      padding: "10px 12px",
      borderRadius: 12,
      border: "1px solid rgba(255,255,255,0.16)",
      background: "rgba(255,255,255,0.06)",
      color: "#e8ecff",
      outline: "none",
    }}
  />
</div>
          <a className="btn2" href="/mock-signup">Open Mock Signup</a>
          <button className="btn" onClick={runShopper} disabled={running}>
            {running ? "Running..." : "Run Mystery Shopper"}
          </button>
        </div>
      </div>

      {error ? <div className="card" style={{ color: "#ff9aa9" }}>{error}</div> : null}

      <div className="card">
        <div className="h2">Runs</div>
        {loading ? (
          <div className="muted">Loading…</div>
        ) : sorted.length === 0 ? (
          <div className="muted">No runs yet. Click “Run Mystery Shopper”.</div>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Run ID</th>
                <th>Status</th>
                <th>Success</th>
                <th>Friction</th>
                <th>Total</th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((r) => (
                <tr key={r.runId}>
                  <td><a href={`/runs/${r.runId}`} className="code">{r.runId}</a></td>
                  <td><Badge>{r.status}</Badge></td>
                  <td>{r.success == null ? "—" : (r.success ? "✅" : "❌")}</td>
                  <td>{r.frictionScore == null ? "—" : <Badge>{r.frictionScore}</Badge>}</td>
                  <td>{fmt(r.totalDurationMs)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div className="grid2">
        <div className="card">
          <div className="h2">What this demo shows</div>
          <ul className="muted" style={{ margin: 0, paddingLeft: 18 }}>
            <li>Autonomous signup testing (Playwright)</li>
            <li>Replay timeline (screenshots + actions)</li>
            <li>Friction & confusion detection (rules)</li>
            <li>AI report output (optional, if API key set)</li>
          </ul>
        </div>
        <div className="card">
          <div className="h2">Setup quick tip</div>
          <div className="muted small">
            If you want AI report generation, set <span className="code">OPENAI_API_KEY</span> in <span className="code">.env.local</span>.
            If not set, the app still runs and shows a heuristic report.
          </div>
        </div>
      </div>
    </div>
  );
}
