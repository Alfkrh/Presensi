import { requirePermission } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { ok, withApi } from "@/lib/http";

export async function GET(request: Request) {
  return withApi(async () => {
    const user = await requirePermission(request, "pkl.presensi.keterlambatan.view");
    const db = await getDb();
    const url = new URL(request.url);
    const tanggal = url.searchParams.get("tanggal") ?? "";
    const bulan = url.searchParams.get("bulan") ?? "";
    const tahun = url.searchParams.get("tahun") ?? "";
    const bidang = url.searchParams.get("bidang") ?? "";
    const statusProses = url.searchParams.get("statusProses") ?? "";
    const statusIzin = url.searchParams.get("statusIzin") ?? "";
    const q = (url.searchParams.get("q") ?? "").trim().toLowerCase();
    const page = Math.max(1, Number(url.searchParams.get("page") ?? 1));
    const perPage = Math.min(Math.max(Number(url.searchParams.get("perPage") ?? 5), 1), 100);

    const params: unknown[] = [];
    const push = (v: unknown) => {
      params.push(v);
      return String(params.length);
    };
    const conds: string[] = ["pr.is_late = TRUE", "pr.check_in_at IS NOT NULL"];
    const scopeIdx = push(user.role === "pembimbing" ? user.id : null);
    conds.push(`($${scopeIdx}::uuid IS NULL OR p.pembimbing_user_id = $${scopeIdx})`);
    if (/^\d{4}-\d{2}-\d{2}$/.test(tanggal)) conds.push(`pr.tanggal = $${push(tanggal)}`);
    if (bulan && tahun) {
      const bulanNum = Number(bulan);
      const tahunNum = Number(tahun);
      const awal = `${tahunNum}-${String(bulanNum).padStart(2, "0")}-01`;
      const akhir =
        bulanNum === 12
          ? `${tahunNum + 1}-01-01`
          : `${tahunNum}-${String(bulanNum + 1).padStart(2, "0")}-01`;
      conds.push(`pr.tanggal >= $${push(awal)} AND pr.tanggal < $${push(akhir)}`);
    }
    if (bidang) conds.push(`p.bidang_id = $${push(bidang)}::uuid`);
    if (statusProses && statusProses !== "SEMUA") {
      if (statusProses === "TERLAMBAT") {
        conds.push(`coalesce(k.status_proses, 'BELUM_DIPROSES') = 'BELUM_DIPROSES'`);
      } else if (statusProses === "TIDAK_TERLAMBAT") {
        conds.push(`coalesce(k.status_proses, 'BELUM_DIPROSES') <> 'BELUM_DIPROSES'`);
      } else {
        conds.push(`k.status_proses = $${push(statusProses)}`);
      }
    }
    if (statusIzin === "ADA") {
      conds.push(`EXISTS (
        SELECT 1 FROM pkl_presensi_izin iz
        WHERE iz.peserta_id = pr.peserta_id AND iz.status = 'DISETUJUI'
          AND iz.jenis = 'DATANG_TERLAMBAT'
          AND iz.tanggal <= pr.tanggal AND iz.tanggal_selesai >= pr.tanggal)`);
    } else if (statusIzin === "TIDAK") {
      conds.push(`NOT EXISTS (
        SELECT 1 FROM pkl_presensi_izin iz
        WHERE iz.peserta_id = pr.peserta_id AND iz.status = 'DISETUJUI'
          AND iz.jenis = 'DATANG_TERLAMBAT'
          AND iz.tanggal <= pr.tanggal AND iz.tanggal_selesai >= pr.tanggal)`);
    }
    if (q) {
      const i = push(`%${q}%`);
      conds.push(`(lower(p.nama) LIKE $${i} OR lower(p.nomor_id) LIKE $${i})`);
    }

    const rows = await db.query<{
      id: string;
      presensi_id: string;
      nama: string;
      nomor_id: string;
      bidang: string;
      tanggal: string;
      jam_masuk: string;
      menit_terlambat: number;
      status_proses: string;
      alasan_keterlambatan: string | null;
      catatan_admin: string | null;
      diproses_at: string | null;
      diproses_by: string | null;
      memiliki_izin: boolean;
      is_manual: boolean;
    }>(
      `SELECT k.id, k.presensi_id, p.nama, p.nomor_id, coalesce(b.nama, '-') AS bidang,
              to_char(pr.tanggal, 'YYYY-MM-DD') AS tanggal,
              to_char(pr.check_in_at AT TIME ZONE 'Asia/Jakarta', 'HH24:MI') AS jam_masuk,
              k.menit_terlambat, coalesce(k.status_proses, 'BELUM_DIPROSES') AS status_proses,
              k.alasan_keterlambatan, k.catatan_admin, k.diproses_at::text AS diproses_at,
              u.nama AS diproses_by, pr.is_manual,
              EXISTS (
                SELECT 1 FROM pkl_presensi_izin iz
                WHERE iz.peserta_id = pr.peserta_id AND iz.status = 'DISETUJUI'
                  AND iz.jenis = 'DATANG_TERLAMBAT'
                  AND iz.tanggal <= pr.tanggal AND iz.tanggal_selesai >= pr.tanggal
              ) AS memiliki_izin
       FROM pkl_presensi_keterlambatan k
       JOIN pkl_presensi pr ON pr.id = k.presensi_id
       JOIN pkl_peserta p ON p.id = pr.peserta_id
       LEFT JOIN pkl_bidang b ON b.id = p.bidang_id
       LEFT JOIN app_users u ON u.id = k.diproses_by_user_id
       WHERE ${conds.join(" AND ")}
       ORDER BY pr.tanggal DESC, p.nama`,
      params,
    );

    const ringkasan = {
      total: rows.length,
      belumDiproses: rows.filter((r) => r.status_proses === "BELUM_DIPROSES").length,
      sudahDiproses: rows.filter((r) => r.status_proses !== "BELUM_DIPROSES").length,
      memilikiIzin: rows.filter((r) => r.memiliki_izin).length,
    };

    const mulai = (page - 1) * perPage;
    const bidangRows = await db.query<{ id: string; nama: string }>(
      "SELECT id, nama FROM pkl_bidang ORDER BY nama",
    );

    return ok({
      data: rows.slice(mulai, mulai + perPage),
      total: rows.length,
      page,
      perPage,
      ringkasan,
      bidangList: bidangRows,
      acuan: "07:30",
      scope: user.role === "pembimbing" ? "binaan" : "semua",
      canProcess: user.permissions.includes("pkl.presensi.keterlambatan.proses"),
    });
  });
}
