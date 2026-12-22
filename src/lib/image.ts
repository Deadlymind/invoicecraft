"use client";

const MAX_BYTES = 5 * 1024 * 1024;
const MAX_DIMENSION = 600;

/**
 * Reads an uploaded logo and re-encodes it as a compact PNG data URL
 * (PDF engines only accept PNG/JPEG; small images also keep localStorage lean).
 */
export async function processLogo(file: File): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("Please choose an image file (PNG, JPG, SVG or WebP).");
  if (file.size > MAX_BYTES) throw new Error("That image is larger than 5 MB. Please choose a smaller file.");

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Could not read the file."));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error("This image format could not be loaded by your browser."));
    el.src = dataUrl;
  });

  let w = img.naturalWidth || 300;
  let h = img.naturalHeight || 150;
  const scale = Math.min(1, MAX_DIMENSION / Math.max(w, h));
  w = Math.max(1, Math.round(w * scale));
  h = Math.max(1, Math.round(h * scale));

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Your browser could not process the image.");
  ctx.drawImage(img, 0, 0, w, h);
  // A photo kept as JPEG is many times smaller than the same photo as PNG, and every document stores its own copy.
  return file.type === "image/jpeg" ? canvas.toDataURL("image/jpeg", 0.85) : canvas.toDataURL("image/png");
}
