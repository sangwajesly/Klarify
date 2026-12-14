import skillCatalog from "../data/skillCatalog.json";
import programsData from "../data/programs.json";
import { supabase } from "./supabase";

export const CAREER_PATHS = skillCatalog.career_paths || [];
export const CAREER_TRACKS = skillCatalog.career_tracks || [];
export const INTEREST_KEYWORDS = skillCatalog.interest_keywords || [];
export const INDUSTRY_DOMAINS = skillCatalog.industry_domains || [];
export const BASE_LEARNING_RESOURCES = skillCatalog.learning_resources || [];

/**
 * Fetch approved, active learning_resources from Supabase (independent trainers,
 * vocational centers, tech academies, and companies). Falls back gracefully to []
 * if the table has not yet been migrated.
 */
export async function fetchLiveCreatorResources() {
  try {
    const { data, error } = await supabase
      .from("learning_resources")
      .select("*")
      .eq("is_approved", true)
      .eq("is_active", true)
      .order("created_at", { ascending: false });

    if (error || !data) return [];
    return data;
  } catch {
    return [];
  }
}

export function mergeResources(liveResources = []) {
  if (!liveResources || liveResources.length === 0) return BASE_LEARNING_RESOURCES;
  // Deduplicate by slug || id (Supabase rows have UUID id + slug matching local JSON id)
  const seen = new Set();
  const merged = [];
  for (const item of [...liveResources, ...BASE_LEARNING_RESOURCES]) {
    const key = item.slug || item.id || `${item.track_id}-${item.title}`;
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push(item);
  }
  return merged;
}

function getMatchingDegreePrograms(track) {
  const keywords = (track.degree_keywords || []).map((k) => k.toLowerCase());
  if (keywords.length === 0) return [];

  const matches = (programsData || []).filter((p) => {
    const name = (p.name || "").toLowerCase();
    const tags = Array.isArray(p.tags) ? p.tags.join(" ").toLowerCase() : "";
    return keywords.some((k) => name.includes(k) || tags.includes(k));
  });

  return matches.slice(0, 4).map((p) => ({
    id: p.id,
    type: "degree",
    title: p.name,
    provider: p.university,
    university: p.university,
    faculty: p.faculty,
    delivery_mode: "onsite",
    city: "Cameroon",
    cost_type: "paid",
    cost_label: p.tuition_fee_xaf ? `${Number(p.tuition_fee_xaf).toLocaleString()} XAF` : "University Program",
    duration_label: p.durations ? `${p.durations} Years` : "3 Years",
    requiresConcours: p.requiresConcour === "true" || p.requiresConcour === true,
    url: `/programs/${p.id}`,
    description: p.descriptions || `Accredited degree program offered at ${p.university}.`,
  }));
}

export function buildRoadmapSchedule(track, acquiredIds = new Set(), weeklyHours = 8, domainPack = null) {
  const hoursPerWeek = Math.max(2, Math.min(40, Number(weeklyHours) || 8));
  const competencies = track.core_competencies || [];
  let cumulativeWeek = 1;
  let totalHours = 0;

  const phases = (track.roadmap_phases || []).map((phase) => {
    const pNum = phase.phase;
    const phaseComps = competencies.filter((c) => c.phase === pNum);
    const acquiredInPhase = phaseComps.filter((c) => acquiredIds.has(c.id));
    const fastTrack = phaseComps.length > 0 && acquiredInPhase.length === phaseComps.length;

    const origHours = Number(phase.estimated_hours) || 24;
    const effectiveHours = fastTrack ? Math.max(4, Math.round(origHours * 0.25)) : origHours;
    const weeks = Math.max(1, Math.ceil(effectiveHours / hoursPerWeek));

    const startWeek = cumulativeWeek;
    const endWeek = cumulativeWeek + weeks - 1;
    cumulativeWeek = endWeek + 1;
    totalHours += effectiveHours;

    let milestone = phase.milestone_project || "";
    let description = phase.description || "";
    if (pNum === 3 && domainPack) {
      milestone = domainPack.capstone || milestone;
      description = `${description} Domain Focus: ${domainPack.focus || ""}`.trim();
    }

    return {
      phase: pNum,
      title: phase.title,
      description,
      estimated_hours: effectiveHours,
      original_hours: origHours,
      weeks,
      week_range: startWeek === endWeek ? `Week ${startWeek}` : `Weeks ${startWeek}-${endWeek}`,
      fast_track: fastTrack,
      key_topics: phase.key_topics || [],
      milestone_project: milestone,
    };
  });

  return {
    weekly_hours: hoursPerWeek,
    total_hours: totalHours,
    total_weeks: Math.max(1, cumulativeWeek - 1),
    phases,
  };
}

