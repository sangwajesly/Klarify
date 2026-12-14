import axios from "axios";
import { supabase } from "./supabase";
import { guidesData } from "../data/guidesData";

let rawUrl = import.meta.env.VITE_API_URL;
if (
  rawUrl &&
  !rawUrl.startsWith("http://") &&
  !rawUrl.startsWith("https://") &&
  !rawUrl.startsWith("/")
) {
  if (rawUrl.includes("localhost") || rawUrl.includes("127.0.0.1")) {
    rawUrl = `http://${rawUrl}`;
  } else {
    rawUrl = `https://${rawUrl}`;
  }
}

let dynamicDevtunnelUrl = "";
if (typeof window !== "undefined" && window.location.hostname.includes("devtunnels.ms")) {
  dynamicDevtunnelUrl = `https://${window.location.hostname.replace("-5173.", "-8000.")}`;
}

export const API_URL =
  rawUrl ||
  dynamicDevtunnelUrl ||
  (import.meta.env.PROD
    ? "https://klarify-path-be.vercel.app"
    : "http://localhost:8000");

// --- Lightweight TTL Cache & In-Flight Request Deduplicator ---
const _responseCache = new Map(); // key -> { value, expiresAt }
const _inFlightRequests = new Map(); // key -> Promise

export function invalidateCache(prefix = "") {
  if (!prefix) {
    _responseCache.clear();
    return;
  }
  for (const key of _responseCache.keys()) {
    if (key.startsWith(prefix)) {
      _responseCache.delete(key);
    }
  }
}

async function cachedQuery(key, ttlMs, fetcher, { forceRefresh = false } = {}) {
  const now = Date.now();
  if (!forceRefresh) {
    const cached = _responseCache.get(key);
    if (cached && cached.expiresAt > now) {
      return cached.value;
    }
    if (_inFlightRequests.has(key)) {
      return _inFlightRequests.get(key);
    }
  }

  const promise = Promise.resolve()
    .then(fetcher)
    .then((result) => {
      _responseCache.set(key, { value: result, expiresAt: Date.now() + ttlMs });
      return result;
    })
    .finally(() => {
      _inFlightRequests.delete(key);
    });

  _inFlightRequests.set(key, promise);
  return promise;
}

export async function getAuthHeaders() {
  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (!session?.access_token) {
    return {};
  }

  return {
    Authorization: `Bearer ${session.access_token}`,
  };
}

export const getRecommendations = async (data) => {
  try {
    const headers = await getAuthHeaders();

    const response = await axios.post(`${API_URL}/recommend/al-student`, data, {
      headers,
      // If auth is missing/expired, backend may return 401.
      // We keep it so the UI can decide what to do.
    });
    return response.data;
  } catch (error) {
    console.error("Error fetching recommendations:", error);
    throw error;
  }
};

/**
 * Send an OTP to a phone number (sign-up or login via phone).
 * @param {string} phone  - E.164 or local Cameroonian number
 * @param {string} fullName - User's full name (used for sign-up)
 */
export const sendOTP = async (phone, fullName = "") => {
  const response = await axios.post(`${API_URL}/auth/send-otp`, {
    phone,
    full_name: fullName,
  });
  return response.data;
};

/**
 * Verify the OTP the user received via SMS.
 * @param {string} phone - Same phone used in sendOTP
 * @param {string} code  - 6-digit code entered by user
 */
export const verifyOTP = async (phone, code) => {
  const response = await axios.post(`${API_URL}/auth/verify-otp`, {
    phone,
    code,
  });
  return response.data;
};

// --- Saved Programs (Direct Supabase Access) ---

export const saveProgram = async (userId, programId) => {
  const { data, error } = await supabase
    .from("saved_programs")
    .insert([{ user_id: userId, program_id: programId }])
    .select();

  if (error) {
    console.error("Error saving program:", error);
    throw error;
  }
  return data;
};

export const removeSavedProgram = async (userId, programId) => {
  const { data, error } = await supabase
    .from("saved_programs")
    .delete()
    .eq("user_id", userId)
    .eq("program_id", programId);

  if (error) {
    console.error("Error removing saved program:", error);
    throw error;
  }
  return data;
};

