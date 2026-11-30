import { requirePeserta, requireRole } from "@/lib/auth";
import { getDb, uuid } from "@/lib/db";
import { uploadFileUrl } from "@/lib/files";
import { getHariEfektif } from "@/lib/geo";
import { HttpError, ok, str, withApi } from "@/lib/http";
import { loadWorkdays } from "@/lib/presensi-query";
import { saveDataUrl } from "@/lib/uploads";
import { addDays, formatTanggal, monthRange, wibDate } from "@/lib/time";

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export async function GET(request: Request) {
  return withApi(async () => {
    const user = await requireRole(request, ["peserta"]);
    const pesertaId = requirePeserta(user);
    const db = await getDb();
    const url = new URL(request.url);
    const now = new Date();
    const bulan = Number(url.searchParams.get("bulan") ?? now.getMonth() + 1);
    const tahun = Number(url.searchParams.get("tahun") ?? now.getFullYear());
    const { dari, sampai } = monthRange(bulan, tahun);
    const today = wibDate();
    const hari = await getHariEfektif(today);

    const pesertaRows = await db.query<{
      id: string;
      nama: string;
      nomor_id: string;
      mulai: string;
      selesai: string;
    }>(
      `SELECT id, nama, nomor_id, tanggal_mulai::text AS mulai, tanggal_selesai::text AS selesai
       FROM pkl_peserta WHERE id = $1`,
      [pesertaId],
    );
    const peserta = pesertaRows[0];

    const [presensi, presensiHariIni, jurnal, info] = await Promise.all([
      db.query<{ tanggal: string }>(
        `SELECT to_char(tanggal, 'YYYY-MM-DD') AS tanggal FROM pkl_presensi
         WHERE peserta_id = $1 AND check_in_at IS NOT NULL AND tanggal BETWEEN $2 AND $3`,
        [pesertaId, dari, sampai],
      ),
      db.query<{ tanggal: string }>(
        `SELECT to_char(tanggal, 'YYYY-MM-DD') AS tanggal FROM pkl_presensi
         WHERE peserta_id = $1 AND check_in_at IS NOT NULL AND tanggal = $2`,
        [pesertaId, today],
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
        `SELECT id, to_char(tanggal, 'YYYY-MM-DD') AS tanggal, jam_mulai::text, jam_selesai::text,
                uraian, output, foto_url, feedback, feedback_by_name
         FROM pkl_presensi_jurnal
         WHERE peserta_id = $1 AND tanggal BETWEEN $2 AND $3
         ORDER BY tanggal, jam_mulai NULLS LAST, created_at`,
        [pesertaId, dari, sampai],
      ),
      loadWorkdays(dari, sampai),
    ]);

    const presensiSet = new Set(presensi.map((p) => p.tanggal));
    const jurnalDates = new Set(jurnal.map((j) => j.tanggal));
    const hariKerja = info.workdays.filter(
      (d) => d >= peserta.mulai && d <= peserta.selesai,
    );
    const hariPresensi = hariKerja.filter((d) => presensiSet.has(d)).length;
    const hariIsi = hariKerja.filter((d) => jurnalDates.has(d)).length;
    const hariBelum = hariKerja.filter((d) => presensiSet.has(d) && !jurnalDates.has(d)).length;

    const kegiatanHariIni = jurnal
      .filter((j) => j.tanggal === today)
      .map((j) => ({
        id: j.id,
        jamMulai: j.jam_mulai?.slice(0, 5) ?? null,
        jamSelesai: j.jam_selesai?.slice(0, 5) ?? null,
        uraian: j.uraian,
        output: j.output,
        foto: uploadFileUrl(j.foto_url),
        feedback: j.feedback,
        feedbackBy: j.feedback_by_name,
      }));

    const tanggalBisaIsi = (
      await db.query<{ tanggal: string }>(
        `SELECT DISTINCT to_char(tanggal, 'YYYY-MM-DD') AS tanggal FROM pkl_presensi
         WHERE peserta_id = $1 AND check_in_at IS NOT NULL
           AND tanggal <= $2 AND tanggal >= $3
         ORDER BY tanggal DESC`,
        [pesertaId, today, addDays(today, -120)],
      )
    ).map((r) => r.tanggal);

    const bisaIsiHariIni = presensiHariIni.length > 0;
    let alasanTidakBisa: string | null = null;
    if (!bisaIsiHariIni) {
      if (hari.libur) {
        alasanTidakBisa = `${hari.namaLibur ?? `Hari ${hari.namaHari}`} — jurnal tidak diwajibkan dan tidak dihitung sebagai Belum Diisi.`;
      } else if (!presensiHariIni.length) {
        alasanTidakBisa =
          "Hari ini belum bisa diisi karena belum ada Presensi Masuk. Lakukan presensi masuk terlebih dahulu.";
      }
    }

    return ok({
      peserta,
      bulan,
      tahun,
      periodeAktif: `${formatTanggal(peserta.mulai)} — ${formatTanggal(peserta.selesai)}`,
      hariIni: {
        tanggal: today,
        label: formatTanggal(today, true),
        modeKerja: hari.modeKerja,
        libur: hari.libur,
        bisaIsi: bisaIsiHariIni,
        alasanTidakBisa,
      },
      ringkasan: {
        hariKerja: hariKerja.length,
        hariIsiJurnal: hariIsi,
        totalKegiatan: jurnal.length,
        hariBelumIsi: hariBelum,
        hariPresensi,
      },
      kegiatanHariIni,
      rentangIsi: {
        dari: peserta.mulai,
        sampai: tanggalBisaIsi[0] ?? (bisaIsiHariIni ? today : addDays(today, -1)),
        keterangan:
          "Jurnal hanya dapat diisi pada tanggal yang memiliki Presensi Masuk. Hari libur dan hari nonaktif tidak dihitung.",
      },
      tanggalBisaIsi,
      riwayat: [...new Set(jurnal.map((j) => j.tanggal))]
        .sort((a, b) => b.localeCompare(a))
        .map((tgl) => ({
          tanggal: tgl,
          kegiatan: jurnal
            .filter((j) => j.tanggal === tgl)
            .map((j) => ({
              id: j.id,
              jamMulai: j.jam_mulai?.slice(0, 5) ?? null,
              jamSelesai: j.jam_selesai?.slice(0, 5) ?? null,
              uraian: j.uraian,
              output: j.output,
              foto: uploadFileUrl(j.foto_url),
              feedback: j.feedback,
              feedbackBy: j.feedback_by_name,
            })),
        })),
    });
  });
}

