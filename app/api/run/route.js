import { NextResponse } from "next/server";
import { spawn } from "node:child_process";
import crypto from "node:crypto";
import { writeJson } from "../../../lib/io.mjs";
import { runDir, runJsonPath } from "../../../lib/paths.mjs";
import fs from "node:fs";

function makeRunId() {
  const ts = new Date().toISOString().replace(/[:]/g, "-");
  const suffix = crypto.randomBytes(4).toString("hex").slice(0, 8);
  return `${ts}-${suffix}`;
}

export async function POST(request) {
  const runId = makeRunId();

  const body = await request.json().catch(() => ({}));
  const targetUrl = body.targetUrl || process.env.TARGET_URL || "http://localhost:3000/mock-signup";

  // initialize run.json quickly so UI can poll
  const init = {
    runId,
    status: "running",
    startedAt: new Date().toISOString(),
    success: null,
    totalDurationMs: null,
    targetUrl,
    steps: [],
    friction: { frictionScore: null, events: [] },
  };
  writeJson(runJsonPath(runId), init);

  // spawn runner in background (local dev)
  const child = spawn("node", ["scripts/runMysteryShopper.mjs"], {
    env: {
      ...process.env,
      RUN_ID: runId,
      TARGET_URL: targetUrl,
    },
    cwd: process.cwd(),
    stdio: ["ignore","pipe","pipe"],
    detached: true,
  });
// write runner stdout/stderr to a log file for debugging
try {
  const logPath = `${runDir(runId)}/runner.log`;
  const logStream = fs.createWriteStream(logPath, { flags: "a" });
  child.stdout?.pipe(logStream);
  child.stderr?.pipe(logStream);
} catch {}
  child.unref();

  return NextResponse.json({ runId });
}
