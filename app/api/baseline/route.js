import { NextResponse } from "next/server";
import { getBaselineRunId, setBaselineRunId } from "../../../lib/baseline.mjs";

export async function GET() {
  return NextResponse.json({ runId: getBaselineRunId() });
}

export async function POST(request) {
  const body = await request.json().catch(() => ({}));
  if (!body.runId) return NextResponse.json({ ok: false, error: "runId required" }, { status: 400 });
  setBaselineRunId(body.runId);
  return NextResponse.json({ ok: true, runId: body.runId });
}
