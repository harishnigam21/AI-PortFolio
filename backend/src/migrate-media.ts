import "dotenv/config";
import { readFile, realpath } from "node:fs/promises";
import { isAbsolute, relative, resolve, sep } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { MongoClient } from "mongodb";
import {
  cloudinaryConfigured, connectCloudinary, copyPortfolioImage, getCloudinaryFolderMode, isSupportedImage,
  portfolioFolderPath, portfolioFolders, uploadPortfolioImage, type PortfolioFolder,
} from "./cloudinary-media.js";
import type { Portfolio } from "./portfolio-data.js";
import { getPortfolioSnapshot, savePortfolio } from "./portfolio-store.js";

interface ImageReference {
  value: string;
  folder: PortfolioFolder;
  set: (value: string) => void;
}

function images(data: Portfolio): ImageReference[] {
  const fields: ImageReference[] = (["profileImg", "profile_full", "profile_bg"] as const)
    .map((key) => ({ value: data[key], folder: "pic", set: (url) => { data[key] = url; } }));
  for (const project of [...data.projects.MERN, ...data.projects.PHP, ...data.projects.WordPress]) {
    fields.push({ value: project.image, folder: "projects", set: (url) => { project.image = url; } });
  }
  for (const item of data.workedOn) {
    fields.push({ value: item.image, folder: "client-websites", set: (url) => { item.image = url; } });
  }
  for (const certificate of data.achievements.certificate) {
    if (certificate.image) fields.push({ value: certificate.image, folder: "certificates", set: (url) => { certificate.image = url; } });
  }
  return fields.filter(({ value }) => value);
}

function localPath({ value, folder }: ImageReference) {
  if (value.startsWith("/")) return value.slice(1);
  if (folder === "certificates" && !value.includes("/")) return `certificates/${value}`;
  if (folder === "client-websites" && !value.includes("/")) {
    return `workedOn/${value}${/\.[a-z0-9]+$/i.test(value) ? "" : ".webp"}`;
  }
  return value;
}

async function retry<T>(label: string, operation: () => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await operation();
    } catch (error) {
      const detail = error instanceof Error ? error.message : "Upload failed";
      const cause = error as { cause?: { http_code?: number }; error?: { http_code?: number }; http_code?: number };
      const status = cause?.cause?.http_code ?? cause?.error?.http_code ?? cause?.http_code;
      const transient = !status || status === 408 || status === 429 || status >= 500;
      if (!transient || attempt === 5) throw new Error(`${label}: ${detail}`, { cause: error });
      console.log(`Retrying ${label} (attempt ${attempt + 1}/5).`);
      await delay(500 * 2 ** (attempt - 1));
    }
  }
}

