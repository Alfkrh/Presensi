import { promises as fs } from "node:fs";
import path from "node:path";
import { HttpError } from "./http";
import { UPLOAD_ROOT } from "./files";

const ALLOWED: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
};

export async function saveDataUrl(
  dataUrl: string | undefined,
  folder: "presensi" | "surat" | "jurnal",
  name: string,
): Promise<string | null> {
  if (!dataUrl) return null;
  const match = /^data:([\w/+.-]+);base64,(.+)$/i.exec(dataUrl.trim());
  if (!match) throw new HttpError(400, "Format berkas tidak valid.");
  const [, mime, base64] = match;
  const ext = ALLOWED[mime.toLowerCase()];
  if (!ext) throw new HttpError(400, "Hanya berkas JPG, PNG, WEBP, atau PDF yang diizinkan.");
  const buffer = Buffer.from(base64, "base64");
  if (buffer.length > 6 * 1024 * 1024) {
    throw new HttpError(413, "Ukuran berkas melebihi 6 MB.");
  }
  const dir = path.join(UPLOAD_ROOT, folder);
  await fs.mkdir(dir, { recursive: true });
  const filename = `${name}.${ext}`;
  await fs.writeFile(path.join(dir, filename), buffer);
  return `${folder}/${filename}`;
}
