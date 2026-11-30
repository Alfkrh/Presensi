import { NextRequest } from "next/server";
import { requirePermission } from "@/lib/auth";
import { ok, withApi } from "@/lib/http";
import { saveDataUrl } from "@/lib/uploads";

export async function POST(request: NextRequest) {
  return withApi(async () => {
    await requirePermission(request, "pkl.presensi.view");
    const body = await request.json();
    const { dataUrl, folder, name } = body;
    if (!dataUrl || !folder || !name) {
      throw new Error("Kolom dataUrl, folder, dan name wajib.");
    }
    const allowed = ["presensi", "surat", "jurnal"];
    if (!allowed.includes(folder)) {
      throw new Error("Folder tidak diizinkan.");
    }
    const relativePath = await saveDataUrl(dataUrl, folder as "presensi" | "surat" | "jurnal", name);
    return ok({ uploadPath: relativePath });
  });
}
