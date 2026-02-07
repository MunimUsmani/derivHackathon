import { NextResponse } from "next/server";
import { getBaselineRunId } from "../../../lib/baseline.mjs";
import { readJson } from "../../../lib/io.mjs";
import { runJsonPath } from "../../../lib/paths.mjs";

function countByType(events = []) {
  const out = {};
  for (const e of events) out[e.type] = (out[e.type] || 0) + 1;
  return out;
}

export async function GET(req) {
  const { searchParams } = new URL(req.url);
  const runId = searchParams.get("runId");
  const baselineId = getBaselineRunId();
  if (!runId) return NextResponse.json({ ok: false, error: "runId required" }, { status: 400 });
  if (!baselineId) return NextResponse.json({ ok: false, error: "baseline not set" }, { status: 400 });

  const run = readJson(runJsonPath(runId));
  const base = readJson(runJsonPath(baselineId));
  if (!run || !base) return NextResponse.json({ ok: false, error: "run or baseline not found" }, { status: 404 });

  const delta = {
    frictionScore: (run.friction?.frictionScore ?? 0) - (base.friction?.frictionScore ?? 0),
    totalDurationMs: (run.totalDurationMs ?? 0) - (base.totalDurationMs ?? 0),
    success: { baseline: !!base.success, run: !!run.success }
  };

  return NextResponse.json({
    ok: true,
    baselineId,
    runId,
    baseline: {
      frictionScore: base.friction?.frictionScore ?? null,
      totalDurationMs: base.totalDurationMs ?? null,
      eventsByType: countByType(base.friction?.events || []),
    },
    run: {
      frictionScore: run.friction?.frictionScore ?? null,
      totalDurationMs: run.totalDurationMs ?? null,
      eventsByType: countByType(run.friction?.events || []),
    },
    delta,
  });
}
