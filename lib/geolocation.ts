export type GeoResult = { lat: number; lng: number; accuracy: number };

export function getCurrentPosition(): Promise<GeoResult> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      reject(new Error("Perangkat ini tidak mendukung layanan lokasi (GPS)."));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) =>
        resolve({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: Math.round(pos.coords.accuracy),
        }),
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          reject(
            new Error(
              "Izin lokasi ditolak. Buka pengaturan browser → Izin situs → Lokasi → Izinkan, lalu coba lagi.",
            ),
          );
        } else if (err.code === err.POSITION_UNAVAILABLE) {
          reject(new Error("Lokasi tidak tersedia. Aktifkan GPS perangkat dan coba lagi."));
        } else {
          reject(new Error("Waktu pengambilan lokasi habis. Coba lagi di area terbuka."));
        }
      },
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 },
    );
  });
}

export function geoErrorMessage(err: unknown): string {
  return err instanceof Error ? err.message : "Gagal mengambil lokasi.";
}
