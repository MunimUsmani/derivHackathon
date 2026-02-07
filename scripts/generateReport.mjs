import { readJson, writeJson } from "../lib/io.mjs";
import { runJsonPath, reportJsonPath } from "../lib/paths.mjs";

function buildHeuristicReport(run) {
  const frictionScore = run?.friction?.frictionScore ?? 0;
  const events = run?.friction?.events || [];
  const topIssues = events.slice(0, 4).map((ev) => ({
    title: ev.type === "ERROR_VISIBLE" ? "Validation error surfaced to user" :
           ev.type === "STALL" ? "User gets stuck after action (stall)" :
           ev.type === "SLOW_STEP" ? "Slow step / loading delay" :
           ev.type === "RETRY_LOOP" ? "User retries same action" :
           ev.type === "INPUT_CHURN" ? "User confusion (input churn)" :
           "Friction detected",
    severity: ev.severity,
    evidence: {
      stepNumber: ev.stepNumber,
      whatHappened: ev.description,
      signals: [ev.type],
      timeLostEstimateMs: 2000
    },
    rootCauseHypothesis: "UI feedback is unclear or timing/validation creates confusion.",
    recommendedFix: "Improve inline guidance, make requirements visible before submit, and ensure progress indicators are explicit.",
    expectedImpact: "Reduces drop-off during signup and increases completion rate."
  }));

  return {
    runSummary: {
      success: !!run.success,
      totalDurationMs: run.totalDurationMs ?? 0,
      frictionScore,
      topBottleneckStep: run.topBottleneckStep || "—"
    },
    topIssues,
    quickWins: [
      "Show password requirements before user clicks Proceed.",
      "Change ambiguous button label “Proceed” to “Continue” and clarify step purpose.",
      "When sending OTP, show progress + expected wait time and disable repeated clicks safely.",
      "Add helper text for “ID Number” (CNIC/Passport) and make optional if possible."
    ],
    longerTermImprovements: [
      "Instrument analytics for field-level errors and time-to-complete to track improvements over time.",
      "Introduce A/B testing for microcopy and validation patterns.",
      "Add resilience against latency (optimistic UI + retry messaging)."
    ],
    copyForStakeholders: {
      oneParagraphSummary:
        `Mystery shopper run completed with friction score ${frictionScore}/100. The biggest drop-off risk comes from unclear validation and slow/stalled interactions (OTP send + hidden password rules), causing retries and visible errors. Addressing these quick wins should reduce confusion and improve signup completion.`,
      bulletExecutiveUpdate: [
        `Friction score: ${frictionScore}/100; success: ${run.success ? "yes" : "no"}.`,
        `Top bottleneck: ${run.topBottleneckStep || "—"}.`,
        `Primary friction types: ${[...new Set((run.friction?.events||[]).map(e => e.type))].join(", ") || "none"}.`,
      ]
    }
  };
}

async function callOpenAIJson(prompt, schemaHint) {
  const apiKey = process.env.OPENAI_API_KEY;
  const baseUrl = process.env.OPENAI_BASE_URL || "https://api.openai.com/v1";
  const model = process.env.OPENAI_MODEL || "gpt-4o-mini";

  if (!apiKey) return null;

  const res = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: "You are a UX analyst. Output STRICT JSON only. No extra keys unless asked." },
        { role: "user", content: prompt }
      ]
    })
  });

  if (!res.ok) {
    const t = await res.text();
    throw new Error(`LLM error ${res.status}: ${t}`);
  }
  const data = await res.json();
  const content = data.choices?.[0]?.message?.content;
  if (!content) throw new Error("No content from LLM");
  return JSON.parse(content);
}

function buildPrompt(run) {
  const safe = {
    runId: run.runId,
    success: run.success,
    totalDurationMs: run.totalDurationMs,
    targetUrl: run.targetUrl,
    topBottleneckStep: run.topBottleneckStep,
    steps: (run.steps || []).map(s => ({
      stepNumber: s.stepNumber,
      pageUrl: s.pageUrl,
      action: s.action,
      durationMs: s.durationMs,
      visibleTexts: s.visibleTexts,
      signals: s.signals
    })),
    friction: run.friction
  };

  return `
You will generate a UX friction report for a signup flow test run.

Return STRICT JSON that matches EXACTLY this schema:

{
  "runSummary": {
    "success": boolean,
    "totalDurationMs": number,
    "frictionScore": number,
    "topBottleneckStep": string
  },
  "topIssues": [
    {
      "title": string,
      "severity": "LOW" | "MED" | "HIGH",
      "evidence": {
        "stepNumber": number,
        "whatHappened": string,
        "signals": string[],
        "timeLostEstimateMs": number
      },
      "rootCauseHypothesis": string,
      "recommendedFix": string,
      "expectedImpact": string
    }
  ],
  "quickWins": [string],
  "longerTermImprovements": [string],
  "copyForStakeholders": {
    "oneParagraphSummary": string,
    "bulletExecutiveUpdate": string[]
  }
}

Rules:
- Use concrete UI copy from the run when possible (button labels, error messages).
- Prioritize the top 3-6 issues by conversion impact.
- Make fixes actionable (microcopy changes, validation behavior, loading feedback, required fields, etc).
- Avoid generic advice.

Run data (JSON):
${JSON.stringify(safe, null, 2)}
`.trim();
}

async function main() {
  const runId = process.env.RUN_ID;
  if (!runId) throw new Error("RUN_ID env not set");

  const run = readJson(runJsonPath(runId));
  if (!run || run.status !== "complete") throw new Error("Run not found or not complete");

  let report = null;
  try {
    report = await callOpenAIJson(buildPrompt(run));
  } catch (e) {
    // fallback
    report = buildHeuristicReport(run);
    report._note = "AI report generation failed or API key missing; using heuristic fallback.";
    report._error = String(e?.message || e);
  }

  // Make sure runSummary aligns
  report.runSummary = report.runSummary || {};
  report.runSummary.success = !!run.success;
  report.runSummary.totalDurationMs = run.totalDurationMs ?? 0;
  report.runSummary.frictionScore = run.friction?.frictionScore ?? 0;
  report.runSummary.topBottleneckStep = run.topBottleneckStep || "—";

  writeJson(reportJsonPath(runId), report);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
