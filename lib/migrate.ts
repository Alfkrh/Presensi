import fs from "node:fs";
import path from "node:path";
import type { Db } from "./db";

const HARI_LIBUR_2026: Array<[string, string, string]> = [
  ["2026-01-01", "Tahun Baru 2026", "NASIONAL"],
  ["2026-02-17", "Tahun Baru Imlek 2577", "NASIONAL"],
  ["2026-03-19", "Hari Suci Nyepi", "NASIONAL"],
  ["2026-03-20", "Idul Fitri 1447 H", "NASIONAL"],
  ["2026-03-23", "Cuti Bersama Idul Fitri", "CUTI_BERSAMA"],
  ["2026-03-24", "Cuti Bersama Idul Fitri", "CUTI_BERSAMA"],
  ["2026-04-03", "Wafat Isa Al Masih", "NASIONAL"],
  ["2026-05-01", "Hari Buruh Internasional", "NASIONAL"],
  ["2026-05-14", "Kenaikan Isa Al Masih", "NASIONAL"],
  ["2026-06-01", "Hari Lahir Pancasila", "NASIONAL"],
  ["2026-08-17", "Hari Kemerdekaan RI", "NASIONAL"],
  ["2026-11-25", "Cuti Bersama Akhir Tahun", "CUTI_BERSAMA"],
  ["2026-12-24", "Cuti Bersama Natal", "CUTI_BERSAMA"],
  ["2026-12-25", "Hari Raya Natal", "NASIONAL"],
];

export async function ensureSchema(db: Db): Promise<void> {
  await db.exec(
    `CREATE TABLE IF NOT EXISTS _pkl_migrations (
       name TEXT PRIMARY KEY,
       applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
     );`,
  );

  const applied = new Set(
    (await db.query<{ name: string }>("SELECT name FROM _pkl_migrations")).map((r) => r.name),
  );

  const dir = path.join(process.cwd(), "db", "migrations");
  if (fs.existsSync(dir)) {
    const files = fs.readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
    for (const file of files) {
      if (applied.has(file)) continue;
      const sql = fs.readFileSync(path.join(dir, file), "utf8");
      await db.exec(`BEGIN;\n${sql}\nCOMMIT;`);
      await db.query("INSERT INTO _pkl_migrations (name) VALUES ($1)", [file]);
    }
  }

  for (const [tanggal, nama, jenis] of HARI_LIBUR_2026) {
    await db.query(
      `INSERT INTO sistem_hari_libur (tanggal, nama, jenis) VALUES ($1, $2, $3)
       ON CONFLICT (tanggal) DO NOTHING`,
      [tanggal, nama, jenis],
    );
  }

  const { count } = (
    await db.query<{ count: number }>("SELECT count(*)::int AS count FROM app_users")
  )[0];

  if (count === 0) {
    const { seedDatabase } = await import("../db/seed");
    await seedDatabase(db);
  }
}
