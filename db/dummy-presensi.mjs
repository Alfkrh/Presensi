// Isi data dummy presensi + izin untuk laporan presensi sampai September 2026.
// Jalankan saat server dev MATI (PGlite mengunci folder .data/pglite):
//   node db/dummy-presensi.mjs
// Aman dijalankan ulang: baris presensi yang sudah ada dilewati (ON CONFLICT).
import { PGlite } from "@electric-sql/pglite";

const MULAI = "2026-01-05"; // Senin pertama Januari 2026
const SAMPAI = "2026-09-30";

const db = new PGlite(".data/pglite");
await db.waitReady;

const q = async (sql, params = []) => (await db.query(sql, params)).rows;

function addDays(dateStr, days) {
  const d = new Date(`${dateStr}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function dayOfWeek(dateStr) {
  return new Date(`${dateStr}T12:00:00Z`).getUTCDay();
}

function minutesToTime(total) {
  const t = ((total % 1440) + 1440) % 1440;
  return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
}

function pseudo(a, b) {
  let x = (a * 73856093) ^ (b * 19349663);
  x = x < 0 ? -x : x;
  return x % 1000;
}

const iso = (date, time) => `${date}T${time}:00+07:00`;
const tglAngka = (date) => Number(date.replaceAll("-", ""));

// Pilih satu jenis izin yang menempel di tanggal tersebut.
const JENIS_IZIN = [
  ["SAKIT", "Sakit dan disarankan istirahat oleh dokter."],
  ["TIDAK_MASUK", "Tidak masuk karena keperluan keluarga yang mendesak."],
  ["CUTI", "Cuti untuk acara keluarga di luar kota."],
  ["KAMPUS_SEKOLAH", "Mengikuti kegiatan akademik di kampus/sekolah."],
  ["PRIBADI", "Mengurus keperluan pribadi yang tidak bisa ditinggalkan."],
];

const jadwal = await q("SELECT hari, mode_kerja FROM pkl_presensi_jadwal");
const hariAktif = new Set(jadwal.filter((r) => r.mode_kerja !== "NONAKTIF").map((r) => r.hari));
const libur = new Set(
  (await q("SELECT to_char(tanggal, 'YYYY-MM-DD') AS tanggal FROM sistem_hari_libur")).map(
    (r) => r.tanggal,
  ),
);
const hariKerja = (date) => hariAktif.has(dayOfWeek(date)) && !libur.has(date);

// Periode peserta diperpanjang agar laporan Januari–September punya hari kerja.
await q("UPDATE pkl_peserta SET tanggal_mulai = $1::date WHERE tanggal_mulai > $1::date", [MULAI]);

const peserta = await q(
  `SELECT id, nama, nomor_id, status, to_char(tanggal_mulai, 'YYYY-MM-DD') AS mulai,
          to_char(tanggal_selesai, 'YYYY-MM-DD') AS selesai
   FROM pkl_peserta ORDER BY nomor_id`,
);

const adaPresensi = new Set(
  (await q("SELECT peserta_id, to_char(tanggal, 'YYYY-MM-DD') AS t FROM pkl_presensi")).map(
    (r) => `${r.peserta_id}|${r.t}`,
  ),
);

const izinDisetujui = await q(
  `SELECT peserta_id, to_char(tanggal, 'YYYY-MM-DD') AS dari,
          to_char(tanggal_selesai, 'YYYY-MM-DD') AS sampai
   FROM pkl_presensi_izin WHERE status = 'DISETUJUI'`,
);
const izinByPeserta = new Map();
for (const i of izinDisetujui) {
  const list = izinByPeserta.get(i.peserta_id) ?? [];
  list.push([i.dari, i.sampai]);
  izinByPeserta.set(i.peserta_id, list);
}
const sudahIzin = (pesertaId, date) =>
  (izinByPeserta.get(pesertaId) ?? []).some(([dari, sampai]) => date >= dari && date <= sampai);

let dibuatPresensi = 0;
let dibuatIzin = 0;

for (let i = 0; i < peserta.length; i++) {
  const p = peserta[i];
  const from = p.mulai > MULAI ? p.mulai : MULAI;
  const to = p.selesai < SAMPAI ? p.selesai : SAMPAI;
  let date = from;
  let guard = 0;
  while (date <= to && guard < 400) {
    guard++;
    const tanggal = date;
    date = addDays(date, 1);
    if (!hariKerja(tanggal)) continue;
    if (adaPresensi.has(`${p.id}|${tanggal}`)) continue;
    if (sudahIzin(p.id, tanggal)) continue;

    const val = pseudo(i + 1, tglAngka(tanggal));
    if (val < 80) continue; // alpha tanpa keterangan

    if (val < 200) {
      const [jenis, alasan] = JENIS_IZIN[val % JENIS_IZIN.length];
      await q(
        `INSERT INTO pkl_presensi_izin
          (peserta_id, tanggal, tanggal_selesai, jenis, status, metode_saat_diajukan, alasan,
           catatan_approval, diubah_by_name, updated_at)
         VALUES ($1,$2,$2,$3,'DISETUJUI','PERLU_PERSETUJUAN',$4,'Disetujui oleh admin PKL.', 'Admin PKL', $5::timestamptz)`,
        [p.id, tanggal, jenis, alasan, iso(tanggal, "08:00")],
      );
      const list = izinByPeserta.get(p.id) ?? [];
      list.push([tanggal, tanggal]);
      izinByPeserta.set(p.id, list);
      dibuatIzin++;
      continue;
    }

    const menitMasuk = 430 + (val % 60); // 07:10 – 08:09
    const late = menitMasuk > 450;
    const jamMasuk = minutesToTime(menitMasuk);
    const adaPulang = val % 4 !== 0; // sebagian lupa presensi pulang
    const jamPulang = minutesToTime(960 + (val % 35)); // 16:00 – 16:34
    const verifikasi = val % 37 === 0 ? "INVALID" : "VERIFIED";
    const id = crypto.randomUUID();

    await q(
      `INSERT INTO pkl_presensi
        (id, peserta_id, tanggal, check_in_at, check_in_lat, check_in_lng, check_in_jarak,
         check_in_dalam_radius, check_out_at, check_out_lat, check_out_lng, check_out_jarak,
         check_out_dalam_radius, is_late, menit_terlambat, verifikasi_status, source)
       VALUES ($1,$2,$3,$4,-6.4863,106.8537,$5,TRUE,$6,-6.4862,106.8535,$7,TRUE,$8,$9,$10,'APP')
       ON CONFLICT (peserta_id, tanggal) DO NOTHING`,
      [
        id,
        p.id,
        tanggal,
        iso(tanggal, jamMasuk),
        20 + (val % 60),
        adaPulang ? iso(tanggal, jamPulang) : null,
        adaPulang ? 25 + (val % 50) : null,
        late,
        late ? menitMasuk - 450 : 0,
        verifikasi,
      ],
    );
    adaPresensi.add(`${p.id}|${tanggal}`);
    dibuatPresensi++;

    if (late) {
      const diterima = val % 8 === 0;
      await q(
        `INSERT INTO pkl_presensi_keterlambatan
          (presensi_id, menit_terlambat, status_proses, alasan_keterlambatan, catatan_admin,
           diproses_at)
         VALUES ($1,$2,$3,$4,$5,$6)
         ON CONFLICT (presensi_id) DO NOTHING`,
        [
          id,
          menitMasuk - 450,
          diterima ? "DITERIMA_DENGAN_ALASAN" : "BELUM_DIPROSES",
          diterima ? "Kendala transportasi umum" : null,
          diterima ? "Diterima, peserta sudah memberi kabar." : null,
          diterima ? iso(tanggal, "09:00") : null,
        ],
      );
    }
  }
}

const perBulan = await q(
  `SELECT to_char(tanggal, 'YYYY-MM') AS bulan, count(*)::int AS presensi
   FROM pkl_presensi WHERE tanggal BETWEEN $1 AND $2 GROUP BY 1 ORDER BY 1`,
  [MULAI, SAMPAI],
);
const izinPerBulan = await q(
  `SELECT to_char(tanggal, 'YYYY-MM') AS bulan, count(*)::int AS izin
   FROM pkl_presensi_izin WHERE tanggal BETWEEN $1 AND $2 AND status = 'DISETUJUI'
   GROUP BY 1 ORDER BY 1`,
  [MULAI, SAMPAI],
);

console.log(`Presensi baru: ${dibuatPresensi} · Izin baru: ${dibuatIzin}`);
console.table(perBulan);
console.table(izinPerBulan);
await db.close();