export const getSavedPrograms = async (userId) => {
  try {
    const { data, error } = await supabase
      .from("saved_programs")
      .select(
        `
        id,
        created_at,
        programs (
          *,
          concours:concours_id (*),
          institutions:institution_id (subscription_tier, whatsapp_number)
        )
      `,
      )
      .eq("user_id", userId)
      .order("created_at", { ascending: false });

    if (error) {
      console.error("Error fetching saved programs:", error);
      if (error.status === 401 || error.code === "PGRST301" || error.code === "401") {
        console.warn("Session may have expired. Returning empty saved programs list.");
        return [];
      }
      throw error;
    }

    if (!data) return [];

    // Flatten and normalize the response so ProgramCard gets requiresConcours, duration, and examDetails
    return data
      .filter((item) => item.programs)
      .map((item) => ({
        save_id: item.id,
        saved_at: item.created_at,
        ...formatProgramRecord(item.programs),
      }));
  } catch (err) {
    console.error("Failed to fetch saved programs:", err);
    return [];
  }
};

// --- Programs Catalog & Details Queries ---

import fallbackPrograms from "../data/programs.json";
import fallbackConcours from "../data/concours.json";

// Map fallback concours by ID for quick lookup
const fallbackConcoursMap = (fallbackConcours || []).reduce((acc, c) => {
  acc[c.id] = c;
  return acc;
}, {});

const formatProgramRecord = (p, cMap = {}) => {
  const concourObj =
    p.concours ||
    cMap[p.concours_id] ||
    (p.concours_id ? fallbackConcoursMap[p.concours_id] : null);
  const requiresConc = p.requires_concour ?? strToBool(p.requiresConcour);

  return {
    id: p.id,
    name: p.name,
    university: p.university,
    faculty: p.faculty,
    duration: p.durations ? `${p.durations} Years` : "3 Years",
    durationsNum: p.durations || 3,
    requiresConcours: requiresConc,
    portalUrl: p.portal_url || p.portalUrl,
    requiredALSubjects: p.required_al_subjects,
    degreeObtained: p.degree_obtained || p.degreeObtained,
    tags: p.tags || [],
    careers: p.careers || p.Careers || [],
    descriptions: p.descriptions,
    tuition_fee_xaf: p.tuition_fee_xaf || p.tuitionFee || null,
    institution_id: p.institution_id || null,
    subscription_tier: p.institutions?.subscription_tier || p.subscription_tier || "STARTER",
    whatsapp_number: p.institutions?.whatsapp_number || p.whatsapp_number || "",
    examDetails: concourObj
      ? {
          id: concourObj.id,
          name: concourObj.name,
          month: concourObj.month,
          deadline: concourObj.deadline,
          fee: concourObj.fee,
          requiredDocuments: concourObj.required_documents,
          procedure: concourObj.registration_procedure,
          portalUrl: concourObj.portal_url || concourObj.portalUrl,
          whatsappUrl: concourObj.whatsapp_url,
          prerequisites: concourObj.required_subjects,
        }
      : null,
  };
};

function strToBool(val) {
  if (typeof val === "boolean") return val;
  return String(val).toLowerCase() === "true";
}

// Fallback loader if Supabase query returns empty array
const getFallbackPrograms = () => {
  return (fallbackPrograms || []).map((p) =>
    formatProgramRecord(p, fallbackConcoursMap),
  );
};

export const fetchAllPrograms = async () => {
  try {
    const { data, error } = await supabase
      .from("programs")
      .select(
        `
        *,
        concours:concours_id (*),
        institutions:institution_id (subscription_tier, whatsapp_number)
      `,
      )
      .order("name", { ascending: true });

    if (error || !data || data.length === 0) {
      console.warn(
        "Supabase returned empty or error, using local dataset fallback:",
        error,
      );
      return getFallbackPrograms();
    }

    return data.map((p) => formatProgramRecord(p));
  } catch (err) {
    console.warn("Failed fetching from Supabase, using local fallback:", err);
    return getFallbackPrograms();
  }
};

export const fetchProgramById = async (programId) => {
  try {
    const { data, error } = await supabase
      .from("programs")
      .select(
        `
        *,
        concours:concours_id (*),
        institutions:institution_id (subscription_tier, whatsapp_number)
      `,
      )
      .eq("id", programId)
      .maybeSingle();

    if (error || !data) {
      const fallback = (fallbackPrograms || []).find((p) => p.id === programId);
      if (fallback) return formatProgramRecord(fallback, fallbackConcoursMap);
      throw new Error("Program not found");
    }

    return formatProgramRecord(data);
  } catch (err) {
    const fallback = (fallbackPrograms || []).find((p) => p.id === programId);
    if (fallback) return formatProgramRecord(fallback, fallbackConcoursMap);
    throw err;
  }
};

