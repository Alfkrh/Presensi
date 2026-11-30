import { requirePermission } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { clientIp, HttpError, ok, str, withApi } from "@/lib/http";
import { formatJam } from "@/lib/time";

export async function POST(request: Request) {
  return withApi(async () => {
    const user = await requirePermission(request, "pkl.presensi.verify");
    const body = await request.json().catch(() => ({}));
    const presensiId = str(body.presensiId);
    const status = str(body.status).toUpperCase();
    const catatan = str(body.catatan);
    if (!presensiId) throw new HttpError(400, "Presensi tidak dipilih.");
    if (!["VERIFIED", "INVALID"].includes(status)) {
      throw new HttpError(400, "Status verifikasi tidak valid.");
    }
    if (catatan.length < 5) {
      throw new HttpError(400, "Catatan verifikasi wajib diisi minimal 5 karakter.");
    }

    const db = await getDb();
    const rows = await db.query<{
      id: string;
      verifikasi_status: string;
      peserta_id: string;
      nama: string;
      check_in_at: string | null;
    }>(
      `SELECT pr.id, pr.verifikasi_status, pr.peserta_id, pr.check_in_at::text AS check_in_at, p.nama
       FROM pkl_presensi pr JOIN pkl_peserta p ON p.id = pr.peserta_id WHERE pr.id = $1`,
      [presensiId],
    );
    const presensi = rows[0];
    if (!presensi) throw new HttpError(404, "Data presensi tidak ditemukan.");

    await db.query(
      `UPDATE pkl_presensi
       SET verifikasi_status = $1, verified_by_user_id = $2, verified_catatan = $3, updated_at = now()
       WHERE id = $4`,
      [status, user.id, catatan, presensiId],
    );

    const deskripsi =
      status === "VERIFIED"
        ? `Presensi ${presensi.nama} (${formatJam(presensi.check_in_at)}) diverifikasi valid. Catatan: ${catatan}`
        : `Presensi ${presensi.nama} (${formatJam(presensi.check_in_at)}) ditandai TIDAK VALID. Catatan: ${catatan}`;

    await db.query(
      `INSERT INTO pkl_presensi_audit_log
        (aksi, deskripsi, user_id, user_name, data_lama, data_baru, ip_address)
       VALUES ('VERIFIKASI', $1, $2, $3, $4, $5, $6)`,
      [
        deskripsi,
        user.id,
        user.nama,
        JSON.stringify({ presensi_id: presensiId, verifikasi_status: presensi.verifikasi_status }),
        JSON.stringify({ presensi_id: presensiId, verifikasi_status: status, catatan }),
        clientIp(request),
      ],
    );

    return ok({ ok: true, status });
  });
}
