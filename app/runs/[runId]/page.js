"use client";

import { useEffect, useMemo, useState } from "react";

function fmt(ms) {
  if (ms == null) return "—";
  if (ms < 1000) return `${ms} ms`;
  return `${(ms/1000).toFixed(1)} s`;
}

function SevBadge({ sev }) {
  const label = sev || "—";
  return <span className="badge">{label}</span>;
}

export default function RunDetails({ params }) {
  const runId = params.runId;
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [genBusy, setGenBusy] = useState(false);
  const [baselineId, setBaselineId] = useState(null);
  const [compare, setCompare] = useState(null);
  const [compareBusy, setCompareBusy] = useState(false);
  const [err, setErr] = useState("");

async function loadBaseline() {
  try {
    const res = await fetch("/api/baseline", { cache: "no-store" });
    const d = await res.json();
    setBaselineId(d.runId || null);
  } catch {
    setBaselineId(null);
  }
}

  async function load() {
    setLoading(true);
    setErr("");
    try {
      const res = await fetch(`/api/runs/${runId}`, { cache: "no-store" });
      const d = await res.json();
      setData(d);
    } catch (e) {
      setErr(String(e));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); loadBaseline(); }, [runId]);

async function markBaseline() {
  setCompareBusy(true);
  setErr("");
  try {
    await fetch("/api/baseline", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ runId }) });
    await loadBaseline();
    setCompare(null);
  } catch (e) {
    setErr(String(e));
  } finally {
    setCompareBusy(false);
  }
}

