import { NextRequest } from "next/server";
import { cookieHeader, signToken } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { HttpError, ok, withApi } from "@/lib/http";
import { verifyPassword } from "@/lib/password";
import type { Role } from "@/lib/permissions";
import { formatTanggal, wibDate } from "@/lib/time";

type LoginRow = {
  id: string;
  username: string;
  nama: string;
  role: Role;
  password_hash: string;
  peserta_id: string | null;
  peserta_mulai: string | null;
  peserta_selesai: string | null;
};

/**
 * Login admin (username) dan peserta (username ATAU Nomor ID PKL/Magang).
 */
export async function POST(request: NextRequest) {
  return withApi(async () => {
    const body = await request.json().catch(() => ({}));
    const username = String(body?.username ?? "").trim();
    const password = String(body?.password ?? "");

    if (!username || !password) {
      throw new HttpError(400, "Nomor ID/username dan kata sandi wajib diisi.");
    }

    const db = await getDb();
    const ident = username.toLowerCase();

    const rows = await db.query<LoginRow>(
      `SELECT DISTINCT u.id, u.username, u.nama, u.role, u.password_hash, u.peserta_id,
              to_char(p.tanggal_mulai, 'YYYY-MM-DD') AS peserta_mulai,
              to_char(p.tanggal_selesai, 'YYYY-MM-DD') AS peserta_selesai
       FROM app_users u
       LEFT JOIN pkl_peserta p ON p.id = u.peserta_id
       WHERE u.aktif = TRUE
         AND (
           lower(u.username) = $1
           OR (u.role = 'peserta' AND lower(p.nomor_id) = $1)
         )
       LIMIT 1`,
      [ident],
    );

    const user = rows[0];
    if (!user) throw new HttpError(401, "Nomor ID/username atau kata sandi salah.");
    if (!verifyPassword(password, user.password_hash)) {
      throw new HttpError(401, "Nomor ID/username atau kata sandi salah.");
    }

    // Peserta baru dapat masuk mulai tanggal_mulai periode PKL/Magang-nya.
    if (user.role === "peserta" && user.peserta_mulai && wibDate() < user.peserta_mulai) {
      throw new HttpError(
        403,
        `Akun belum dapat digunakan. Periode PKL/Magang Anda dimulai pada ${formatTanggal(user.peserta_mulai)}. Silakan masuk mulai tanggal tersebut.`,
      );
    }

    const token = await signToken({
      id: user.id,
      username: user.username,
      nama: user.nama,
      role: user.role,
      pesertaId: user.peserta_id,
    });

    return new Response(
      JSON.stringify({
        user: {
          id: user.id,
          username: user.username,
          nama: user.nama,
          role: user.role,
          pesertaId: user.peserta_id,
        },
        token,
      }),
      {
        status: 200,
        headers: {
          "content-type": "application/json",
          "cache-control": "no-store",
          "set-cookie": cookieHeader(token),
        },
      },
    );
  });
}

/** Daftar akun portal peserta (untuk panel admin). */
export async function GET(request: NextRequest) {
  return withApi(async () => {
    const db = await getDb();
    const url = new URL(request.url);
    const q = (url.searchParams.get("q") ?? "").trim().toLowerCase();
    const rows = await db.query<{
      id: string;
      username: string;
      nama: string;
      peserta_id: string;
      nomor_id: string | null;
    }>(
      `SELECT u.id, u.username, u.nama, u.peserta_id, p.nomor_id
       FROM app_users u
       LEFT JOIN pkl_peserta p ON p.id = u.peserta_id
       WHERE u.role = 'peserta' AND u.aktif = TRUE
         AND ($1 = '' OR lower(u.nama) LIKE $2 OR lower(coalesce(p.nomor_id, '')) LIKE $2)
       ORDER BY u.nama
       LIMIT 200`,
      [q, `%${q}%`],
    );
    return ok({ data: rows });
  });
}
