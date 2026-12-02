import { requirePeserta, requireRole } from "@/lib/auth";
import { getDb, uuid } from "@/lib/db";
import { getHariEfektif, getLokasiAktif, hitungJarak } from "@/lib/geo";
import { HttpError, num, ok, str, withApi } from "@/lib/http";
import { izinMenutupMasuk, rentangIzinHari } from "@/lib/izin";
import { saveDataUrl } from "@/lib/uploads";
import { timeToMinutes, wibDate, wibMinutes } from "@/lib/time";

const AKSI = ["MASUK", "IZIN_KELUAR", "KEMBALI", "PULANG"];

export async function POST(request: Request) {
  return withApi(async () => {
    const user = await requireRole(request, ["peserta"]);
    const pesertaId = requirePeserta(user);
    const body = await request.json().catch(() => ({}));
    const aksi = str(body.aksi).toUpperCase();
    if (!AKSI.includes(aksi)) throw new HttpError(400, "Aksi presensi tidak valid.");

    const db = await getDb();
    const now = new Date();
    const today = wibDate();
    const hari = await getHariEfektif(today);
    if (hari.libur) {
      throw new HttpError(400, "Hari ini bukan hari presensi aktif.");
    }

    const lat = num(body.lat, NaN);
    const lng = num(body.lng, NaN);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      throw new HttpError(400, "Lokasi GPS wajib aktif. Aktifkan izin lokasi pada perangkat Anda.");
    }
    if (lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      throw new HttpError(400, "Koordinat GPS tidak valid.");
    }

    const lokasi = await getLokasiAktif();
    const geo = hitungJarak(lokasi, lat, lng);
    if (hari.modeKerja === "WFO" && lokasi?.is_active && !geo.dalamRadius) {
      throw new HttpError(
        400,
        `Anda berada di luar radius kantor (${geo.jarak} m dari ${lokasi.nama_lokasi}, radius ${lokasi.radius_meter} m).`,
      );
    }

    const rows = await db.query<{
      id: string;
      check_in_at: string | null;
      leave_out_at: string | null;
      return_at: string | null;
      check_out_at: string | null;
    }>(
      `SELECT id, check_in_at::text AS check_in_at, leave_out_at::text AS leave_out_at,
              return_at::text AS return_at, check_out_at::text AS check_out_at
       FROM pkl_presensi WHERE peserta_id = $1 AND tanggal = $2`,
      [pesertaId, today],
    );
    const existing = rows[0] ?? null;
    const accuracy = Number.isFinite(num(body.accuracy, NaN)) ? Math.round(num(body.accuracy)) : null;

    if (aksi === "MASUK") {
      if (existing?.check_in_at) throw new HttpError(409, "Presensi masuk hari ini sudah tercatat.");
      const izinRows = await db.query<{
        id: string;
        tanggal: string;
        tanggal_selesai: string;
        waktu_mulai: string | null;
        waktu_selesai: string | null;
      }>(
        `SELECT id, to_char(tanggal, 'YYYY-MM-DD') AS tanggal,
                to_char(tanggal_selesai, 'YYYY-MM-DD') AS tanggal_selesai,
                waktu_mulai::text AS waktu_mulai, waktu_selesai::text AS waktu_selesai
         FROM pkl_presensi_izin
         WHERE peserta_id = $1 AND status = 'DISETUJUI'
           AND tanggal <= $2 AND tanggal_selesai >= $2`,
        [pesertaId, today],
      );
      // Izin setengah hari (mis. mulai 12:00) tidak menghalangi presensi masuk pagi.
      const izinMemblokirMasuk = izinRows.some((i) =>
        izinMenutupMasuk(rentangIzinHari(i, today), hari.jamMasuk, hari.toleransi),
      );
      if (izinMemblokirMasuk) {
        throw new HttpError(409, "Anda memiliki izin disetujui pada jam presensi masuk hari ini.");
      }
      if (!str(body.foto).startsWith("data:image/")) {
        throw new HttpError(400, "Foto presensi masuk wajib diambil dari kamera.");
      }

      const menit = wibMinutes(now);
      const batas = timeToMinutes(hari.jamMasuk);
      if (menit >= timeToMinutes(hari.jamPulang)) {
        throw new HttpError(
          400,
          `Presensi masuk sudah ditutup pukul ${hari.jamPulang.slice(0, 5)} WIB. Hari ini tercatat Alpha (tidak hadir).`,
        );
      }

      const id = uuid();
      const foto = await saveDataUrl(str(body.foto), "presensi", `${id}-in`);
      const late = menit > batas;

      await db.query(
        `INSERT INTO pkl_presensi
          (id, peserta_id, tanggal, check_in_at, check_in_lat, check_in_lng, check_in_jarak,
           check_in_akurasi, check_in_dalam_radius, check_in_foto_url, is_late, menit_terlambat, source,
           verifikasi_status)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'APP','VERIFIED')`,
        [
          id,
          pesertaId,
          today,
          now.toISOString(),
          lat,
          lng,
          geo.jarak,
          accuracy,
          geo.dalamRadius,
          foto,
          late,
          late ? menit - batas : 0,
        ],
      );
      if (late) {
        await db.query(
          `INSERT INTO pkl_presensi_keterlambatan (presensi_id, menit_terlambat, status_proses)
           VALUES ($1,$2,'BELUM_DIPROSES')`,
          [id, menit - batas],
        );
      }
      return ok({
        ok: true,
        aksi,
        isLate: late,
        jam: new Intl.DateTimeFormat("en-GB", {
          timeZone: "Asia/Jakarta",
          hour: "2-digit",
          minute: "2-digit",
          hour12: false,
        }).format(now),
      });
    }

    if (!existing?.check_in_at) {
      throw new HttpError(400, "Anda belum melakukan presensi masuk hari ini.");
    }

    if (aksi === "IZIN_KELUAR") {
      if (existing.leave_out_at && !existing.return_at) {
        throw new HttpError(409, "Anda sedang dalam status izin keluar.");
      }
      await db.query(
        `UPDATE pkl_presensi
         SET leave_out_at = $1, leave_out_catatan = $2, return_at = NULL, updated_at = now()
         WHERE id = $3`,
        [now.toISOString(), str(body.catatan) || "Izin keluar sementara", existing.id],
      );
      return ok({ ok: true, aksi, dalamRadius: geo.dalamRadius, jarak: geo.jarak });
    }

    if (aksi === "KEMBALI") {
      if (!existing.leave_out_at || existing.return_at) {
        throw new HttpError(409, "Tidak ada izin keluar yang aktif.");
      }
      await db.query(
        `UPDATE pkl_presensi SET return_at = $1, updated_at = now() WHERE id = $2`,
        [now.toISOString(), existing.id],
      );
      return ok({ ok: true, aksi });
    }

    // PULANG
    if (existing.check_out_at) throw new HttpError(409, "Presensi pulang hari ini sudah tercatat.");
    if (existing.leave_out_at && !existing.return_at) {
      throw new HttpError(400, "Lakukan presensi kembali ke kantor sebelum presensi pulang.");
    }
    if (wibMinutes(now) < timeToMinutes(hari.jamPulang)) {
      throw new HttpError(400, `Presensi pulang dibuka mulai ${hari.jamPulang.slice(0, 5)} WIB.`);
    }
    if (!str(body.foto).startsWith("data:image/")) {
      throw new HttpError(400, "Foto presensi pulang wajib diambil dari kamera.");
    }

    const foto = await saveDataUrl(str(body.foto), "presensi", `${existing.id}-out`);
    await db.query(
      `UPDATE pkl_presensi
       SET check_out_at = $1, check_out_lat = $2, check_out_lng = $3, check_out_jarak = $4,
           check_out_akurasi = $5, check_out_dalam_radius = $6, check_out_foto_url = $7, updated_at = now()
       WHERE id = $8`,
      [now.toISOString(), lat, lng, geo.jarak, accuracy, geo.dalamRadius, foto, existing.id],
    );

    return ok({ ok: true, aksi });
  });
}
