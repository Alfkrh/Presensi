import { NextRequest } from "next/server";
import { requirePermission } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { HttpError, ok, withApi } from "@/lib/http";
import { buatNomorId } from "@/lib/nomor-id";
import { hashPassword } from "@/lib/password";
import { addDays, wibDate } from "@/lib/time";
import { saveDataUrl } from "@/lib/uploads";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type PesertaRow = {
  id: string;
  nomor_id: string;
  nama: string;
  jenis: string;
  sekolah: string;
  jurusan: string | null;
  bidang: string;
  bidang_id: string | null;
  status: string;
  foto_url: string | null;
  surat_url: string | null;
  nohp: string | null;
  email: string | null;
  alamat: string | null;
  mulai: string;
  selesai: string;
  user_id: string | null;
};

function toApi(r: PesertaRow) {
  return {
    id: r.id,
    nomorId: r.nomor_id,
    nama: r.nama,
    jenis: r.jenis,
    sekolah: r.sekolah,
    jurusan: r.jurusan,
    bidang: r.bidang,
    bidangId: r.bidang_id,
    status: r.status,
    fotoUrl: r.foto_url,
    suratUrl: r.surat_url,
    nohp: r.nohp,
    email: r.email,
    alamat: r.alamat,
    tanggalMulai: r.mulai,
    tanggalSelesai: r.selesai,
    userId: r.user_id,
  };
}

