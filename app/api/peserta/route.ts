import { NextRequest } from "next/server";
import { requirePermission } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { ok, withApi, HttpError } from "@/lib/http";
import { hashPassword } from "@/lib/password";
import { saveDataUrl } from "@/lib/uploads";

interface PesertaRow {
  id: string;
  nomor_id: string;
  nama: string;
  jenis: string;
  sekolah: string;
  jurusan: string | null;
  bidang: string;
  status: string;
  foto_url: string | null;
  surat_url: string | null;
  nohp: string | null;
  email: string | null;
  alamat: string | null;
  tanggal_mulai: string;
  tanggal_selesai: string;
  user_id: string | null;
}

function rowToPeserta(r: PesertaRow) {
  return {
    id: r.id,
    nomorId: r.nomor_id,
    nama: r.nama,
    jenis: r.jenis,
    sekolah: r.sekolah,
    jurusan: r.jurusan,
    bidang: r.bidang,
    status: r.status,
    fotoUrl: r.foto_url,
    suratUrl: r.surat_url,
    nohp: r.nohp,
    email: r.email,
    alamat: r.alamat,
    tanggalMulai: r.tanggal_mulai,
    tanggalSelesai: r.tanggal_selesai,
    userId: r.user_id,
  };
}

export async function GET(request: NextRequest) {
  return withApi(async () => {
    const user = await requirePermission(request, "pkl.presensi.view");
    const db = await getDb();
    const url = new URL(request.url);
    const q = (url.searchParams.get("q") ?? "").trim().toLowerCase();
    const status = url.searchParams.get("status") ?? "";
    const jenis = url.searchParams.get("jenis") ?? "";
    const limit = Math.min(Number(url.searchParams.get("limit") ?? 100), 200);
    const offset = Math.max(0, Number(url.searchParams.get("offset") ?? 0));
    const scope = user.role === "pembimbing" ? user.id : null;

    const countRows = await db.query<{ n: number }>(
      `SELECT COUNT(*) AS n
       FROM pkl_peserta p
       WHERE ($1 = '' OR lower(p.nama) LIKE $2 OR lower(p.nomor_id) LIKE $2)
         AND ($3 = '' OR p.status = $3)
         AND ($4 = '' OR p.jenis = $4)
         AND ($5::uuid IS NULL OR p.pembimbing_user_id = $5)`,
      [q, `%${q}%`, status, jenis, scope],
    );
    const rows = await db.query<PesertaRow>(
      `SELECT p.id, p.nomor_id, p.nama, p.jenis, p.sekolah, p.jurusan,
              coalesce(b.nama, '-') AS bidang, p.status, p.foto_url, p.surat_url,
              p.nohp, p.email, p.alamat, p.tanggal_mulai::text, p.tanggal_selesai::text,
              p.user_id
       FROM pkl_peserta p
       LEFT JOIN pkl_bidang b ON b.id = p.bidang_id
       WHERE ($1 = '' OR lower(p.nama) LIKE $2 OR lower(p.nomor_id) LIKE $2)
         AND ($3 = '' OR p.status = $3)
         AND ($4 = '' OR p.jenis = $4)
         AND ($5::uuid IS NULL OR p.pembimbing_user_id = $5)
       ORDER BY p.nomor_id
       LIMIT $6 OFFSET $7`,
      [q, `%${q}%`, status, jenis, scope, limit, offset],
    );

    return ok({
      total: Number(countRows[0].n),
      data: rows.map(rowToPeserta),
    });
  });
}

