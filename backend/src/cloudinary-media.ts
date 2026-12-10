import { createHash } from "node:crypto";
import { v2 as cloudinary, type UploadApiOptions, type UploadApiResponse } from "cloudinary";

export const maximumImageSize = 8 * 1024 * 1024;
export const portfolioFolders = ["pic", "certificates", "projects", "client-websites", "blog"] as const;
export type PortfolioFolder = typeof portfolioFolders[number];
export const portfolioFolderPath = (folder: PortfolioFolder) => `portfolio/${folder}`;
let folderMode: Promise<"dynamic" | "fixed"> | undefined;

export function cloudinaryConfigured() {
  return Boolean(process.env.CLOUDINARY_URL || (
    process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET
  ));
}

export function connectCloudinary() {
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
  return cloudinary;
}

export function getCloudinaryFolderMode() {
  if (!folderMode) {
    const sdk = connectCloudinary();
    folderMode = sdk.api.config({ settings: true }).then((result) => {
      const mode = result.settings?.folder_mode ?? (result as { folder_mode?: unknown }).folder_mode;
      if (mode !== "dynamic" && mode !== "fixed") throw new Error("Cloudinary folder mode is unavailable");
      return mode;
    }).catch((error) => {
      folderMode = undefined;
      throw error;
    });
  }
  return folderMode;
}

export function isSupportedImage(buffer: Buffer) {
  if (buffer.length < 12 || buffer.length > maximumImageSize) return false;
  return buffer.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))
    || buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
    || ["GIF87a", "GIF89a"].includes(buffer.toString("ascii", 0, 6))
    || (buffer.toString("ascii", 0, 4) === "RIFF" && buffer.toString("ascii", 8, 12) === "WEBP");
}

async function uploadOptions(digest: string, folder: PortfolioFolder): Promise<UploadApiOptions & { public_id: string }> {
  const path = portfolioFolderPath(folder);
  const mode = await getCloudinaryFolderMode();
  return {
    resource_type: "image",
    public_id: `${path}/${digest}`,
    ...(mode === "dynamic" ? { asset_folder: path } : {}),
    overwrite: false,
    timeout: 25_000,
    allowed_formats: ["jpg", "jpeg", "png", "gif", "webp"],
  };
}

function deliveryUrl(result: UploadApiResponse | undefined, publicId: string) {
  return result?.secure_url ?? (result?.existing ? cloudinary.url(publicId, { secure: true }) : undefined);
}

export async function uploadPortfolioImage(buffer: Buffer, folder: PortfolioFolder): Promise<string> {
  if (!isSupportedImage(buffer)) throw new Error("Unsupported image format or size");
  connectCloudinary();
  const digest = createHash("sha256").update(buffer).digest("hex");
  const options = await uploadOptions(digest, folder);
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(options, (error, result) => {
      const url = deliveryUrl(result, options.public_id);
      if (error || !url) {
        reject(new Error(
          typeof error?.http_code === "number"
            ? `Cloudinary could not upload the image (HTTP ${error.http_code})`
            : "Cloudinary could not upload the image",
          { cause: error },
        ));
      } else {
        resolve(url);
      }
    });
    stream.on("error", () => reject(new Error("Cloudinary upload failed")));
    stream.end(buffer);
  });
}

export async function copyPortfolioImage(source: string, digest: string, folder: PortfolioFolder) {
  const options = await uploadOptions(digest, folder);
  const result = await cloudinary.uploader.upload(source, options);
  const url = deliveryUrl(result, options.public_id);
  if (!url) throw new Error("Cloudinary did not return a copy URL");
  return url;
}