export async function POST(request: Request) {
  return withApi(async () => {
    const user = await requireRole(request, ["peserta"]);
    const pesertaId = requirePeserta(user);
    const body = await request.json().catch(() => ({}));
    const tanggal = str(body.tanggal) || wibDate();
    const jamMulai = str(body.jam_mulai);
    const jamSelesai = str(body.jam_selesai);
    const uraian = str(body.uraian);
    const output = str(body.output);
    const foto = str(body.foto);

    if (!/^\d{4}-\d{2}-\d{2}$/.test(tanggal)) throw new HttpError(400, "Tanggal jurnal tidak valid.");
    if (tanggal > wibDate()) throw new HttpError(400, "Jurnal tidak dapat diisi untuk tanggal mendatang.");
    if (uraian.length < 5) throw new HttpError(400, "Uraian kegiatan wajib diisi minimal 5 karakter.");
    if (jamMulai && !TIME_RE.test(jamMulai)) throw new HttpError(400, "Jam mulai tidak valid.");
    if (jamSelesai && !TIME_RE.test(jamSelesai)) throw new HttpError(400, "Jam selesai tidak valid.");
    if (jamMulai && jamSelesai && jamSelesai <= jamMulai) {
      throw new HttpError(400, "Jam selesai harus setelah jam mulai.");
    }

    const db = await getDb();
    const pesertaRows = await db.query<{ mulai: string; selesai: string }>(
      "SELECT tanggal_mulai::text AS mulai, tanggal_selesai::text AS selesai FROM pkl_peserta WHERE id = $1",
      [pesertaId],
    );
    const peserta = pesertaRows[0];
    if (!peserta) throw new HttpError(404, "Data peserta tidak ditemukan.");
    if (tanggal < peserta.mulai || tanggal > peserta.selesai) {
      throw new HttpError(400, "Tanggal berada di luar periode PKL/Magang Anda.");
    }

    const presensi = await db.query<{ id: string }>(
      `SELECT id FROM pkl_presensi WHERE peserta_id = $1 AND tanggal = $2 AND check_in_at IS NOT NULL`,
      [pesertaId, tanggal],
    );
    if (!presensi.length) {
      throw new HttpError(400, "Jurnal hanya dapat diisi pada hari yang sudah ada Presensi Masuk.");
    }

    const id = uuid();
    let fotoUrl: string | null = null;
    if (foto) fotoUrl = await saveDataUrl(foto, "jurnal", `${id}-jurnal`);

    await db.query(
      `INSERT INTO pkl_presensi_jurnal
        (id, peserta_id, tanggal, jam_mulai, jam_selesai, uraian, output, foto_url)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [id, pesertaId, tanggal, jamMulai || null, jamSelesai || null, uraian, output || null, fotoUrl],
    );

    await db.query(
      `INSERT INTO pkl_presensi_audit_log (aksi, deskripsi, user_id, user_name, data_baru)
       VALUES ('JURNAL', $1, $2, $3, $4)`,
      [
        `Peserta mengisi jurnal tanggal ${tanggal}.`,
        user.id,
        user.nama,
        JSON.stringify({ jurnal_id: id, peserta_id: pesertaId, tanggal }),
      ],
    );

    return ok({ ok: true, id });
  });
}