export async function POST(request: NextRequest) {
  return withApi(async () => {
    const user = await requirePermission(request, "pkl.presensi.view");
    const db = await getDb();
    const body = await request.json();
    const {
      nama,
      nomorId,
      jenis,
      sekolah,
      jurusan,
      bidangId,
      nohp,
      email,
      alamat,
      status,
      tanggalMulai,
      tanggalSelesai,
      foto,
      surat,
      password,
    } = body;

    if (!nama || !nomorId || !jenis || !sekolah || !bidangId || !status) {
      throw new HttpError(400, "Kolom nama, nomor ID, jenis, sekolah, bidang, dan status wajib diisi.");
    }
    if (jenis !== "PKL" && jenis !== "MAGANG") {
      throw new HttpError(400, "Jenis harus PKL atau MAGANG.");
    }
    if (!["AKTIF", "TIDAK_AKTIF", "SELESAI"].includes(status)) {
      throw new HttpError(400, "Status peserta tidak valid.");
    }
    if (!["PKL", "MAGANG"].includes(jenis)) {
      throw new HttpError(400, "Jenis peserta tidak valid.");
    }

    // cek duplikasi nomor ID
    const dup = await db.query<{ n: number }>("SELECT COUNT(*) AS n FROM pkl_peserta WHERE nomor_id = $1", [
      nomorId,
    ]);
    if (Number(dup[0].n) > 0) {
      throw new HttpError(409, `Nomor ID ${nomorId} sudah digunakan peserta lain.`);
    }

    // cek duplikasi username login (nomorId sebagai username)
    const usernameDup = await db.query<{ n: number }>(
      "SELECT COUNT(*) AS n FROM app_users WHERE username = $1",
      [nomorId],
    );
    if (Number(usernameDup[0].n) > 0) {
      throw new HttpError(409, `Nomor ID ${nomorId} sudah terdaftar sebagai nama pengguna.`);
    }

    // foto & surat
    let fotoUrl = null;
    let suratUrl = null;
    const uploadDir = process.cwd() + "/.data/uploads";
    if (foto) {
      fotoUrl = await saveDataUrl(foto, "presensi", nomorId.replace(/[^A-Za-z0-9]/g, "_") + "-foto");
    }
    if (surat) {
      suratUrl = await saveDataUrl(surat, "surat", nomorId.replace(/[^A-Za-z0-9]/g, "_") + "-surat");
    }

    // password peserta
    const pesertaPassword = password?.trim() ?? "Peserta#2026";
    if (password && password.length < 4) {
      throw new HttpError(400, "Password peserta minimal 4 karakter.");
    }

    const rows = await db.query<{ id: string }>(
      `INSERT INTO pkl_peserta
        (nomor_id, nama, jenis, sekolah, jurusan, bidang_id, nohp, email, alamat, status,
         foto_url, surat_url, tanggal_mulai, tanggal_selesai, pembimbing_user_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) RETURNING id`,
      [
        nomorId,
        nama,
        jenis,
        sekolah,
        jurusan ?? null,
        bidangId,
        nohp ?? null,
        email ?? null,
        alamat ?? null,
        status,
        fotoUrl,
        suratUrl,
        tanggalMulai ?? null,
        tanggalSelesai ?? null,
        user.role === "pembimbing" ? user.id : null,
      ],
    );
    const pesertaId = rows[0].id;

    // buat akun portal peserta dengan username = nomor_id
    await db.query(
      `INSERT INTO app_users (username, password_hash, nama, role, peserta_id)
       VALUES ($1, $2, $3, 'peserta', $4)`,
      [nomorId, hashPassword(pesertaPassword), nama, pesertaId],
    );

    return ok({ ok: true, id: pesertaId, password: pesertaPassword });
  });
}

