import { NextRequest } from "next/server";
import { requirePermission } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { HttpError, ok, withApi } from "@/lib/http";
import { buatNomorId } from "@/lib/nomor-id";

/** Nomor ID peserta berikutnya (dipakai untuk pratinjau di form tambah peserta). */
export async function GET(request: NextRequest) {
  return withApi(async () => {
    await requirePermission(request, "pkl.peserta.manage");
    const jenis = (new URL(request.url).searchParams.get("jenis") ?? "PKL").toUpperCase();
    if (!["PKL", "MAGANG"].includes(jenis)) {
      throw new HttpError(400, "Jenis peserta harus PKL atau MAGANG.");
    }
    const db = await getDb();
    return ok({ nomorId: await buatNomorId(db, jenis) });
  });
}
