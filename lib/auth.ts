import { SignJWT, jwtVerify } from "jose";
import { getDb } from "./db";
import { HttpError } from "./http";
import { permissionsForRole, type Permission, type Role } from "./permissions";

export const TOKEN_COOKIE = "pkl_token";
const DAY = 60 * 60 * 24;

function secretKey() {
  const secret =
    process.env.JWT_SECRET ||
    "gapps-bapperida-pkl-presensi-development-secret-key-2026";
  return new TextEncoder().encode(secret);
}

export type SessionUser = {
  id: string;
  username: string;
  nama: string;
  role: Role;
  pesertaId: string | null;
  permissions: Permission[];
};

export async function signToken(user: {
  id: string;
  username: string;
  nama: string;
  role: Role;
  pesertaId: string | null;
}) {
  return new SignJWT({
    sub: user.id,
    username: user.username,
    nama: user.nama,
    role: user.role,
    pesertaId: user.pesertaId,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(secretKey());
}

export function cookieHeader(token: string, maxAge = DAY * 7) {
  const secure = process.env.NODE_ENV === "production" ? " Secure;" : "";
  return `${TOKEN_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge};${secure}`;
}

function readToken(request: Request): string | null {
  const auth = request.headers.get("authorization");
  if (auth?.toLowerCase().startsWith("bearer ")) return auth.slice(7).trim();
  const cookie = request.headers.get("cookie") ?? "";
  for (const part of cookie.split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (name === TOKEN_COOKIE) return decodeURIComponent(rest.join("="));
  }
  return null;
}

export async function authenticateJwt(request: Request): Promise<SessionUser> {
  const token = readToken(request);
  if (!token) throw new HttpError(401, "Sesi tidak ditemukan. Silakan masuk terlebih dahulu.");

  let sub: string;
  try {
    const { payload } = await jwtVerify(token, secretKey());
    sub = String(payload.sub ?? "");
  } catch {
    throw new HttpError(401, "Sesi tidak valid atau sudah kedaluwarsa.");
  }
  if (!sub) throw new HttpError(401, "Sesi tidak valid.");

  const db = await getDb();
  const rows = await db.query<{
    id: string;
    username: string;
    nama: string;
    role: Role;
    peserta_id: string | null;
  }>(
    "SELECT id, username, nama, role, peserta_id FROM app_users WHERE id = $1 AND aktif = TRUE",
    [sub],
  );
  const user = rows[0];
  if (!user) throw new HttpError(401, "Akun tidak aktif atau tidak ditemukan.");

  return {
    id: user.id,
    username: user.username,
    nama: user.nama,
    role: user.role,
    pesertaId: user.peserta_id,
    permissions: permissionsForRole(user.role),
  };
}

export async function requirePermission(
  request: Request,
  permission: Permission,
): Promise<SessionUser> {
  const user = await authenticateJwt(request);
  if (!user.permissions.includes(permission)) {
    throw new HttpError(403, "Anda tidak memiliki hak akses untuk tindakan ini.");
  }
  return user;
}

export async function requireRole(request: Request, roles: Role[]): Promise<SessionUser> {
  const user = await authenticateJwt(request);
  if (!roles.includes(user.role)) {
    throw new HttpError(403, "Peran Anda tidak diizinkan mengakses endpoint ini.");
  }
  return user;
}

export function requirePeserta(user: SessionUser): string {
  if (!user.pesertaId) throw new HttpError(403, "Akun ini tidak terhubung dengan data peserta.");
  return user.pesertaId;
}
