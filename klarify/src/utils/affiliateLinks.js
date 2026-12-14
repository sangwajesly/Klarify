import { trackEvent } from "./analytics";

/**
 * Affiliate-Ready Outbound URL Resolver
 *
 * When Klarify joins affiliate programs (Coursera/Impact, Udemy/Rakuten, Amazon Associates, etc.),
 * simply configure the corresponding VITE_AFFILIATE_* env vars in Vercel or set `affiliate_url`
 * directly on a row in Supabase `learning_resources`. Every outbound link will automatically
 * route through the affiliate link with zero code changes.
 */
const AFFILIATE_CONFIG = {
  coursera: import.meta.env.VITE_AFFILIATE_COURSERA_URL || "",
  udemy: import.meta.env.VITE_AFFILIATE_UDEMY_URL || "",
  amazonTag: import.meta.env.VITE_AFFILIATE_AMAZON_TAG || "",
  utmSource: "klarify",
  utmMedium: "skill_roadmap",
};

export function resolveResourceUrl(resource) {
  if (!resource) return "#";

  // 1. Explicit affiliate URL stored in Supabase takes priority
  if (resource.affiliate_url && resource.affiliate_url.trim()) {
    return resource.affiliate_url.trim();
  }

  const baseUrl = resource.url || "#";
  if (baseUrl === "#" || baseUrl.startsWith("/")) {
    return baseUrl;
  }

  const network = (resource.affiliate_network || "").toLowerCase();

  try {
    // 2. Network-level affiliate wrappers via env vars (plug-and-play once approved)
    if (network === "coursera" && AFFILIATE_CONFIG.coursera) {
      const sep = AFFILIATE_CONFIG.coursera.includes("?") ? "&" : "?";
      return `${AFFILIATE_CONFIG.coursera}${sep}u=${encodeURIComponent(baseUrl)}`;
    }
    if (network === "udemy" && AFFILIATE_CONFIG.udemy) {
      const sep = AFFILIATE_CONFIG.udemy.includes("?") ? "&" : "?";
      return `${AFFILIATE_CONFIG.udemy}${sep}murl=${encodeURIComponent(baseUrl)}`;
    }
    if (network === "amazon" && AFFILIATE_CONFIG.amazonTag && baseUrl.includes("amazon.")) {
      const parsed = new URL(baseUrl);
      parsed.searchParams.set("tag", AFFILIATE_CONFIG.amazonTag);
      return parsed.toString();
    }

    // 3. Always attach clean UTM attribution so partner platforms see Klarify referral traffic
    const parsed = new URL(baseUrl);
    if (!parsed.searchParams.has("utm_source")) {
      parsed.searchParams.set("utm_source", AFFILIATE_CONFIG.utmSource);
      parsed.searchParams.set("utm_medium", AFFILIATE_CONFIG.utmMedium);
    }
    return parsed.toString();
  } catch {
    return baseUrl;
  }
}

export function trackResourceClick(resource, trackId = "") {
  if (!resource) return;
  trackEvent("resource_outbound_click", {
    resource_id: resource.id || resource.title,
    resource_type: resource.type || "course",
    provider: resource.provider || "unknown",
    track_id: trackId || resource.track_id || "",
    affiliate_network: resource.affiliate_network || "direct",
    is_affiliate: Boolean(resource.is_affiliate || resource.affiliate_url),
  });
}

/**
 * Extracts a safe embed URL if a trainer pasted a YouTube or Vimeo link.
 * Zero video hosting cost to Klarify!
 */
export function getVideoEmbedUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== "string") return null;
  const trimmed = rawUrl.trim();
  try {
    const u = new URL(trimmed);
    // YouTube watch?v= or youtu.be/
    if (u.hostname.includes("youtube.com")) {
      const v = u.searchParams.get("v");
      if (v) return `https://www.youtube.com/embed/${v}`;
      if (u.pathname.startsWith("/embed/")) return trimmed;
    }
    if (u.hostname === "youtu.be") {
      const id = u.pathname.replace("/", "");
      if (id) return `https://www.youtube.com/embed/${id}`;
    }
    // Vimeo
    if (u.hostname.includes("vimeo.com")) {
      const match = u.pathname.match(/\/(\d+)/);
      if (match && match[1]) return `https://player.vimeo.com/video/${match[1]}`;
    }
  } catch {
    return null;
  }
  return null;
}