export const fetchAllUniversities = async () => {
  const allProgs = await fetchAllPrograms();
  const uniMap = {};

  allProgs.forEach((p) => {
    const u = p.university || "Other State Institution";
    if (!uniMap[u]) {
      uniMap[u] = {
        name: u,
        programCount: 0,
        concoursCount: 0,
        faculties: new Set(),
        hasPrivatePrograms: false,
      };
    }
    uniMap[u].programCount += 1;
    if (p.requiresConcours) uniMap[u].concoursCount += 1;
    if (p.faculty) uniMap[u].faculties.add(p.faculty);
    // If the program has an institution_id it likely comes from a private partner
    if (p.institution_id) uniMap[u].hasPrivatePrograms = true;
  });

  return Object.values(uniMap)
    .map((uni) => ({
      name: uni.name,
      programCount: uni.programCount,
      concoursCount: uni.concoursCount,
      facultiesCount: uni.faculties.size,
      faculties: Array.from(uni.faculties).sort(),
    }))
    .sort((a, b) => b.programCount - a.programCount);
};

export const fetchUniversityDetails = async (uniName) => {
  const allProgs = await fetchAllPrograms();
  const programs = allProgs.filter((p) => p.university === uniName);

  const facultiesSet = new Set();
  programs.forEach((p) => {
    if (p.faculty) facultiesSet.add(p.faculty);
  });

  return {
    name: uniName,
    programs,
    programCount: programs.length,
    concoursCount: programs.filter((p) => p.requiresConcours).length,
    faculties: Array.from(facultiesSet).sort(),
    isPrivate: programs.some((p) => p.institution_id),
  };
};

export const fetchFeaturedInstitutions = async () => {
  return cachedQuery("featured_institutions", 10 * 60 * 1000, async () => {
    try {
      const { data, error } = await supabase
        .from("institutions")
        .select("id, name, city, campus, whatsapp_number, website_url")
        .eq("subscription_tier", "FEATURED")
        .eq("verification_status", "VERIFIED");

      if (error) throw error;
      return data || [];
    } catch (err) {
      console.error("Failed to fetch featured institutions:", err);
      return [];
    }
  });
};

// --- Partner Portal API Queries ---

export const registerPartnerAccount = async ({
  email,
  password,
  fullName,
  institutionName,
  city,
  campus,
  whatsappNumber,
  websiteUrl,
  partnerType,
}) => {
  // 1. Sign up Supabase user
  const { data: authData, error: authError } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: {
        full_name: fullName,
        user_type: "INSTITUTION_ADMIN",
      },
    },
  });

  if (authError) throw authError;

  const user = authData.user;
  if (!user) throw new Error("Registration failed.");

  const slug = institutionName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");

  // Generate UUID on client to avoid RLS .select() 403 failures
  const institutionId = typeof crypto !== "undefined" && crypto.randomUUID
    ? crypto.randomUUID()
    : "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
        const r = (Math.random() * 16) | 0;
        return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
      });

  const institutionRecord = {
    id: institutionId,
    name: institutionName,
    slug,
    type: partnerType || "PRIVATE_IPES",
    city: city || "Douala / Yaounde",
    campus: campus || "Main Campus",
    whatsapp_number: whatsappNumber,
    website_url: websiteUrl || "",
    verification_status: "PENDING",
  };

  // 2. Create Institution Record
  const { error: instError } = await supabase
    .from("institutions")
    .insert([institutionRecord]);

  if (instError) {
    console.error("Institution creation error:", instError);
    throw instError;
  }

  // 3. Link user to institution
  const { error: memberError } = await supabase
    .from("institution_members")
    .insert([
      {
        user_id: user.id,
        institution_id: institutionId,
        role: "INSTITUTION_ADMIN",
      },
    ]);

  if (memberError) {
    console.error("Membership linkage error:", memberError);
    throw memberError;
  }

  return {
    user,
    institution: institutionRecord,
  };
};

