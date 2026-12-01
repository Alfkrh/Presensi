import type { Db } from "../lib/db";
import { hashPassword } from "../lib/password";
import { addDays, dayOfWeek as weekdayOf, wibDate, datesBetween, minutesToTime } from "../lib/time";
import { JENIS_IZIN } from "../lib/permissions";

type PesertaSeed = {
  nomorId: string;
  nama: string;
  jenis: "PKL" | "MAGANG";
  sekolah: string;
  jurusan: string | null;
  bidang: number;
  pembimbing: boolean;
  status: "AKTIF" | "SELESAI";
  mulaiOffset: number;
  selesaiOffset: number;
};

const BIDANG = [
  "Perencanaan, Pengendalian dan Evaluasi Pembangunan Daerah",
  "Riset dan Inovasi Daerah",
  "Pemerintahan dan Pembangunan Manusia",
  "Ekonomi dan Sumber Daya Alam",
  "Infrastruktur dan Kewilayahan",
  "Sekretariat",
];

const PESERTA: PesertaSeed[] = [
  ["PKL-2026-001", "Aditya Pratama", "PKL", "SMKN 1 Cibinong", "Rekayasa Perangkat Lunak", 1, true, "AKTIF"],
  ["PKL-2026-002", "Siti Nurhaliza", "PKL", "SMKN 1 Bogor", "Akuntansi dan Keuangan Lembaga", 2, true, "AKTIF"],
  ["PKL-2026-003", "Muhammad Rizky Saputra", "PKL", "SMK Taruna Terpadu 1", "Teknik Komputer dan Jaringan", 1, true, "AKTIF"],
  ["MGG-2026-004", "Nadia Putri Rahmawati", "MAGANG", "IPB University", "Statistika dan Sains Data", 2, true, "AKTIF"],
  ["MGG-2026-005", "Bagas Saputra", "MAGANG", "Universitas Pakuan", "Ilmu Komputer", 1, true, "AKTIF"],
  ["PKL-2026-006", "Dinda Ayu Lestari", "PKL", "SMKN 2 Cibinong", "Manajemen Perkantoran", 6, true, "AKTIF"],
  ["MGG-2026-007", "Fajar Nugroho", "MAGANG", "Universitas Indonesia", "Perencanaan Wilayah dan Kota", 1, false, "AKTIF"],
  ["PKL-2026-008", "Rani Anggraini", "PKL", "SMK Insan Kamil", "Desain Komunikasi Visual", 2, false, "AKTIF"],
  ["MGG-2026-009", "Yusuf Maulana", "MAGANG", "Institut Teknologi Bandung", "Teknik Geodesi", 5, false, "AKTIF"],
  ["PKL-2026-010", "Citra Maharani", "PKL", "SMKN 1 Leuwiliang", "Akuntansi", 4, false, "AKTIF"],
  ["PKL-2025-011", "Dimas Prasetyo", "PKL", "SMK Bina Mandiri", "Teknik Komputer dan Jaringan", 6, false, "SELESAI"],
  ["MGG-2026-012", "Laila Ramadhani", "MAGANG", "Universitas Negeri Jakarta", "Manajemen", 3, false, "AKTIF"],
].map(
  ([
    nomorId,
    nama,
    jenis,
    sekolah,
    jurusan,
    bidang,
    pembimbing,
    status,
  ]) => ({
    nomorId: nomorId as string,
    nama: nama as string,
    jenis: jenis as PesertaSeed["jenis"],
    sekolah: sekolah as string,
    jurusan: jurusan as string | null,
    bidang: bidang as number,
    pembimbing: pembimbing as boolean,
    status: status as PesertaSeed["status"],
    mulaiOffset: status === "SELESAI" ? -200 : -75,
    selesaiOffset: status === "SELESAI" ? -30 : 65,
  }),
);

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

function pseudo(a: number, b: number): number {
  let x = (a * 73856093) ^ (b * 19349663);
  x = x < 0 ? -x : x;
  return x % 1000;
}

function iso(date: string, time: string): string {
  return `${date}T${time.slice(0, 5)}:00+07:00`;
}

  async function writeFoto(db: Db, file: string, label: string, nama: string, jam: string) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="360" viewBox="0 0 480 360">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#0f766e"/><stop offset="1" stop-color="#134e4a"/>
  </linearGradient></defs>
  <rect width="480" height="360" fill="url(#g)"/>
  <circle cx="240" cy="140" r="62" fill="#ccfbf1" opacity="0.9"/>
  <circle cx="240" cy="118" r="30" fill="#0f766e"/>
  <path d="M180 205c12-32 38-48 60-48s48 16 60 48z" fill="#0f766e"/>
  <text x="240" y="252" text-anchor="middle" font-family="Arial" font-size="20" fill="#ffffff">${nama}</text>
  <text x="240" y="282" text-anchor="middle" font-family="Arial" font-size="15" fill="#99f6e4">${label} &middot; ${jam} WIB</text>
  <text x="240" y="330" text-anchor="middle" font-family="Arial" font-size="12" fill="#5eead4">Foto contoh data seed &mdash; G-Apps Bapperida</text>
