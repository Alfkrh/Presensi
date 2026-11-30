import { requirePermission } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { clientIp, HttpError, ok, str, withApi } from "@/lib/http";

const STATUS = ["BELUM_DIPROSES", "DITERIMA_DENGAN_ALASAN", "DITOLAK", "DIABAIKAN"];

export async function PATCH(
  request: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  return withApi(async () => {
    const user = await requirePermission(request, "pkl.presensi.keterlambatan.proses");
    const { id } = await ctx.params;
    const body = await request.json().catch(() => ({}));
    const statusProses = str(body.statusProses).toUpperCase();
    const catatanAdmin = str(body.catatanAdmin);
    if (!STATUS.includes(statusProses)) {
      throw new HttpError(400, "Status proses keterlambatan tidak valid.");
    }

    const db = await getDb();
    const rows = await db.query<{
      id: string;
      status_proses: string;
      menit_terlambat: number;
      nama: string;
      presensi_id: string;
      check_in_at: string;
    }>(
      `SELECT k.id, k.status_proses, k.menit_terlambat, k.presensi_id,
              p.nama, pr.check_in_at::text AS check_in_at
       FROM pkl_presensi_keterlambatan k
       JOIN pkl_presensi pr ON pr.id = k.presensi_id
       JOIN pkl_peserta p ON p.id = pr.peserta_id
       WHERE k.id = $1`,
      [id],
    );
    const row = rows[0];
    if (!row) throw new HttpError(404, "Data keterlambatan tidak ditemukan.");

    await db.query(
      `UPDATE pkl_presensi_keterlambatan
       SET status_proses = $1, catatan_admin = $2, diproses_by_user_id = $3,
           diproses_at = now(), alasan_keterlambatan = COALESCE(alasan_keterlambatan, $4)
       WHERE id = $5`,
      [statusProses, catatanAdmin || null, user.id, str(body.alasanKeterlambatan) || null, id],
    );

    await db.query(
      `INSERT INTO pkl_presensi_audit_log
        (aksi, deskripsi, user_id, user_name, data_lama, data_baru, ip_address)
       VALUES ('KETERLAMBATAN', $1, $2, $3, $4, $5, $6)`,
      [
        `Memproses keterlambatan ${row.nama} (${row.menit_terlambat} menit) menjadi ${statusProses}. Jam check-in asli tidak diubah.${catatanAdmin ? ` Catatan: ${catatanAdmin}` : ""}`,
        user.id,
        user.nama,
        JSON.stringify({ keterlambatan_id: id, status_proses: row.status_proses }),
        JSON.stringify({
          keterlambatan_id: id,
          presensi_id: row.presensi_id,
          status_proses: statusProses,
          check_in_at: row.check_in_at,
        }),
        clientIp(request),
      ],
    );

    return ok({ ok: true, statusProses });
  });
}
