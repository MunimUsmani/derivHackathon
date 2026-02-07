import { NextResponse } from "next/server";
import { spawnSync } from "node:child_process";

export async function POST(_req, { params }) {
  const runId = params.runId;
  const res = spawnSync("node", ["scripts/generateReport.mjs"], {
    env: { ...process.env, RUN_ID: runId },
    cwd: process.cwd(),
    encoding: "utf-8",
  });

  if (res.status !== 0) {
    return NextResponse.json({ ok: false, error: res.stderr || res.stdout || "report generation failed" }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
