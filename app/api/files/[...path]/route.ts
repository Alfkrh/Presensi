import { promises as fs } from "node:fs";
import { authenticateJwt } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { resolveUploadPath, verifyFileToken, contentTypeFor } from "@/lib/files";
import { fail, withApi } from "@/lib/http";

export async function GET(
  request: Request,
  ctx: { params: Promise<{ path: string[] }> },
) {
  return withApi(async () => {
    const { path: parts } = await ctx.params;
    const rel = parts.join("/");
    const url = new URL(request.url);
    const token = url.searchParams.get("t");

    let allowed = verifyFileToken(rel, token);
    if (!allowed) {
      try {
        await authenticateJwt(request);
        allowed = true;
      } catch {
        allowed = false;
      }
    }
    if (!allowed) return fail(401, "Akses berkas tidak diizinkan.");

    const cleaned = rel.replace(/\\/g, "/").replace(/^\/+/, "");
    if (!cleaned || cleaned.includes("..")) return fail(400, "Path berkas tidak valid.");

    const db = await getDb();
    const rows = await db.query<{ content_type: string; data_base64: string }>(
      "SELECT content_type, data_base64 FROM pkl_uploaded_files WHERE path = $1 LIMIT 1",
      [cleaned],
    );
    if (rows[0]) {
      const buf = Buffer.from(rows[0].data_base64, "base64");
      return new Response(new Uint8Array(buf), {
        headers: {
          "Content-Type": rows[0].content_type,
          "Cache-Control": "private, no-store",
        },
      });
    }

    const full = resolveUploadPath(cleaned);
    if (!full) return fail(400, "Path berkas tidak valid.");

    try {
      const buf = await fs.readFile(full);
      return new Response(new Uint8Array(buf), {
        headers: {
          "Content-Type": contentTypeFor(full),
          "Cache-Control": "private, no-store",
        },
      });
    } catch {
      return fail(404, "Berkas tidak ditemukan.");
    }
  });
}
