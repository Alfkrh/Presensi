import { requirePermission } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { getLokasiAktif } from "@/lib/geo";
import { clientIp, HttpError, num, ok, str, withApi } from "@/lib/http";

export async function GET(request: Request) {
  return withApi(async () => {
    await requirePermission(request, "pkl.presensi.settings_view");
    const lokasi = await getLokasiAktif();
    return ok({ lokasi });
  });
}

export async function PUT(request: Request) {
  return withApi(async () => {
    const user = await requirePermission(request, "pkl.presensi.settings_manage");
    const body = await request.json().catch(() => ({}));
    const nama = str(body.nama_lokasi);
    const alamat = str(body.alamat);
    const latitude = num(body.latitude, NaN);
    const longitude = num(body.longitude, NaN);
    const radius = Math.round(num(body.radius_meter, NaN));
    const isActive = body.is_active !== false;

    if (!nama) throw new HttpError(400, "Nama lokasi wajib diisi.");
    if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90) {
      throw new HttpError(400, "Latitude harus berada di antara -90 dan 90.");
    }
    if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
      throw new HttpError(400, "Longitude harus berada di antara -180 dan 180.");
    }
    if (!Number.isFinite(radius) || radius < 10 || radius > 5000) {
      throw new HttpError(400, "Radius geofence harus 10–5000 meter.");
    }

    const db = await getDb();
    const before = await getLokasiAktif();

    let after;
    if (before) {
      after = (
        await db.query(
          `UPDATE pkl_presensi_lokasi
           SET nama_lokasi = $1, alamat = $2, latitude = $3, longitude = $4,
               radius_meter = $5, is_active = $6, updated_at = now()
           WHERE id = $7
           RETURNING id, nama_lokasi, alamat, latitude::float8 AS latitude,
                     longitude::float8 AS longitude, radius_meter, is_active`,
          [nama, alamat || null, latitude, longitude, radius, isActive, before.id],
        )
      )[0];
    } else {
      after = (
        await db.query(
          `INSERT INTO pkl_presensi_lokasi (nama_lokasi, alamat, latitude, longitude, radius_meter, is_active)
           VALUES ($1,$2,$3,$4,$5,$6)
           RETURNING id, nama_lokasi, alamat, latitude::float8 AS latitude,
                     longitude::float8 AS longitude, radius_meter, is_active`,
          [nama, alamat || null, latitude, longitude, radius, isActive],
        )
      )[0];
    }

    await db.query(
      `INSERT INTO pkl_presensi_audit_log
        (aksi, deskripsi, user_id, user_name, data_lama, data_baru, ip_address)
       VALUES ('LOKASI_UBAH', $1, $2, $3, $4, $5, $6)`,
      [
        `Mengubah lokasi & geofence presensi: ${nama}, radius ${radius} m.`,
        user.id,
        user.nama,
        JSON.stringify(before),
        JSON.stringify(after),
        clientIp(request),
      ],
    );

    return ok({ ok: true, lokasi: after });
  });
}
