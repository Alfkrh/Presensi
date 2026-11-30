import { requirePermission } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { getHariEfektif } from "@/lib/geo";
import { ok, withApi } from "@/lib/http";
import { formatTanggal, timeToMinutes, wibDate, wibMinutes } from "@/lib/time";

type PresensiHariIni = {
  id: string;
  peserta_id: string;
  check_in_at: string | null;
  leave_out_at: string | null;
  return_at: string | null;
  check_out_at: string | null;
  is_late: boolean;
  verifikasi_status: string;
  source: string;
  status_proses: string | null;
};

export async function GET(request: Request) {
  return withApi(async () => {
    const user = await requirePermission(request, "pkl.presensi.view");
    const db = await getDb();
    const today = wibDate();
    const now = new Date();
    const scope = user.role === "pembimbing" ? user.id : null;
    const hari = await getHariEfektif(today);

    const [aktif, presensi, izin, jurnal, jurnalKegiatan] = await Promise.all([
      db.query<{ id: string }>(
        `SELECT p.id FROM pkl_peserta p
         WHERE p.status = 'AKTIF' AND p.tanggal_mulai <= $1 AND p.tanggal_selesai >= $1
           AND ($2::uuid IS NULL OR p.pembimbing_user_id = $2)`,
        [today, scope],
      ),
      db.query<PresensiHariIni>(
        `SELECT pr.id, pr.peserta_id,
                pr.check_in_at::text AS check_in_at, pr.leave_out_at::text AS leave_out_at,
                pr.return_at::text AS return_at, pr.check_out_at::text AS check_out_at,
                pr.is_late, pr.verifikasi_status, pr.source,
                k.status_proses
         FROM pkl_presensi pr
         JOIN pkl_peserta p ON p.id = pr.peserta_id
         LEFT JOIN pkl_presensi_keterlambatan k ON k.presensi_id = pr.id
         WHERE pr.tanggal = $1 AND ($2::uuid IS NULL OR p.pembimbing_user_id = $2)`,
        [today, scope],
      ),
      db.query<{ peserta_id: string }>(
        `SELECT DISTINCT i.peserta_id
         FROM pkl_presensi_izin i JOIN pkl_peserta p ON p.id = i.peserta_id
         WHERE i.status = 'DISETUJUI' AND i.tanggal <= $1 AND i.tanggal_selesai >= $1
           AND ($2::uuid IS NULL OR p.pembimbing_user_id = $2)`,
        [today, scope],
      ),
      db.query<{ peserta_id: string }>(
        `SELECT DISTINCT j.peserta_id
         FROM pkl_presensi_jurnal j JOIN pkl_peserta p ON p.id = j.peserta_id
         WHERE j.tanggal = $1 AND ($2::uuid IS NULL OR p.pembimbing_user_id = $2)`,
        [today, scope],
      ),
      db.query<{ total: number }>(
        `SELECT count(*)::int AS total FROM pkl_presensi_jurnal j
         JOIN pkl_peserta p ON p.id = j.peserta_id
         WHERE j.tanggal = $1 AND ($2::uuid IS NULL OR p.pembimbing_user_id = $2)`,
        [today, scope],
      ),
    ]);

    const aktifIds = new Set(aktif.map((a) => a.id));
    const hadirIds = new Set(presensi.filter((p) => p.check_in_at).map((p) => p.peserta_id));
    const izinIds = new Set(izin.map((i) => i.peserta_id).filter((id) => aktifIds.has(id)));
    const sudahMasuk = [...hadirIds].filter((id) => aktifIds.has(id)).length;
    const belumPresensi = hari.libur
      ? 0
      : Math.max(0, aktifIds.size - sudahMasuk - izinIds.size);

    const jamPulangMenit = timeToMinutes(hari.jamPulang);
    const alpha =
      !hari.libur && wibMinutes(now) >= jamPulangMenit ? belumPresensi : 0;

    const sudahIsiJurnal = [...new Set(jurnal.map((j) => j.peserta_id))].filter((id) =>
      hadirIds.has(id),
    ).length;

    return ok({
      serverNow: now.toISOString(),
      tanggal: today,
      tanggalLabel: formatTanggal(today, true),
      jamWib: new Intl.DateTimeFormat("en-GB", {
        timeZone: "Asia/Jakarta",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      }).format(now),
      scope: user.role === "pembimbing" ? "binaan" : "semua",
      libur: {
        aktif: hari.libur,
        jenis: hari.jenisLibur,
        nama: hari.namaLibur,
        label: hari.namaLibur
          ? `${hari.namaLibur} — ${hari.jenisLibur === "CUTI_BERSAMA" ? "Cuti Bersama" : "Hari Libur Nasional"}`
          : hari.libur
            ? `${hari.namaHari} NONAKTIF`
            : null,
        keterangan: hari.libur
          ? "Peserta tidak dihitung sebagai Belum Presensi, Terlambat, atau Alpha."
          : null,
      },
      jadwal: {
        modeKerja: hari.modeKerja,
        jamMasuk: hari.jamMasuk.slice(0, 5),
        jamPulang: hari.jamPulang.slice(0, 5),
        toleransi: hari.toleransi,
      },
      ringkasan: {
        totalPesertaAktif: aktifIds.size,
        sudahMasuk,
        belumPresensi,
        terlambatBelumDiproses: presensi.filter(
          (p) => p.is_late && (p.status_proses ?? "BELUM_DIPROSES") === "BELUM_DIPROSES",
        ).length,
        sedangIzinKeluar: presensi.filter((p) => p.check_in_at && p.leave_out_at && !p.return_at)
          .length,
        sudahKembali: presensi.filter((p) => p.check_in_at && p.return_at).length,
        sudahPulang: presensi.filter((p) => p.check_out_at).length,
        alpha,
        tidakValid: presensi.filter((p) => p.verifikasi_status === "INVALID").length,
        manual: presensi.filter((p) => p.source === "MANUAL").length,
      },
      jurnal: {
        sudahIsi: sudahIsiJurnal,
        belumIsi: hari.libur ? 0 : Math.max(0, sudahMasuk - sudahIsiJurnal),
        totalKegiatan: jurnalKegiatan[0]?.total ?? 0,
      },
      linkPortal: "/pkl-magang/presensi-peserta",
    });
  });
}
