import path from "node:path";
import fs from "node:fs";

export function projectRoot() {
  return process.cwd();
}

export function artifactsRoot() {
  const p = path.join(projectRoot(), "artifacts", "runs");
  fs.mkdirSync(p, { recursive: true });
  return p;
}

export function runDir(runId) {
  return path.join(artifactsRoot(), runId);
}

export function runJsonPath(runId) {
  return path.join(runDir(runId), "run.json");
}

export function reportJsonPath(runId) {
  return path.join(runDir(runId), "report.json");
}

export function screenshotsDir(runId) {
  return path.join(runDir(runId), "screenshots");
}

export function safeListRunIds() {
  const root = artifactsRoot();
  if (!fs.existsSync(root)) return [];
  return fs.readdirSync(root).filter((name) => /^[0-9T:\-\.Z_]+-[a-z0-9]{6,}$/.test(name));
}
