import { NextRequest } from "next/server";
import { compare } from "bcryptjs";
import { v4 as uuidv4 } from "uuid";
import { ok, HttpError } from "@/lib/http";
import { signToken, TOKEN_COOKIE } from "@/lib/auth";
import { getDb } from "@/lib/db";
import type { Role } from "@/lib/permissions";

export async function POST(request: NextRequest) {
  const body = await request.json();
  const { username, password } = body as { username: string; password: string };
  if (!username || !password) {
    throw new HttpError(400, "Username dan password wajib diisi.");
  }

  const db = await getDb();
  const trimmed = username.trim();
  const lower = trimmed.toLowerCase();

  // 1) cari akun admin/b-superadmin dengan username
  const adminRows = await db.query<{
    id: string;
    username: string;
    nama: string;
    role: Role;
    password_hash: string;
    peserta_id: string | null;
  }>(
    `SELECT id, username, nama, role, password_hash, peserta_id
     FROM app_users
     WHERE lower(username) = $1 AND role <> 'peserta'`,
    [lower],
  );

  if (adminRows[0]) {
    const okPw = await compare(password, adminRows[0].password_hash);
    if (!okPw) {
      throw new HttpError(401, "Username atau password salah.");
    }
    const token = await signToken({
      id: adminRows[0].id,
      username: adminRows[0].username,
      nama: adminRows[0].nama,
      role: adminRows[0].role,
      pesertaId: adminRows[0].peserta_id,
    });
    return new Response(JSON.stringify({ user: { id: adminRows[0].id, username: adminRows[0].username, nama: adminRows[0].nama, role: adminRows[0].role, pesertaId: adminRows[0].peserta_id }, token }), {
      status: 200,
      headers: { "content-type": "application/json", "set-cookie": TOKEN_COOKIE + "=" + token + "; Path=/; HttpOnly; SameSite=Lax; Max-Age=604800" },
    });
  }

  // 2) cari akun peserta (panel) berdasarkan username atau nomor_id
  const pesertaRows = await db.query<{
    id: string;
    username: string;
    nama: string;
    password_hash: string;
    peserta_id: string;
  }>(
    `SELECT id, username, nama, password_hash, peserta_id
     FROM app_users
     WHERE role = 'peserta' AND (lower(username) = $1 OR lower(peserta_id) IN (
         SELECT lower(nomor_id) FROM pkl_peserta WHERE lower(nomor_id) = $1))`,
    [lower],
  );

  if (pesertaRows[0]) {
    const okPw = await compare(password, pesertaRows[0].password_hash);
    if (!okPw) {
      throw new HttpError(401, "Username atau password salah.");
    }
    const token = await signToken({
      id: pesertaRows[0].id,
      username: pesertaRows[0].username,
      nama: pesertaRows[0].nama,
      role: "peserta" as Role,
      pesertaId: pesertaRows[0].peserta_id,
    });
    return new Response(JSON.stringify({ user: { id: pesertaRows[0].id, username: pesertaRows[0].username, nama: pesertaRows[0].nama, role: "peserta", pesertaId: pesertaRows[0].peserta_id }, token }), {
      status: 200,
      headers: { "content-type": "application/json", "set-cookie": TOKEN_COOKIE + "=" + token + "; Path=/; HttpOnly; SameSite=Lax; Max-Age=604800" },
    });
  }

  throw new HttpError(401, "Username atau password salah.");
}

export async function GET(request: NextRequest) {
  // helper: daftar akun peserta yang bisa login (panel/log)
  const db = await getDb();
  const rows = await db.query<{ id: string; username: string; nama: string; peserta_id: string; nohp: string | null }>(
    `SELECT u.id, u.username, u.nama, u.peserta_id,
            coalesce(p.nohp, '-') AS nohp
     FROM app_users u
     LEFT JOIN pkl_peserta p ON p.id = u.peserta_id
     WHERE u.role = 'peserta' AND u.aktif = TRUE
     ORDER BY u.nama`,
  );
  return ok({ data: rows });
}
