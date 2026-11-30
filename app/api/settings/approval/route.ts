import { requirePermission } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { clientIp, HttpError, ok, str, withApi } from "@/lib/http";
import { JENIS_IZIN } from "@/lib/permissions";

const METODE = ["PERLU_PERSETUJUAN", "OTOMATIS"];

type ApprovalRow = {
  id: string;
  jenis: string;
  metode: string;
  diubah_by_user_id: string | null;
  diubah_by_name: string | null;
  updated_at: string;
};

async function load(db: Awaited<ReturnType<typeof getDb>>) {
  return db.query<ApprovalRow>(
    `SELECT id, jenis, metode, diubah_by_user_id, diubah_by_name, updated_at::text AS updated_at
     FROM pkl_presensi_approval ORDER BY jenis`,
  );
}

export async function GET(request: Request) {
  return withApi(async () => {
    await requirePermission(request, "pkl.presensi.settings_view");
    const db = await getDb();
    return ok({ items: await load(db), jenisList: JENIS_IZIN });
  });
}

export async function PUT(request: Request) {
  return withApi(async () => {
    const user = await requirePermission(request, "pkl.presensi.settings_manage");
    const body = await request.json().catch(() => ({}));
    const items = Array.isArray(body.items) ? body.items : [];
    if (!items.length) throw new HttpError(400, "Tidak ada perubahan approval.");

    const db = await getDb();
    const before = await load(db);
    const validJenis = new Set(JENIS_IZIN.map((j) => j.kode as string));

    for (const item of items) {
      const jenis = str(item.jenis);
      const metode = str(item.metode).toUpperCase();
      if (!validJenis.has(jenis)) throw new HttpError(400, `Jenis izin ${jenis} tidak dikenal.`);
      if (!METODE.includes(metode)) throw new HttpError(400, "Metode approval tidak valid.");

      const existing = before.find((b) => b.jenis === jenis);
      if (existing) {
        await db.query(
          `UPDATE pkl_presensi_approval
           SET metode = $1, diubah_by_user_id = $2, diubah_by_name = $3, updated_at = now()
           WHERE jenis = $4`,
          [metode, user.id, user.nama, jenis],
        );
      } else {
        await db.query(
          `INSERT INTO pkl_presensi_approval (jenis, metode, diubah_by_user_id, diubah_by_name, updated_at)
           VALUES ($1,$2,$3,$4, now())`,
          [jenis, metode, user.id, user.nama],
        );
      }
    }

    const after = await load(db);
    await db.query(
      `INSERT INTO pkl_presensi_audit_log
        (aksi, deskripsi, user_id, user_name, data_lama, data_baru, ip_address)
       VALUES ('APPROVAL_UBAH', $1, $2, $3, $4, $5, $6)`,
      [
        `Mengubah metode approval ${items.length} jenis izin.`,
        user.id,
        user.nama,
        JSON.stringify(before),
        JSON.stringify(after),
        clientIp(request),
      ],
    );

    return ok({ ok: true, items: after, diubahBy: user.nama, updatedAt: new Date().toISOString() });
  });
}
