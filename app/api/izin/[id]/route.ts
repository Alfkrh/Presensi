import { requirePermission } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { clientIp, HttpError, ok, str, withApi } from "@/lib/http";

export async function PATCH(
  request: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  return withApi(async () => {
    const user = await requirePermission(request, "pkl.presensi.izin.approve");
    const { id } = await ctx.params;
    const body = await request.json().catch(() => ({}));
    const aksi = str(body.aksi).toUpperCase();
    const catatan = str(body.catatan);

    if (!["SETUJUI", "TOLAK"].includes(aksi)) {
      throw new HttpError(400, "Aksi persetujuan tidak valid.");
    }
    if (aksi === "TOLAK" && catatan.length < 5) {
      throw new HttpError(400, "Catatan penolakan wajib diisi minimal 5 karakter.");
    }

    const db = await getDb();
    const rows = await db.query<{
      id: string;
      status: string;
      nama: string;
      jenis: string;
      peserta_id: string;
      pembimbing_user_id: string | null;
      tanggal: string;
    }>(
      `SELECT i.id, i.status, i.jenis, i.peserta_id, to_char(i.tanggal, 'YYYY-MM-DD') AS tanggal,
              p.nama, p.pembimbing_user_id
       FROM pkl_presensi_izin i JOIN pkl_peserta p ON p.id = i.peserta_id WHERE i.id = $1`,
      [id],
    );
    const izin = rows[0];
    if (!izin) throw new HttpError(404, "Pengajuan izin tidak ditemukan.");
    if (user.role === "pembimbing" && izin.pembimbing_user_id !== user.id) {
      throw new HttpError(403, "Pengajuan ini bukan binaan Anda.");
    }

    const status = aksi === "SETUJUI" ? "DISETUJUI" : "DITOLAK";
    await db.query(
      `UPDATE pkl_presensi_izin
       SET status = $1, catatan_approval = $2, approved_by_user_id = $3,
           diubah_by_user_id = $3, diubah_by_name = $4, updated_at = now()
       WHERE id = $5`,
      [status, catatan || null, user.id, user.nama, id],
    );

    await db.query(
      `INSERT INTO pkl_presensi_audit_log
        (aksi, deskripsi, user_id, user_name, data_lama, data_baru, ip_address)
       VALUES ('IZIN', $1, $2, $3, $4, $5, $6)`,
      [
        `${aksi === "SETUJUI" ? "Menyetujui" : "Menolak"} pengajuan ${izin.jenis} ${izin.nama} tanggal ${izin.tanggal}${catatan ? `. Catatan: ${catatan}` : ""}`,
        user.id,
        user.nama,
        JSON.stringify({ izin_id: id, status: izin.status }),
        JSON.stringify({ izin_id: id, status, catatan: catatan || null }),
        clientIp(request),
      ],
    );

    return ok({ ok: true, status });
  });
}
