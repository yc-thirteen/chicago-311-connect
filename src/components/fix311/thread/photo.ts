/**
 * Client-only photo helper for the thread: re-encode through a canvas as a JPEG of at most
 * 800 px on the long edge and ~240k characters as a data URL. Re-encoding also drops EXIF
 * (including GPS), so no location leaves the phone with a photo. Call from event handlers only.
 */
import { MAX_PHOTO_CHARS, PHOTO_MAX_EDGE } from "@/lib/thread-rules";

export async function downscaleToDataUrl(file: Blob): Promise<string> {
  const bitmap = await createImageBitmap(file);
  try {
    let edge = Math.min(PHOTO_MAX_EDGE, Math.max(bitmap.width, bitmap.height));
    let quality = 0.78;
    for (let i = 0; i < 5; i++) {
      const scale = edge / Math.max(bitmap.width, bitmap.height);
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("no canvas");
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const url = canvas.toDataURL("image/jpeg", quality);
      if (url.length <= MAX_PHOTO_CHARS) return url;
      edge = Math.round(edge * 0.8);
      quality = Math.max(0.55, quality - 0.08);
    }
    throw new Error("photo too large");
  } finally {
    bitmap.close();
  }
}
