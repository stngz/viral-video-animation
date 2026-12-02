import { NextRequest, NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";

const RENDERS_DIR = path.resolve(process.cwd(), "data", "renders");

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ jobId: string; file: string }> }
) {
  try {
    const { jobId, file } = await context.params;
    const safeJob = jobId.replace(/[^a-zA-Z0-9_-]/g, "");
    const safeFile = file.replace(/[^a-zA-Z0-9._-]/g, "");
    const fullPath = path.join(RENDERS_DIR, safeJob, safeFile);

    if (!fs.existsSync(fullPath)) {
      return NextResponse.json({ error: "Rendered file not found" }, { status: 404 });
    }

    const buf = fs.readFileSync(fullPath);
    const ext = path.extname(safeFile).toLowerCase();
    const contentType =
      ext === ".mp4"
        ? "video/mp4"
        : ext === ".jpg" || ext === ".jpeg"
          ? "image/jpeg"
          : ext === ".png"
            ? "image/png"
            : "application/octet-stream";

    return new NextResponse(buf, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Content-Length": String(buf.length),
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to read render artifact";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