function managedAsset(value: string, cloudName: string) {
  try {
    const url = new URL(value);
    const prefix = `/${cloudName}/image/upload/`;
    if (url.origin !== "https://res.cloudinary.com" || url.username || url.password || !url.pathname.startsWith(prefix)) return null;
    const pathname = url.pathname.slice(prefix.length).replace(/^v\d+\//, "");
    const match = pathname.match(/^(portfolio\/(?:(?:pic|certificates|projects|client-websites)\/)?([a-f0-9]{64}))(?:\.[a-z0-9]+)?$/);
    return match ? { id: match[1], digest: match[2] } : null;
  } catch {
    return null;
  }
}

async function organize(references: ImageReference[], dryRun: boolean) {
  const sdk = connectCloudinary();
  const cloudName = sdk.config().cloud_name;
  if (!cloudName) throw new Error("Cloudinary account could not be identified");
  const groups = new Map<string, { digest: string; references: ImageReference[] }>();
  for (const reference of references) {
    const asset = managedAsset(reference.value, cloudName);
    if (!asset) continue;
    const group = groups.get(asset.id) ?? { digest: asset.digest, references: [] };
    group.references.push(reference);
    groups.set(asset.id, group);
  }
  console.log(`Found ${groups.size} managed Cloudinary assets across ${portfolioFolders.length} portfolio folders.`);
  if (dryRun || groups.size === 0) return 0;

  const mode = await retry("Cloudinary folder settings", getCloudinaryFolderMode);
  if (mode === "dynamic") {
    const destinations = new Set([...groups.values()].flatMap(({ references }) => references.map(({ folder }) => folder)));
    for (const folder of destinations) {
      const path = portfolioFolderPath(folder);
      await retry(path, () => sdk.api.create_folder(path));
    }
  }
  let processed = 0;
  let changed = 0;
  for (const [id, { digest, references: fields }] of groups) {
    const folders = [...new Set(fields.map(({ folder }) => folder))];
    let originalFolder: PortfolioFolder | undefined;
    if (mode === "dynamic") {
      const asset = await retry("asset details", () => sdk.api.resource(id, { resource_type: "image" }));
      originalFolder = folders.find((folder) => asset.asset_folder === portfolioFolderPath(folder)) ?? folders[0];
      const path = portfolioFolderPath(originalFolder);
      if (asset.asset_folder !== path) {
        await retry(path, () => sdk.api.update(id, { resource_type: "image", asset_folder: path }));
      }
    } else {
      originalFolder = folders.find((folder) => id.startsWith(`${portfolioFolderPath(folder)}/`));
    }

    for (const folder of folders) {
      if (folder === originalFolder) continue;
      const copy = await retry(portfolioFolderPath(folder), () => copyPortfolioImage(fields[0].value, digest, folder));
      for (const field of fields) {
        if (field.folder === folder && field.value !== copy) {
          field.set(copy);
          changed++;
        }
      }
    }
    console.log(`Organized ${++processed}/${groups.size}`);
  }
  return changed;
}

async function migrate() {
  const dryRun = process.argv.includes("--dry-run");
  const { MONGO_URL, DB_NAME } = process.env;
  if (!MONGO_URL || !DB_NAME) throw new Error("MONGO_URL and DB_NAME are required");
  if (!dryRun && !cloudinaryConfigured()) throw new Error("Set Cloudinary credentials before uploading");
  const client = new MongoClient(MONGO_URL, { serverSelectionTimeoutMS: 8_000 });
  try {
    const db = client.db(DB_NAME);
    const { data, revision } = await getPortfolioSnapshot(db);
    if (process.argv.includes("--organize")) {
      const changed = await organize(images(data), dryRun);
      if (changed && !await savePortfolio(db, data, revision)) {
        throw new Error("The portfolio changed during organization. Rerun to use the latest record.");
      }
      if (!dryRun) console.log(`Saved ${changed} updated Cloudinary references.`);
      return;
    }

    const directory = await realpath(fileURLToPath(new URL("../../frontend/public/", import.meta.url)));
    const references = images(data).filter(({ value }) => !/^https?:\/\//i.test(value));
    const files = new Map<string, { asset: string; folder: PortfolioFolder; content: Buffer }>();
    const uploadKey = (reference: ImageReference) => `${reference.folder}:${localPath(reference)}`;
    for (const reference of references) {
      const asset = localPath(reference);
      const key = uploadKey(reference);
      if (files.has(key)) continue;
      const actual = await realpath(resolve(directory, asset));
      const fromPublic = relative(directory, actual);
      if (fromPublic === ".." || fromPublic.startsWith(`..${sep}`) || isAbsolute(fromPublic)) {
        throw new Error("An image path points outside frontend/public");
      }
      const content = await readFile(actual);
      if (!isSupportedImage(content)) throw new Error(`Unsupported image: ${asset}`);
      files.set(key, { asset, folder: reference.folder, content });
    }
    console.log(`${references.length} local portfolio image references across ${files.size} files.`);
    if (dryRun || files.size === 0) return;

    const urls = new Map<string, string>();
    for (const [key, { asset, folder, content }] of files) {
      urls.set(key, await retry(asset, () => uploadPortfolioImage(content, folder)));
      console.log(`Uploaded ${urls.size}/${files.size}`);
    }
    for (const reference of references) reference.set(urls.get(uploadKey(reference))!);
    if (!await savePortfolio(db, data, revision)) {
      throw new Error("The portfolio changed during migration. Rerun to migrate the latest record.");
    }
    console.log("Saved the Cloudinary image URLs to the portfolio.");
  } finally {
    await client.close();
  }
}

migrate().catch((error) => {
  console.error(error instanceof Error ? error.message : "Image migration failed");
  process.exitCode = 1;
});
