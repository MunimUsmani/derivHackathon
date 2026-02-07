import { NextResponse } from "next/server";
import { safeListRunIds, runJsonPath } from "../../../lib/paths.mjs";
import { readJson } from "../../../lib/io.mjs";

export async function GET() {
  const runIds = safeListRunIds();
  const runs = runIds.map((runId) => {
    const run = readJson(runJsonPath(runId));
    if (!run) return null;
    return {
      runId: run.runId,
      status: run.status,
      startedAt: run.startedAt,
      success: run.success,
      frictionScore: run.friction?.frictionScore ?? null,
      totalDurationMs: run.totalDurationMs ?? null,
    };
  }).filter(Boolean);

  return NextResponse.json({ runs });
}
