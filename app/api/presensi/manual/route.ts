import { requirePermission } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { getHariEfektif, getLokasiAktif } from "@/lib/geo";
import { clientIp, HttpError, ok, str, withApi } from "@/lib/http";
import { daysInclusive, timeToMinutes, wibDate } from "@/lib/time";

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export async function GET(request: Request) {
  return withApi(async () => {
    await requirePermission(request, "pkl.presensi.manual");
    const db = await getDb();
    const url = new URL(request.url);
    const pesertaId = url.searchParams.get("pesertaId") ?? "";
    if (!pesertaId) throw new HttpError(400, "Peserta belum dipilih.");

    const rows = await db.query<{
      id: string;
      tanggal: string;
      check_in_at: string;
      jam_masuk: string;
    }>(
      `SELECT pr.id, to_char(pr.tanggal, 'YYYY-MM-DD') AS tanggal,
              pr.check_in_at::text AS check_in_at,
              to_char(pr.check_in_at AT TIME ZONE 'Asia/Jakarta', 'HH24:MI') AS jam_masuk
       FROM pkl_presensi pr
       WHERE pr.peserta_id = $1 AND pr.check_in_at IS NOT NULL AND pr.check_out_at IS NULL
       ORDER BY pr.tanggal DESC LIMIT 30`,
      [pesertaId],
    );
    return ok({ data: rows });
  });
}

export async function POST(request: Request) {
  return withApi(async () => {
    const user = await requirePermission(request, "pkl.presensi.manual");
    const body = await request.json().catch(() => ({}));
    const jenis = str(body.jenis).toUpperCase();
    const pesertaId = str(body.pesertaId);
    const tanggal = str(body.tanggal);
    const jam = str(body.jam);
    const alasan = str(body.alasan);

    if (!["MASUK", "PULANG"].includes(jenis)) {
      throw new HttpError(400, "Jenis presensi manual tidak valid.");
    }
    if (!pesertaId) throw new HttpError(400, "Peserta wajib dipilih.");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(tanggal)) {
      throw new HttpError(400, "Tanggal presensi tidak valid.");
    }
    if (!TIME_RE.test(jam)) throw new HttpError(400, "Jam manual wajib berformat HH:mm WIB.");
    if (alasan.length < 5) {
      throw new HttpError(400, "Alasan manual wajib diisi minimal 5 karakter.");
    }
    if (tanggal > wibDate()) {
      throw new HttpError(400, "Tanggal presensi tidak boleh melebihi hari ini (WIB).");
    }

    const db = await getDb();
    const pesertaRows = await db.query<{ id: string; nama: string; nomor_id: string }>(
      "SELECT id, nama, nomor_id FROM pkl_peserta WHERE id = $1",
      [pesertaId],
    );
    const peserta = pesertaRows[0];
    if (!peserta) throw new HttpError(404, "Peserta tidak ditemukan.");

    const existingRows = await db.query<{
      id: string;
      check_in_at: string | null;
      check_out_at: string | null;
    }>(
      `SELECT id, check_in_at::text AS check_in_at, check_out_at::text AS check_out_at
       FROM pkl_presensi WHERE peserta_id = $1 AND tanggal = $2`,
      [pesertaId, tanggal],
    );
    const existing = existingRows[0];

    const hari = await getHariEfektif(tanggal);
    const at = new Date(`${tanggal}T${jam}:00+07:00`);
    if (Number.isNaN(at.getTime())) throw new HttpError(400, "Tanggal atau jam tidak valid.");

    if (jenis === "MASUK") {
      if (existing?.check_in_at) {
        throw new HttpError(409, "Peserta sudah memiliki presensi masuk pada tanggal tersebut.");
      }
      if (hari.libur) {
        throw new HttpError(400, "Tanggal yang dipilih adalah hari libur/nonaktif.");
      }
      const lokasi = await getLokasiAktif();
      const masukMenit = timeToMinutes(jam);
      const batasMenit = timeToMinutes(hari.jamMasuk);
      const late = masukMenit > batasMenit;

      const inserted = await db.query<{ id: string }>(
        `INSERT INTO pkl_presensi
          (peserta_id, tanggal, check_in_at, check_in_dalam_radius, is_late, menit_terlambat,
           is_manual, manual_alasan, manual_by_user_id, source, verifikasi_status)
         VALUES ($1,$2,$3,$4,$5,$6,TRUE,$7,$8,'MANUAL','VERIFIED')
         RETURNING id`,
        [
          pesertaId,
          tanggal,
          at.toISOString(),
          null,
          late,
          late ? masukMenit - batasMenit : 0,
          alasan,
          user.id,
        ],
      );
      const presensiId = inserted[0].id;
      if (late) {
        await db.query(
          `INSERT INTO pkl_presensi_keterlambatan (presensi_id, menit_terlambat, status_proses)
           VALUES ($1,$2,'BELUM_DIPROSES')`,
          [presensiId, masukMenit - batasMenit],
        );
      }
      await db.query(
        `INSERT INTO pkl_presensi_audit_log
          (aksi, deskripsi, user_id, user_name, data_baru, ip_address)
         VALUES ('MANUAL', $1, $2, $3, $4, $5)`,
        [
          `Presensi masuk manual untuk ${peserta.nama} (${peserta.nomor_id}) tanggal ${tanggal} pukul ${jam} WIB. Alasan: ${alasan}`,
          user.id,
          user.nama,
          JSON.stringify({ presensi_id: presensiId, jenis: "MASUK", alasan, lokasi: lokasi?.nama_lokasi }),
          clientIp(request),
        ],
      );
      return ok({ ok: true, presensiId, isLate: late });
    }

    // Presensi pulang manual
    if (!existing?.check_in_at) {
      throw new HttpError(
        400,
        "Presensi pulang manual hanya untuk tanggal yang sudah memiliki presensi masuk.",
      );
    }
    if (existing.check_out_at) {
      throw new HttpError(409, "Peserta sudah memiliki presensi pulang pada tanggal tersebut.");
    }
    if (timeToMinutes(jam) <= timeToMinutes(hari.jamMasuk)) {
      throw new HttpError(400, "Jam pulang harus setelah jam masuk acuan.");
    }

    await db.query(
      `UPDATE pkl_presensi
       SET check_out_at = $1, check_out_dalam_radius = NULL, is_manual = TRUE,
           manual_alasan = $2, manual_by_user_id = $3, source = 'MANUAL', updated_at = now()
       WHERE id = $4`,
      [at.toISOString(), alasan, user.id, existing.id],
    );
    await db.query(
      `INSERT INTO pkl_presensi_audit_log
        (aksi, deskripsi, user_id, user_name, data_baru, ip_address)
       VALUES ('MANUAL', $1, $2, $3, $4, $5)`,
      [
        `Presensi pulang manual untuk ${peserta.nama} (${peserta.nomor_id}) tanggal ${tanggal} pukul ${jam} WIB. Alasan: ${alasan}`,
        user.id,
        user.nama,
        JSON.stringify({ presensi_id: existing.id, jenis: "PULANG", alasan }),
        clientIp(request),
      ],
    );

    return ok({ ok: true, presensiId: existing.id });
  });
}
