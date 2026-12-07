import { requirePermission } from "@/lib/auth";
import { getHariEfektif } from "@/lib/geo";
import { getDb } from "@/lib/db";
import { HttpError, ok, withApi } from "@/lib/http";
import { terlambatEfektif } from "@/lib/keterlambatan";
import { labelJenisIzin } from "@/lib/permissions";
import { loadWorkdays, workdaysBetween } from "@/lib/presensi-query";
import {
  datesBetween,
  formatTanggal,
  formatTanggalSingkat,
  monthRange,
  timeToMinutes,
  wibDate,
  wibMinutes,
} from "@/lib/time";

function kodeIzin(jenis: string): "S" | "I" | "D" {
  if (jenis === "SAKIT") return "S";
  if (jenis === "KAMPUS_SEKOLAH") return "D";
  return "I";
}

export async function GET(request: Request) {
  return withApi(async () => {
    const user = await requirePermission(request, "pkl.presensi.laporan.view");
    const db = await getDb();
    const url = new URL(request.url);
    const tab = url.searchParams.get("tab") === "detail" ? "detail" : "rekap";
    const mode = url.searchParams.get("mode") === "rentang" ? "rentang" : "bulanan";
    const now = new Date();
    const bulan = Number(url.searchParams.get("bulan") ?? now.getMonth() + 1);
    const tahun = Number(url.searchParams.get("tahun") ?? now.getFullYear());
    let dari: string;
    let sampai: string;
    if (mode === "bulanan") {
      ({ dari, sampai } = monthRange(bulan, tahun));
    } else {
      dari = url.searchParams.get("dari") ?? wibDate();
      sampai = url.searchParams.get("sampai") ?? dari;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dari) || !/^\d{4}-\d{2}-\d{2}$/.test(sampai)) {
        throw new HttpError(400, "Format tanggal tidak valid.");
      }
      if (dari > sampai) [dari, sampai] = [sampai, dari];
    }
    if (datesBetween(dari, sampai).length > 92) {
      throw new HttpError(400, "Rentang laporan maksimal 92 hari.");
    }

    const nama = (url.searchParams.get("nama") ?? "").trim().toLowerCase();
    const nomorId = (url.searchParams.get("nomorId") ?? "").trim().toLowerCase();
    const sekolah = (url.searchParams.get("sekolah") ?? "").trim().toLowerCase();
    const jurusan = (url.searchParams.get("jurusan") ?? "").trim().toLowerCase();
    const bidang = url.searchParams.get("bidang") ?? "";
    const statusPeserta = url.searchParams.get("statusPeserta") ?? "";

    const params: unknown[] = [];
    const push = (v: unknown) => {
      params.push(v);
      return String(params.length);
    };
    const conds: string[] = [];
    const scopeIdx = push(user.role === "pembimbing" ? user.id : null);
    conds.push(`($${scopeIdx}::uuid IS NULL OR p.pembimbing_user_id = $${scopeIdx})`);
    if (nama) conds.push(`lower(p.nama) LIKE $${push(`%${nama}%`)}`);
    if (nomorId) conds.push(`lower(p.nomor_id) LIKE $${push(`%${nomorId}%`)}`);
    if (sekolah) conds.push(`lower(p.sekolah) LIKE $${push(`%${sekolah}%`)}`);
    if (jurusan) conds.push(`lower(coalesce(p.jurusan,'')) LIKE $${push(`%${jurusan}%`)}`);
    if (bidang) conds.push(`p.bidang_id = $${push(bidang)}::uuid`);
    if (statusPeserta) conds.push(`p.status = $${push(statusPeserta)}`);

    const peserta = await db.query<{
      id: string;
      nama: string;
      nomor_id: string;
      jenis: string;
      sekolah: string;
      jurusan: string | null;
      bidang: string;
      status: string;
      tanggal_mulai: string;
      tanggal_selesai: string;
    }>(
      `SELECT p.id, p.nama, p.nomor_id, p.jenis, p.sekolah, p.jurusan, p.status,
              p.tanggal_mulai::text AS tanggal_mulai, p.tanggal_selesai::text AS tanggal_selesai,
              coalesce(b.nama, '-') AS bidang
       FROM pkl_peserta p LEFT JOIN pkl_bidang b ON b.id = p.bidang_id
       WHERE ${conds.join(" AND ")} ORDER BY p.nama`,
      params,
    );

    const [presensi, izin, info, bidangRows] = await Promise.all([
      db.query<{
        id: string;
        peserta_id: string;
        tanggal: string;
        check_in_at: string | null;
        check_out_at: string | null;
        is_late: boolean;
        verifikasi_status: string;
        source: string;
        status_keterlambatan: string;
        jam_masuk: string | null;
        jam_pulang: string | null;
      }>(
        `SELECT pr.id, pr.peserta_id, to_char(pr.tanggal, 'YYYY-MM-DD') AS tanggal,
                pr.check_in_at::text AS check_in_at, pr.check_out_at::text AS check_out_at,
                pr.is_late, pr.verifikasi_status, pr.source,
                coalesce(k.status_proses, 'BELUM_DIPROSES') AS status_keterlambatan,
                to_char(pr.check_in_at AT TIME ZONE 'Asia/Jakarta', 'HH24:MI') AS jam_masuk,
                to_char(pr.check_out_at AT TIME ZONE 'Asia/Jakarta', 'HH24:MI') AS jam_pulang
         FROM pkl_presensi pr
         LEFT JOIN pkl_presensi_keterlambatan k ON k.presensi_id = pr.id
         WHERE pr.tanggal BETWEEN $1 AND $2`,
        [dari, sampai],
      ),
      db.query<{
        peserta_id: string;
        tanggal: string;
        tanggal_selesai: string;
        jenis: string;
      }>(
        `SELECT i.peserta_id, to_char(i.tanggal, 'YYYY-MM-DD') AS tanggal,
                to_char(i.tanggal_selesai, 'YYYY-MM-DD') AS tanggal_selesai, i.jenis
         FROM pkl_presensi_izin i
         WHERE i.status = 'DISETUJUI' AND i.tanggal <= $1 AND i.tanggal_selesai >= $2`,
        [sampai, dari],
      ),
      loadWorkdays(dari, sampai),
      db.query<{ id: string; nama: string }>("SELECT id, nama FROM pkl_bidang ORDER BY nama"),
    ]);

    const presensiByPeserta = new Map<string, Map<string, (typeof presensi)[number]>>();
    for (const p of presensi) {
      const map = presensiByPeserta.get(p.peserta_id) ?? new Map();
      map.set(p.tanggal, p);
      presensiByPeserta.set(p.peserta_id, map);
    }
    const izinByPeserta = new Map<string, typeof izin>();
    for (const i of izin) {
      const list = izinByPeserta.get(i.peserta_id) ?? [];
      list.push(i);
      izinByPeserta.set(i.peserta_id, list);
    }

    const today = wibDate();
    const hariIni = await getHariEfektif(today);
    const masukDitutup =
      hariIni.libur || wibMinutes(now) >= timeToMinutes(hariIni.jamPulang);
    const tanggalList = info.dates.map((d) => ({
      tanggal: d,
      label: formatTanggalSingkat(d),
      workday: info.workdays.includes(d),
    }));

    let ringkasan = {
      hadir: 0,
      terlambat: 0,
      tidakTerlambat: 0,
      izin: 0,
      tidakMasuk: 0,
      alpha: 0,
      tidakValid: 0,
      manual: 0,
    };

    const rows = peserta.map((p) => {
      const prs = presensiByPeserta.get(p.id) ?? new Map();
      const izinList = izinByPeserta.get(p.id) ?? [];
      const start = p.tanggal_mulai > dari ? p.tanggal_mulai : dari;
      const end = p.tanggal_selesai < sampai ? p.tanggal_selesai : sampai;
      const hariKerja = workdaysBetween(info, start, end);

      const hadir = [...prs.values()].filter((x) => x.check_in_at).length;
      const terlambat = [...prs.values()].filter(
        (x) => x.check_in_at && terlambatEfektif(x.is_late, x.status_keterlambatan),
      ).length;
      const tidakValid = [...prs.values()].filter(
        (x) => x.check_in_at && x.verifikasi_status === "INVALID",
      ).length;
      const manual = [...prs.values()].filter((x) => x.source === "MANUAL").length;

      const izinDates = new Set<string>();
      let tidakMasuk = 0;
      for (const i of izinList) {
        for (const d of hariKerja) {
          if (d >= i.tanggal && d <= i.tanggal_selesai) {
            izinDates.add(d);
            if (["TIDAK_MASUK", "CUTI"].includes(i.jenis)) tidakMasuk++;
          }
        }
      }
      // Hari yang sudah ada presensi masuk dihitung Hadir, bukan Izin (izin setengah hari).
      const izinHari = [...izinDates].filter(
        (d) => !prs.get(d)?.check_in_at,
      ).length;
      // Hari ini dan tanggal mendatang belum dihitung alpha sebelum jam pulang.
      const hariKerjaBerjalan = hariKerja.filter(
        (d) => d < today || (d === today && masukDitutup),
      );
      const alpha = hariKerjaBerjalan.filter(
        (d) => !prs.get(d)?.check_in_at && !izinDates.has(d),
      ).length;
      const persentase = hariKerja.length ? Math.round((hadir / hariKerja.length) * 100) : 0;

      ringkasan.hadir += hadir;
      ringkasan.terlambat += terlambat;
      ringkasan.tidakTerlambat += Math.max(0, hadir - terlambat);
      ringkasan.izin += izinHari;
      ringkasan.tidakMasuk += tidakMasuk;
      ringkasan.alpha += alpha;
      ringkasan.tidakValid += tidakValid;
      ringkasan.manual += manual;

      const sel: Record<
        string,
        {
          kode: string;
          masuk: string | null;
          pulang: string | null;
          presensiId: string | null;
          keterangan: string | null;
        }
      > = {};
      if (tab === "detail") {
        for (const d of info.dates) {
          if (!info.workdays.includes(d)) {
            sel[d] = { kode: "L", masuk: null, pulang: null, presensiId: null, keterangan: "Libur" };
            continue;
          }
          const pr = prs.get(d);
          const izinHariIni = izinList.find((i) => d >= i.tanggal && d <= i.tanggal_selesai);
          if (pr && pr.check_in_at) {
            const terlambat = terlambatEfektif(pr.is_late, pr.status_keterlambatan);
            const keteranganHadir =
              pr.verifikasi_status === "INVALID"
                ? "Presensi tidak valid"
                : terlambat
                  ? "Terlambat"
                  : pr.is_late
                    ? "Hadir (keterlambatan diterima)"
                    : "Hadir";
            sel[d] = {
              kode:
                pr.verifikasi_status === "INVALID" ? "A" : terlambat ? "T" : "H",
              masuk: pr.jam_masuk,
              pulang: pr.jam_pulang,
              presensiId: pr.id,
              keterangan: izinHariIni
                ? `${keteranganHadir} + ${labelJenisIzin(izinHariIni.jenis)}`
                : keteranganHadir,
            };
            continue;
          }
          if (izinHariIni) {
            sel[d] = {
              kode: kodeIzin(izinHariIni.jenis),
              masuk: null,
              pulang: null,
              presensiId: null,
              keterangan: izinHariIni.jenis,
            };
            continue;
          }
          if (d > today || (d === today && !masukDitutup)) {
            sel[d] = { kode: "", masuk: null, pulang: null, presensiId: null, keterangan: null };
            continue;
          }
          sel[d] = {
            kode: "A",
            masuk: null,
            pulang: null,
            presensiId: null,
            keterangan: "Tanpa keterangan",
          };
        }
      }

      return {
        pesertaId: p.id,
        nama: p.nama,
        nomorId: p.nomor_id,
        jenis: p.jenis,
        sekolah: p.sekolah,
        jurusan: p.jurusan,
        bidang: p.bidang,
        statusPeserta: p.status,
        hariKerja: hariKerja.length,
        hadir,
        terlambat,
        tidakTerlambat: Math.max(0, hadir - terlambat),
        izin: izinHari,
        tidakMasuk,
        alpha,
        tidakValid,
        manual,
        persentase,
        sel,
      };
    });

    const periodeLabel =
      mode === "bulanan"
        ? `${formatTanggal(dari)} — ${formatTanggal(sampai)}`
        : `${formatTanggal(dari)} — ${formatTanggal(sampai)}`;

    return ok({
      tab,
      mode,
      bulan,
      tahun,
      dari,
      sampai,
      periodeLabel,
      tanggalList,
      rows,
      ringkasan,
      bidangList: bidangRows,
      scope: user.role === "pembimbing" ? "binaan" : "semua",
      catatanKaki:
        "Presensi bertanda Tidak Valid tetap ditampilkan pada laporan dan tidak dihapus dari data.",
    });
  });
}
