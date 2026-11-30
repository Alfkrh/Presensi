import { requirePeserta, requireRole } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { ok, withApi } from "@/lib/http";
import { formatTanggal } from "@/lib/time";

export async function GET(request: Request) {
  return withApi(async () => {
    const user = await requireRole(request, ["peserta"]);
    const pesertaId = requirePeserta(user);
    const db = await getDb();
    const rows = await db.query<{
      id: string;
      nama: string;
      nomor_id: string;
      jenis: string;
      sekolah: string;
      jurusan: string | null;
      bidang: string;
      mulai: string;
      selesai: string;
      status: string;
      pembimbing: string | null;
    }>(
      `SELECT p.id, p.nama, p.nomor_id, p.jenis, p.sekolah, p.jurusan, p.status,
              p.tanggal_mulai::text AS mulai, p.tanggal_selesai::text AS selesai,
              coalesce(b.nama, '-') AS bidang, u.nama AS pembimbing
       FROM pkl_peserta p
       LEFT JOIN pkl_bidang b ON b.id = p.bidang_id
       LEFT JOIN app_users u ON u.id = p.pembimbing_user_id
       WHERE p.id = $1`,
      [pesertaId],
    );
    const p = rows[0];
    if (!p) return ok({ profil: null });

    return ok({
      profil: {
        id: p.id,
        nama: p.nama,
        nomorId: p.nomor_id,
        jenis: p.jenis,
        jenisLabel: p.jenis === "PKL" ? "Peserta PKL" : "Peserta Magang",
        sekolah: p.sekolah,
        jurusan: p.jurusan || null,
        bidang: p.bidang,
        pembimbing: p.pembimbing,
        status: p.status,
        periode: `${formatTanggal(p.mulai)} — ${formatTanggal(p.selesai)}`,
        periodeMulai: p.mulai,
        periodeSelesai: p.selesai,
        username: user.username,
      },
    });
  });
}
