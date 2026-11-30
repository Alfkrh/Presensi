import { requirePermission } from "@/lib/auth";
import { getLokasiAktif, hitungJarak } from "@/lib/geo";
import { HttpError, num, ok, withApi } from "@/lib/http";

export async function POST(request: Request) {
  return withApi(async () => {
    await requirePermission(request, "pkl.presensi.settings_view");
    const body = await request.json().catch(() => ({}));
    const latitude = num(body.latitude, NaN);
    const longitude = num(body.longitude, NaN);
    if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90) {
      throw new HttpError(400, "Latitude uji tidak valid.");
    }
    if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
      throw new HttpError(400, "Longitude uji tidak valid.");
    }
    const lokasi = await getLokasiAktif();
    if (!lokasi) throw new HttpError(400, "Lokasi kantor belum dikonfigurasi.");

    const { jarak, dalamRadius } = hitungJarak(lokasi, latitude, longitude);
    return ok({
      dalamRadius,
      jarak,
      radius: lokasi.radius_meter,
      namaLokasi: lokasi.nama_lokasi,
      latitude,
      longitude,
    });
  });
}
