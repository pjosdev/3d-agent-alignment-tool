// The view as a data URL: a sandboxed page can't load anything that needs your sign-in.
import { queryOptions } from "@tanstack/react-query";

const LONGEST_EDGE = 2000;

async function loadImageAsDataUrl(itemId: string) {
  const response = await fetch(`/api/media/${itemId}`);
  if (!response.ok) {
    throw new Error("The image could not be loaded.");
  }
  const bitmap = await createImageBitmap(await response.blob());
  const scale = Math.min(1, LONGEST_EDGE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.9);
}

export function viewImageQuery(itemId: string) {
  return queryOptions({
    queryKey: ["view-image", itemId],
    queryFn: () => loadImageAsDataUrl(itemId),
    staleTime: Infinity,
  });
}
