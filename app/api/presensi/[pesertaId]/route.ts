import { requirePermission } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { uploadFileUrl } from "@/lib/files";
import { HttpError, ok, withApi } from "@/lib/http";
import { terlambatEfektif } from "@/lib/keterlambatan";
import { formatJam, formatTanggal, wibDate } from "@/lib/time";

type PresensiRow = {
  id: string;
  tanggal: string;
  check_in_at: string | null;
  check_in_lat: number | null;
  check_in_lng: number | null;
  check_in_jarak: number | null;
  check_in_akurasi: number | null;
  check_in_dalam_radius: boolean | null;
  check_in_foto_url: string | null;
  leave_out_at: string | null;
  leave_out_kembali: string | null;
  leave_out_catatan: string | null;
  return_at: string | null;
  check_out_at: string | null;
  check_out_lat: number | null;
  check_out_lng: number | null;
  check_out_jarak: number | null;
  check_out_akurasi: number | null;
  check_out_dalam_radius: boolean | null;
  check_out_foto_url: string | null;
  is_late: boolean;
  menit_terlambat: number;
  status_keterlambatan: string | null;
  verifikasi_status: string;
  verified_catatan: string | null;
  verified_by_name: string | null;
  is_manual: boolean;
  manual_alasan: string | null;
  source: string;
  manual_by_name: string | null;
};

