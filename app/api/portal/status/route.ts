import { requirePeserta, requireRole } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { uploadFileUrl } from "@/lib/files";
import { getHariEfektif, getLokasiAktif } from "@/lib/geo";
import { ok, withApi } from "@/lib/http";
import { terlambatEfektif } from "@/lib/keterlambatan";
import { izinMenutupMasuk, izinSampaiPulang, rentangIzinHari } from "@/lib/izin";
import { labelJenisIzin } from "@/lib/permissions";
import { formatJam, formatTanggal, timeToMinutes, wibDate, wibMinutes, wibTime } from "@/lib/time";

export async function GET(request: Request) {
  return withApi(async () => {
    const user = await requireRole(request, ["peserta"]);
    const pesertaId = requirePeserta(user);
    const db = await getDb();
    const now = new Date();
    const today = wibDate();
    const hari = await getHariEfektif(today);
    const lokasi = await getLokasiAktif();

    const pesertaRows = await db.query<{
      id: string;
      nama: string;
      nomor_id: string;
      jenis: string;
      bidang: string;
      sekolah: string;
      mulai: string;
      selesai: string;
    }>(
      `SELECT p.id, p.nama, p.nomor_id, p.jenis, p.sekolah,
              p.tanggal_mulai::text AS mulai, p.tanggal_selesai::text AS selesai,
              coalesce(b.nama, '-') AS bidang
       FROM pkl_peserta p LEFT JOIN pkl_bidang b ON b.id = p.bidang_id WHERE p.id = $1`,
      [pesertaId],
    );
    const peserta = pesertaRows[0];

    const presensiRows = await db.query<{
      id: string;
      check_in_at: string | null;
      leave_out_at: string | null;
      leave_out_catatan: string | null;
      return_at: string | null;
      check_out_at: string | null;
      is_late: boolean;
      menit_terlambat: number;
      status_keterlambatan: string;
      verifikasi_status: string;
      check_in_foto_url: string | null;
      check_out_foto_url: string | null;
      jam_masuk: string | null;
      jam_keluar: string | null;
      jam_kembali: string | null;
      jam_pulang: string | null;
    }>(
      `SELECT pr.id, pr.check_in_at::text AS check_in_at, pr.leave_out_at::text AS leave_out_at,
              pr.leave_out_catatan, pr.return_at::text AS return_at, pr.check_out_at::text AS check_out_at,
              pr.is_late, pr.menit_terlambat, pr.verifikasi_status,
              pr.check_in_foto_url, pr.check_out_foto_url,
              coalesce(k.status_proses, 'BELUM_DIPROSES') AS status_keterlambatan,
              to_char(check_in_at AT TIME ZONE 'Asia/Jakarta', 'HH24:MI') AS jam_masuk,
              to_char(leave_out_at AT TIME ZONE 'Asia/Jakarta', 'HH24:MI') AS jam_keluar,
              to_char(return_at AT TIME ZONE 'Asia/Jakarta', 'HH24:MI') AS jam_kembali,
              to_char(check_out_at AT TIME ZONE 'Asia/Jakarta', 'HH24:MI') AS jam_pulang
       FROM pkl_presensi pr
       LEFT JOIN pkl_presensi_keterlambatan k ON k.presensi_id = pr.id
       WHERE pr.peserta_id = $1 AND pr.tanggal = $2`,
      [pesertaId, today],
    );
    const p = presensiRows[0] ?? null;

    const izinRows = await db.query<{
      id: string;
      jenis: string;
      status: string;
      alasan: string;
      tanggal: string;
      tanggal_selesai: string;
      waktu_mulai: string | null;
      waktu_selesai: string | null;
    }>(
      `SELECT id, jenis, status, alasan,
              to_char(tanggal, 'YYYY-MM-DD') AS tanggal,
              to_char(tanggal_selesai, 'YYYY-MM-DD') AS tanggal_selesai,
              waktu_mulai::text AS waktu_mulai, waktu_selesai::text AS waktu_selesai
       FROM pkl_presensi_izin
       WHERE peserta_id = $1 AND status = 'DISETUJUI' AND tanggal <= $2 AND tanggal_selesai >= $2`,
      [pesertaId, today],
    );
    // Bila ada beberapa izin pada hari yang sama, izin yang menutup jam masuk diutamakan.
    const izinRentang = izinRows.map((i) => rentangIzinHari(i, today));
    const idxPenutupMasuk = izinRentang.findIndex((r) =>
      izinMenutupMasuk(r, hari.jamMasuk, hari.toleransi),
    );
    const izin = izinRows[idxPenutupMasuk >= 0 ? idxPenutupMasuk : 0] ?? null;
    const rentangIzin = izin ? izinRentang[izinRows.indexOf(izin)] : null;
    const izinMemblokirMasuk = idxPenutupMasuk >= 0;
    const izinHinggaPulang = izinRentang.some((r) => izinSampaiPulang(r, hari.jamPulang));

    const presensiTerlambat = p ? terlambatEfektif(p.is_late, p.status_keterlambatan) : false;
    const checkedIn = !!p?.check_in_at;
    const leaveActive = !!p?.leave_out_at && !p?.return_at;
    const jamPulangMenit = timeToMinutes(hari.jamPulang);
    const menitSekarang = wibMinutes(now);
    const sudahJamPulang = menitSekarang >= jamPulangMenit;

    const canMasuk = !hari.libur && !checkedIn && !izinMemblokirMasuk && !sudahJamPulang;
    const canIzinKeluar = !hari.libur && checkedIn && !p?.leave_out_at;
    const canKembali = !hari.libur && leaveActive;
    const canPulang = !hari.libur && checkedIn && !p?.check_out_at && !leaveActive && sudahJamPulang;

    let alasanTidakBisa: string | null = null;
    if (hari.libur) {
      alasanTidakBisa = `${hari.namaLibur ?? `Hari ${hari.namaHari}`} — presensi tidak diwajibkan hari ini.`;
    } else if (izin && !checkedIn && izinMemblokirMasuk) {
      alasanTidakBisa = `Izin disetujui hari ini: ${labelJenisIzin(izin.jenis)}${
        rentangIzin?.labelWaktu ? ` (${rentangIzin.labelWaktu} WIB)` : ""
      }.`;
    } else if (checkedIn && !p?.check_out_at && !sudahJamPulang && !izinHinggaPulang) {
      alasanTidakBisa = `Presensi pulang dibuka mulai ${hari.jamPulang.slice(0, 5)} WIB.`;
    } else if (!checkedIn && !izin && sudahJamPulang) {
      alasanTidakBisa = `Presensi masuk ditutup pukul ${hari.jamPulang.slice(0, 5)} WIB — Anda tercatat Alpha (tidak hadir) hari ini.`;
    }

    let badge = "Belum Presensi Masuk";
    if (hari.libur) badge = hari.namaLibur ?? "Hari Libur / Nonaktif";
    else if (izin && !checkedIn && izinMemblokirMasuk) badge = `Izin: ${labelJenisIzin(izin.jenis)}`;
    else if (!checkedIn && sudahJamPulang) badge = "Tidak Hadir (Alpha)";
    else if (p?.check_out_at) badge = "Presensi Hari Ini Selesai";
    else if (leaveActive) badge = "Sedang Izin Keluar";
    else if (checkedIn && izin) badge = `Masuk · ${labelJenisIzin(izin.jenis)}`;
    else if (checkedIn) badge = "Sudah Presensi Masuk";

    return ok({
      serverNow: now.toISOString(),
      jamWib: wibTime(now),
      tanggal: today,
      tanggalLabel: formatTanggal(today, true),
      peserta,
      hari: {
        modeKerja: hari.modeKerja,
        jamMasuk: hari.jamMasuk.slice(0, 5),
        jamPulang: hari.jamPulang.slice(0, 5),
        libur: hari.libur,
        namaLibur: hari.namaLibur,
        keteranganMode:
          hari.modeKerja === "WFH"
            ? "WFH — Presensi dapat dilakukan dari luar area kantor"
            : hari.modeKerja === "WFO"
              ? "WFO — wajib dalam radius kantor"
              : "Presensi tidak diwajibkan hari ini",
      },
      lokasi: lokasi
        ? { nama: lokasi.nama_lokasi, radius: lokasi.radius_meter }
        : null,
      presensi: p
        ? {
            id: p.id,
            masuk: p.jam_masuk,
            keluar: p.jam_keluar,
            kembali: p.jam_kembali,
            pulang: p.jam_pulang,
            isLate: presensiTerlambat,
            menitTerlambat: presensiTerlambat ? p.menit_terlambat : 0,
            verifikasiStatus: p.verifikasi_status,
            fotoMasuk: uploadFileUrl(p.check_in_foto_url),
            fotoPulang: uploadFileUrl(p.check_out_foto_url),
            catatanKeluar: p.leave_out_catatan,
          }
        : null,
      izin: izin
        ? {
            id: izin.id,
            jenis: izin.jenis,
            label: labelJenisIzin(izin.jenis),
            waktu: rentangIzin?.labelWaktu ?? null,
            menutupMasuk: izinMemblokirMasuk,
            sampaiPulang: izinHinggaPulang,
          }
        : null,
      badge,
      aksi: {
        masuk: canMasuk,
        izinKeluar: canIzinKeluar,
        kembali: canKembali,
        pulang: canPulang,
        alasanTidakBisa,
      },
      jamWibPulang: formatJam(`${today}T${hari.jamPulang.slice(0, 5)}:00+07:00`),
    });
  });
}
