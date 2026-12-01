import { getDb } from "./db";
import { HttpError } from "./http";

  const ALLOWED: Record<string, { ext: string; mime: string }> = {
    "image/jpeg": { ext: "jpg", mime: "image/jpeg" },
    "image/jpg": { ext: "jpg", mime: "image/jpeg" },
    "image/png": { ext: "png", mime: "image/png" },
    "image/webp": { ext: "webp", mime: "image/webp" },
    "application/pdf": { ext: "pdf", mime: "application/pdf" },
  };

export async function saveDataUrl(
  dataUrl: string | undefined,
  folder: "presensi" | "surat" | "jurnal",
  name: string,
): Promise<string | null> {
  if (!dataUrl) return null;
  const match = /^data:([\w/+.-]+);base64,(.+)$/i.exec(dataUrl.trim());
  if (!match) throw new HttpError(400, "Format berkas tidak valid.");
  const [, rawMime, base64] = match;
  const spec = ALLOWED[rawMime.toLowerCase()];
  if (!spec) throw new HttpError(400, "Hanya berkas JPG, PNG, WEBP, atau PDF yang diizinkan.");
  const buffer = Buffer.from(base64, "base64");
  if (buffer.length > 6 * 1024 * 1024) {
    throw new HttpError(413, "Ukuran berkas melebihi 6 MB.");
  }

  const relPath = `${folder}/${name}.${spec.ext}`;
  const db = await getDb();
  await db.query(
    `INSERT INTO pkl_uploaded_files (path, content_type, data_base64, created_at)
     VALUES ($1, $2, $3, now())
     ON CONFLICT (path) DO UPDATE
       SET content_type = EXCLUDED.content_type,
           data_base64 = EXCLUDED.data_base64,
           created_at = now()`,
    [relPath, spec.mime, buffer.toString("base64")],
  );
  return relPath;
}