export const getPartnerProfile = async (userId) => {
    try {
    const { data, error } = await supabase
      .from("institution_members")
      .select(
        `
        role,
        institutions (*)
      `,
      )
      .eq("user_id", userId)
      .maybeSingle();

    if (error || !data || !data.institutions) {
      return null;
    }
    // Return institution with subscription_tier (added to DB)
    return data.institutions;
  } catch (err) {
    console.error("Failed to load partner profile:", err);
    return null;
  }
};

export const fetchPartnerInstitutionPrograms = async (
  institutionId,
  uniName,
) => {
  if (!institutionId && !uniName) {
    return [];
  }
  try {
    let query = supabase.from("programs").select(`
      *,
      institutions:institution_id (subscription_tier, whatsapp_number)
    `);
    if (institutionId) {
      query = query.eq("institution_id", institutionId);
    } else {
      query = query.eq("university", uniName);
    }
    const { data, error } = await query;
    if (error) throw error;
    return data || [];
  } catch (err) {
    console.warn("Falling back for partner programs:", err);
    return (fallbackPrograms || []).filter(
      (p) => p.institution_id === institutionId || p.university === uniName,
    );
  }
};

export const createPartnerProgram = async (programData) => {
  const newProgram = {
    id: `IPES-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 6)}`,
    name: programData.name,
    university: programData.university,
    faculty: programData.faculty,
    campus: programData.campus || "Main Campus",
    durations: parseInt(programData.durations || 3, 10),
    tuition_fee_xaf: programData.tuitionFee
      ? parseFloat(programData.tuitionFee)
      : null,
    requires_concour:
      programData.requiresConcour === true ||
      programData.requiresConcour === "true",
    portal_url: programData.portalUrl || "",
    required_al_subjects: programData.requiredALSubjects || "",
    tags: Array.isArray(programData.tags)
      ? programData.tags
      : (programData.tags || "")
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean),
    degree_obtained: programData.degreeObtained || "",
    careers: Array.isArray(programData.careers)
      ? programData.careers
      : (programData.careers || "")
          .split(",")
          .map((c) => c.trim())
          .filter(Boolean),
    descriptions: programData.descriptions || "",
    institution_id: programData.institutionId || null,
    is_approved: false,
  };

  const { data, error } = await supabase
    .from("programs")
    .insert([newProgram])
    .select();
  if (error) {
    console.error("Error creating program:", error);
    // Append to local fallback if DB write blocked
    fallbackPrograms.unshift(newProgram);
    return [newProgram];
  }
  return data;
};

export const createPartnerProgramsBulk = async (programsArray = []) => {
  if (!Array.isArray(programsArray) || programsArray.length === 0) return [];
  // Normalize records similar to single-create helper
  const normalized = programsArray.map((programData) => ({
    id:
      programData.id ||
      `IPES-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 6)}`,
    name: programData.name,
    university: programData.university,
    faculty: programData.faculty,
    campus: programData.campus || "Main Campus",
    durations: parseInt(programData.durations || 3, 10),
    tuition_fee_xaf: programData.tuition_fee_xaf
      ? parseFloat(programData.tuition_fee_xaf)
      : programData.tuitionFee
        ? parseFloat(programData.tuitionFee)
        : null,
    requires_concour:
      programData.requires_concour === true ||
      String(programData.requires_concour).toLowerCase() === "true" ||
      programData.requiresConcour === "true",
    portal_url: programData.portal_url || programData.portalUrl || "",
    required_al_subjects:
      programData.required_al_subjects || programData.requiredALSubjects || "",
    tags: Array.isArray(programData.tags)
      ? programData.tags
      : (programData.tags || "")
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean),
    degree_obtained: programData.degree_obtained || programData.degreeObtained || "",
    careers: Array.isArray(programData.careers)
      ? programData.careers
      : (programData.careers || "")
          .split(",")
          .map((c) => c.trim())
          .filter(Boolean),
    descriptions: programData.descriptions || "",
    institution_id:
      programData.institutionId || programData.institution_id || null,
    is_approved: false,
  }));

  try {
    const { data, error } = await supabase
      .from("programs")
      .insert(normalized)
      .select();
    if (error) {
      console.error("Bulk insert error:", error);
      // Fallback: prepend to local fallback data
      normalized.reverse().forEach((p) => fallbackPrograms.unshift(p));
      return normalized;
    }
    return data || normalized;
  } catch (err) {
    console.error("Bulk create failed:", err);
    normalized.reverse().forEach((p) => fallbackPrograms.unshift(p));
    return normalized;
  }
};