</svg>`;
    await db.query(
      `INSERT INTO pkl_uploaded_files (path, content_type, data_base64)
     VALUES ($1, 'image/svg+xml', $2)
     ON CONFLICT (path) DO NOTHING`,
      [`presensi/${file}`, Buffer.from(svg, "utf8").toString("base64")],
    );
  }

  export async function seedDatabase(db: Db): Promise<void> {
    const today = wibDate();

    const bidangIds: string[] = [];
    for (const nama of BIDANG) {
      const row = await db.query<{ id: string }>(
        "INSERT INTO pkl_bidang (nama) VALUES ($1) RETURNING id",
        [nama],
      );
      bidangIds.push(row[0].id);
    }

    const users: Array<{ id: string; username: string; nama: string; role: string }> = [];
    const userSeed = [
      { username: "superadmin", nama: "Superadmin G-Apps", role: "gapps_admin", pw: "Gapps#2026" },
      { username: "admin.pkl", nama: "Rina Marlina, S.Kom", role: "pkl.admin", pw: "Admin#2026" },
      { username: "pembimbing", nama: "Drs. Agus Setiawan, M.Si", role: "pembimbing", pw: "Bimbing#2026" },
      { username: "operator", nama: "Yudi Hartono, S.E.", role: "operator", pw: "Operator#2026" },
    ];
    for (const u of userSeed) {
      const rows = await db.query<{ id: string; username: string; nama: string; role: string }>(
        "INSERT INTO app_users (username, password_hash, nama, role) VALUES ($1, $2, $3, $4) RETURNING id, username, nama, role",
        [u.username, hashPassword(u.pw), u.nama, u.role],
      );
      users.push(rows[0]);
    }
    const admin = users.find((u) => u.username === "admin.pkl")!;
    const pembimbing = users.find((u) => u.username === "pembimbing")!;

    const pesertaIds = new Map<string, string>();
    for (const p of PESERTA) {
      const rows = await db.query<{ id: string }>(
        `INSERT INTO pkl_peserta
        (nomor_id, nama, jenis, sekolah, jurusan, bidang_id, pembimbing_user_id, tanggal_mulai, tanggal_selesai, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id`,
        [
          p.nomorId,
          p.nama,
          p.jenis,
          p.sekolah,
          p.jurusan,
          bidangIds[p.bidang - 1],
          p.pembimbing ? pembimbing.id : null,
          addDays(today, p.mulaiOffset),
          addDays(today, p.selesaiOffset),
          p.status,
        ],
      );
      pesertaIds.set(p.nomorId, rows[0].id);
    }

    // Akun portal peserta: username = Nomor ID PKL/Magang
    for (const [nomorId, nama] of [
      ["PKL-2026-001", "Aditya Pratama"],
      ["MGG-2026-004", "Nadia Putri Rahmawati"],
    ] as const) {
      await db.query(
        "INSERT INTO app_users (username, password_hash, nama, role, peserta_id) VALUES ($1,$2,$3,'peserta',$4)",
        [nomorId, hashPassword("Peserta#2026"), nama, pesertaIds.get(nomorId)],
      );
    }

    // Jadwal default: Senin-Kamis WFO 07:30-16:00, Jumat WFH 07:30-16:30, Sabtu/Minggu NONAKTIF
    const jadwalSeed: Array<[number, string, string, string]> = [
      [0, "NONAKTIF", "07:30", "16:00"],
      [1, "WFO", "07:30", "16:00"],
      [2, "WFO", "07:30", "16:00"],
      [3, "WFO", "07:30", "16:00"],
      [4, "WFO", "07:30", "16:00"],
      [5, "WFH", "07:30", "16:30"],
      [6, "NONAKTIF", "07:30", "16:00"],
    ];
    for (const [hari, mode, masuk, pulang] of jadwalSeed) {
      await db.query(
        `INSERT INTO pkl_presensi_jadwal (hari, mode_kerja, jam_masuk, jam_pulang, toleransi_menit, is_active)
       VALUES ($1,$2,$3,$4,0,TRUE)`,
        [hari, mode, masuk, pulang],
      );
    }

    // Approval default per jenis izin
    for (const jenis of JENIS_IZIN) {
      const otomatis = jenis.kode === "DARURAT" || jenis.kode === "IZIN_KELUAR";
      await db.query(
        `INSERT INTO pkl_presensi_approval (jenis, metode, diubah_by_name, diubah_by_user_id, updated_at)
       VALUES ($1,$2,$3,$4, now())`,
        [jenis.kode, otomatis ? "OTOMATIS" : "PERLU_PERSETUJUAN", admin.nama, admin.id],
      );
    }

    await db.query(
      `INSERT INTO pkl_presensi_lokasi (nama_lokasi, alamat, latitude, longitude, radius_meter, is_active)
     VALUES ($1,$2,$3,$4,$5,TRUE)`,
      [
        "Kantor BAPPERIDA Kabupaten Bogor",
        "Komplek Perkantoran Pemerintah Kabupaten Bogor, Cibinong",
        -6.4861,
        106.8534,
        200,
      ],
    );

    // Presensi & izin
    const pesertaRows = await db.query<{
      id: string;
      nomor_id: string;
      nama: string;
      tanggal_mulai: string;
      tanggal_selesai: string;
      status: string;
    }>("SELECT id, nomor_id, nama, tanggal_mulai::text, tanggal_selesai::text, status FROM pkl_peserta ORDER BY nomor_id");

    const liburSet = new Set(
      (
        await db.query<{ tanggal: string }>(
          "SELECT to_char(tanggal, 'YYYY-MM-DD') AS tanggal FROM sistem_hari_libur",
        )
      ).map((r) => r.tanggal),
    );

    const hariKerja = (date: string) => {
      const dow = weekdayOf(date);
      const mode = jadwalSeed[dow][1];
      return mode !== "NONAKTIF" && !liburSet.has(date);
    };

    const createIzin = async (opts: {
      pesertaId: string;
      tanggal: string;
      sampai?: string;
      jenis: string;
      status: "PENDING" | "DISETUJUI" | "DITOLAK";
      alasan: string;
      catatan?: string | null;
    }) => {
      await db.query(
        `INSERT INTO pkl_presensi_izin
        (peserta_id, tanggal, tanggal_selesai, jenis, status, metode_saat_diajukan, alasan,
         catatan_approval, approved_by_user_id, diubah_by_user_id, diubah_by_name, updated_at)
       VALUES ($1,$2,$3,$4,$5,'PERLU_PERSETUJUAN',$6,$7,$8,$9,$10, now())`,
        [
          opts.pesertaId,
          opts.tanggal,
          opts.sampai ?? opts.tanggal,
          opts.jenis,
          opts.status,
          opts.alasan,
          opts.catatan ?? null,
          opts.status === "DISETUJUI" ? admin.id : null,
          opts.status === "PENDING" ? null : admin.id,
          opts.status === "PENDING" ? null : admin.nama,
        ],
      );
    };

    // Data hari ini (skenario demo)
    const now = new Date();
    const todaySkenario: Array<{
      nomor: string;
      checkIn?: string;
      leave?: string;
      kembali?: string;
      checkOut?: string;
      late?: boolean;
      menit?: number;
      invalid?: boolean;
      manual?: boolean;
      manualAlasan?: string;
      keterlambatan?: "BELUM_DIPROSES" | "DITERIMA_DENGAN_ALASAN";
    }> = [
        { nomor: "PKL-2026-001", checkIn: "07:18", leave: "10:05", kembali: "10:35" },
        { nomor: "PKL-2026-002", checkIn: "07:44", late: true, menit: 14, keterlambatan: "BELUM_DIPROSES" },
        { nomor: "PKL-2026-003", checkIn: "07:26", leave: "11:15" },
        { nomor: "MGG-2026-004", checkIn: "08:10", late: true, menit: 40, invalid: true, keterlambatan: "BELUM_DIPROSES" },
        { nomor: "MGG-2026-005", checkIn: "07:35" },
        { nomor: "MGG-2026-007", checkIn: "07:30", manual: true, manualAlasan: "Ponsel peserta rusak, presensi dicatat operator" },
      ];

    for (const s of todaySkenario) {
      const pesertaId = pesertaIds.get(s.nomor)!;
      const pid = crypto.randomUUID();
      const fotoIn = `${pid}-in.svg`;
      await writeFoto(db, fotoIn, "CHECK_IN", pesertaRows.find((p) => p.id === pesertaId)!.nama, s.checkIn!);
      await db.query(
        `INSERT INTO pkl_presensi
        (id, peserta_id, tanggal, check_in_at, check_in_lat, check_in_lng, check_in_jarak, check_in_dalam_radius,
         check_in_foto_url, leave_out_at, return_at, is_late, menit_terlambat, verifikasi_status,
         verified_by_user_id, verified_catatan, is_manual, manual_alasan, manual_by_user_id, source)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20)`,
        [
          pid,
          pesertaId,
          today,
          iso(today, s.checkIn!),
          s.manual ? null : -6.4863,
          s.manual ? null : 106.8537,
          s.manual ? null : 38,
          s.manual ? null : true,
          s.manual ? null : `presensi/${fotoIn}`,
          s.leave ? iso(today, s.leave) : null,
          s.kembali ? iso(today, s.kembali) : null,
          s.late ?? false,
          s.menit ?? 0,
          s.invalid ? "INVALID" : "PENDING",
          s.invalid ? admin.id : null,
          s.invalid ? "Foto tidak sesuai wajah peserta, wajib konfirmasi ulang." : null,
          s.manual ?? false,
          s.manualAlasan ?? null,
          s.manual ? admin.id : null,
          s.manual ? "MANUAL" : "APP",
        ],
      );
      if (s.keterlambatan) {
        await db.query(
          `INSERT INTO pkl_presensi_keterlambatan
          (presensi_id, menit_terlambat, status_proses, alasan_keterlambatan)
         VALUES ($1,$2,$3,$4)`,
          [
            pid,
            s.menit ?? 0,
            s.keterlambatan,
            s.keterlambatan === "DITERIMA_DENGAN_ALASAN" ? "Kendala transportasi umum" : null,
          ],
        );
      }
    }

    await createIzin({
      pesertaId: pesertaIds.get("MGG-2026-009")!,
      tanggal: today,
      jenis: "SAKIT",
      status: "DISETUJUI",
      alasan: "Demam dan sakit tenggorokan, disarankan istirahat oleh dokter.",
      catatan: "Disetujui, surat dokter sudah diterima.",
    });
    await createIzin({
      pesertaId: pesertaIds.get("PKL-2026-006")!,
      tanggal: today,
      sampai: addDays(today, 1),
      jenis: "KAMPUS_SEKOLAH",
      status: "PENDING",
      alasan: "Mengikuti ujian akhir semester di sekolah.",
    });
    await createIzin({
      pesertaId: pesertaIds.get("PKL-2026-010")!,
      tanggal: addDays(today, 2),
      sampai: addDays(today, 3),
      jenis: "CUTI",
      status: "PENDING",
      alasan: "Acara keluarga di luar kota.",
    });
    await createIzin({
      pesertaId: pesertaIds.get("PKL-2026-008")!,
      tanggal: addDays(today, -3),
      jenis: "PRIBADI",
      status: "DITOLAK",
      alasan: "Mengurus keperluan pribadi.",
      catatan: "Ditolak karena bertepatan dengan jadwal pendampingan bidang.",
    });

    // Jurnal hari ini
    const jurnalHariIni: Array<[string, string, string, string, string]> = [
      ["PKL-2026-001", "08:00", "11:30", "Menyusun matriks evaluasi capaian pembangunan daerah.", "Matriks evaluasi 12 indikator"],
      ["PKL-2026-001", "13:00", "15:45", "Merapikan arsip dokumen perencanaan bidang.", "Arsip 3 boks tertata"],
      ["PKL-2026-002", "08:15", "12:00", "Merekap data realisasi anggaran per bidang.", "Rekap anggaran selesai"],
      ["MGG-2026-005", "09:00", "16:00", "Membuat purwarupa dasbor indikator daerah.", "Purwarupa dasbor"],
    ];
    for (const [nomor, mulai, selesai, uraian, output] of jurnalHariIni) {
      await db.query(
        `INSERT INTO pkl_presensi_jurnal (peserta_id, tanggal, jam_mulai, jam_selesai, uraian, output)
       VALUES ($1,$2,$3,$4,$5,$6)`,
        [pesertaIds.get(nomor), today, mulai, selesai, uraian, output],
      );
    }

    // Riwayat 40 hari ke belakang
    const range = datesBetween(addDays(today, -40), addDays(today, -1));
    for (const date of range) {
      if (!hariKerja(date)) continue;
      for (let i = 0; i < pesertaRows.length; i++) {
        const p = pesertaRows[i];
        if (p.status !== "AKTIF") continue;
        if (date < p.tanggal_mulai || date > p.tanggal_selesai) continue;

        const seedVal = pseudo(i + 1, Number(date.replaceAll("-", "")));
        if (seedVal < 45) continue; // alpha tanpa keterangan
        if (seedVal < 105) {
          const jenis = ["SAKIT", "TIDAK_MASUK", "CUTI", "KAMPUS_SEKOLAH", "PRIBADI"][seedVal % 5];
          await createIzin({
            pesertaId: p.id,
            tanggal: date,
            jenis,
            status: "DISETUJUI",
            alasan: "Keperluan yang sudah disampaikan kepada pembimbing lapangan.",
            catatan: "Disetujui oleh admin PKL.",
          });
          continue;
        }

        const menitMasuk = 440 + (seedVal % 45);
        const late = menitMasuk > 450;
        const pid = crypto.randomUUID();
        const jamMasuk = minutesToTime(menitMasuk);
        let fotoIn: string | null = null;
        if (date >= addDays(today, -9)) {
          fotoIn = `${pid}-in.svg`;
          await writeFoto(db, fotoIn, "CHECK_IN", p.nama, jamMasuk);
        }
        const adaPulang = seedVal % 3 !== 0;
        const jamPulang = minutesToTime(960 + (seedVal % 30));
        const verifikasi = seedVal % 29 === 0 ? "INVALID" : seedVal % 7 === 0 ? "VERIFIED" : "PENDING";

        await db.query(
          `INSERT INTO pkl_presensi
          (id, peserta_id, tanggal, check_in_at, check_in_lat, check_in_lng, check_in_jarak, check_in_dalam_radius,
           check_in_foto_url, check_out_at, check_out_lat, check_out_lng, check_out_jarak, check_out_dalam_radius,
           is_late, menit_terlambat, verifikasi_status)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)`,
          [
            pid,
            p.id,
            date,
            iso(date, jamMasuk),
            -6.4863,
            106.8537,
            20 + (seedVal % 60),
            true,
            fotoIn ? `presensi/${fotoIn}` : null,
            adaPulang ? iso(date, jamPulang) : null,
            adaPulang ? -6.4862 : null,
            adaPulang ? 106.8535 : null,
            adaPulang ? 25 + (seedVal % 50) : null,
            adaPulang ? true : null,
            late,
            late ? menitMasuk - 450 : 0,
            verifikasi,
          ],
        );

        if (late) {
          const status = seedVal % 9 === 0 ? "DITERIMA_DENGAN_ALASAN" : "BELUM_DIPROSES";
          await db.query(
            `INSERT INTO pkl_presensi_keterlambatan
            (presensi_id, menit_terlambat, status_proses, alasan_keterlambatan, catatan_admin,
             diproses_by_user_id, diproses_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7)`,
            [
              pid,
              menitMasuk - 450,
              status,
              status === "DITERIMA_DENGAN_ALASAN" ? "Kendala transportasi umum" : null,
              status === "DITERIMA_DENGAN_ALASAN" ? "Diterima, peserta sudah memberi kabar." : null,
              status === "DITERIMA_DENGAN_ALASAN" ? admin.id : null,
              status === "DITERIMA_DENGAN_ALASAN" ? iso(date, "09:00") : null,
            ],
          );
        }

        if (seedVal % 10 < 7) {
          const n = 1 + (seedVal % 2);
          for (let k = 0; k < n; k++) {
            await db.query(
              `INSERT INTO pkl_presensi_jurnal
              (peserta_id, tanggal, jam_mulai, jam_selesai, uraian, output, feedback, feedback_by_user_id, feedback_by_name)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
              [
                p.id,
                date,
                k === 0 ? "08:00" : "13:00",
                k === 0 ? "12:00" : "15:30",
                URAIAN_JURNAL[(seedVal + k) % URAIAN_JURNAL.length],
                OUTPUT_JURNAL[(seedVal + k) % OUTPUT_JURNAL.length],
                seedVal % 4 === 0 ? "Catatan sudah baik, lengkapi dokumentasi foto kegiatan." : null,
                seedVal % 4 === 0 ? pembimbing.id : null,
                seedVal % 4 === 0 ? pembimbing.nama : null,
              ],
            );
          }
        }
      }
    }

    await db.query(
      `INSERT INTO pkl_presensi_audit_log (aksi, deskripsi, user_id, user_name, data_lama, data_baru, ip_address, created_at)
     VALUES
      ('JADWAL_UBAH','Jadwal default presensi PKL & Magang diinisialisasi sistem.',$1,$2,NULL,$3,'127.0.0.1',$4),
      ('APPROVAL_UBAH','Metode approval 11 jenis izin diinisialisasi sistem.',$1,$2,NULL,$3,'127.0.0.1',$4)`,
      [
        admin.id,
        admin.nama,
        JSON.stringify({ jumlah_kategori: JENIS_IZIN.length }),
        iso(today, "07:00"),
      ],
    );
  }
