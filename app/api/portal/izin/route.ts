import { requirePeserta, requireRole } from "@/lib/auth";
import { getDb, uuid } from "@/lib/db";
import { clientIp, HttpError, ok, str, withApi } from "@/lib/http";
import { JENIS_IZIN, labelJenisIzin } from "@/lib/permissions";
import { saveDataUrl } from "@/lib/uploads";
import { daysInclusive, wibDate } from "@/lib/time";

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export async function POST(request: Request) {
  return withApi(async () => {
    const user = await requireRole(request, ["peserta"]);
    const pesertaId = requirePeserta(user);
    const body = await request.json().catch(() => ({}));

    const jenis = str(body.jenis).toUpperCase();
    const tanggal = str(body.tanggal);
    const tanggalSelesai = str(body.tanggal_selesai) || tanggal;
    const waktuMulai = str(body.waktu_mulai);
    const waktuSelesai = str(body.waktu_selesai);
    const alasan = str(body.alasan);
    const lampiran = str(body.lampiran);

    if (!JENIS_IZIN.some((j) => j.kode === jenis)) {
      throw new HttpError(400, "Jenis izin tidak valid.");
    }
    if (!DATE_RE.test(tanggal) || !DATE_RE.test(tanggalSelesai)) {
      throw new HttpError(400, "Tanggal izin tidak valid.");
    }
    if (tanggalSelesai < tanggal) {
      throw new HttpError(400, "Tanggal selesai tidak boleh sebelum tanggal mulai.");
    }
    if (waktuMulai && !TIME_RE.test(waktuMulai)) throw new HttpError(400, "Waktu mulai tidak valid.");
    if (waktuSelesai && !TIME_RE.test(waktuSelesai)) {
      throw new HttpError(400, "Waktu selesai tidak valid.");
    }
    if (waktuMulai && waktuSelesai && waktuSelesai <= waktuMulai) {
      throw new HttpError(400, "Waktu selesai harus setelah waktu mulai.");
    }
    // Izin setengah hari butuh jam agar presensi masuk/pulang bisa dinilai sebagian.
    if (jenis === "IZIN_SETENGAH_HARI" && (!waktuMulai || !waktuSelesai)) {
      throw new HttpError(400, "Jam mulai dan jam selesai wajib diisi untuk izin setengah hari.");
    }
    if (alasan.length < 5) throw new HttpError(400, "Alasan/keterangan wajib diisi minimal 5 karakter.");
    // Aturan final: lampiran wajib untuk SAKIT, opsional untuk jenis lain.
    if (jenis === "SAKIT" && !lampiran) {
      throw new HttpError(400, "Lampiran surat/keterangan dokter wajib untuk izin Sakit.");
    }

    const db = await getDb();
    const pesertaRows = await db.query<{ nama: string; nomor_id: string }>(
      "SELECT nama, nomor_id FROM pkl_peserta WHERE id = $1",
      [pesertaId],
    );
    const peserta = pesertaRows[0];
    if (!peserta) throw new HttpError(404, "Data peserta tidak ditemukan.");

    const approvalRows = await db.query<{ metode: string }>(
      "SELECT metode FROM pkl_presensi_approval WHERE jenis = $1",
      [jenis],
    );
    const metode = approvalRows[0]?.metode === "OTOMATIS" ? "OTOMATIS" : "PERLU_PERSETUJUAN";
    const status = metode === "OTOMATIS" ? "DISETUJUI" : "PENDING";

    const id = uuid();
    let suratUrl: string | null = null;
    if (lampiran) {
      suratUrl = await saveDataUrl(lampiran, "surat", `${id}-surat`);
    }

    await db.query(
      `INSERT INTO pkl_presensi_izin
        (id, peserta_id, tanggal, tanggal_selesai, waktu_mulai, waktu_selesai, jenis, status,
         metode_saat_diajukan, alasan, surat_url, diubah_by_name, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12, now())`,
      [
        id,
        pesertaId,
        tanggal,
        tanggalSelesai,
        waktuMulai || null,
        waktuSelesai || null,
        jenis,
        status,
        metode,
        alasan,
        suratUrl,
        metode === "OTOMATIS" ? "SISTEM (Otomatis)" : null,
      ],
    );

    await db.query(
      `INSERT INTO pkl_presensi_audit_log
        (aksi, deskripsi, user_id, user_name, data_baru, ip_address)
       VALUES ('IZIN', $1, $2, $3, $4, $5)`,
      [
        `Pengajuan ${labelJenisIzin(jenis)} oleh ${peserta.nama} (${peserta.nomor_id}) tanggal ${tanggal} s.d. ${tanggalSelesai}. Metode: ${metode}.`,
        user.id,
        user.nama,
        JSON.stringify({ izin_id: id, jenis, status, metode }),
        clientIp(request),
      ],
    );

    return ok({
      ok: true,
      id,
      status,
      metode,
      durasi: daysInclusive(tanggal, tanggalSelesai),
      diajukan: wibDate(),
    });
  });
}
