import { createHmac, timingSafeEqual } from "node:crypto";
import path from "node:path";

export const UPLOAD_ROOT = path.join(process.cwd(), ".data", "uploads");

function secret() {
  return process.env.FILE_TOKEN_SECRET || process.env.JWT_SECRET || "gapps-bapperida-file-token-2026";
}

function sign(value: string): string {
  return createHmac("sha256", secret()).update(value).digest("hex");
}

/** URL bertoken sesi untuk berkas di direktori terproteksi. */
export function uploadFileUrl(relativePath: string | null | undefined): string | null {
  if (!relativePath) return null;
  const exp = Date.now() + 1000 * 60 * 60 * 8;
  const token = `${exp}.${sign(`${relativePath}:${exp}`)}`;
  return `/api/files/${relativePath.replace(/^\/+/, "")}?t=${encodeURIComponent(token)}`;
}

export function verifyFileToken(relativePath: string, token: string | null): boolean {
  if (!token) return false;
  const [expStr, sig] = token.split(".");
  const exp = Number(expStr);
  if (!exp || !sig || Date.now() > exp) return false;
  const expected = Buffer.from(sign(`${relativePath}:${exp}`), "hex");
  const given = Buffer.from(sig, "hex");
  if (expected.length !== given.length) return false;
  return timingSafeEqual(expected, given);
}

export function resolveUploadPath(relativePath: string): string | null {
  const cleaned = relativePath.replace(/\\/g, "/").replace(/^\/+/, "");
  if (!cleaned || cleaned.includes("..")) return null;
  const full = path.resolve(UPLOAD_ROOT, cleaned);
  if (!full.startsWith(path.resolve(UPLOAD_ROOT) + path.sep)) return null;
  return full;
}

export function contentTypeFor(file: string): string {
  const ext = path.extname(file).toLowerCase();
  if (ext === ".png") return "image/png";
  if (ext === ".jpg" || ext === ".jpeg") return "image/jpeg";
  if (ext === ".webp") return "image/webp";
  if (ext === ".svg") return "image/svg+xml";
  if (ext === ".pdf") return "application/pdf";
  return "application/octet-stream";
}
