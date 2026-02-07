import { NextResponse } from "next/server";
import { runJsonPath, reportJsonPath } from "../../../../lib/paths.mjs";
import { readJson } from "../../../../lib/io.mjs";

export async function GET(_req, { params }) {
  const runId = params.runId;
  const run = readJson(runJsonPath(runId));
  const report = readJson(reportJsonPath(runId));
  return NextResponse.json({ run, report });
}
