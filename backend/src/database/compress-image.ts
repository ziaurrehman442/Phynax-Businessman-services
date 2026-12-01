import sharp from "sharp";

// The returned bytes always have the input format, so MIME types and filenames stay valid.
export async function compressImage(bytes: Buffer, folder: string, format: string): Promise<Buffer> {
  if (bytes.length < 12_000 || !["image/jpeg", "image/png", "image/webp", "binary"].includes(format)) return bytes;
  const lossless = ["documents", "receipts", "whatsapp-qr", "audit"].includes(folder);
  try {
    const image = sharp(bytes, { limitInputPixels: 32_000_000, failOn: "warning" });
    const meta = await image.metadata();
    if (!["jpeg", "png", "webp"].includes(meta.format) || (meta.pages ?? 1) > 1) return bytes;
    if (format !== "binary" && format !== "image/" + meta.format) return bytes;
    // APNG may be reported as a single PNG page by libvips.
    if (meta.format === "png" && bytes.includes(Buffer.from("acTL"))) return bytes;
    if (lossless && (meta.format !== "png" || meta.orientation || meta.icc || meta.depth !== "uchar")) return bytes;
    if (!lossless) {
      const edge = folder === "profiles" ? 768 : folder === "catalog" ? 1600 : 2400;
      image.rotate().resize({ width: edge, height: edge, fit: "inside", withoutEnlargement: true });
    }
    if (meta.format === "jpeg") image.jpeg({ quality: 82, mozjpeg: true });
    else if (meta.format === "webp") image.webp({ quality: 82, alphaQuality: 100 });
    else image.png({ compressionLevel: 9, palette: false });
    const result = await image.toBuffer();
    return result.length < bytes.length ? result : bytes;
  } catch {
    // An unsupported input can still be served intact by the existing upload path.
    return bytes;
  }
}