async function compareToBaseline() {
  setCompareBusy(true);
  setErr("");
  try {
    const res = await fetch(`/api/compare?runId=${encodeURIComponent(runId)}`, { cache: "no-store" });
    const d = await res.json();
    if (!d.ok) throw new Error(d.error || "compare failed");
    setCompare(d);
  } catch (e) {
    setErr(String(e));
  } finally {
    setCompareBusy(false);
  }
}

  async function generateReport() {
    setGenBusy(true);
    setErr("");
    try {
      await fetch(`/api/runs/${runId}/report`, { method: "POST" });
      await load();
    } catch (e) {
      setErr(String(e));
    } finally {
      setGenBusy(false);
    }
  }

  const run = data?.run;
  const report = data?.report;

  const frictionEvents = run?.friction?.events || [];
  const steps = run?.steps || [];

  const kpis = useMemo(() => {
    return [
      { label: "Status", value: run?.status || "—" },
      { label: "Success", value: run?.success == null ? "—" : (run.success ? "✅" : "❌") },
      { label: "Friction score", value: run?.friction?.frictionScore ?? "—" },
      { label: "Total time", value: fmt(run?.totalDurationMs) },
    ];
  }, [run]);

  return (
    <div className="grid" style={{ gap: 16 }}>
      <div className="row" style={{ justifyContent: "space-between" }}>
        <div>
          <div className="h1">Run</div>
          <div className="muted"><span className="code">{runId}</span></div>
        </div>
        <div className="row">
          <a className="btn2" href="/">Back</a>
          <a className="btn2" href={`/api/runs/${runId}/download`}>Download Bundle</a>
          <a className="btn2" href="/mock-signup">Mock Signup</a>
          {baselineId ? (
            <button className="btn2" onClick={compareToBaseline} disabled={compareBusy || run?.status !== "complete"}>
              {compareBusy ? "Comparing..." : "Compare to Baseline"}
            </button>
          ) : null}
          <button className="btn2" onClick={markBaseline} disabled={compareBusy || run?.status !== "complete"}>
            {compareBusy ? "Saving..." : (baselineId === runId ? "Baseline ✓" : "Mark as Baseline")}
          </button>
          <button className="btn" onClick={generateReport} disabled={genBusy || run?.status !== "complete"}>
            {genBusy ? "Generating..." : "Generate AI Report"}
          </button>
        </div>
      </div>

      {err ? <div className="card" style={{ color: "#ff9aa9" }}>{err}</div> : null}

      {loading ? (
        <div className="card muted">Loading…</div>
      ) : !run ? (
        <div className="card">Run not found.</div>
      ) : (
        <>
          <div className="card">
            <div className="kpi">
              {kpis.map((k) => (
                <div key={k.label} className="item">
                  <div className="label">{k.label}</div>
                  <div className="value">{k.value}</div>
                </div>
              ))}
            </div>
            {run?.topBottleneckStep ? (
              <div className="muted small" style={{ marginTop: 10 }}>
                Bottleneck: <span className="code">{run.topBottleneckStep}</span>
              </div>
            ) : null}
          </div>

          <div className="grid2">
  <div className="card">
    <div className="h2">Friction breakdown</div>
    <div className="muted small">Time per step and event counts.</div>
    <hr />
    {steps.length ? (
      <div className="grid" style={{ gap: 10 }}>
        {(() => {
          const max = Math.max(...steps.map(s => s.durationMs || 0), 1);
          return steps.map(s => (
            <div key={s.stepNumber} className="small">
              <div className="row" style={{ justifyContent: "space-between" }}>
                <div>Step {s.stepNumber} <span className="muted">({s.action?.type})</span></div>
                <div className="badge">{fmt(s.durationMs)}</div>
              </div>
              <div style={{ height: 10, borderRadius: 999, background: "rgba(255,255,255,0.08)", overflow: "hidden" }}>
                <div style={{ height: 10, width: `${Math.round(((s.durationMs||0)/max)*100)}%`, background: "rgba(106,169,255,0.85)" }} />
              </div>
            </div>
          ));
        })()}
      </div>
    ) : <div className="muted">No steps.</div>}

    <hr />
    {(() => {
      const by = {};
      for (const e of frictionEvents) by[e.type] = (by[e.type] || 0) + 1;
      const entries = Object.entries(by);
      return entries.length ? (
        <div className="row">
          {entries.map(([k,v]) => <span key={k} className="badge">{k}: {v}</span>)}
        </div>
      ) : <div className="muted small">No events.</div>;
    })()}

    <div className="muted small" style={{ marginTop: 10 }}>
      Scoring: HIGH event = -18, MED = -10, LOW = -5 (clamped 0–100).
    </div>
  </div>

  <div className="card">
    <div className="h2">Before vs After</div>
    {!baselineId ? (
      <div className="muted">No baseline set yet. Click <b>Mark as Baseline</b> on a run.</div>
    ) : baselineId === runId ? (
      <div className="muted">This run is currently baseline (<span className="code">{baselineId}</span>).</div>
    ) : !compare ? (
      <div className="muted">
        Baseline: <span className="code">{baselineId}</span>
        <div style={{ marginTop: 10 }}>
          <button className="btn2" onClick={compareToBaseline} disabled={compareBusy}>
            {compareBusy ? "Comparing..." : "Compare now"}
          </button>
        </div>
      </div>
    ) : (
      <div className="grid" style={{ gap: 10 }}>
        <div className="row" style={{ justifyContent: "space-between" }}>
          <div className="muted small">Friction score</div>
          <div className="row">
            <span className="badge">Base: {compare.baseline.frictionScore}</span>
            <span className="badge">Run: {compare.run.frictionScore}</span>
            <span className="badge">Δ {compare.delta.frictionScore >= 0 ? "+" : ""}{compare.delta.frictionScore}</span>
          </div>
        </div>
        <div className="row" style={{ justifyContent: "space-between" }}>
          <div className="muted small">Total time</div>
          <div className="row">
            <span className="badge">Base: {fmt(compare.baseline.totalDurationMs)}</span>
            <span className="badge">Run: {fmt(compare.run.totalDurationMs)}</span>
            <span className="badge">Δ {compare.delta.totalDurationMs >= 0 ? "+" : ""}{fmt(compare.delta.totalDurationMs)}</span>
          </div>
        </div>

        <div className="muted small">Events by type</div>
        <div className="row">
          {Object.entries(compare.baseline.eventsByType || {}).map(([k,v]) => (
            <span key={"b"+k} className="badge">Base {k}: {v}</span>
          ))}
          {Object.entries(compare.run.eventsByType || {}).map(([k,v]) => (
            <span key={"r"+k} className="badge">Run {k}: {v}</span>
          ))}
        </div>
      </div>
    )}
  </div>
</div>

          <div className="grid2">
            <div className="card">
              <div className="h2">Replay timeline</div>
              <div className="muted small">Click a screenshot to open full image in new tab.</div>
              <hr />
              <div className="grid">
                {steps.map((s) => (
                  <div key={s.stepNumber} className="card" style={{ padding: 12 }}>
                    <div className="row" style={{ justifyContent: "space-between" }}>
                      <div>
                        <div style={{ fontWeight: 750 }}>Step {s.stepNumber}</div>
                        <div className="muted small">{s.action?.type}: <span className="code">{s.action?.selector || ""}</span></div>
                      </div>
                      <div className="row">
                        <span className="badge">{fmt(s.durationMs)}</span>
                        {s.visibleTexts?.errors?.length ? <span className="badge">Errors</span> : null}
                        {s.signals?.retries ? <span className="badge">Retries: {s.signals.retries}</span> : null}
                      </div>
                    </div>
                    <div className="muted small" style={{ marginTop: 6 }}>{s.pageUrl}</div>
                    {s.screenshot ? (
                      <a href={`/api/runs/${runId}/asset?path=${encodeURIComponent(s.screenshot)}`} target="_blank">
                        <img className="thumb" src={`/api/runs/${runId}/asset?path=${encodeURIComponent(s.screenshot)}`} alt={`step ${s.stepNumber}`} style={{ marginTop: 10 }} />
                      </a>
                    ) : null}
                    {s.visibleTexts?.errors?.length ? (
                      <div className="small" style={{ marginTop: 10, color: "#ff9aa9" }}>
                        {s.visibleTexts.errors.map((e, idx) => <div key={idx}>• {e}</div>)}
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>
            </div>

            <div className="grid" style={{ gap: 14 }}>
              <div className="card">
                <div className="h2">Friction events</div>
                {frictionEvents.length === 0 ? (
                  <div className="muted">No friction events recorded.</div>
                ) : (
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Severity</th>
                        <th>Type</th>
                        <th>Step</th>
                        <th>Evidence</th>
                      </tr>
                    </thead>
                    <tbody>
                      {frictionEvents.map((ev, idx) => (
                        <tr key={idx}>
                          <td><SevBadge sev={ev.severity} /></td>
                          <td className="code">{ev.type}</td>
                          <td>{ev.stepNumber}</td>
                          <td className="small muted">{ev.description}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>

              <div className="card">
                <div className="h2">AI report</div>
                {!report ? (
                  <div className="muted">
                    No report yet. Click <b>Generate AI Report</b>.
                    <div className="small muted" style={{ marginTop: 8 }}>
                      If you didn’t set <span className="code">OPENAI_API_KEY</span>, a heuristic report will still be created.
                    </div>
                  </div>
                ) : (
                  <div className="grid" style={{ gap: 12 }}>
                    <div className="card" style={{ padding: 12 }}>
                      <div style={{ fontWeight: 800 }}>Stakeholder Summary</div>
                      <div className="muted small" style={{ marginTop: 6 }}>{report.copyForStakeholders?.oneParagraphSummary}</div>
                      <ul className="muted small" style={{ marginTop: 10, paddingLeft: 18 }}>
                        {(report.copyForStakeholders?.bulletExecutiveUpdate || []).map((b, i) => <li key={i}>{b}</li>)}
                      </ul>
                    </div>

                    <div className="card" style={{ padding: 12 }}>
                      <div style={{ fontWeight: 800 }}>Top Issues</div>
                      <div className="grid" style={{ gap: 10, marginTop: 10 }}>
                        {(report.topIssues || []).map((issue, i) => (
                          <div key={i} className="card" style={{ padding: 12 }}>
                            <div className="row" style={{ justifyContent: "space-between" }}>
                              <div style={{ fontWeight: 800 }}>{issue.title}</div>
                              <span className="badge">{issue.severity}</span>
                            </div>
                            <div className="muted small" style={{ marginTop: 8 }}>
                              {issue.rootCauseHypothesis}
                            </div>
                            <div className="small" style={{ marginTop: 10 }}>
                              <b>Fix:</b> <span className="muted">{issue.recommendedFix}</span>
                            </div>
                            <div className="small" style={{ marginTop: 6 }}>
                              <b>Impact:</b> <span className="muted">{issue.expectedImpact}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="grid2">
                      <div className="card" style={{ padding: 12 }}>
                        <div style={{ fontWeight: 800 }}>Quick Wins</div>
                        <ul className="muted small" style={{ marginTop: 10, paddingLeft: 18 }}>
                          {(report.quickWins || []).map((q, i) => <li key={i}>{q}</li>)}
                        </ul>
                      </div>
                      <div className="card" style={{ padding: 12 }}>
                        <div style={{ fontWeight: 800 }}>Longer-term</div>
                        <ul className="muted small" style={{ marginTop: 10, paddingLeft: 18 }}>
                          {(report.longerTermImprovements || []).map((q, i) => <li key={i}>{q}</li>)}
                        </ul>
                      </div>
                    </div>

                    <details className="card" style={{ padding: 12 }}>
                      <summary style={{ cursor: "pointer", fontWeight: 800 }}>Raw report JSON</summary>
                      <div className="code" style={{ marginTop: 10 }}>{JSON.stringify(report, null, 2)}</div>
                    </details>
                  </div>
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
