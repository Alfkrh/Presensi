// Isi data dummy presensi + izin untuk laporan presensi sampai hari ini.
// Database lokal (PGlite) — jalankan saat server dev MATI (folder .data/pglite terkunci):
//   node db/dummy-presensi.mjs
// Database lain (mis. PostgreSQL produksi) — cukup isi DATABASE_URL:
//   DATABASE_URL="postgres://user:pass@host:5432/db" node db/dummy-presensi.mjs
// Rentang bisa diatur lewat env, contoh: MULAI=2026-10-01 SAMPAI=2026-12-02 node db/dummy-presensi.mjs
// Aman dijalankan ulang: baris presensi yang sudah ada dilewati (ON CONFLICT).
const MULAI = process.env.MULAI ?? "2026-01-05"; // Senin pertama Januari 2026
const SAMPAI =
  process.env.SAMPAI ?? new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10); // hari ini (WIB)

let db;
let tutupDb;
if (process.env.DATABASE_URL) {
  const { Pool } = await import("pg");
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  db = { query: (sql, params = []) => pool.query(sql, params) };
  tutupDb = () => pool.end();
} else {
  const { PGlite } = await import("@electric-sql/pglite");
  const client = new PGlite(".data/pglite");
  await client.waitReady;
  db = { query: (sql, params = []) => client.query(sql, params) };
  tutupDb = () => client.close();
}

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

const URAIAN_JURNAL = [
  "Menyusun rekapitulasi data indikator pembangunan daerah triwulan berjalan.",
  "Mendampingi rapat koordinasi bidang dan mencatat notulen hasil rapat.",
  "Menginput data peserta rapat ke dalam sistem informasi Bapperida.",
  "Membantu penyusunan draf laporan evaluasi kinerja perangkat daerah.",
  "Melakukan penataan arsip dokumen perencanaan tahun sebelumnya.",
  "Membuat desain infografis untuk publikasi program prioritas daerah.",
  "Memverifikasi data usulan musyawarah perencanaan pembangunan.",
  "Menyusun matriks tindak lanjut hasil monitoring kegiatan lapangan.",
];

const OUTPUT_JURNAL = [
  "Dokumen rekap Excel terisi 100%",
  "Notulen rapat dan daftar hadir",
  "Data terinput ke sistem",
  "Draf laporan BAB II",
  "Arsip tertata per bidang",
  "Infografis siap publikasi",
  "Matriks verifikasi data",
  "Matriks tindak lanjut",
];

const jadwal = await q("SELECT hari, mode_kerja FROM pkl_presensi_jadwal");
const hariAktif = new Set(jadwal.filter((r) => r.mode_kerja !== "NONAKTIF").map((r) => r.hari));
const libur = new Set(
  (await q("SELECT to_char(tanggal, 'YYYY-MM-DD') AS tanggal FROM sistem_hari_libur")).map(
    (r) => r.tanggal,
  ),
);
const hariKerja = (date) => hariAktif.has(dayOfWeek(date)) && !libur.has(date);

// Periode peserta bisa diperpanjang agar laporan bulan-bulan awal punya hari kerja.
// Di database produksi ini mengubah tanggal mulai peserta, jadi harus diminta eksplisit:
//   UBAH_MULAI=1 node db/dummy-presensi.mjs
if (process.env.UBAH_MULAI === "1") {
  await q("UPDATE pkl_peserta SET tanggal_mulai = $1::date WHERE tanggal_mulai > $1::date", [MULAI]);
} else {
  const belum = await q(
    "SELECT count(*)::int AS total FROM pkl_peserta WHERE tanggal_mulai > $1::date",
    [MULAI],
  );
  if (belum[0].total > 0) {
    console.log(
      `${belum[0].total} peserta punya tanggal mulai setelah ${MULAI}; bulan sebelum tanggal itu akan kosong. ` +
        "Jalankan dengan UBAH_MULAI=1 kalau tanggal mulainya memang ingin disamakan.",
    );
  }
}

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

// Jurnal harian: satu hari kerja berpresensi bisa punya 1–2 entri jurnal.
const pembimbing = await q(
  "SELECT id, nama FROM app_users WHERE role = 'pembimbing' ORDER BY username LIMIT 1",
);
const pembimbingId = pembimbing[0]?.id ?? null;
const pembimbingNama = pembimbing[0]?.nama ?? null;

const adaJurnal = new Set(
  (await q("SELECT peserta_id, to_char(tanggal, 'YYYY-MM-DD') AS t FROM pkl_presensi_jurnal")).map(
    (r) => `${r.peserta_id}|${r.t}`,
  ),
);
const tanggalPresensi = await q(
  `SELECT peserta_id, to_char(tanggal, 'YYYY-MM-DD') AS t
   FROM pkl_presensi WHERE tanggal BETWEEN $1 AND $2 ORDER BY tanggal`,
  [MULAI, SAMPAI],
);

let dibuatJurnal = 0;
for (const row of tanggalPresensi) {
  const kunci = `${row.peserta_id}|${row.t}`;
  if (adaJurnal.has(kunci)) continue;
  const idNum = [...row.peserta_id].reduce((a, c) => a + c.charCodeAt(0), 0);
  const val = pseudo(idNum, tglAngka(row.t));
  const jumlah = 1 + (val % 2); // 1–2 kegiatan per hari kerja
  for (let k = 0; k < jumlah; k++) {
    const beriFeedback = val % 4 === 0 && pembimbingId;
    await q(
      `INSERT INTO pkl_presensi_jurnal
        (peserta_id, tanggal, jam_mulai, jam_selesai, uraian, output, feedback, feedback_by_user_id, feedback_by_name)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [
        row.peserta_id,
        row.t,
        k === 0 ? "08:00" : "13:00",
        k === 0 ? "12:00" : "15:30",
        URAIAN_JURNAL[(val + k) % URAIAN_JURNAL.length],
        OUTPUT_JURNAL[(val + k) % OUTPUT_JURNAL.length],
        beriFeedback ? "Catatan sudah baik, lengkapi dokumentasi foto kegiatan." : null,
        beriFeedback ? pembimbingId : null,
        beriFeedback ? pembimbingNama : null,
      ],
    );
    dibuatJurnal++;
  }
  adaJurnal.add(kunci);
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
const jurnalPerBulan = await q(
  `SELECT to_char(tanggal, 'YYYY-MM') AS bulan, count(*)::int AS jurnal
   FROM pkl_presensi_jurnal WHERE tanggal BETWEEN $1 AND $2 GROUP BY 1 ORDER BY 1`,
  [MULAI, SAMPAI],
);

console.log(`Rentang: ${MULAI} — ${SAMPAI}`);
console.log(`Presensi baru: ${dibuatPresensi} · Izin baru: ${dibuatIzin} · Jurnal baru: ${dibuatJurnal}`);
console.table(perBulan);
console.table(izinPerBulan);
console.table(jurnalPerBulan);
await tutupDb();