export const updatePartnerProgram = async (programId, programData) => {
  const payload = {
    name: programData.name,
    university: programData.university,
    faculty: programData.faculty,
    campus: programData.campus,
    durations: parseInt(programData.durations || 3, 10),
    tuition_fee_xaf: programData.tuitionFee
      ? parseFloat(programData.tuitionFee)
      : null,
    requires_concour:
      programData.requiresConcour === true ||
      programData.requiresConcour === "true",
    portal_url: programData.portalUrl,
    required_al_subjects: programData.requiredALSubjects,
    tags: Array.isArray(programData.tags)
      ? programData.tags
      : (programData.tags || "")
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean),
    degree_obtained: programData.degreeObtained,
    careers: Array.isArray(programData.careers)
      ? programData.careers
      : (programData.careers || "")
          .split(",")
          .map((c) => c.trim())
          .filter(Boolean),
    descriptions: programData.descriptions,
  };

  const { data, error } = await supabase
    .from("programs")
    .update(payload)
    .eq("id", programId)
    .select();
  if (error) {
    console.error("Error updating program:", error);
    throw error;
  }
  return data;
};

export const deletePartnerProgram = async (programId) => {
  const { data, error } = await supabase
    .from("programs")
    .delete()
    .eq("id", programId);
  if (error) {
    console.error("Error deleting program:", error);
    throw error;
  }
  return data;
};

// --- Payments API ---
export const initiateSubscriptionPayment = async (institutionId, amount, description) => {
  const headers = await getAuthHeaders();
  const response = await axios.post(
    `${API_URL}/create-intent`,
    {
      institution_id: institutionId,
      amount: parseFloat(amount),
      description: description,
    },
    { headers }
  );
  return response.data;
};

export const initiateDirectPayment = async ({
  institutionId,
  amount,
  phone,
  name,
  email,
  description,
}) => {
  const headers = await getAuthHeaders();
  const response = await axios.post(
    `${API_URL}/create-direct-pay`,
    {
      institution_id: institutionId,
      amount: parseFloat(amount),
      phone,
      name,
      email,
      description,
    },
    { headers }
  );
  return response.data;
};

export const checkPaymentStatus = async (transId) => {
  const response = await axios.get(`${API_URL}/status/${transId}`);
  return response.data;
};

// --- Resilient Auto-recovery Helper for Broken Registrations ---
export const recoverPartnerProfile = async (user) => {
  const institutionId = typeof crypto !== "undefined" && crypto.randomUUID
    ? crypto.randomUUID()
    : "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
        const r = (Math.random() * 16) | 0;
        return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
      });

  const slug = `recovered-${user.id.substring(0, 8)}`;
  const institutionRecord = {
    id: institutionId,
    name: user.user_metadata?.full_name 
      ? `${user.user_metadata.full_name}'s Institute` 
      : "My Private Institute",
    slug,
    type: "PRIVATE_IPES",
    city: "Douala",
    campus: "Main Campus",
    whatsapp_number: "237600000000",
    website_url: "",
    verification_status: "PENDING",
  };

  // 1. Create Institution
  await supabase.from("institutions").insert([institutionRecord]);
  
  // 2. Create Membership Linkage
  await supabase.from("institution_members").insert([
    {
      user_id: user.id,
      institution_id: institutionId,
      role: "INSTITUTION_ADMIN",
    },
  ]);

  return institutionRecord;
};

const DEFAULT_GUIDE_COVER =
  "https://images.unsplash.com/photo-1523050854058-8df90110c9f1?q=80&w=800&auto=format&fit=crop";

const normalizeGuide = (g) => {
  if (!g) return null;
  return {
    ...g,
    readTime: g.readTime || g.read_time || "5 min read",
    read_time: g.read_time || g.readTime || "5 min read",
    image: g.image || DEFAULT_GUIDE_COVER,
    date:
      g.date ||
      (g.created_at
        ? new Date(g.created_at).toLocaleDateString("en-US", {
            month: "short",
            day: "numeric",
            year: "numeric",
          })
        : "Recently"),
    author: g.author || "Klarify Team",
    author_role: g.author_role || "Contributor",
    takeaways: Array.isArray(g.takeaways) ? g.takeaways : [],
    content: Array.isArray(g.content) ? g.content : [],
    status: g.status || (g.published ? "published" : "pending_review"),
  };
};

