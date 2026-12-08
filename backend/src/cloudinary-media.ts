import { createHash } from "node:crypto";
import { v2 as cloudinary } from "cloudinary";

export const maximumImageSize = 8 * 1024 * 1024;

export function cloudinaryConfigured() {
  return Boolean(process.env.CLOUDINARY_URL || (
    process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET
  ));
}

function connectCloudinary() {
  if (!cloudinaryConfigured()) throw new Error("Cloudinary credentials are missing");
  if (process.env.CLOUDINARY_URL) {
    cloudinary.config(true);
  } else {
    cloudinary.config({
      cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
      api_key: process.env.CLOUDINARY_API_KEY,
      api_secret: process.env.CLOUDINARY_API_SECRET,
    });
  }
}

export function isSupportedImage(buffer: Buffer) {
  if (buffer.length < 12 || buffer.length > maximumImageSize) return false;
  return buffer.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))
    || buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
    || ["GIF87a", "GIF89a"].includes(buffer.toString("ascii", 0, 6))
    || (buffer.toString("ascii", 0, 4) === "RIFF" && buffer.toString("ascii", 8, 12) === "WEBP");
}

export async function uploadPortfolioImage(buffer: Buffer): Promise<string> {
  if (!isSupportedImage(buffer)) throw new Error("Unsupported image format or size");
  connectCloudinary();
  const digest = createHash("sha256").update(buffer).digest("hex");
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream({
      resource_type: "image",
      public_id: `portfolio/${digest}`,
      overwrite: false,
      timeout: 25_000,
      allowed_formats: ["jpg", "jpeg", "png", "gif", "webp"],
    }, (error, result) => {
      if (error || !result?.secure_url) {
        reject(new Error("Cloudinary could not upload the image"));
      } else {
        resolve(result.secure_url);
      }
    });
    stream.on("error", () => reject(new Error("Cloudinary upload failed")));
    stream.end(buffer);
  });
}
