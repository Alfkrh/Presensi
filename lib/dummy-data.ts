import type { Db } from "./db";
import { dayOfWeek, datesBetween, minutesToTime, monthRange, wibDate } from "./time";

const JENIS_IZIN: Array<[string, string]> = [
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

export type DummyResult = {
  bulan: number;
  tahun: number;
  dari: string;
  sampai: string;
  peserta: number;
  presensi: number;
  izin: number;
  jurnal: number;
};

function pseudo(a: number, b: number): number {
  let x = (a * 73856093) ^ (b * 19349663);
  x = x < 0 ? -x : x;
  return x % 1000;
}

const iso = (date: string, time: string) => `${date}T${time}:00+07:00`;
const tglAngka = (date: string) => Number(date.replaceAll("-", ""));

type PesertaRow = {
  id: string;
  mulai: string;
  selesai: string;
};

export async function isiDataDummy(db: Db, bulan: number, tahun: number): Promise<DummyResult> {
  const today = wibDate();
  const { dari, sampai } = monthRange(bulan, tahun);
  const hasil: DummyResult = {
    bulan,
    tahun,
    dari,
    sampai,
    peserta: 0,
    presensi: 0,
    izin: 0,
    jurnal: 0,
  };
  if (dari > today) return hasil;
  const sampaiEfektif = sampai > today ? today : sampai;
  hasil.sampai = sampaiEfektif;

  // Pastikan periode peserta mencakup bulan yang diisi agar laporan tidak alpha.
  await db.query(
    `UPDATE pkl_peserta
     SET tanggal_mulai = LEAST(tanggal_mulai, $1::date),
         tanggal_selesai = GREATEST(tanggal_selesai, $2::date)
     WHERE tanggal_mulai > $1::date OR tanggal_selesai < $2::date`,
    [dari, sampaiEfektif],
  );

  const [jadwal, liburRows, peserta, pembimbing] = await Promise.all([
    db.query<{ hari: number; mode_kerja: string }>("SELECT hari, mode_kerja FROM pkl_presensi_jadwal"),
    db.query<{ t: string }>(
      `SELECT to_char(tanggal, 'YYYY-MM-DD') AS t FROM sistem_hari_libur
       WHERE tanggal BETWEEN $1 AND $2`,
      [dari, sampaiEfektif],
    ),
    db.query<PesertaRow>(
      `SELECT id, to_char(tanggal_mulai, 'YYYY-MM-DD') AS mulai,
              to_char(tanggal_selesai, 'YYYY-MM-DD') AS selesai
       FROM pkl_peserta ORDER BY nomor_id`,
    ),
    db.query<{ id: string; nama: string }>(
      "SELECT id, nama FROM app_users WHERE role = 'pembimbing' ORDER BY username LIMIT 1",
    ),
  ]);

  const hariAktif = new Set(
    jadwal.filter((r) => r.mode_kerja !== "NONAKTIF").map((r) => Number(r.hari)),
  );
  const libur = new Set(liburRows.map((r) => r.t));
  const hariKerja = (date: string) => hariAktif.has(dayOfWeek(date)) && !libur.has(date);

  const [presensiAda, izinAda] = await Promise.all([
    db.query<{ peserta_id: string; t: string }>(
      `SELECT peserta_id, to_char(tanggal, 'YYYY-MM-DD') AS t FROM pkl_presensi
       WHERE tanggal BETWEEN $1 AND $2`,
      [dari, sampaiEfektif],
    ),
    db.query<{ peserta_id: string; dari: string; sampai: string }>(
      `SELECT peserta_id, to_char(tanggal, 'YYYY-MM-DD') AS dari,
              to_char(tanggal_selesai, 'YYYY-MM-DD') AS sampai
       FROM pkl_presensi_izin
       WHERE status = 'DISETUJUI' AND tanggal <= $1 AND tanggal_selesai >= $2`,
      [sampaiEfektif, dari],
    ),
  ]);

  const adaPresensi = new Set(presensiAda.map((r) => `${r.peserta_id}|${r.t}`));
  const izinByPeserta = new Map<string, Array<[string, string]>>();
  for (const i of izinAda) {
    const list = izinByPeserta.get(i.peserta_id) ?? [];
    list.push([i.dari, i.sampai]);
    izinByPeserta.set(i.peserta_id, list);
  }
  const sudahIzin = (pesertaId: string, date: string) =>
    (izinByPeserta.get(pesertaId) ?? []).some(([a, b]) => date >= a && date <= b);

  hasil.peserta = peserta.length;
  const pembimbingId = pembimbing[0]?.id ?? null;
  const pembimbingNama = pembimbing[0]?.nama ?? null;

  for (let i = 0; i < peserta.length; i++) {
    const p = peserta[i];
    const from = p.mulai > dari ? p.mulai : dari;
    const to = p.selesai < sampaiEfektif ? p.selesai : sampaiEfektif;
    for (const tanggal of datesBetween(from, to)) {
      if (!hariKerja(tanggal)) continue;
      if (adaPresensi.has(`${p.id}|${tanggal}`)) continue;
      if (sudahIzin(p.id, tanggal)) continue;

      const val = pseudo(i + 1, tglAngka(tanggal));
      if (val < 80) continue; // alpha tanpa keterangan

      if (val < 200) {
        const [jenis, alasan] = JENIS_IZIN[val % JENIS_IZIN.length];
        await db.query(
          `INSERT INTO pkl_presensi_izin
            (peserta_id, tanggal, tanggal_selesai, jenis, status, metode_saat_diajukan, alasan,
             catatan_approval, diubah_by_name, updated_at)
           VALUES ($1,$2,$2,$3,'DISETUJUI','PERLU_PERSETUJUAN',$4,'Disetujui oleh admin PKL.','Admin PKL',$5::timestamptz)`,
          [p.id, tanggal, jenis, alasan, iso(tanggal, "08:00")],
        );
        const list = izinByPeserta.get(p.id) ?? [];
        list.push([tanggal, tanggal]);
        izinByPeserta.set(p.id, list);
        hasil.izin++;
        continue;
      }

      const menitMasuk = 430 + (val % 60); // 07:10 – 08:09
      const late = menitMasuk > 450;
      const jamMasuk = minutesToTime(menitMasuk);
      const adaPulang = val % 4 !== 0; // sebagian lupa presensi pulang
      const jamPulang = minutesToTime(960 + (val % 35)); // 16:00 – 16:34
      const verifikasi = val % 37 === 0 ? "INVALID" : "VERIFIED";
      const id = crypto.randomUUID();

      await db.query(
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
      hasil.presensi++;

      if (late) {
        const diterima = val % 8 === 0;
        await db.query(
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

  // Jurnal harian: 1–2 kegiatan untuk setiap hari kerja yang punya presensi.
  const [presensiHari, jurnalAda] = await Promise.all([
    db.query<{ peserta_id: string; t: string }>(
      `SELECT peserta_id, to_char(tanggal, 'YYYY-MM-DD') AS t FROM pkl_presensi
       WHERE tanggal BETWEEN $1 AND $2 ORDER BY tanggal`,
      [dari, sampaiEfektif],
    ),
    db.query<{ peserta_id: string; t: string }>(
      `SELECT peserta_id, to_char(tanggal, 'YYYY-MM-DD') AS t FROM pkl_presensi_jurnal
       WHERE tanggal BETWEEN $1 AND $2`,
      [dari, sampaiEfektif],
    ),
  ]);

  const adaJurnal = new Set(jurnalAda.map((r) => `${r.peserta_id}|${r.t}`));
  for (const row of presensiHari) {
    if (adaJurnal.has(`${row.peserta_id}|${row.t}`)) continue;
    const idNum = [...row.peserta_id].reduce((a, c) => a + c.charCodeAt(0), 0);
    const val = pseudo(idNum, tglAngka(row.t));
    const jumlah = 1 + (val % 2);
    for (let k = 0; k < jumlah; k++) {
      const beriFeedback = val % 4 === 0 && pembimbingId !== null;
      await db.query(
        `INSERT INTO pkl_presensi_jurnal
          (peserta_id, tanggal, jam_mulai, jam_selesai, uraian, output, feedback,
           feedback_by_user_id, feedback_by_name)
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
      hasil.jurnal++;
    }
    adaJurnal.add(`${row.peserta_id}|${row.t}`);
  }

  return hasil;
}
