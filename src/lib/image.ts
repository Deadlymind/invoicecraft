"use client";

const MAX_BYTES = 5 * 1024 * 1024;
const MAX_DIMENSION = 600;

export const LOGO_TYPES = ".png,.jpg,.jpeg,.svg,.webp,.gif,image/*";

/** Width and height of a drawing. Without them it is as wide as its viewBox says. */
async function drawingSize(file: File): Promise<{ width: number; height: number } | null> {
  const root = new DOMParser().parseFromString(await file.text(), "image/svg+xml").documentElement;
  const [, , width, height] = (root.getAttribute("viewBox") ?? "").trim().split(/[\s,]+/).map(Number);
  if (width > 0 && height > 0) return { width, height };
  const sides = [root.getAttribute("width"), root.getAttribute("height")].map((side) => Number.parseFloat(side ?? ""));
  return sides[0] > 0 && sides[1] > 0 ? { width: sides[0], height: sides[1] } : null;
}

/**
 * Reads an uploaded logo and re-encodes it as a compact PNG or JPEG data URL
 * (PDF engines only accept these two; small images also keep localStorage lean).
 */
export async function processLogo(file: File): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("Please choose an image file (PNG, JPG, SVG or WebP).");
  if (file.size > MAX_BYTES) throw new Error("That image is larger than 5 MB. Please choose a smaller file.");

  const address = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("This picture could not be read. Save it as a PNG or JPG and try again."));
      el.src = address;
    });

    const drawing = file.type === "image/svg+xml" ? await drawingSize(file) : null;
    let w = drawing?.width ?? (img.naturalWidth || 300);
    let h = drawing?.height ?? (img.naturalHeight || 150);
    const fit = MAX_DIMENSION / Math.max(w, h);
    // A drawing has no size of its own, so it is drawn large and stays sharp in print. A photo is never blown up.
    const scale = drawing ? fit : Math.min(1, fit);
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
  } finally {
    URL.revokeObjectURL(address);
  }
}