/**
 * Fetch all published educational guides from Supabase (lean card columns + 5 min TTL cache).
 * Gracefully falls back to local data if the database table is missing/empty.
 */
export const fetchGuides = async ({ forceRefresh = false } = {}) => {
  return cachedQuery(
    "guides:list",
    5 * 60 * 1000,
    async () => {
      try {
        const { data, error } = await supabase
          .from("guides")
          .select(
            "id, slug, title, description, category, image, read_time, author, author_role, date, published, status, created_at"
          )
          .eq("published", true)
          .order("created_at", { ascending: false });

        if (error || !data || data.length === 0) {
          return guidesData.filter((g) => g.published).map(normalizeGuide);
        }
        return data.map(normalizeGuide);
      } catch (err) {
        console.warn("Exception during fetchGuides, falling back to local data:", err);
        return guidesData.filter((g) => g.published).map(normalizeGuide);
      }
    },
    { forceRefresh }
  );
};

/**
 * Fetch a single guide from Supabase by slug (cached for 5 min).
 * Gracefully falls back to local data if the database table is missing/empty.
 */
export const fetchGuideBySlug = async (slug) => {
  return cachedQuery(`guides:slug:${slug}`, 5 * 60 * 1000, async () => {
    try {
      const { data, error } = await supabase
        .from("guides")
        .select("*")
        .eq("slug", slug)
        .single();

      if (error || !data) {
        return normalizeGuide(guidesData.find((g) => g.slug === slug));
      }
      return normalizeGuide(data);
    } catch (err) {
      console.warn(`Exception during fetchGuideBySlug for ${slug}, falling back to local data:`, err);
      return normalizeGuide(guidesData.find((g) => g.slug === slug));
    }
  });
};

/**
 * Check if the currently logged-in user is a Klarify Platform Admin (cached 15 min per email).
 */
export const checkIsPlatformAdmin = async (user) => {
  if (!user?.email) return false;
  const emailLower = user.email.toLowerCase();
  if (emailLower === "adminklarify@gmail.com") return true;

  return cachedQuery(`admin_check:${emailLower}`, 15 * 60 * 1000, async () => {
    try {
      const { data, error } = await supabase
        .from("platform_admins")
        .select("email, role")
        .ilike("email", emailLower)
        .maybeSingle();

      if (!error && data) return true;
    } catch {
      // Fallback below
    }
    return false;
  });
};

/**
 * Fetch guides authored by the logged-in contributor.
 */
export const fetchMyGuides = async (userId) => {
  if (!userId) return [];
  const { data, error } = await supabase
    .from("guides")
    .select("*")
    .eq("author_id", userId)
    .order("updated_at", { ascending: false });

  if (error) {
    console.warn("fetchMyGuides error:", error);
    return [];
  }
  return (data || []).map(normalizeGuide);
};

/**
 * Admin: Fetch all guides across all statuses (pending_review, published, draft, rejected).
 */
export const fetchAllGuidesForAdmin = async () => {
  const { data, error } = await supabase
    .from("guides")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) throw error;
  return (data || []).map(normalizeGuide);
};

/**
 * Create or update an educational guide (Contributor or Admin).
 */
export const saveGuide = async (guidePayload, existingId = null) => {
  const now = new Date().toISOString();
  const payload = {
    ...guidePayload,
    updated_at: now,
  };

  if (existingId) {
    const { data, error } = await supabase
      .from("guides")
      .update(payload)
      .eq("id", existingId)
      .select()
      .single();
    if (error) throw error;
    invalidateCache("guides:");
    invalidateCache("admin:overview");
    return normalizeGuide(data);
  }

  const { data, error } = await supabase
    .from("guides")
    .insert([payload])
    .select()
    .single();
  if (error) throw error;
  invalidateCache("guides:");
  invalidateCache("admin:overview");
  return normalizeGuide(data);
};

/**
 * Admin: Approve/Publish, Unpublish, or Reject a guide.
 */
export const updateGuideStatus = async (guideId, status, rejectionReason = null) => {
  const isPublished = status === "published";
  const { data, error } = await supabase
    .from("guides")
    .update({
      status,
      published: isPublished,
      rejection_reason: rejectionReason,
      updated_at: new Date().toISOString(),
    })
    .eq("id", guideId)
    .select()
    .single();
  if (error) throw error;
  invalidateCache("guides:");
  invalidateCache("admin:overview");
  return normalizeGuide(data);
};

