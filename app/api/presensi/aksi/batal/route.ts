import { requirePermission } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { clientIp, HttpError, ok, str, withApi } from "@/lib/http";

export async function POST(request: Request) {
  return withApi(async () => {
    const user = await requirePermission(request, "pkl.presensi.batal");
    const body = await request.json().catch(() => ({}));
    const presensiId = str(body.presensiId);
    const alasan = str(body.alasan);
    if (!presensiId) throw new HttpError(400, "Presensi tidak dipilih.");
    if (alasan.length < 5) {
      throw new HttpError(400, "Alasan pembatalan wajib diisi minimal 5 karakter.");
    }

    const db = await getDb();
    const rows = await db.query<Record<string, unknown>>(
      `SELECT pr.*, p.nama, p.nomor_id
       FROM pkl_presensi pr JOIN pkl_peserta p ON p.id = pr.peserta_id WHERE pr.id = $1`,
      [presensiId],
    );
    const presensi = rows[0];
    if (!presensi) throw new HttpError(404, "Data presensi tidak ditemukan.");

    // Presensi dibatalkan: record dihapus agar status kehadiran menjadi tidak hadir.
    await db.query("DELETE FROM pkl_presensi WHERE id = $1", [presensiId]);

    await db.query(
      `INSERT INTO pkl_presensi_audit_log
        (aksi, deskripsi, user_id, user_name, data_lama, data_baru, ip_address)
       VALUES ('BATAL', $1, $2, $3, $4, $5, $6)`,
      [
        `Presensi ${presensi.nama} tanggal ${presensi.tanggal} dibatalkan. Alasan: ${alasan}`,
        user.id,
        user.nama,
        JSON.stringify(presensi),
        JSON.stringify({ presensi_id: presensiId, dibatalkan: true, alasan }),
        clientIp(request),
      ],
    );

    return ok({ ok: true, status: "TIDAK_HADIR" });
  });
}
