import { supabase } from "../services/supabase";

/**
 * Crops any uploaded image file to a clean 16:9 aspect-video frame matching Klarify's
 * Guide card and header styling, and compresses it for fast mobile loading.
 *
 * @param {File} file - Image file selected by the user
 * @param {Object} options - { width, height, focalY: 'top'|'center'|'bottom', quality }
 * @returns {Promise<{ blob: Blob, dataUrl: string }>}
 */
export function cropImageTo16x9(
  file,
  { width = 960, height = 540, focalY = "center", quality = 0.82 } = {}
) {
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
      img.onload = () => {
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

        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(img, sx, sy, sw, sh, 0, 0, width, height);

        const dataUrl = canvas.toDataURL("image/jpeg", quality);
        canvas.toBlob(
          (blob) => {
            if (!blob) {
              reject(new Error("Failed to process cropped image."));
              return;
            }
            resolve({ blob, dataUrl });
          },
          "image/jpeg",
          quality
        );
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Uploads a cropped 16:9 cover image to Supabase Storage (`guide-covers` bucket).
 * If the bucket is not yet created or upload is blocked, seamlessly falls back
 * to a compact compressed JPEG data URL so guide publishing never fails.
 */
export async function uploadGuideCoverImage(file, userId = "anon", focalY = "center") {
  const { blob, dataUrl } = await cropImageTo16x9(file, {
    width: 960,
    height: 540,
    focalY,
    quality: 0.82,
  });

  try {
    const filePath = `${userId}/${Date.now()}.jpg`;
    const { error: uploadError } = await supabase.storage
      .from("guide-covers")
      .upload(filePath, blob, {
        contentType: "image/jpeg",
        cacheControl: "31536000",
        upsert: false,
      });

    if (!uploadError) {
      const { data: pubData } = supabase.storage
        .from("guide-covers")
        .getPublicUrl(filePath);
      if (pubData?.publicUrl) {
        return { url: pubData.publicUrl, storage: "supabase" };
      }
    }
  } catch {
    // Fall back to compact compressed data URL below
  }

  // Re-compress slightly smaller for DB storage fallback (~40-75 KB)
  const compact = await cropImageTo16x9(file, {
    width: 800,
    height: 450,
    focalY,
    quality: 0.76,
  });
  return { url: compact.dataUrl, storage: "inline" };
}
