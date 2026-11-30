import { requirePermission } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { uploadFileUrl } from "@/lib/files";
import { HttpError, ok, withApi } from "@/lib/http";
import { loadWorkdays, workdaysBetween } from "@/lib/presensi-query";
import { monthRange } from "@/lib/time";

export async function GET(
  request: Request,
  ctx: { params: Promise<{ pesertaId: string }> },
) {
  return withApi(async () => {
    const user = await requirePermission(request, "pkl.presensi.jurnal.view");
    const { pesertaId } = await ctx.params;
    const url = new URL(request.url);
    const now = new Date();
    const bulan = Number(url.searchParams.get("bulan") ?? now.getMonth() + 1);
    const tahun = Number(url.searchParams.get("tahun") ?? now.getFullYear());
    const { dari, sampai } = monthRange(bulan, tahun);

    const db = await getDb();
    const pesertaRows = await db.query<{
      id: string;
      nama: string;
      nomor_id: string;
      bidang: string;
      pembimbing_user_id: string | null;
      tanggal_mulai: string;
      tanggal_selesai: string;
    }>(
      `SELECT p.id, p.nama, p.nomor_id, coalesce(b.nama, '-') AS bidang, p.pembimbing_user_id,
              p.tanggal_mulai::text AS tanggal_mulai, p.tanggal_selesai::text AS tanggal_selesai
       FROM pkl_peserta p LEFT JOIN pkl_bidang b ON b.id = p.bidang_id WHERE p.id = $1`,
      [pesertaId],
    );
    const peserta = pesertaRows[0];
    if (!peserta) throw new HttpError(404, "Peserta tidak ditemukan.");
    if (user.role === "pembimbing" && peserta.pembimbing_user_id !== user.id) {
      throw new HttpError(403, "Peserta ini bukan binaan Anda.");
    }

    const [presensi, jurnal, info] = await Promise.all([
      db.query<{ tanggal: string }>(
        `SELECT to_char(tanggal, 'YYYY-MM-DD') AS tanggal FROM pkl_presensi
         WHERE peserta_id = $1 AND check_in_at IS NOT NULL AND tanggal BETWEEN $2 AND $3`,
        [pesertaId, dari, sampai],
      ),
      db.query<{
        id: string;
        tanggal: string;
        jam_mulai: string | null;
        jam_selesai: string | null;
        uraian: string;
        output: string | null;
        foto_url: string | null;
        feedback: string | null;
        feedback_by_name: string | null;
      }>(
        `SELECT id, to_char(tanggal, 'YYYY-MM-DD') AS tanggal,
                jam_mulai::text, jam_selesai::text, uraian, output, foto_url, feedback, feedback_by_name
         FROM pkl_presensi_jurnal
         WHERE peserta_id = $1 AND tanggal BETWEEN $2 AND $3
         ORDER BY tanggal, jam_mulai`,
        [pesertaId, dari, sampai],
      ),
      loadWorkdays(dari, sampai),
    ]);

    const presensiSet = new Set(presensi.map((p) => p.tanggal));
    const byDate = new Map<string, typeof jurnal>();
    for (const j of jurnal) {
      const list = byDate.get(j.tanggal) ?? [];
      list.push(j);
      byDate.set(j.tanggal, list);
    }

    const start = peserta.tanggal_mulai > dari ? peserta.tanggal_mulai : dari;
    const end = peserta.tanggal_selesai < sampai ? peserta.tanggal_selesai : sampai;
    const hariKerja = workdaysBetween(info, start, end);

    const days = hariKerja.map((d) => ({
      tanggal: d,
      adaPresensi: presensiSet.has(d),
      kegiatan: (byDate.get(d) ?? []).map((j) => ({
        id: j.id,
        jamMulai: j.jam_mulai?.slice(0, 5) ?? null,
        jamSelesai: j.jam_selesai?.slice(0, 5) ?? null,
        uraian: j.uraian,
        output: j.output,
        foto: uploadFileUrl(j.foto_url),
        feedback: j.feedback,
        feedbackBy: j.feedback_by_name,
      })),
    }));

    return ok({
      peserta,
      bulan,
      tahun,
      ringkasan: {
        hariKerja: hariKerja.length,
        hariPresensi: hariKerja.filter((d) => presensiSet.has(d)).length,
        hariIsiJurnal: days.filter((d) => d.kegiatan.length > 0).length,
        totalKegiatan: jurnal.length,
        hariBelumIsi: days.filter((d) => d.adaPresensi && d.kegiatan.length === 0).length,
      },
      days,
    });
  });
}