export async function PATCH(request: NextRequest) {
  return withApi(async () => {
    const user = await requirePermission(request, "pkl.presensi.view");
    const db = await getDb();
    const body = await request.json();
    const { id, nama, nomorId, jenis, sekolah, jurusan, bidangId, nohp, email, alamat, status, foto, surat, tanggalMulai, tanggalSelesai } =
      body;

    if (!id) throw new HttpError(400, "ID peserta wajib.");

    // cek duplikasi nomorId jika diubah
    if (nomorId && nomorId !== undefined) {
      const dup = await db.query<{ n: number }>(
        "SELECT COUNT(*) AS n FROM pkl_peserta WHERE nomor_id = $1 AND id != $2",
        [nomorId, id],
      );
      if (Number(dup[0].n) > 0) {
        throw new HttpError(409, `Nomor ID ${nomorId} sudah digunakan peserta lain.`);
      }
    }

    let fotoUrl = null;
    let suratUrl = null;
    if (foto) {
      fotoUrl = await saveDataUrl(foto, "presensi", nomorId?.replace(/[^A-Za-z0-9]/g, "_") ?? "foto" + id.slice(0, 8));
    }
    if (surat) {
      suratUrl = await saveDataUrl(surat, "surat", nomorId?.replace(/[^A-Za-z0-9]/g, "_") ?? "surat" + id.slice(0, 8));
    }

    // baca sebelumnya untuk audit
    const old = await db.query<{ id: string; nama: string; nomor_id: string }>(
      "SELECT id, nama, nomor_id FROM pkl_peserta WHERE id = $1",
      [id],
    );
    if (!old[0]) throw new HttpError(404, "Peserta tidak ditemukan.");

    await db.query(
      `UPDATE pkl_peserta SET
        nama = coalesce($1, nama),
        nomor_id = coalesce($2, nomor_id),
        jenis = coalesce($3, jenis),
        sekolah = coalesce($4, sekolah),
        jurusan = coalesce($5, jurusan),
        bidang_id = coalesce($6, bidang_id),
        nohp = coalesce($7, nohp),
        email = coalesce($8, email),
        alamat = coalesce($9, alamat),
        status = coalesce($10, status),
        foto_url = $11,
        surat_url = $12,
        tanggal_mulai = coalesce($13, tanggal_mulai),
        tanggal_selesai = coalesce($14, tanggal_selesai),
        updated_at = now()
       WHERE id = $15
       AND ($16::uuid IS NULL OR pembimbing_user_id = $16)`,
      [
        nama,
        nomorId,
        jenis,
        sekolah,
        jurusan ?? null,
        bidangId,
        nohp ?? null,
        email ?? null,
        alamat ?? null,
        status,
        fotoUrl,
        suratUrl,
        tanggalMulai ?? null,
        tanggalSelesai ?? null,
        id,
        user.role === "pembimbing" ? user.id : null,
      ],
    );

    // update username login jika nomorId berubah
    if (nomorId && nomorId !== old[0].nomor_id) {
      const existingUser = await db.query<{ id: string; username: string }>(
        "SELECT id, username FROM app_users WHERE peserta_id = $1 AND role = 'peserta'",
        [id],
      );
      if (existingUser[0]) {
        const unameDup = await db.query<{ n: number }>(
          "SELECT COUNT(*) AS n FROM app_users WHERE username = $1 AND id != $2",
          [nomorId, existingUser[0].id],
        );
        if (Number(unameDup[0].n) === 0) {
          await db.query("UPDATE app_users SET username = $1 WHERE id = $2", [
            nomorId,
            existingUser[0].id,
          ]);
        }
      }
    }

    return ok({ ok: true });
  });
}

export async function DELETE(request: NextRequest) {
  return withApi(async () => {
    const user = await requirePermission(request, "pkl.presensi.view");
    const db = await getDb();
    const url = new URL(request.url);
    const id = url.searchParams.get("id") ?? (await request.json()).id;
    if (!id) throw new HttpError(400, "ID peserta wajib.");

    const peserta = await db.query<{ id: string; status: string }>(
      "SELECT id, status FROM pkl_peserta WHERE id = $1",
      [id],
    );
    if (!peserta[0]) throw new HttpError(404, "Peserta tidak ditemukan.");

    // peserta dengan presensi tidak boleh dihapus, nonaktifkan saja
    const adaPresensi = await db.query<{ n: number }>(
      "SELECT COUNT(*) AS n FROM pkl_presensi WHERE peserta_id = $1",
      [id],
    );
    if (Number(adaPresensi[0].n) > 0) {
      await db.query(
        "UPDATE pkl_peserta SET status = 'TIDAK_AKTIF', updated_at = now() WHERE id = $1",
        [id],
      );
      return ok({ ok: true, note: "Peserta dinonaktifkan (memiliki data presensi)." });
    }

    await db.query("DELETE FROM pkl_presensi_audit_log WHERE id = $1", []); // no-op safety
    await db.query("DELETE FROM pkl_presensi_keterlambatan WHERE presensi_id IN (SELECT id FROM pkl_presensi WHERE peserta_id = $1)", [
      id,
    ]);
    await db.query("DELETE FROM pkl_presensi_jurnal WHERE peserta_id = $1", [id]);
    await db.query("DELETE FROM pkl_presensi_izin WHERE peserta_id = $1", [id]);
    await db.query("DELETE FROM pkl_presensi WHERE peserta_id = $1", [id]);
    await db.query("DELETE FROM pkl_peserta WHERE id = $1", [id]);

    // hapus akun portal
    await db.query("DELETE FROM app_users WHERE peserta_id = $1 AND role = 'peserta'", [id]);

    return ok({ ok: true });
  });
}
