import archiver from "archiver";
import fs from "node:fs";
import path from "node:path";
import { runDir, runJsonPath, reportJsonPath } from "../../../../../lib/paths.mjs";

export const dynamic = "force-dynamic";

export async function GET(_req, { params }) {
  const runId = params.runId;
  const dir = runDir(runId);
  if (!fs.existsSync(dir)) return new Response("Run not found", { status: 404 });

  const archive = archiver("zip", { zlib: { level: 9 } });

  const stream = new ReadableStream({
    start(controller) {
      archive.on("data", (chunk) => controller.enqueue(chunk));
      archive.on("end", () => controller.close());
      archive.on("error", (err) => controller.error(err));

      const runPath = runJsonPath(runId);
      const repPath = reportJsonPath(runId);
      if (fs.existsSync(runPath)) archive.file(runPath, { name: "run.json" });
      if (fs.existsSync(repPath)) archive.file(repPath, { name: "report.json" });

      const shots = path.join(dir, "screenshots");
      if (fs.existsSync(shots)) archive.directory(shots, "screenshots");

      archive.finalize();
    }
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="run-${runId}.zip"`,
    },
  });
}
