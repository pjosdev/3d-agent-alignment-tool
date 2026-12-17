import { Buffer } from "node:buffer";

import { imageSize } from "image-size";

import type { Box } from "../../shared/model";
import { reserveUpload } from "../budget";
import type { Env } from "../db";
import { AppError, notFound } from "../errors";

const MAX_IMAGE_BYTES = 20 * 1024 * 1024;
const ACCEPTED_IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);
const WRONG_TYPE_MESSAGE = "Images must be PNG, JPEG or WebP.";

export type StoredImage = { mediaType: string; width: number; height: number };

async function readImageInfo(file: File) {
  try {
    const info = imageSize(new Uint8Array(await file.slice(0, 512 * 1024).arrayBuffer()));
    const format = info.type === "jpg" ? "image/jpeg" : "image/" + info.type;
    if (!info.width || !info.height || info.width * info.height > 50000000) throw new Error();
    return { format, width: info.width, height: info.height };
  } catch {
    throw new AppError(400, WRONG_TYPE_MESSAGE);
  }
}

const DOWNLOAD_TIMEOUT_MS = 15_000;

/** Fetches an image an agent points at. `storeImage` then checks that it really is one. */
export async function downloadImage(address: string) {
  let response: Response;
  try {
    response = await fetch(address, {
      // Some image hosts refuse a request that doesn't say what is asking.
      headers: { "User-Agent": "Align/1.0 (image download)" },
      signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS),
    });
  } catch {
    throw new AppError(400, "Couldn't download that address.");
  }
  if (!response.ok) {
    throw new AppError(400, `That address answered ${response.status}.`);
  }
  if (Number(response.headers.get("Content-Length")) > MAX_IMAGE_BYTES) {
    throw new AppError(400, "Images must be 20 MB or smaller.");
  }
  const contents = await response.blob();
  return new File([contents], "image", { type: contents.type });
}

export async function storeImage(env: Env, key: string, file: File): Promise<StoredImage> {
  if (file.size > MAX_IMAGE_BYTES) {
    throw new AppError(400, "Images must be 20 MB or smaller.");
  }
  const info = await readImageInfo(file);
  if (!("width" in info) || !ACCEPTED_IMAGE_TYPES.has(info.format)) {
    throw new AppError(400, WRONG_TYPE_MESSAGE);
  }
  if (!env.ownerId || !(await reserveUpload(env.DB, env.ownerId, file.size)))
    throw new AppError(400, "Upload allowance reached.");
  await env.MEDIA.put(key, file.stream(), { httpMetadata: { contentType: info.format } });
  return { mediaType: info.format, width: info.width, height: info.height };
}

export async function deleteImages(env: Env, keys: string[]) {
  // R2 takes at most 1000 keys at a time.
  for (let i = 0; i < keys.length; i += 1000) {
    await env.MEDIA.delete(keys.slice(i, i + 1000));
  }
}

/** The pixel rectangle a box covers, kept inside the image and at least 1 pixel wide and tall. */
export function boxToPixels(box: Box, imageWidth: number, imageHeight: number) {
  const left = Math.min(Math.floor(box.x * imageWidth), imageWidth - 1);
  const top = Math.min(Math.floor(box.y * imageHeight), imageHeight - 1);
  const width = Math.max(1, Math.min(Math.ceil(box.width * imageWidth), imageWidth - left));
  const height = Math.max(1, Math.min(Math.ceil(box.height * imageHeight), imageHeight - top));
  return { left, top, width, height };
}

/** Send originals with coordinates so the caller can crop locally. */
export async function readImageForAgent(env: Env, key: string) {
  const object = await env.MEDIA.get(key);
  if (!object) throw notFound("Image");
  return {
    base64: Buffer.from(await object.arrayBuffer()).toString("base64"),
    mediaType: object.httpMetadata?.contentType ?? "image/png",
  };
}
