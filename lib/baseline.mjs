import fs from "node:fs";
import path from "node:path";

export function baselineFilePath() {
  const p = path.join(process.cwd(), "artifacts", "baseline.json");
  fs.mkdirSync(path.dirname(p), { recursive: true });
  return p;
}

export function getBaselineRunId() {
  const p = baselineFilePath();
  if (!fs.existsSync(p)) return null;
  try {
    const data = JSON.parse(fs.readFileSync(p, "utf-8"));
    return data?.runId || null;
  } catch {
    return null;
  }
}

export function setBaselineRunId(runId) {
  const p = baselineFilePath();
  fs.writeFileSync(p, JSON.stringify({ runId }, null, 2), "utf-8");
  return runId;
}