function str(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

const STATUSES = ["AKTIF", "TIDAK_AKTIF", "SELESAI"];

export async function GET(request: NextRequest) {
  return withApi(async () => {
    const user = await requirePermission(request, "pkl.presensi.view");
    const db = await getDb();
    const url = new URL(request.url);
    const q = (url.searchParams.get("q") ?? "").trim().toLowerCase();
    const status = url.searchParams.get("status") ?? "";
    const jenis = url.searchParams.get("jenis") ?? "";
    const limit = Math.min(Math.max(Number(url.searchParams.get("limit") ?? 50), 1), 200);
    const offset = Math.max(Number(url.searchParams.get("offset") ?? 0), 0);
    const scope = user.role === "pembimbing" ? user.id : null;

    const filter = `($1 = '' OR lower(p.nama) LIKE $2 OR lower(p.nomor_id) LIKE $2)
      AND ($3 = '' OR p.status = $3)
      AND ($4 = '' OR p.jenis = $4)
      AND ($5::uuid IS NULL OR p.pembimbing_user_id = $5)`;

    const countRows = await db.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM pkl_peserta p WHERE ${filter}`,
      [q, `%${q}%`, status, jenis, scope],
    );

    const rows = await db.query<PesertaRow>(
      `SELECT p.id, p.nomor_id, p.nama, p.jenis, p.sekolah, p.jurusan,
              coalesce(b.nama, '-') AS bidang, p.bidang_id, p.status,
              p.foto_url, p.surat_url, p.nohp, p.email, p.alamat,
              p.tanggal_mulai::text AS mulai, p.tanggal_selesai::text AS selesai,
              (SELECT u.id FROM app_users u WHERE u.peserta_id = p.id AND u.role = 'peserta' LIMIT 1) AS user_id
       FROM pkl_peserta p
       LEFT JOIN pkl_bidang b ON b.id = p.bidang_id
       WHERE ${filter}
       ORDER BY p.nama
       LIMIT $6 OFFSET $7`,
      [q, `%${q}%`, status, jenis, scope, limit, offset],
    );

    return ok({ total: countRows[0]?.n ?? 0, data: rows.map(toApi) });
  });
}

export async function POST(request: NextRequest) {
  return withApi(async () => {
    await requirePermission(request, "pkl.peserta.manage");
    const db = await getDb();
    const body = await request.json().catch(() => ({}));

    const nama = str(body.nama);
    const jenis = str(body.jenis).toUpperCase();
    const sekolah = str(body.sekolah);
    const jurusan = str(body.jurusan) || null;
    const bidangId = str(body.bidangId);
    const nohp = str(body.nohp) || null;
    const email = str(body.email) || null;
    const alamat = str(body.alamat) || null;
    const status = str(body.status).toUpperCase() || "AKTIF";
    const password = str(body.password) || "Peserta#2026";

    if (!["PKL", "MAGANG"].includes(jenis)) {
      throw new HttpError(400, "Jenis peserta harus PKL atau MAGANG.");
    }
    // Nomor ID dibuat otomatis bila admin tidak mengisinya sendiri.
    const nomorId = str(body.nomorId).toUpperCase() || (await buatNomorId(db, jenis));

    if (!nama || !sekolah || !bidangId) {
      throw new HttpError(400, "Nama, sekolah, dan bidang wajib diisi.");
    }
    if (!STATUSES.includes(status)) {
      throw new HttpError(400, "Status peserta tidak valid.");
    }
    if (!UUID_RE.test(bidangId)) {
      throw new HttpError(400, "Bidang penempatan tidak valid.");
    }
    if (password.length < 6) {
      throw new HttpError(400, "Kata sandi minimal 6 karakter.");
    }

    const dup = await db.query<{ n: number }>(
      "SELECT count(*)::int AS n FROM pkl_peserta WHERE upper(nomor_id) = $1",
      [nomorId],
    );
    if (Number(dup[0]?.n ?? 0) > 0) {
      throw new HttpError(409, `Nomor ID ${nomorId} sudah dipakai peserta lain.`);
    }
    const dupUser = await db.query<{ n: number }>(
      "SELECT count(*)::int AS n FROM app_users WHERE lower(username) = lower($1)",
      [nomorId],
    );
    if (Number(dupUser[0]?.n ?? 0) > 0) {
      throw new HttpError(409, `Nomor ID ${nomorId} sudah terdaftar sebagai akun.`);
    }

    const mulai = str(body.tanggalMulai) || wibDate();
    const selesai = str(body.tanggalSelesai) || addDays(mulai, 90);
    if (selesai < mulai) {
      throw new HttpError(400, "Tanggal selesai tidak boleh sebelum tanggal mulai.");
    }

    const suratData = str(body.surat);
    if (!suratData) {
      throw new HttpError(400, "Surat PKL/Magang wajib diunggah (JPG/PNG/PDF maksimal 6 MB).");
    }

    const slug = nomorId.replace(/[^A-Za-z0-9]/g, "_");
    const fotoUrl = str(body.foto) ? await saveDataUrl(str(body.foto), "presensi", `${slug}-foto`) : null;
    const suratUrl = await saveDataUrl(suratData, "surat", `${slug}-surat`);

    const inserted = await db.query<{ id: string }>(
      `INSERT INTO pkl_peserta
        (nomor_id, nama, jenis, sekolah, jurusan, bidang_id, nohp, email, alamat, status,
         foto_url, surat_url, tanggal_mulai, tanggal_selesai)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
       RETURNING id`,
      [nomorId, nama, jenis, sekolah, jurusan, bidangId, nohp, email, alamat, status,
       fotoUrl, suratUrl, mulai, selesai],
    );
    const pesertaId = inserted[0].id;

    await db.query(
      `INSERT INTO app_users (username, password_hash, nama, role, peserta_id, aktif)
       VALUES ($1,$2,$3,'peserta',$4,$5)`,
      [nomorId, hashPassword(password), nama, pesertaId, status === "AKTIF"],
    );

    return ok({ ok: true, id: pesertaId, nomorId });
  });
}

export async function PATCH(request: NextRequest) {
  return withApi(async () => {
    await requirePermission(request, "pkl.peserta.manage");
    const db = await getDb();
    const body = await request.json().catch(() => ({}));
    const id = str(body.id);
    if (!UUID_RE.test(id)) throw new HttpError(400, "ID peserta tidak valid.");

    const existing = await db.query<{
      id: string;
      nomor_id: string;
      nama: string;
      status: string;
      surat_url: string | null;
    }>(
      "SELECT id, nomor_id, nama, status, surat_url FROM pkl_peserta WHERE id = $1",
      [id],
    );
    const old = existing[0];
    if (!old) throw new HttpError(404, "Peserta tidak ditemukan.");

    const nama = str(body.nama) || old.nama;
    const nomorId = (str(body.nomorId) || old.nomor_id).toUpperCase();
    const jenis = str(body.jenis).toUpperCase();
    const sekolah = str(body.sekolah);
    const jurusan = str(body.jurusan) || null;
    const bidangId = str(body.bidangId);
    const nohp = str(body.nohp) || null;
    const email = str(body.email) || null;
    const alamat = str(body.alamat) || null;
    const status = (str(body.status) || old.status).toUpperCase();

    if (!["PKL", "MAGANG"].includes(jenis)) throw new HttpError(400, "Jenis peserta tidak valid.");
    if (!STATUSES.includes(status)) throw new HttpError(400, "Status peserta tidak valid.");
    if (!sekolah) throw new HttpError(400, "Sekolah/universitas wajib diisi.");
    if (!UUID_RE.test(bidangId)) throw new HttpError(400, "Bidang penempatan tidak valid.");

    if (nomorId !== old.nomor_id) {
      const dup = await db.query<{ n: number }>(
        "SELECT count(*)::int AS n FROM pkl_peserta WHERE upper(nomor_id) = $1 AND id <> $2",
        [nomorId, id],
      );
      if (Number(dup[0]?.n ?? 0) > 0) {
        throw new HttpError(409, `Nomor ID ${nomorId} sudah dipakai peserta lain.`);
      }
      const dupUser = await db.query<{ n: number }>(
        "SELECT count(*)::int AS n FROM app_users WHERE lower(username) = lower($1) AND coalesce(peserta_id, '00000000-0000-0000-0000-000000000000') <> $2",
        [nomorId, id],
      );
      if (Number(dupUser[0]?.n ?? 0) > 0) {
        throw new HttpError(409, `Nomor ID ${nomorId} sudah terdaftar sebagai akun.`);
      }
    }

    const mulai = str(body.tanggalMulai);
    const selesai = str(body.tanggalSelesai);
    if (mulai && selesai && selesai < mulai) {
      throw new HttpError(400, "Tanggal selesai tidak boleh sebelum tanggal mulai.");
    }

    const suratData = str(body.surat);
    if (!suratData && !old.surat_url) {
      throw new HttpError(400, "Surat PKL/Magang wajib diunggah (JPG/PNG/PDF maksimal 6 MB).");
    }

    const slug = nomorId.replace(/[^A-Za-z0-9]/g, "_");
    const fotoUrl = str(body.foto) ? await saveDataUrl(str(body.foto), "presensi", `${slug}-foto`) : null;
    const suratUrl = suratData ? await saveDataUrl(suratData, "surat", `${slug}-surat`) : null;

    await db.query(
      `UPDATE pkl_peserta SET
         nama = $1,
         nomor_id = $2,
         jenis = $3,
         sekolah = $4,
         jurusan = $5,
         bidang_id = $6,
         nohp = $7,
         email = $8,
         alamat = $9,
         status = $10,
         foto_url = coalesce($11, foto_url),
         surat_url = coalesce($12, surat_url),
         tanggal_mulai = coalesce($13::date, tanggal_mulai),
         tanggal_selesai = coalesce($14::date, tanggal_selesai),
         updated_at = now()
       WHERE id = $15`,
      [nama, nomorId, jenis, sekolah, jurusan, bidangId, nohp, email, alamat, status,
       fotoUrl, suratUrl, mulai || null, selesai || null, id],
    );

    const account = await db.query<{ id: string }>(
      "SELECT id FROM app_users WHERE peserta_id = $1 AND role = 'peserta' LIMIT 1",
      [id],
    );

    if (account[0]) {
      const password = str(body.password);
      if (password && password.length < 6) {
        throw new HttpError(400, "Kata sandi minimal 6 karakter.");
      }
      if (password) {
        await db.query(
          `UPDATE app_users
           SET username = $1, nama = $2, aktif = $3, password_hash = $4
           WHERE id = $5`,
          [nomorId, nama, status === "AKTIF", hashPassword(password), account[0].id],
        );
      } else {
        await db.query(
          `UPDATE app_users
           SET username = $1, nama = $2, aktif = $3
           WHERE id = $4`,
          [nomorId, nama, status === "AKTIF", account[0].id],
        );
      }
    }

    return ok({ ok: true });
  });
}

export async function DELETE(request: NextRequest) {
  return withApi(async () => {
    await requirePermission(request, "pkl.peserta.manage");
    const db = await getDb();
    const url = new URL(request.url);
    const body = await request.json().catch(() => ({}));
    const id = str(url.searchParams.get("id")) || str(body?.id);
    if (!UUID_RE.test(id)) throw new HttpError(400, "ID peserta tidak valid.");

    const rows = await db.query<{ id: string }>("SELECT id FROM pkl_peserta WHERE id = $1", [id]);
    if (!rows[0]) throw new HttpError(404, "Peserta tidak ditemukan.");

    // Riwayat presensi/izin/jurnal tetap disimpan; peserta dinonaktifkan.
    await db.query(
      "UPDATE pkl_peserta SET status = 'TIDAK_AKTIF', updated_at = now() WHERE id = $1",
      [id],
    );
    await db.query(
      "UPDATE app_users SET aktif = FALSE WHERE peserta_id = $1 AND role = 'peserta'",
      [id],
    );

    return ok({ ok: true, note: "Peserta dinonaktifkan. Riwayat presensi tetap tersimpan." });
  });
}
