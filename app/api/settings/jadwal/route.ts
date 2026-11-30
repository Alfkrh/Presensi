import { requirePermission } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { getJadwal } from "@/lib/geo";
import { clientIp, HttpError, ok, withApi } from "@/lib/http";

const MODES = ["WFO", "WFH", "NONAKTIF"];
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export async function GET(request: Request) {
  return withApi(async () => {
    await requirePermission(request, "pkl.presensi.settings_view");
    const db = await getDb();
    const [jadwal, libur] = await Promise.all([
      getJadwal(),
      db.query<{ tanggal: string; nama: string; jenis: string }>(
        `SELECT to_char(tanggal, 'YYYY-MM-DD') AS tanggal, nama, jenis
         FROM sistem_hari_libur ORDER BY tanggal`,
      ),
    ]);

    const aktif = jadwal.some((j) => j.is_active);
    const wfo = jadwal.filter((j) => j.is_active && j.mode_kerja === "WFO").length;
    const wfh = jadwal.filter((j) => j.is_active && j.mode_kerja === "WFH").length;

    return ok({
      jadwal,
      aktif,
      ringkasanMode: `${wfo} WFO · ${wfh} WFH`,
      hariAktif: jadwal
        .filter((j) => j.is_active && j.mode_kerja !== "NONAKTIF")
        .map((j) => ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"][j.hari])
        .join(", "),
      libur,
    });
  });
}

export async function PUT(request: Request) {
  return withApi(async () => {
    const user = await requirePermission(request, "pkl.presensi.settings_manage");
    const body = await request.json().catch(() => ({}));
    const items = Array.isArray(body.jadwal) ? body.jadwal : [];
    const aktif = body.aktif !== false;

    if (items.length !== 7) {
      throw new HttpError(400, "Jadwal harus berisi 7 hari (Senin–Minggu).");
    }
    const db = await getDb();
    const before = await getJadwal();

    for (const item of items) {
      const hari = Number(item.hari);
      const mode = String(item.mode_kerja ?? "").toUpperCase();
      const masuk = String(item.jam_masuk ?? "");
      const pulang = String(item.jam_pulang ?? "");
      if (!Number.isInteger(hari) || hari < 0 || hari > 6) {
        throw new HttpError(400, "Hari tidak valid.");
      }
      if (!MODES.includes(mode)) throw new HttpError(400, "Mode kerja tidak valid.");
      if (!TIME_RE.test(masuk) || !TIME_RE.test(pulang)) {
        throw new HttpError(400, "Format jam harus HH:mm (WIB).");
      }
      if (mode !== "NONAKTIF" && masuk >= pulang) {
        throw new HttpError(400, "Jam pulang harus setelah jam masuk.");
      }

      const exists = before.some((b) => b.hari === hari);
      if (exists) {
        await db.query(
          `UPDATE pkl_presensi_jadwal
           SET mode_kerja = $1, jam_masuk = $2, jam_pulang = $3, is_active = $4, updated_at = now()
           WHERE hari = $5`,
          [mode, masuk, pulang, aktif, hari],
        );
      } else {
        await db.query(
          `INSERT INTO pkl_presensi_jadwal (hari, mode_kerja, jam_masuk, jam_pulang, toleransi_menit, is_active)
           VALUES ($1,$2,$3,$4,0,$5)`,
          [hari, mode, masuk, pulang, aktif],
        );
      }
    }

    const after = await getJadwal();
    await db.query(
      `INSERT INTO pkl_presensi_audit_log
        (aksi, deskripsi, user_id, user_name, data_lama, data_baru, ip_address)
       VALUES ('JADWAL_UBAH', $1, $2, $3, $4, $5, $6)`,
      [
        `Mengubah jadwal presensi PKL & Magang (${aktif ? "aktif" : "nonaktif"}).`,
        user.id,
        user.nama,
        JSON.stringify(before),
        JSON.stringify(after),
        clientIp(request),
      ],
    );

    return ok({ ok: true, jadwal: after });
  });
}
