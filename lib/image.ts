"use client";

/**
 * Ambil frame video, perkecil, dan kompres menjadi JPEG data URL.
 * `mirror` membalik hasil secara horizontal — dipakai untuk kamera depan, yang
 * stream-nya datang dalam kondisi tercermin pada sebagian perangkat.
 */
export function captureFrame(
  video: HTMLVideoElement,
  maxSize = 960,
  quality = 0.72,
  mirror = false,
): string {
  const width = video.videoWidth || 720;
  const height = video.videoHeight || 960;
  const scale = Math.min(1, maxSize / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Kamera tidak dapat diproses pada peramban ini.");
  if (mirror) {
    ctx.translate(canvas.width, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", quality);
}

export function fileToCompressedDataUrl(file: File, maxSize = 1400, quality = 0.8): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Gagal membaca berkas."));
    reader.onload = () => {
      const src = String(reader.result);
      if (file.type === "application/pdf") {
        resolve(src);
        return;
      }
      const img = new Image();
      img.onerror = () => reject(new Error("Berkas gambar tidak valid."));
      img.onload = () => {
        const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext("2d");
        if (!ctx) return reject(new Error("Gambar tidak dapat diproses."));
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", quality));
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  });
}