function groupResources(resources, degreePrograms) {
  const grouped = {
    course: [],
    video: [],
    book: [],
    bootcamp: [],
    vocational_training: [],
    internship: [],
    fellowship: [],
    degree: degreePrograms || [],
  };
  resources.forEach((r) => {
    const key = r.type || "course";
    if (grouped[key]) grouped[key].push(r);
    else grouped.course.push(r);
  });
  return grouped;
}

/**
 * TIER 1: Track-first recommendation engine.
 * Recommends Career Tracks first (with all multi-modal resources attached),
 * so users can filter/sort by format & delivery mode AFTER recommendations are generated.
 */
export function evaluateTrackRecommendations(input = {}, liveResources = []) {
  const {
    startingLevel = "beginner",
    selectedPaths = [],
    interestKeywords = [],
    skills = [],
    goal = "job_ready",
    weeklyHours = 8,
  } = input;

  const userSkillIds = new Set(
    (skills || []).map((s) => (typeof s === "string" ? s : s.id))
  );
  const isZeroSkill = userSkillIds.size === 0 || startingLevel === "beginner";

  const pathsById = CAREER_PATHS.reduce((acc, p) => {
    acc[p.id] = p;
    return acc;
  }, {});

  // Resolve target paths from explicit selections OR undecided interest keywords
  const targetPathIds = new Set(selectedPaths || []);
  const kwMap = INTEREST_KEYWORDS.reduce((acc, k) => {
    acc[k.id] = k.paths || [];
    return acc;
  }, {});
  (interestKeywords || []).forEach((kw) => {
    (kwMap[kw] || []).forEach((pid) => targetPathIds.add(pid));
  });

  const allResources = mergeResources(liveResources);

  const scored = CAREER_TRACKS.map((track) => {
    const competencies = track.core_competencies || [];
    const acquired = competencies.filter((c) => userSkillIds.has(c.id));
    const missing = competencies.filter((c) => !userSkillIds.has(c.id));

    // 1. Path & Keyword Alignment (0 - 45)
    let pathScore = 28;
    if (targetPathIds.size > 0) {
      pathScore = targetPathIds.has(track.path_id) ? 45 : 8;
    }

    // 2. Goal & Entry-Friendliness Fit (0 - 25)
    let goalScore = 15;
    if (startingLevel === "beginner") {
      goalScore = track.entry_friendly ? 25 : 12;
    }
    if (goal === "remote_income" && (track.work_modes || []).includes("remote")) {
      goalScore = Math.min(25, goalScore + 8);
    } else if (goal === "practical_trade" && ["technical_trades", "culinary_crafts"].includes(track.path_id)) {
      goalScore = 25;
    } else if (goal === "internship") {
      goalScore = Math.min(25, goalScore + 5);
    }

    // 3. Competency / Readiness Score (0 - 30)
    let compScore = 0;
    let readinessLabel = "";
    let readinessNote = "";

    if (userSkillIds.size === 0) {
      compScore = track.entry_friendly ? 24 : 16;
      readinessLabel = track.entry_friendly ? "Foundation Ready" : "Guided Growth Track";
      readinessNote = "No prior skills required. Start cleanly from Phase 1 Foundations.";
    } else {
      const ratio = competencies.length > 0 ? acquired.length / competencies.length : 0;
      compScore = Math.round(ratio * 30);
      if (ratio >= 0.6) {
        readinessLabel = "Strong Match";
        readinessNote = `You already cover ${acquired.length} of ${competencies.length} core competencies. Fast-track to advanced milestones.`;
      } else if (ratio > 0) {
        readinessLabel = "Building Momentum";
        readinessNote = `You bring ${acquired.length} relevant foundation skill(s) into this track.`;
      } else {
        readinessLabel = "Career Switch Track";
        readinessNote = "Your existing background is transferable. Start with core track fundamentals and use Deeper Personalization to connect your domain.";
      }
    }

    const fitScore = Math.min(99, Math.round(pathScore + goalScore + compScore));
    const trackResources = allResources.filter((r) => r.track_id === track.id);
    const degreePrograms = getMatchingDegreePrograms(track);
    const groupedResources = groupResources(trackResources, degreePrograms);
    const roadmap = buildRoadmapSchedule(track, userSkillIds, weeklyHours);
    const parentPath = pathsById[track.path_id] || {};

    return {
      track: {
        ...track,
        path_name: parentPath.name || "",
      },
      fitScore,
      isZeroSkill,
      readinessLabel,
      readinessNote,
      acquiredCompetencies: acquired,
      missingCompetencies: missing,
      resources: trackResources,
      groupedResources,
      degreePrograms,
      totalResources: trackResources.length + degreePrograms.length,
      roadmap,
    };
  });

  scored.sort((a, b) => b.fitScore - a.fitScore);

  return {
    tier: 1,
    startingLevel,
    goal,
    isZeroSkill,
    tracks: scored.slice(0, 6),
    availableIndustryDomains: INDUSTRY_DOMAINS,
  };
}

