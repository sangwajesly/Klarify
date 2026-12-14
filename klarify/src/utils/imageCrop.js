import { supabase } from "../services/supabase";

/**
 * Detect whether the browser canvas supports WebP encoding (smaller files than JPEG).
 */
function supportsWebPEncode() {
  try {
    const c = document.createElement("canvas");
    c.width = 2;
    c.height = 2;
    return c.toDataURL("image/webp").startsWith("data:image/webp");
  } catch {
    return false;
  }
}

/**
 * Decodes a File into an HTMLImageElement.
 */
function loadImageFromFile(file) {
  return new Promise((resolve, reject) => {
    if (!file || !file.type.startsWith("image/")) {
      reject(new Error("Please select a valid image file (JPG, PNG, or WebP)."));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Failed to read image file."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Could not decode image."));
      img.onload = () => resolve(img);
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Exports a canvas to Blob + dataUrl, stepping down quality if needed to stay under maxBytes.
 */
async function compressCanvasToBudget(canvas, mimeType, initialQuality, maxBytes) {
  const qualities = [initialQuality, 0.68, 0.58, 0.48, 0.4];
  let bestBlob = null;
  let bestDataUrl = "";

  for (const q of qualities) {
    if (q > initialQuality) continue;
    const dataUrl = canvas.toDataURL(mimeType, q);
    const blob = await new Promise((resolve) =>
      canvas.toBlob((b) => resolve(b), mimeType, q)
    );
    if (!blob) continue;
    bestBlob = blob;
    bestDataUrl = dataUrl;
    if (blob.size <= maxBytes) break;
  }

  if (!bestBlob) {
    throw new Error("Failed to compress cropped image.");
  }

  return {
    blob: bestBlob,
    dataUrl: bestDataUrl,
    sizeBytes: bestBlob.size,
    mimeType,
  };
}

/**
 * Crops and scales down any uploaded image file to a lightweight 16:9 frame
 * matching Klarify's Guide card and header styling, enforcing a strict byte budget.
 *
 * @param {File} file - Image file selected by the user
 * @param {Object} options - { width, height, focalY, quality, maxBytes }
 * @returns {Promise<{ blob: Blob, dataUrl: string, sizeBytes: number, mimeType: string }>}
 */
export async function cropImageTo16x9(
  file,
  {
    width = 720,
    height = 405,
    focalY = "center",
    quality = 0.76,
    maxBytes = 45 * 1024,
  } = {}
) {
  const img = await loadImageFromFile(file);
  const targetRatio = width / height;
  const srcRatio = img.width / img.height;

  let sx = 0;
  let sy = 0;
  let sw = img.width;
  let sh = img.height;

  if (srcRatio > targetRatio) {
    // Source is wider than 16:9 -> center-crop horizontally
    sw = img.height * targetRatio;
    sx = (img.width - sw) / 2;
  } else {
    // Source is taller than 16:9 -> crop vertically using focalY
    sh = img.width / targetRatio;
    if (focalY === "top") {
      sy = 0;
    } else if (focalY === "bottom") {
      sy = Math.max(0, img.height - sh);
    } else {
      sy = (img.height - sh) / 2;
    }
  }

  // Never upscale tiny images beyond their native cropped width
  const outWidth = Math.min(width, Math.max(320, Math.round(sw)));
  const outHeight = Math.round(outWidth / targetRatio);

  const canvas = document.createElement("canvas");
  canvas.width = outWidth;
  canvas.height = outHeight;
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, outWidth, outHeight);

  const mimeType = supportsWebPEncode() ? "image/webp" : "image/jpeg";
  return compressCanvasToBudget(canvas, mimeType, quality, maxBytes);
}

/**
 * Scales down, crops to 16:9, and uploads a cover image to Supabase Storage (`guide-covers`).
 * Targets <= 45 KB (720x405 WebP/JPEG) for Storage, and <= 32 KB (640x360) if falling back
 * to inline storage so database usage stays minimal.
 */
export async function uploadGuideCoverImage(file, userId = "anon", focalY = "center") {
  const processed = await cropImageTo16x9(file, {
    width: 720,
    height: 405,
    focalY,
    quality: 0.76,
    maxBytes: 45 * 1024,
  });

  const ext = processed.mimeType === "image/webp" ? "webp" : "jpg";

  try {
    const filePath = `${userId}/${Date.now()}.${ext}`;
    const { error: uploadError } = await supabase.storage
      .from("guide-covers")
      .upload(filePath, processed.blob, {
        contentType: processed.mimeType,
        cacheControl: "31536000",
        upsert: false,
      });

    if (!uploadError) {
      const { data: pubData } = supabase.storage
        .from("guide-covers")
        .getPublicUrl(filePath);
      if (pubData?.publicUrl) {
        return {
          url: pubData.publicUrl,
          storage: "supabase",
          sizeKb: Math.max(1, Math.round(processed.sizeBytes / 1024)),
        };
      }
    }
  } catch {
    // Fall back to ultra-compact inline image below
  }

  // Re-scale smaller for DB fallback (target <= 32 KB)
  const compact = await cropImageTo16x9(file, {
    width: 640,
    height: 360,
    focalY,
    quality: 0.7,
    maxBytes: 32 * 1024,
  });
  return {
    url: compact.dataUrl,
    storage: "inline",
    sizeKb: Math.max(1, Math.round(compact.sizeBytes / 1024)),
  };
}
