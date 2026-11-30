import { requirePermission } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { ok, withApi } from "@/lib/http";

export async function GET(request: Request) {
  return withApi(async () => {
    await requirePermission(request, "pkl.presensi.view");
    const db = await getDb();
    const rows = await db.query<{ id: string; nama: string }>(
      "SELECT id, nama FROM pkl_bidang ORDER BY nama",
    );
    return ok({ data: rows });
  });
}
