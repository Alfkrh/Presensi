import { requirePermission } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { uploadFileUrl } from "@/lib/files";
import { ok, withApi } from "@/lib/http";
import { labelJenisIzin } from "@/lib/permissions";
import { daysInclusive } from "@/lib/time";

export async function GET(request: Request) {
  return withApi(async () => {
    const user = await requirePermission(request, "pkl.presensi.izin.view");
    const db = await getDb();
    const url = new URL(request.url);
    const status = url.searchParams.get("status") ?? "";
    const jenis = url.searchParams.get("jenis") ?? "";
    const bidang = url.searchParams.get("bidang") ?? "";
    const tanggal = url.searchParams.get("tanggal") ?? "";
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
    if (status && status !== "SEMUA") conds.push(`i.status = $${push(status)}`);
    if (jenis) conds.push(`i.jenis = $${push(jenis)}`);
    if (bidang) conds.push(`p.bidang_id = $${push(bidang)}::uuid`);
    if (/^\d{4}-\d{2}-\d{2}$/.test(tanggal)) {
      const t = push(tanggal);
      conds.push(`i.tanggal <= $${t} AND i.tanggal_selesai >= $${t}`);
    }
    if (q) {
      const i = push(`%${q}%`);
      conds.push(`(lower(p.nama) LIKE $${i} OR lower(p.nomor_id) LIKE $${i})`);
    }

    const rows = await db.query<{
      id: string;
      nama: string;
      nomor_id: string;
      bidang: string;
      jenis: string;
      status: string;
      tanggal: string;
      tanggal_selesai: string;
      waktu_mulai: string | null;
      waktu_selesai: string | null;
      alasan: string;
      surat_url: string | null;
      catatan_approval: string | null;
      metode_saat_diajukan: string;
      diubah_by_name: string | null;
      updated_at: string;
    }>(
      `SELECT i.id, p.nama, p.nomor_id, coalesce(b.nama, '-') AS bidang,
              i.jenis, i.status,
              to_char(i.tanggal, 'YYYY-MM-DD') AS tanggal,
              to_char(i.tanggal_selesai, 'YYYY-MM-DD') AS tanggal_selesai,
              i.waktu_mulai::text, i.waktu_selesai::text, i.alasan, i.surat_url,
              i.catatan_approval, i.metode_saat_diajukan, i.diubah_by_name,
              i.updated_at::text AS updated_at
       FROM pkl_presensi_izin i
       JOIN pkl_peserta p ON p.id = i.peserta_id
       LEFT JOIN pkl_bidang b ON b.id = p.bidang_id
       WHERE ${conds.join(" AND ")}
       ORDER BY CASE i.status WHEN 'PENDING' THEN 0 ELSE 1 END, i.tanggal DESC, p.nama`,
      params,
    );

    const data = rows.map((r) => ({
      id: r.id,
      nama: r.nama,
      nomorId: r.nomor_id,
      bidang: r.bidang,
      jenis: r.jenis,
      jenisLabel: labelJenisIzin(r.jenis),
      status: r.status,
      tanggal: r.tanggal,
      tanggalSelesai: r.tanggal_selesai,
      durasi: daysInclusive(r.tanggal, r.tanggal_selesai),
      waktuMulai: r.waktu_mulai?.slice(0, 5) ?? null,
      waktuSelesai: r.waktu_selesai?.slice(0, 5) ?? null,
      alasan: r.alasan,
      suratUrl: uploadFileUrl(r.surat_url),
      catatanApproval: r.catatan_approval,
      metode: r.metode_saat_diajukan,
      diubahByName: r.diubah_by_name,
      updatedAt: r.updated_at,
    }));

    const total = data.length;
    const mulai = (page - 1) * perPage;
    const bidangRows = await db.query<{ id: string; nama: string }>(
      "SELECT id, nama FROM pkl_bidang ORDER BY nama",
    );

    return ok({
      data: data.slice(mulai, mulai + perPage),
      total,
      page,
      perPage,
      jumlahPending: data.filter((d) => d.status === "PENDING").length,
      bidangList: bidangRows,
      scope: user.role === "pembimbing" ? "binaan" : "semua",
      canApprove: user.permissions.includes("pkl.presensi.izin.approve"),
    });
  });
}
