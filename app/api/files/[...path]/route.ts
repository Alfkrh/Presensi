import { promises as fs } from "node:fs";
import { authenticateJwt } from "@/lib/auth";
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

    const full = resolveUploadPath(rel);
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