export async function GET(
  request: Request,
  ctx: { params: Promise<{ pesertaId: string }> },
) {
  return withApi(async () => {
    const user = await requirePermission(request, "pkl.presensi.view");
    const { pesertaId } = await ctx.params;
    const url = new URL(request.url);
    const tanggal = url.searchParams.get("tanggal") || wibDate();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(tanggal)) {
      throw new HttpError(400, "Format tanggal tidak valid.");
    }

    const db = await getDb();
    const pesertaRows = await db.query<{
      id: string;
      nama: string;
      nomor_id: string;
      jenis: string;
      sekolah: string;
      jurusan: string | null;
      bidang: string;
      pembimbing_user_id: string | null;
      status: string;
    }>(
      `SELECT p.id, p.nama, p.nomor_id, p.jenis, p.sekolah, p.jurusan, p.status,
              p.pembimbing_user_id, coalesce(b.nama, '-') AS bidang
       FROM pkl_peserta p LEFT JOIN pkl_bidang b ON b.id = p.bidang_id
       WHERE p.id = $1`,
      [pesertaId],
    );
    const peserta = pesertaRows[0];
    if (!peserta) throw new HttpError(404, "Peserta tidak ditemukan.");
    if (user.role === "pembimbing" && peserta.pembimbing_user_id !== user.id) {
      throw new HttpError(403, "Peserta ini bukan binaan Anda.");
    }

    const presensiRows = await db.query<PresensiRow>(
      `SELECT pr.*, pr.tanggal::text AS tanggal,
              pr.check_in_lat::float8 AS check_in_lat, pr.check_in_lng::float8 AS check_in_lng,
              pr.check_out_lat::float8 AS check_out_lat, pr.check_out_lng::float8 AS check_out_lng,
              va.nama AS verified_by_name, ma.nama AS manual_by_name,
              k.status_proses AS status_keterlambatan
       FROM pkl_presensi pr
       LEFT JOIN app_users va ON va.id = pr.verified_by_user_id
       LEFT JOIN app_users ma ON ma.id = pr.manual_by_user_id
       LEFT JOIN pkl_presensi_keterlambatan k ON k.presensi_id = pr.id
       WHERE pr.peserta_id = $1 AND pr.tanggal = $2`,
      [pesertaId, tanggal],
    );
    const p = presensiRows[0] ?? null;

    const izin = await db.query<{
      id: string;
      jenis: string;
      status: string;
      alasan: string;
      waktu_mulai: string | null;
      waktu_selesai: string | null;
    }>(
      `SELECT id, jenis, status, alasan, waktu_mulai::text, waktu_selesai::text
       FROM pkl_presensi_izin
       WHERE peserta_id = $1 AND status = 'DISETUJUI' AND tanggal <= $2 AND tanggal_selesai >= $2`,
      [pesertaId, tanggal],
    );

    const audit = p
      ? await db.query<{
          aksi: string;
          deskripsi: string;
          user_name: string | null;
          created_at: string;
        }>(
          `SELECT aksi, deskripsi, user_name, created_at::text AS created_at
           FROM pkl_presensi_audit_log
           WHERE data_baru->>'presensi_id' = $1 OR data_lama->>'presensi_id' = $1
           ORDER BY created_at ASC`,
          [p.id],
        )
      : [];

    const log: Array<{
      tipe: string;
      label: string;
      at: string | null;
      jam: string;
      oleh: string | null;
      catatan: string | null;
    }> = [];

    if (p) {
      if (p.check_in_at) {
        log.push({
          tipe: "CHECK_IN",
          label: "Presensi Masuk",
          at: p.check_in_at,
          jam: formatJam(p.check_in_at),
          oleh: p.source === "MANUAL" ? p.manual_by_name : "Peserta",
          catatan: p.is_manual ? p.manual_alasan : null,
        });
      }
      if (p.leave_out_at) {
        log.push({
          tipe: "LEAVE_OUT",
          label: "Izin Keluar",
          at: p.leave_out_at,
          jam: formatJam(p.leave_out_at),
          oleh: "Peserta",
          catatan: p.leave_out_catatan,
        });
      }
      if (p.return_at) {
        log.push({
          tipe: "RETURN",
          label: "Kembali ke Kantor",
          at: p.return_at,
          jam: formatJam(p.return_at),
          oleh: "Peserta",
          catatan: null,
        });
      }
      if (p.check_out_at) {
        log.push({
          tipe: "CHECK_OUT",
          label: "Presensi Pulang",
          at: p.check_out_at,
          jam: formatJam(p.check_out_at),
          oleh: p.source === "MANUAL" ? p.manual_by_name : "Peserta",
          catatan: p.source === "MANUAL" ? p.manual_alasan : null,
        });
      }
    }
    for (const a of audit) {
      log.push({
        tipe: "AUDIT",
        label:
          a.aksi === "VERIFIKASI"
            ? "Verifikasi Presensi"
            : a.aksi === "BATAL"
              ? "Pembatalan Presensi"
              : a.aksi === "MANUAL"
                ? "Audit Presensi Manual"
                : a.aksi,
        at: a.created_at,
        jam: formatJam(a.created_at),
        oleh: a.user_name,
        catatan: a.deskripsi,
      });
    }
    log.sort((x, y) => String(x.at ?? "").localeCompare(String(y.at ?? "")));

    const fotoIn = uploadFileUrl(p?.check_in_foto_url);
    const fotoOut = uploadFileUrl(p?.check_out_foto_url);

    return ok({
      peserta: {
        id: peserta.id,
        nama: peserta.nama,
        nomorId: peserta.nomor_id,
        jenis: peserta.jenis,
        sekolah: peserta.sekolah,
        jurusan: peserta.jurusan,
        bidang: peserta.bidang,
        status: peserta.status,
      },
      tanggal,
      tanggalLabel: formatTanggal(tanggal, true),
      presensi: p
        ? {
            id: p.id,
            source: p.source,
            isManual: p.is_manual,
            manualAlasan: p.manual_alasan,
            manualBy: p.manual_by_name,
            isLate: terlambatEfektif(p.is_late, p.status_keterlambatan),
            menitTerlambat: terlambatEfektif(p.is_late, p.status_keterlambatan)
              ? p.menit_terlambat
              : 0,
            verifikasiStatus: p.verifikasi_status,
            verifiedCatatan: p.verified_catatan,
            verifiedBy: p.verified_by_name,
            checkIn: p.check_in_at
              ? {
                  at: p.check_in_at,
                  jam: formatJam(p.check_in_at),
                  lat: p.check_in_lat,
                  lng: p.check_in_lng,
                  jarak: p.check_in_jarak,
                  akurasi: p.check_in_akurasi,
                  dalamRadius: p.check_in_dalam_radius,
                  foto: fotoIn,
                }
              : null,
            leaveOut: p.leave_out_at
              ? { at: p.leave_out_at, jam: formatJam(p.leave_out_at), catatan: p.leave_out_catatan }
              : null,
            kembali: p.return_at ? { at: p.return_at, jam: formatJam(p.return_at) } : null,
            checkOut: p.check_out_at
              ? {
                  at: p.check_out_at,
                  jam: formatJam(p.check_out_at),
                  lat: p.check_out_lat,
                  lng: p.check_out_lng,
                  jarak: p.check_out_jarak,
                  akurasi: p.check_out_akurasi,
                  dalamRadius: p.check_out_dalam_radius,
                  foto: fotoOut,
                }
              : null,
          }
        : null,
      izin,
      log,
    });
  });
}
