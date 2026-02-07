import { NextResponse } from "next/server";
import path from "node:path";
import fs from "node:fs";
import { runDir } from "../../../../../lib/paths.mjs";

export async function GET(req, { params }) {
  const runId = params.runId;
  const { searchParams } = new URL(req.url);
  const rel = searchParams.get("path");
  if (!rel) return new NextResponse("Missing path", { status: 400 });

  // Only allow within run directory
  const base = runDir(runId);
  const abs = path.normalize(path.join(base, rel));
  if (!abs.startsWith(base)) return new NextResponse("Invalid path", { status: 400 });

  if (!fs.existsSync(abs)) return new NextResponse("Not found", { status: 404 });
  const buf = fs.readFileSync(abs);

  const ext = path.extname(abs).toLowerCase();
  const ct = ext === ".png" ? "image/png" : "application/octet-stream";
  return new NextResponse(buf, { headers: { "Content-Type": ct } });
}
