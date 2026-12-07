import { requirePermission } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { getHariEfektif } from "@/lib/geo";
import { HttpError, ok, withApi } from "@/lib/http";
import { terlambatEfektif } from "@/lib/keterlambatan";
import { loadWorkdays, workdaysBetween } from "@/lib/presensi-query";
import { formatTanggal, timeToMinutes, wibDate, wibMinutes } from "@/lib/time";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export async function GET(request: Request) {
  return withApi(async () => {
    const user = await requirePermission(request, "pkl.presensi.view");
    const db = await getDb();
    const url = new URL(request.url);
    const today = wibDate();
    const hariIni = await getHariEfektif(today);
    const masukDitutup =
      hariIni.libur || wibMinutes(new Date()) >= timeToMinutes(hariIni.jamPulang);

    const mode = url.searchParams.get("mode") === "rentang" ? "rentang" : "tanggal";
    const tanggal = DATE_RE.test(url.searchParams.get("tanggal") ?? "")
      ? url.searchParams.get("tanggal")!
      : today;
    let dari = mode === "rentang" ? url.searchParams.get("dari") || tanggal : tanggal;
    let sampai = mode === "rentang" ? url.searchParams.get("sampai") || dari : tanggal;
    if (!DATE_RE.test(dari) || !DATE_RE.test(sampai)) {
      throw new HttpError(400, "Format tanggal tidak valid.");
    }
    if (dari > sampai) [dari, sampai] = [sampai, dari];

    const bidang = url.searchParams.get("bidang") ?? "";
    const statusPeserta = url.searchParams.get("statusPeserta") ?? "";
    const statusHadir = url.searchParams.get("statusHadir") ?? "";
    const nama = (url.searchParams.get("nama") ?? "").trim().toLowerCase();
    const nomorId = (url.searchParams.get("nomorId") ?? "").trim().toLowerCase();
    const sekolah = (url.searchParams.get("sekolah") ?? "").trim().toLowerCase();
    const q = (url.searchParams.get("q") ?? "").trim().toLowerCase();
    const page = Math.max(1, Number(url.searchParams.get("page") ?? 1));
    const perPage = Math.min(Math.max(Number(url.searchParams.get("perPage") ?? 5), 1), 100);

    const params: unknown[] = [];
    const push = (v: unknown) => {
      params.push(v);
      return String(params.length);
    };
    const conds: string[] = [];
    const scopeIdx = push(user.role === "pembimbing" ? user.id : null);
    conds.push(`($${scopeIdx}::uuid IS NULL OR p.pembimbing_user_id = $${scopeIdx})`);
    if (statusPeserta) conds.push(`p.status = $${push(statusPeserta)}`);
    if (bidang) conds.push(`p.bidang_id = $${push(bidang)}::uuid`);
    if (nama) conds.push(`lower(p.nama) LIKE $${push(`%${nama}%`)}`);
    if (nomorId) conds.push(`lower(p.nomor_id) LIKE $${push(`%${nomorId}%`)}`);
    if (sekolah) conds.push(`lower(p.sekolah) LIKE $${push(`%${sekolah}%`)}`);
    if (q) {
      const i = push(`%${q}%`);
      conds.push(
        `(lower(p.nama) LIKE $${i} OR lower(p.nomor_id) LIKE $${i} OR lower(p.sekolah) LIKE $${i})`,
      );
    }

    const peserta = await db.query<{
      id: string;
      nama: string;
      nomor_id: string;
      nama_bidang: string;
      sekolah: string;
      status: string;
      tanggal_mulai: string;
      tanggal_selesai: string;
    }>(
      `SELECT p.id, p.nama, p.nomor_id, p.status, p.sekolah,
              p.tanggal_mulai::text AS tanggal_mulai, p.tanggal_selesai::text AS tanggal_selesai,
              coalesce(b.nama, '-') AS nama_bidang
       FROM pkl_peserta p LEFT JOIN pkl_bidang b ON b.id = p.bidang_id
       WHERE ${conds.join(" AND ")}
       ORDER BY p.nama`,
      params,
    );

    const [presensi, izin, bidangRows, info] = await Promise.all([
      db.query<{
        peserta_id: string;
        tanggal: string;
        check_in_at: string | null;
        check_out_at: string | null;
        is_late: boolean;
        verifikasi_status: string;
        status_keterlambatan: string;
      }>(
        `SELECT pr.peserta_id, to_char(pr.tanggal, 'YYYY-MM-DD') AS tanggal,
                pr.check_in_at::text AS check_in_at, pr.check_out_at::text AS check_out_at,
                pr.is_late, pr.verifikasi_status,
                coalesce(k.status_proses, 'BELUM_DIPROSES') AS status_keterlambatan
         FROM pkl_presensi pr
         LEFT JOIN pkl_presensi_keterlambatan k ON k.presensi_id = pr.id
         WHERE pr.tanggal BETWEEN $1 AND $2`,
        [dari, sampai],
      ),
      db.query<{
        peserta_id: string;
        tanggal: string;
        tanggal_selesai: string;
        jenis: string;
      }>(
        `SELECT i.peserta_id, to_char(i.tanggal, 'YYYY-MM-DD') AS tanggal,
                to_char(i.tanggal_selesai, 'YYYY-MM-DD') AS tanggal_selesai, i.jenis
         FROM pkl_presensi_izin i
         WHERE i.status = 'DISETUJUI' AND i.tanggal <= $1 AND i.tanggal_selesai >= $2`,
        [sampai, dari],
      ),
      db.query<{ id: string; nama: string }>("SELECT id, nama FROM pkl_bidang ORDER BY nama"),
      loadWorkdays(dari, sampai),
    ]);

    const presensiByPeserta = new Map<string, typeof presensi>();
    for (const p of presensi) {
      const list = presensiByPeserta.get(p.peserta_id) ?? [];
      list.push(p);
      presensiByPeserta.set(p.peserta_id, list);
    }
    const izinByPeserta = new Map<string, typeof izin>();
    for (const i of izin) {
      const list = izinByPeserta.get(i.peserta_id) ?? [];
      list.push(i);
      izinByPeserta.set(i.peserta_id, list);
    }

    let rows = peserta.map((p) => {
      const list = presensiByPeserta.get(p.id) ?? [];
      const hadir = list.filter((x) => x.check_in_at).length;
      const terlambat = list.filter(
        (x) => x.check_in_at && terlambatEfektif(x.is_late, x.status_keterlambatan),
      ).length;
      const pulang = list.filter((x) => x.check_out_at).length;
      const tidakValid = list.filter((x) => x.verifikasi_status === "INVALID").length;

      const izinDates = new Set<string>();
      for (const i of izinByPeserta.get(p.id) ?? []) {
        for (const d of info.workdays) {
          if (d >= i.tanggal && d <= i.tanggal_selesai) izinDates.add(d);
        }
      }

      const mulaiKerja = p.tanggal_mulai > dari ? p.tanggal_mulai : dari;
      const selesaiKerja = p.tanggal_selesai < sampai ? p.tanggal_selesai : sampai;
      const hariKerjaList = workdaysBetween(info, mulaiKerja, selesaiKerja);
      const hariKerja = hariKerjaList.length;

      const izinHari = izinDates.size;
      const presensiSet = new Set(list.filter((x) => x.check_in_at).map((x) => x.tanggal));
      // Tanggal mendatang dan hari ini sebelum jam pulang belum dihitung alpha.
      const alpha = hariKerjaList.filter(
        (d) =>
          (d < today || (d === today && masukDitutup)) &&
          !presensiSet.has(d) &&
          !izinDates.has(d),
      ).length;

      return {
        pesertaId: p.id,
        nama: p.nama,
        nomorId: p.nomor_id,
        bidang: p.nama_bidang,
        sekolah: p.sekolah,
        statusPeserta: p.status,
        hadir: mode === "tanggal" ? Math.min(hadir, 1) : hadir,
        terlambat: mode === "tanggal" ? Math.min(terlambat, 1) : terlambat,
        pulang: mode === "tanggal" ? Math.min(pulang, 1) : pulang,
        izin: mode === "tanggal" ? Math.min(izinHari, 1) : izinHari,
        alpha: mode === "tanggal" ? Math.min(alpha, 1) : alpha,
        tidakValid,
        hariKerja,
        adaPresensi: hadir > 0,
      };
    });

    if (statusHadir) {
      rows = rows.filter((r) => {
        switch (statusHadir) {
          case "HADIR":
            return r.hadir > 0;
          case "TERLAMBAT":
            return r.terlambat > 0;
          case "IZIN":
            return r.izin > 0;
          case "ALPHA":
            return r.alpha > 0;
          case "PULANG":
            return r.pulang > 0;
          case "TIDAK_VALID":
            return r.tidakValid > 0;
          case "BELUM":
            return r.hadir === 0 && r.izin === 0 && r.alpha === 0;
          default:
            return true;
        }
      });
    }

    const total = rows.length;
    const mulai = (page - 1) * perPage;
    const paged = rows.slice(mulai, mulai + perPage);
    const hari = await getHariEfektif(mode === "tanggal" ? tanggal : sampai);

    return ok({
      mode,
      dari,
      sampai,
      tanggal,
      periodeLabel:
        mode === "tanggal"
          ? formatTanggal(tanggal)
          : `${formatTanggal(dari)} — ${formatTanggal(sampai)}`,
      libur: {
        aktif: hari.libur,
        label: hari.libur
          ? hari.namaLibur ?? `${hari.namaHari} NONAKTIF`
          : null,
      },
      hariKerja: workdaysBetween(info, dari, sampai).length,
      rows: paged,
      total,
      page,
      perPage,
      bidangList: bidangRows,
      serverNow: new Date().toISOString(),
      scope: user.role === "pembimbing" ? "binaan" : "semua",
    });
  });
}