/**
 * Admin or Draft Author: Permanently delete a guide.
 */
export const deleteGuide = async (guideId) => {
  const { error } = await supabase.from("guides").delete().eq("id", guideId);
  if (error) throw error;
  invalidateCache("guides:");
  invalidateCache("admin:overview");
  return true;
};

// --- Platform Admin Command Center Endpoints ---

export const fetchAdminOverview = async ({ forceRefresh = false } = {}) => {
  return cachedQuery(
    "admin:overview",
    60 * 1000,
    async () => {
      try {
        const headers = await getAuthHeaders();
        const response = await axios.get(`${API_URL}/admin/overview`, {
          headers,
          params: forceRefresh ? { refresh: "1" } : undefined,
          timeout: 8000,
        });
        if (response.data && response.data.metrics) {
          return response.data;
        }
      } catch (backendErr) {
        console.warn("Admin backend overview unavailable, falling back to direct Supabase queries:", backendErr);
      }

      // Direct Supabase fallback so Admin Command Center never renders blank
      const safeCount = async (table) => {
        try {
          const { count } = await supabase.from(table).select("id", { count: "exact", head: true });
          return count || 0;
        } catch {
          return 0;
        }
      };

      const [
        total_programs,
        total_gce_records,
        total_career_tracks,
        total_learning_resources,
        total_saved_programs,
        total_saved_roadmaps,
        instRes,
        guidesRes,
        lrRes,
      ] = await Promise.all([
        safeCount("programs"),
        safeCount("gce_results"),
        safeCount("career_tracks"),
        safeCount("learning_resources"),
        safeCount("saved_programs"),
        safeCount("user_roadmaps"),
        supabase.from("institutions").select("*").order("created_at", { ascending: false }),
        supabase.from("guides").select("id, title, slug, status, published, author, category, created_at").order("created_at", { ascending: false }),
        supabase.from("learning_resources").select("*").order("created_at", { ascending: false }),
      ]);

      const institutions = instRes.data || [];
      const guides = guidesRes.data || [];
      const allLr = lrRes.data || [];
      const creator_resources = allLr.filter((r) => r.creator_user_id || !r.is_approved);

      const tier_breakdown = { STARTER: 0, PRO: 0, FEATURED: 0 };
      institutions.forEach((i) => {
        const t = (i.subscription_tier || "STARTER").toUpperCase();
        if (tier_breakdown[t] !== undefined) tier_breakdown[t] += 1;
      });

      return {
        status: "success",
        source: "supabase_fallback",
        metrics: {
          total_programs,
          total_gce_records,
          total_career_tracks,
          total_learning_resources,
          total_institutions: institutions.length,
          verified_institutions: institutions.filter((i) => i.verification_status === "VERIFIED").length,
          pending_institutions: institutions.filter((i) => i.verification_status !== "VERIFIED").length,
          total_saved_programs,
          total_saved_roadmaps,
          guides_published: guides.filter((g) => g.published || g.status === "published").length,
          guides_pending: guides.filter((g) => g.status === "pending_review").length,
          pending_creator_resources: creator_resources.filter((r) => !r.is_approved).length,
        },
        tier_breakdown,
        top_bookmarked_programs: [],
        top_career_tracks: [],
        institutions,
        creator_resources,
        recent_guides: guides.slice(0, 8),
      };
    },
    { forceRefresh }
  );
};

export const adminUpdateInstitutionStatus = async (institutionId, verificationStatus) => {
  const headers = await getAuthHeaders();
  const response = await axios.patch(
    `${API_URL}/admin/institutions/${institutionId}/status`,
    { verification_status: verificationStatus },
    { headers },
  );
  invalidateCache("featured_institutions");
  invalidateCache("admin:overview");
  return response.data;
};

export const adminUpdateResourceStatus = async (resourceId, updates) => {
  const headers = await getAuthHeaders();
  const response = await axios.patch(
    `${API_URL}/admin/resources/${resourceId}/status`,
    updates,
    { headers },
  );
  invalidateCache("admin:overview");
  return response.data;
};

export const adminDeleteResource = async (resourceId) => {
  const headers = await getAuthHeaders();
  const response = await axios.delete(`${API_URL}/admin/resources/${resourceId}`, { headers });
  invalidateCache("admin:overview");
  return response.data;
};
