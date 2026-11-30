import { ok, withApi } from "@/lib/http";
import { formatTanggal, wibDate, wibTime } from "@/lib/time";

export async function GET() {
  return withApi(async () => {
    const now = new Date();
    return ok({
      serverNow: now.toISOString(),
      jamWib: wibTime(now),
      tanggal: wibDate(now),
      tanggalLabel: formatTanggal(wibDate(now), true),
      zona: "Asia/Jakarta (UTC+07:00)",
    });
  });
}