/**
 * TIER 2: Deeper personalization for a chosen track.
 * Injects Domain Knowledge, connects prior background, re-ranks resources
 * for city/budget/device, and recalculates the weekly roadmap schedule.
 */
export function deepenTrackRecommendation(input = {}, liveResources = []) {
  const {
    trackId,
    industryDomain = "general",
    background = "",
    weeklyHours = 8,
    city = "Douala",
    budget = "all",
    device = "laptop",
    skills = [],
  } = input;

  const track = CAREER_TRACKS.find((t) => t.id === trackId);
  if (!track) return null;

  const userSkillIds = new Set(
    (skills || []).map((s) => (typeof s === "string" ? s : s.id))
  );

  const domainKey = (industryDomain || "general").toLowerCase();
  const specs = track.domain_specializations || {};
  const domainPack = specs[domainKey] || specs.general || {
    title: `${track.name} (${domainKey} Focus)`,
    focus: `Apply ${track.name} to real-world ${domainKey} challenges in Cameroon and remote markets.`,
    capstone: `Build a portfolio project solving a real ${domainKey} problem using ${track.name}.`,
  };

  const bg = (background || "").trim();
  const backgroundInsight = bg
    ? `Your background in ${bg} is a real advantage. Pairing ${bg} domain context with ${track.name} helps you stand out for specialized roles.`
    : "";

  const cityLower = (city || "").trim().toLowerCase();
  const allResources = mergeResources(liveResources);
  const trackResources = allResources.filter((r) => r.track_id === track.id);

  const rankResource = (res) => {
    let score = 0;
    const tags = (res.domain_tags || []).map((t) => t.toLowerCase());
    if (tags.includes(domainKey)) score += 30;
    if (budget === "free_only" && ["free", "scholarship", "stipend"].includes(res.cost_type)) score += 25;
    if (cityLower && (res.city || "").toLowerCase().includes(cityLower)) score += 20;
    if (device === "smartphone" && res.mobile_friendly !== false) {
      score += 15;
      if (["video", "book", "vocational_training"].includes(res.type)) score += 10;
    }
    return score;
  };

  let ranked = [...trackResources].sort((a, b) => rankResource(b) - rankResource(a));
  if (budget === "free_only") {
    const freeOnly = ranked.filter((r) => ["free", "scholarship", "stipend"].includes(r.cost_type));
    if (freeOnly.length > 0) ranked = freeOnly;
  }

  const degreePrograms = getMatchingDegreePrograms(track);
  const roadmap = buildRoadmapSchedule(track, userSkillIds, weeklyHours, domainPack);

  return {
    tier: 2,
    trackId: track.id,
    industryDomain: domainKey,
    domainPack,
    backgroundInsight,
    constraintsApplied: { city, budget, device, weeklyHours },
    resources: ranked,
    groupedResources: groupResources(ranked, degreePrograms),
    roadmap,
  };
}

/**
 * Legacy compatibility wrapper (preserves role/matchScore/acquiredSkills/missingSkills shape for Profile.jsx)
 */
export function evaluateSkillGaps(userSkills = [], preferences = {}) {
  const result = evaluateTrackRecommendations({
    skills: userSkills,
    selectedPaths: preferences.selectedPaths || [],
    interestKeywords: preferences.interestKeywords || [],
    startingLevel: preferences.startingLevel || (userSkills.length === 0 ? "beginner" : "practicing"),
    goal: preferences.goal || "job_ready",
    weeklyHours: preferences.weeklyHours || 8,
  });

  return (result.tracks || []).map((item) => ({
    ...item,
    role: {
      id: item.track.id,
      title: item.track.name,
      domain: item.track.path_name,
      description: item.track.summary,
      salaryRange: item.track.salary_range,
    },
    matchScore: item.fitScore,
    acquiredSkills: item.acquiredCompetencies || [],
    missingSkills: item.missingCompetencies || [],
  }));
}
