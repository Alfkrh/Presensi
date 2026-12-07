import { requirePeserta, requireRole } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { uploadFileUrl } from "@/lib/files";
import { ok, withApi } from "@/lib/http";
import { terlambatEfektif } from "@/lib/keterlambatan";
import { labelJenisIzin } from "@/lib/permissions";
import {
  addDays,
  daysInclusive,
  formatTanggal,
  formatTanggalSingkat,
  weekDates,
  weekStart,
  wibDate,
} from "@/lib/time";

export async function GET(request: Request) {
  return withApi(async () => {
    const user = await requireRole(request, ["peserta"]);
    const pesertaId = requirePeserta(user);
    const db = await getDb();
    const url = new URL(request.url);
    const minggu = Number(url.searchParams.get("minggu") ?? 0);
    const offset = Number.isFinite(minggu) ? Math.max(-26, Math.min(4, Math.trunc(minggu))) : 0;
    const today = wibDate();
    const start = addDays(weekStart(today), offset * 7);
    const days = weekDates(start);

    const pesertaRows = await db.query<{
      nama: string;
      nomor_id: string;
      jenis: string;
      bidang: string;
    }>(
      `SELECT p.nama, p.nomor_id, p.jenis, coalesce(b.nama, '-') AS bidang
       FROM pkl_peserta p LEFT JOIN pkl_bidang b ON b.id = p.bidang_id WHERE p.id = $1`,
      [pesertaId],
    );

    const presensi = await db.query<{
      tanggal: string;
      masuk: string | null;
      keluar: string | null;
      kembali: string | null;
      pulang: string | null;
      is_late: boolean;
      verifikasi_status: string;
      status_keterlambatan: string;
    }>(
      `SELECT to_char(tanggal, 'YYYY-MM-DD') AS tanggal,
              to_char(check_in_at AT TIME ZONE 'Asia/Jakarta', 'HH24:MI') AS masuk,
              to_char(leave_out_at AT TIME ZONE 'Asia/Jakarta', 'HH24:MI') AS keluar,
              to_char(return_at AT TIME ZONE 'Asia/Jakarta', 'HH24:MI') AS kembali,
              to_char(check_out_at AT TIME ZONE 'Asia/Jakarta', 'HH24:MI') AS pulang,
              is_late, verifikasi_status,
              coalesce(k.status_proses, 'BELUM_DIPROSES') AS status_keterlambatan
       FROM pkl_presensi pr
       LEFT JOIN pkl_presensi_keterlambatan k ON k.presensi_id = pr.id
       WHERE pr.peserta_id = $1 AND tanggal BETWEEN $2 AND $3 ORDER BY tanggal`,
      [pesertaId, days[0], days[days.length - 1]],
    );
    const byDate = new Map(presensi.map((p) => [p.tanggal, p]));

    const izin = await db.query<{
      id: string;
      jenis: string;
      status: string;
      tanggal: string;
      tanggal_selesai: string;
      waktu_mulai: string | null;
      waktu_selesai: string | null;
      alasan: string;
      catatan_approval: string | null;
      metode_saat_diajukan: string;
      diubah_by_name: string | null;
      surat_url: string | null;
      created_at: string;
    }>(
      `SELECT id, jenis, status, to_char(tanggal, 'YYYY-MM-DD') AS tanggal,
              to_char(tanggal_selesai, 'YYYY-MM-DD') AS tanggal_selesai,
              waktu_mulai::text, waktu_selesai::text, alasan, catatan_approval,
              metode_saat_diajukan, diubah_by_name, surat_url, created_at::text AS created_at
       FROM pkl_presensi_izin WHERE peserta_id = $1
       ORDER BY tanggal DESC LIMIT 60`,
      [pesertaId],
    );

    return ok({
      peserta: pesertaRows[0],
      minggu: offset,
      mingguLabel:
        offset === 0
          ? "Minggu Ini"
          : offset === -1
            ? "Minggu Lalu"
            : `${formatTanggal(days[0])}`,
      rentangLabel: `${formatTanggalSingkat(days[0])} – ${formatTanggalSingkat(days[6])}`,
      start,
      today,
      hari: days.map((d) => {
        const p = byDate.get(d);
        return {
          tanggal: d,
          label: formatTanggal(d, true),
          isToday: d === today,
          presensi: p
            ? {
                masuk: p.masuk,
                keluar: p.keluar,
                kembali: p.kembali,
                pulang: p.pulang,
                isLate: terlambatEfektif(p.is_late, p.status_keterlambatan),
                status: p.verifikasi_status,
                selesai: !!p.pulang,
              }
            : null,
          badge: !p
            ? d > today
              ? null
              : "Tidak Ada Presensi"
            : p.pulang
              ? "Presensi Hari Ini Selesai"
              : "Presensi Belum Selesai",
        };
      }),
      izin: izin.map((i) => ({
        id: i.id,
        jenis: i.jenis,
        jenisLabel: labelJenisIzin(i.jenis),
        status: i.status,
        tanggal: i.tanggal,
        tanggalSelesai: i.tanggal_selesai,
        durasi: daysInclusive(i.tanggal, i.tanggal_selesai),
        waktuMulai: i.waktu_mulai?.slice(0, 5) ?? null,
        waktuSelesai: i.waktu_selesai?.slice(0, 5) ?? null,
        alasan: i.alasan,
        catatanApproval: i.catatan_approval,
        metode: i.metode_saat_diajukan,
        diubahByName: i.diubah_by_name,
        suratUrl: uploadFileUrl(i.surat_url),
      })),
      jumlahPending: izin.filter((i) => i.status === "PENDING").length,
    });
  });
}
