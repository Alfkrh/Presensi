import { requirePermission } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { HttpError, ok, withApi } from "@/lib/http";
import { loadWorkdays, workdaysBetween } from "@/lib/presensi-query";
import { monthRange } from "@/lib/time";

export async function GET(request: Request) {
  return withApi(async () => {
    const user = await requirePermission(request, "pkl.presensi.jurnal.view");
    const db = await getDb();
    const url = new URL(request.url);
    const now = new Date();
    const bulan = Number(url.searchParams.get("bulan") ?? now.getMonth() + 1);
    const tahun = Number(url.searchParams.get("tahun") ?? now.getFullYear());
    if (bulan < 1 || bulan > 12 || tahun < 2020) {
      throw new HttpError(400, "Periode bulan/tahun tidak valid.");
    }
    const { dari, sampai } = monthRange(bulan, tahun);
    const status = url.searchParams.get("status") ?? "";
    const nama = (url.searchParams.get("nama") ?? "").trim().toLowerCase();
    const nomorId = (url.searchParams.get("nomorId") ?? "").trim().toLowerCase();
    const bidang = url.searchParams.get("bidang") ?? "";
    const q = (url.searchParams.get("q") ?? "").trim().toLowerCase();
    const tab = url.searchParams.get("tab") === "rekap" ? "rekap" : "detail";

    const params: unknown[] = [];
    const push = (v: unknown) => {
      params.push(v);
      return String(params.length);
    };
    const conds: string[] = [];
    const scopeIdx = push(user.role === "pembimbing" ? user.id : null);
    conds.push(`($${scopeIdx}::uuid IS NULL OR p.pembimbing_user_id = $${scopeIdx})`);
    if (nama) conds.push(`lower(p.nama) LIKE $${push(`%${nama}%`)}`);
    if (nomorId) conds.push(`lower(p.nomor_id) LIKE $${push(`%${nomorId}%`)}`);
    if (bidang) conds.push(`p.bidang_id = $${push(bidang)}::uuid`);
    if (q) {
      const i = push(`%${q}%`);
      conds.push(`(lower(p.nama) LIKE $${i} OR lower(p.nomor_id) LIKE $${i})`);
    }

    const peserta = await db.query<{
      id: string;
      nama: string;
      nomor_id: string;
      bidang: string;
      bidang_id: string | null;
      tanggal_mulai: string;
      tanggal_selesai: string;
      status: string;
    }>(
      `SELECT p.id, p.nama, p.nomor_id, coalesce(b.nama, '-') AS bidang, p.bidang_id,
              p.tanggal_mulai::text AS tanggal_mulai, p.tanggal_selesai::text AS tanggal_selesai, p.status
       FROM pkl_peserta p LEFT JOIN pkl_bidang b ON b.id = p.bidang_id
       WHERE ${conds.join(" AND ")} ORDER BY p.nama`,
      params,
    );

    const [presensi, jurnal, info, bidangRows] = await Promise.all([
      db.query<{ peserta_id: string; tanggal: string }>(
        `SELECT pr.peserta_id, to_char(pr.tanggal, 'YYYY-MM-DD') AS tanggal
         FROM pkl_presensi pr
         WHERE pr.check_in_at IS NOT NULL AND pr.tanggal BETWEEN $1 AND $2`,
        [dari, sampai],
      ),
      db.query<{
        peserta_id: string;
        tanggal: string;
        jumlah: number;
      }>(
        `SELECT peserta_id, to_char(tanggal, 'YYYY-MM-DD') AS tanggal, count(*)::int AS jumlah
         FROM pkl_presensi_jurnal WHERE tanggal BETWEEN $1 AND $2
         GROUP BY peserta_id, tanggal`,
        [dari, sampai],
      ),
      loadWorkdays(dari, sampai),
      db.query<{ id: string; nama: string }>("SELECT id, nama FROM pkl_bidang ORDER BY nama"),
    ]);

    const presensiHari = new Map<string, Set<string>>();
    for (const p of presensi) {
      const set = presensiHari.get(p.peserta_id) ?? new Set<string>();
      set.add(p.tanggal);
      presensiHari.set(p.peserta_id, set);
    }
    const jurnalHari = new Map<string, Set<string>>();
    const jurnalKegiatan = new Map<string, number>();
    for (const j of jurnal) {
      const set = jurnalHari.get(j.peserta_id) ?? new Set<string>();
      set.add(j.tanggal);
      jurnalHari.set(j.peserta_id, set);
      jurnalKegiatan.set(j.peserta_id, (jurnalKegiatan.get(j.peserta_id) ?? 0) + j.jumlah);
    }

    const hariKerjaGlobal = workdaysBetween(info, dari, sampai).length;
    let totalPresensiHari = 0;
    let totalIsiHari = 0;
    let totalKegiatan = 0;

    let rows = peserta.map((p) => {
      const start = p.tanggal_mulai > dari ? p.tanggal_mulai : dari;
      const end = p.tanggal_selesai < sampai ? p.tanggal_selesai : sampai;
      const hariKerja = workdaysBetween(info, start, end).length;
      const presensiSet = presensiHari.get(p.id) ?? new Set<string>();
      const jurnalSet = jurnalHari.get(p.id) ?? new Set<string>();
      const hariPresensi = [...presensiSet].length;
      const hariIsi = [...jurnalSet].length;
      const kegiatan = jurnalKegiatan.get(p.id) ?? 0;
      const belum = Math.max(0, hariPresensi - hariIsi);

      totalPresensiHari += hariPresensi;
      totalIsiHari += hariIsi;
      totalKegiatan += kegiatan;

      return {
        pesertaId: p.id,
        nama: p.nama,
        nomorId: p.nomor_id,
        bidang: p.bidang,
        bidangId: p.bidang_id,
        statusPeserta: p.status,
        hariKerja,
        hariPresensi,
        hariIsi,
        totalKegiatan: kegiatan,
        belum,
        statusJurnal: belum > 0 ? "BELUM" : "SUDAH",
      };
    });

    if (status === "SUDAH") rows = rows.filter((r) => r.statusJurnal === "SUDAH");
    if (status === "BELUM") rows = rows.filter((r) => r.statusJurnal === "BELUM");

    const rekapMap = new Map<
      string,
      { bidang: string; peserta: number; hariKerja: number; hariPresensi: number; hariIsi: number; totalKegiatan: number; belum: number }
    >();
    for (const r of rows) {
      const entry =
        rekapMap.get(r.bidang) ??
        {
          bidang: r.bidang,
          peserta: 0,
          hariKerja: 0,
          hariPresensi: 0,
          hariIsi: 0,
          totalKegiatan: 0,
          belum: 0,
        };
      entry.peserta += 1;
      entry.hariKerja = Math.max(entry.hariKerja, r.hariKerja);
      entry.hariPresensi += r.hariPresensi;
      entry.hariIsi += r.hariIsi;
      entry.totalKegiatan += r.totalKegiatan;
      entry.belum += r.belum;
      rekapMap.set(r.bidang, entry);
    }

    return ok({
      tab,
      bulan,
      tahun,
      dari,
      sampai,
      ringkasan: {
        hariKerja: hariKerjaGlobal,
        hariPresensi: totalPresensiHari,
        hariIsiJurnal: totalIsiHari,
        totalKegiatan,
        hariBelumIsiJurnal: Math.max(0, totalPresensiHari - totalIsiHari),
      },
      rows,
      rekap: [...rekapMap.values()].sort((a, b) => a.bidang.localeCompare(b.bidang)),
      bidangList: bidangRows,
      scope: user.role === "pembimbing" ? "binaan" : "semua",
    });
  });
}
