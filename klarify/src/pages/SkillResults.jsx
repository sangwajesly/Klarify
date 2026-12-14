import React, { useState, useMemo, useEffect } from "react";
import { useLocation, useNavigate, Link } from "react-router-dom";
import {
  Briefcase,
  CheckCircle2,
  ExternalLink,
  BookOpen,
  Laptop,
  GraduationCap,
  Building,
  RotateCcw,
  Globe,
  MapPin,
  TrendingUp,
  DollarSign,
  SlidersHorizontal,
  Sparkles,
  Clock,
  Calendar,
  Bookmark,
  BookmarkCheck,
  Video,
  Award,
  Wrench,
  MessageCircle,
  ChevronDown,
  ChevronUp,
  Check,
  PlayCircle,
  X,
} from "lucide-react";
import Layout from "../components/Layout";
import SEOHead from "../components/SEOHead";
import {
  evaluateTrackRecommendations,
  deepenTrackRecommendation,
  buildRoadmapSchedule,
  fetchLiveCreatorResources,
  INDUSTRY_DOMAINS,
} from "../services/skillGapEngine";
import {
  resolveResourceUrl,
  trackResourceClick,
  getVideoEmbedUrl,
} from "../utils/affiliateLinks";
import { useAuth } from "../context/AuthContext";
import { supabase } from "../services/supabase";
import {
  getSavedCourses,
  saveCourse,
  removeSavedCourse,
  getSavedInternships,
  saveInternship,
  removeSavedInternship,
} from "../services/savedItemsService";

const RESOURCE_TYPE_TABS = [
  { id: "all", label: "All" },
  { id: "course", label: "Courses", icon: Laptop },
  { id: "video", label: "Videos", icon: Video },
  { id: "book", label: "Books", icon: BookOpen },
  { id: "bootcamp", label: "Bootcamps", icon: Sparkles },
  { id: "vocational_training", label: "Vocational", icon: Wrench },
  { id: "internship", label: "Internships", icon: Briefcase },
  { id: "fellowship", label: "Fellowships", icon: Award },
  { id: "degree", label: "Degrees", icon: GraduationCap },
];

const DELIVERY_FILTERS = [
  { id: "all", label: "All Modes" },
  { id: "remote", label: "Remote" },
  { id: "onsite", label: "Onsite" },
  { id: "hybrid", label: "Hybrid" },
];

const WEEKLY_HOUR_OPTIONS = [5, 8, 12, 20];

const CITIES = ["Douala", "Yaounde", "Buea", "Bamenda", "Bafoussam", "Limbe", "Garoua", "Other"];

const TYPE_BADGE_STYLES = {
  course: "bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border-blue-200/70 dark:border-blue-800/50",
  video: "bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-200/70 dark:border-rose-800/50",
  book: "bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-200/70 dark:border-amber-800/50",
  bootcamp: "bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 border-purple-200/70 dark:border-purple-800/50",
  vocational_training: "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200/70 dark:border-emerald-800/50",
  internship: "bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border-indigo-200/70 dark:border-indigo-800/50",
  fellowship: "bg-secondary-500/15 text-secondary-800 dark:text-secondary-300 border-secondary-500/30",
  degree: "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700",
};

const TYPE_LABELS = {
  course: "Course",
  video: "Video",
  book: "Book",
  bootcamp: "Bootcamp",
  vocational_training: "Vocational Training",
  internship: "Internship",
  fellowship: "Fellowship",
  degree: "University Degree",
};

const SkillResults = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const stateData = location.state || {};

  // Tier 1 inputs from navigation or sessionStorage
  const userSkills = useMemo(() => {
    try {
      return (
        stateData.skills ||
        JSON.parse(sessionStorage.getItem("flow_user_skills") || "[]")
      );
    } catch {
      return [];
    }
  }, [stateData.skills]);

  const rawPreferences = useMemo(() => {
    try {
      return (
        stateData.preferences ||
        JSON.parse(sessionStorage.getItem("flow_user_preferences") || "{}")
      );
    } catch {
      return {};
    }
  }, [stateData.preferences]);

  // Live creator / partner resources from Supabase
  const [liveResources, setLiveResources] = useState([]);
  useEffect(() => {
    let mounted = true;
    fetchLiveCreatorResources().then((rows) => {
      if (mounted && rows.length > 0) setLiveResources(rows);
    });
    return () => {
      mounted = false;
    };
  }, []);

  // Tier 1 Evaluation
  const tier1Result = useMemo(() => {
    return evaluateTrackRecommendations(
      {
        startingLevel: rawPreferences.startingLevel || (userSkills.length === 0 ? "beginner" : "practicing"),
        selectedPaths: rawPreferences.selectedPaths || [],
        interestKeywords: rawPreferences.interestKeywords || [],
        skills: userSkills,
        goal: rawPreferences.goal || "job_ready",
        weeklyHours: rawPreferences.weeklyHours || 8,
      },
      liveResources
    );
  }, [userSkills, rawPreferences, liveResources]);

  const [selectedTrackId, setSelectedTrackId] = useState(null);
  const activeEval = useMemo(() => {
    const list = tier1Result.tracks || [];
    if (list.length === 0) return null;
    return list.find((t) => t.track.id === selectedTrackId) || list[0];
  }, [tier1Result, selectedTrackId]);

  // Roadmap weekly hours & completed phase tracking
  const [weeklyHours, setWeeklyHours] = useState(rawPreferences.weeklyHours || 8);
  const [completedPhasesMap, setCompletedPhasesMap] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("klarify_roadmap_progress") || "{}");
    } catch {
      return {};
    }
  });
  const [roadmapSavedNotice, setRoadmapSavedNotice] = useState(false);

  // Post-recommendation resource filters (Recommend First -> Filter After)
  const [activeResourceType, setActiveResourceType] = useState("all");
  const [activeDeliveryMode, setActiveDeliveryMode] = useState("all");
  const [freeOnlyFilter, setFreeOnlyFilter] = useState(false);

  // Tier 2 Deeper Personalization state
  const [showDeepenPanel, setShowDeepenPanel] = useState(false);
  const [deepenForm, setDeepenForm] = useState({
    industryDomain: "general",
    background: "",
    city: "Douala",
    budget: "all",
    device: "laptop",
  });
  const [deepenResultsByTrack, setDeepenResultsByTrack] = useState({});

  // Embedded video preview modal for online creator courses
  const [previewVideo, setPreviewVideo] = useState(null);

  // Saved items
  const [savedCoursesList, setSavedCoursesList] = useState(() => getSavedCourses(user?.id));
  const [savedInternshipsList, setSavedInternshipsList] = useState(() => getSavedInternships(user?.id));

  const handleToggleSaveResource = (resource) => {
    const id = resource.id || resource.title;
    if (resource.type === "internship" || resource.type === "fellowship") {
      const isSaved = savedInternshipsList.some((i) => (i.id || i.title) === id);
      setSavedInternshipsList(
        isSaved ? removeSavedInternship(user?.id, id) : saveInternship(user?.id, resource)
      );
    } else {
      const isSaved = savedCoursesList.some((c) => (c.id || c.title) === id);
      setSavedCoursesList(
        isSaved ? removeSavedCourse(user?.id, id) : saveCourse(user?.id, resource)
      );
    }
  };

  const isResourceSaved = (resource) => {
    const id = resource.id || resource.title;
    if (resource.type === "internship" || resource.type === "fellowship") {
      return savedInternshipsList.some((i) => (i.id || i.title) === id);
    }
    return savedCoursesList.some((c) => (c.id || c.title) === id);
  };

  // Active Tier 2 override for currently selected track
  const activeTier2 = activeEval ? deepenResultsByTrack[activeEval.track.id] || null : null;

  // Dynamic roadmap recalculated whenever weeklyHours or Tier 2 changes
  const activeRoadmap = useMemo(() => {
    if (!activeEval) return null;
    const acquiredIds = new Set(
      (activeEval.acquiredCompetencies || []).map((c) => c.id)
    );
    return buildRoadmapSchedule(
      activeEval.track,
      acquiredIds,
      weeklyHours,
      activeTier2?.domainPack || null
    );
  }, [activeEval, weeklyHours, activeTier2]);

  // Combined resources for active track (Tier 2 ranked if available, else Tier 1)
  const allTrackResources = useMemo(() => {
    if (!activeEval) return [];
    const base = activeTier2 ? activeTier2.resources : activeEval.resources;
    const degrees = activeEval.degreePrograms || [];
    return [...base, ...degrees];
  }, [activeEval, activeTier2]);

  // Count per resource type for tabs
  const resourceTypeCounts = useMemo(() => {
    const counts = { all: allTrackResources.length };
    allTrackResources.forEach((r) => {
      const t = r.type || "course";
      counts[t] = (counts[t] || 0) + 1;
    });
    return counts;
  }, [allTrackResources]);

  // Filtered resources (Post-Recommendation Filtering!)
  const filteredResources = useMemo(() => {
    return allTrackResources.filter((res) => {
      if (activeResourceType !== "all" && res.type !== activeResourceType) return false;
      if (activeDeliveryMode !== "all" && res.delivery_mode !== activeDeliveryMode) return false;
      if (freeOnlyFilter && !["free", "scholarship", "stipend"].includes(res.cost_type)) return false;
      return true;
    });
  }, [allTrackResources, activeResourceType, activeDeliveryMode, freeOnlyFilter]);

  const handleApplyDeepen = (e) => {
    e.preventDefault();
    if (!activeEval) return;
    const deepened = deepenTrackRecommendation(
      {
        trackId: activeEval.track.id,
        industryDomain: deepenForm.industryDomain,
        background: deepenForm.background,
        weeklyHours,
        city: deepenForm.city,
        budget: deepenForm.budget,
        device: deepenForm.device,
        skills: userSkills,
      },
      liveResources
    );
    if (deepened) {
      setDeepenResultsByTrack((prev) => ({
        ...prev,
        [activeEval.track.id]: deepened,
      }));
      if (deepenForm.budget === "free_only") setFreeOnlyFilter(true);
      setShowDeepenPanel(false);
    }
  };

  const togglePhaseComplete = async (phaseNum) => {
    if (!activeEval) return;
    const trackId = activeEval.track.id;
    const current = completedPhasesMap[trackId] || [];
    const next = current.includes(phaseNum)
      ? current.filter((p) => p !== phaseNum)
      : [...current, phaseNum];
    const updatedMap = { ...completedPhasesMap, [trackId]: next };
    setCompletedPhasesMap(updatedMap);
    try {
      localStorage.setItem("klarify_roadmap_progress", JSON.stringify(updatedMap));
    } catch {
      // Ignore storage errors
    }

    if (user?.id) {
      try {
        await supabase.from("user_roadmaps").upsert(
          {
            user_id: user.id,
            track_id: trackId,
            tier1_profile: rawPreferences,
            tier2_profile: activeTier2 ? deepenForm : {},
            weekly_hours: weeklyHours,
            completed_phases: next,
            updated_at: new Date().toISOString(),
          },
          { onConflict: "user_id,track_id" }
        );
      } catch {
        // Table may not be migrated yet; localStorage still holds progress
      }
    }
  };

  const handleSaveRoadmap = async () => {
    if (!activeEval) return;
    const trackId = activeEval.track.id;
    const saved = completedPhasesMap[trackId] || [];
    try {
      const savedList = JSON.parse(localStorage.getItem("klarify_saved_roadmaps") || "[]");
      const filtered = savedList.filter((r) => r.trackId !== trackId);
      filtered.unshift({
        trackId,
        trackName: activeEval.track.name,
        pathName: activeEval.track.path_name,
        weeklyHours,
        totalWeeks: activeRoadmap?.total_weeks || 12,
        domainTitle: activeTier2?.domainPack?.title || null,
        savedAt: new Date().toISOString(),
      });
      localStorage.setItem("klarify_saved_roadmaps", JSON.stringify(filtered.slice(0, 10)));
    } catch {
      // Ignore
    }

    if (user?.id) {
      try {
        await supabase.from("user_roadmaps").upsert(
          {
            user_id: user.id,
            track_id: trackId,
            tier1_profile: rawPreferences,
            tier2_profile: activeTier2 ? deepenForm : {},
            weekly_hours: weeklyHours,
            completed_phases: saved,
            updated_at: new Date().toISOString(),
          },
          { onConflict: "user_id,track_id" }
        );
      } catch {
        // Ignore if table not yet migrated
      }
    }

    setRoadmapSavedNotice(true);
    setTimeout(() => setRoadmapSavedNotice(false), 3000);
  };

  if (!activeEval) return null;

  const completedPhases = completedPhasesMap[activeEval.track.id] || [];

  return (
    <Layout>
      <SEOHead
        title="Personalized Career Track & Roadmap | Klarify"
        description="Track-based career recommendations, structured weekly learning roadmaps, and multi-modal courses, bootcamps, vocational trainings, internships, and fellowships."
      />

      <div className="max-w-7xl mx-auto py-4 sm:py-8">
        {/* Top Header */}
        <div className="mb-6 flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
          <div>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-widest text-primary-600 dark:text-secondary-400 mb-1.5">
              <Sparkles size={13} />
              <span>Track-First Career Roadmap</span>
            </span>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              Your Recommended Career Tracks
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-2xl">
              {tier1Result.isZeroSkill
                ? "Tailored for a fresh start. Pick a track below to explore your step-by-step roadmap and filter by courses, videos, books, vocational trainings, internships, or fellowships."
                : "Matched to your chosen paths and existing competencies. Filter opportunities by format and delivery mode below."}
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => navigate("/flow?step=2")}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <RotateCcw size={14} />
              <span>Adjust Path</span>
            </button>
            <button
              type="button"
              onClick={handleSaveRoadmap}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary-500 hover:bg-primary-600 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
            >
              {roadmapSavedNotice ? <Check size={14} /> : <Bookmark size={14} />}
              <span>{roadmapSavedNotice ? "Roadmap Saved" : "Save Roadmap"}</span>
            </button>
          </div>
        </div>

        {/* Recommended Tracks Selector Strip */}
        <div className="mb-6">
          <div className="flex items-center justify-between mb-2.5">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Top {tier1Result.tracks.length} Matched Tracks
            </span>
            <span className="text-[11px] text-slate-400">Tap a track to inspect its roadmap</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {tier1Result.tracks.map((item) => {
              const isSelected = item.track.id === activeEval.track.id;
              return (
                <button
                  key={item.track.id}
                  type="button"
                  onClick={() => {
                    setSelectedTrackId(item.track.id);
                    setActiveResourceType("all");
                    setActiveDeliveryMode("all");
                  }}
                  className={`text-left p-4 rounded-2xl border-2 transition-all cursor-pointer flex flex-col justify-between gap-2 ${
                    isSelected
                      ? "bg-primary-50/70 dark:bg-primary-950/30 border-primary-500 dark:border-secondary-500 shadow-sm"
                      : "bg-white dark:bg-slate-900 border-slate-200/80 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700"
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 truncate">
                        {item.track.path_name}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                          item.isZeroSkill
                            ? "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300"
                            : "bg-primary-100 dark:bg-primary-900/40 text-primary-700 dark:text-secondary-300"
                        }`}
                      >
                        {item.readinessLabel}
                      </span>
                    </div>
                    <h2 className="font-extrabold text-sm sm:text-base text-slate-900 dark:text-white leading-snug">
                      {item.track.name}
                    </h2>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-800/80">
                    <span>{item.totalResources} resources</span>
                    <span className="font-semibold text-slate-700 dark:text-slate-300">
                      ~{item.roadmap.total_weeks} wks
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Active Track Executive Banner */}
        <div className="bg-slate-900 text-white rounded-3xl p-5 sm:p-7 mb-6 border border-slate-800 relative overflow-hidden">
          <img
            src="/klarify-mark-white.png"
            alt=""
            aria-hidden="true"
            className="absolute -right-8 -bottom-8 w-44 h-44 opacity-5 pointer-events-none select-none"
          />
          <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            <div className="max-w-2xl">
              <div className="flex flex-wrap items-center gap-2 mb-2">
                <span className="px-2.5 py-0.5 rounded-full bg-white/10 text-slate-200 text-[10px] font-bold uppercase tracking-wider">
                  {activeEval.track.path_name}
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-secondary-500/20 text-secondary-300 text-[10px] font-bold uppercase tracking-wider">
                  {activeEval.readinessLabel}
                </span>
                {activeTier2 && (
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-bold uppercase tracking-wider">
                    Deepened: {activeTier2.domainPack.title}
                  </span>
                )}
              </div>
              <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight">
                {activeEval.track.name}
              </h2>
              <p className="text-xs sm:text-sm text-slate-300 mt-1.5 leading-relaxed">
                {activeEval.track.summary}
              </p>
              <p className="text-xs text-secondary-300 mt-2 font-medium">
                {activeEval.readinessNote}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2 text-xs bg-white/5 border border-white/10 rounded-2xl p-4 shrink-0 lg:w-80">
              <div className="flex items-start gap-2">
                <MapPin size={14} className="text-secondary-400 shrink-0 mt-0.5" />
                <div>
                  <span className="text-slate-400 block text-[10px] uppercase font-bold">Cameroon Demand</span>
                  <span className="text-white font-semibold">{activeEval.track.cameroon_demand}</span>
                </div>
              </div>
              <div className="flex items-start gap-2">
                <DollarSign size={14} className="text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <span className="text-slate-400 block text-[10px] uppercase font-bold">Earning Potential</span>
                  <span className="text-white font-semibold">{activeEval.track.salary_range}</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* TIER 2: Opt-in Deeper Personalization Banner & Drawer */}
        <div className="mb-6 rounded-2xl border border-primary-200 dark:border-primary-900/60 bg-primary-50/50 dark:bg-primary-950/20 overflow-hidden">
          <button
            type="button"
            onClick={() => setShowDeepenPanel((prev) => !prev)}
            className="w-full p-4 sm:p-5 flex items-center justify-between gap-4 text-left cursor-pointer"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-primary-500 text-white flex items-center justify-center shrink-0">
                <SlidersHorizontal size={18} />
              </div>
              <div>
                <div className="font-bold text-sm sm:text-base text-slate-900 dark:text-white flex items-center gap-2 flex-wrap">
                  <span>Deepen My Recommendation (Optional)</span>
                  {activeTier2 && (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300">
                      Personalized
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                  Add your target industry domain (Finance, Healthcare, Transport, etc.), prior background, city, and budget for a laser-focused roadmap.
                </p>
              </div>
            </div>
            <div className="text-primary-600 dark:text-secondary-400 shrink-0">
              {showDeepenPanel ? <ChevronUp size={20} /> : <ChevronDown size={20} />}
            </div>
          </button>

          {showDeepenPanel && (
            <form
              onSubmit={handleApplyDeepen}
              className="px-4 sm:px-5 pb-5 pt-2 border-t border-primary-200/60 dark:border-primary-900/40 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4"
            >
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1.5">
                  Target Industry / Domain
                </label>
                <select
                  value={deepenForm.industryDomain}
                  onChange={(e) => setDeepenForm({ ...deepenForm, industryDomain: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-900 dark:text-white font-medium"
                >
                  {INDUSTRY_DOMAINS.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1.5">
                  Your Prior Background (Optional)
                </label>
                <input
                  type="text"
                  value={deepenForm.background}
                  onChange={(e) => setDeepenForm({ ...deepenForm, background: e.target.value })}
                  placeholder="e.g. Accounting, Biology, Teaching"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1.5">
                  Your City in Cameroon
                </label>
                <select
                  value={deepenForm.city}
                  onChange={(e) => setDeepenForm({ ...deepenForm, city: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-900 dark:text-white font-medium"
                >
                  {CITIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1.5">
                  Budget Preference
                </label>
                <select
                  value={deepenForm.budget}
                  onChange={(e) => setDeepenForm({ ...deepenForm, budget: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-900 dark:text-white font-medium"
                >
                  <option value="all">All (Free, Scholarships & Paid)</option>
                  <option value="free_only">Free & Scholarships Only</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1.5">
                  Main Learning Device
                </label>
                <select
                  value={deepenForm.device}
                  onChange={(e) => setDeepenForm({ ...deepenForm, device: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-900 dark:text-white font-medium"
                >
                  <option value="laptop">Laptop / Desktop PC</option>
                  <option value="smartphone">Smartphone Mostly</option>
                </select>
              </div>

              <div className="flex items-end">
                <button
                  type="submit"
                  className="w-full py-2.5 px-4 rounded-xl bg-secondary-500 hover:bg-secondary-400 text-slate-950 font-black text-xs sm:text-sm shadow-sm transition-colors cursor-pointer"
                >
                  Apply Deeper Personalization
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Tier 2 Domain Knowledge Insight Card (when deepened) */}
        {activeTier2 && (
          <div className="mb-6 p-4 sm:p-5 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900/50 space-y-2">
            <div className="flex items-center gap-2 text-emerald-800 dark:text-emerald-300 font-extrabold text-sm">
              <Sparkles size={16} />
              <span>Domain Focus: {activeTier2.domainPack.title}</span>
            </div>
            <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
              {activeTier2.domainPack.focus}
            </p>
            {activeTier2.backgroundInsight && (
              <p className="text-xs text-emerald-700 dark:text-emerald-400 font-semibold">
                {activeTier2.backgroundInsight}
              </p>
            )}
            <div className="text-xs text-slate-600 dark:text-slate-300 pt-1">
              <strong className="text-slate-900 dark:text-white">Recommended Capstone Project:</strong>{" "}
              {activeTier2.domainPack.capstone}
            </div>
          </div>
        )}

        {/* INTERACTIVE 4-PHASE ROADMAP & WEEKLY SCHEDULE */}
        {activeRoadmap && (
          <section className="mb-8 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-5 sm:p-7 shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 mb-5 border-b border-slate-100 dark:border-slate-800">
              <div>
                <h3 className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                  <Calendar size={20} className="text-primary-500 dark:text-secondary-400" />
                  <span>Step-by-Step Learning Roadmap & Schedule</span>
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Estimated completion:{" "}
                  <strong className="text-slate-900 dark:text-white">
                    {activeRoadmap.total_weeks} weeks
                  </strong>{" "}
                  ({activeRoadmap.total_hours} total hours at {weeklyHours} hrs/week). Check off milestones as you progress.
                </p>
              </div>

              {/* Weekly Hours Selector */}
              <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl self-start sm:self-auto">
                <span className="text-[10px] font-bold uppercase text-slate-500 px-2">Pace:</span>
                {WEEKLY_HOUR_OPTIONS.map((hrs) => (
                  <button
                    key={hrs}
                    type="button"
                    onClick={() => setWeeklyHours(hrs)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      weeklyHours === hrs
                        ? "bg-white dark:bg-slate-900 text-primary-600 dark:text-secondary-400 shadow-xs"
                        : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                    }`}
                  >
                    {hrs}h/wk
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {activeRoadmap.phases.map((phase) => {
                const isDone = completedPhases.includes(phase.phase);
                return (
                  <div
                    key={phase.phase}
                    className={`p-4 sm:p-5 rounded-2xl border transition-all flex flex-col justify-between gap-3 ${
                      isDone
                        ? "bg-emerald-50/40 dark:bg-emerald-950/20 border-emerald-300/70 dark:border-emerald-800/60"
                        : "bg-slate-50/60 dark:bg-slate-950/60 border-slate-200/80 dark:border-slate-800"
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2 mb-2">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="px-2 py-0.5 rounded-md bg-primary-500 text-white text-[10px] font-black uppercase">
                            Phase {phase.phase}
                          </span>
                          <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 flex items-center gap-1">
                            <Clock size={12} />
                            {phase.week_range} ({phase.estimated_hours}h)
                          </span>
                          {phase.fast_track && (
                            <span className="px-2 py-0.5 rounded-md bg-secondary-500/20 text-secondary-800 dark:text-secondary-300 text-[10px] font-bold">
                              Fast-Track
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => togglePhaseComplete(phase.phase)}
                          className={`w-6 h-6 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                            isDone
                              ? "bg-emerald-500 border-emerald-500 text-white"
                              : "border-slate-300 dark:border-slate-600 hover:border-primary-500"
                          }`}
                          aria-label={`Mark Phase ${phase.phase} complete`}
                        >
                          {isDone && <Check size={13} strokeWidth={3} />}
                        </button>
                      </div>

                      <h4 className="font-bold text-sm sm:text-base text-slate-900 dark:text-white">
                        {phase.title}
                      </h4>
                      <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                        {phase.description}
                      </p>

                      {phase.key_topics?.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 mt-3">
                          {phase.key_topics.map((topic) => (
                            <span
                              key={topic}
                              className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[10px] font-semibold text-slate-600 dark:text-slate-300"
                            >
                              {topic}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    {phase.milestone_project && (
                      <div className="pt-2.5 border-t border-slate-200/70 dark:border-slate-800 text-[11px] text-slate-700 dark:text-slate-300">
                        <strong className="text-primary-600 dark:text-secondary-400">Milestone:</strong>{" "}
                        {phase.milestone_project}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* POST-RECOMMENDATION FILTERABLE RESOURCES */}
        <section>
          <div className="mb-4">
            <h3 className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white">
              Recommended Opportunities & Learning Resources
            </h3>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              Sort and filter your recommended courses, videos, books, bootcamps, vocational trainings, internships, fellowships, and degrees.
            </p>
          </div>

          {/* Resource Type Tabs */}
          <div className="flex items-center gap-2 overflow-x-auto pb-2 mb-3 hide-scrollbar">
            {RESOURCE_TYPE_TABS.map((tab) => {
              const count = resourceTypeCounts[tab.id] || 0;
              if (tab.id !== "all" && count === 0) return null;
              const active = activeResourceType === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveResourceType(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold whitespace-nowrap border transition-all cursor-pointer ${
                    active
                      ? "bg-primary-500 dark:bg-secondary-500 text-white dark:text-slate-950 border-transparent shadow-xs"
                      : "bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-slate-300"
                  }`}
                >
                  <span>{tab.label}</span>
                  <span className={`text-[10px] px-1.5 py-0.5 rounded-full ${active ? "bg-black/15" : "bg-slate-100 dark:bg-slate-800"}`}>
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Delivery Mode & Free Filters */}
          <div className="flex flex-wrap items-center gap-2 mb-5">
            {DELIVERY_FILTERS.map((mode) => {
              const active = activeDeliveryMode === mode.id;
              return (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => setActiveDeliveryMode(mode.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                    active
                      ? "bg-slate-900 dark:bg-white text-white dark:text-slate-950 border-transparent"
                      : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800"
                  }`}
                >
                  {mode.label}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setFreeOnlyFilter((prev) => !prev)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                freeOnlyFilter
                  ? "bg-emerald-600 text-white border-transparent"
                  : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800"
              }`}
            >
              Free / Funded Only
            </button>
          </div>

          {/* Resource Cards Grid */}
          {filteredResources.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredResources.map((res) => {
                const resolvedUrl = resolveResourceUrl(res);
                const isInternal = resolvedUrl.startsWith("/");
                const embedUrl = res.video_embed_url ? getVideoEmbedUrl(res.video_embed_url) : null;
                const saved = isResourceSaved(res);

                return (
                  <div
                    key={res.id || res.title}
                    className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4 sm:p-5 flex flex-col justify-between gap-4 shadow-xs hover:border-primary-300 dark:hover:border-slate-700 transition-all"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2 mb-2.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                              TYPE_BADGE_STYLES[res.type] || TYPE_BADGE_STYLES.course
                            }`}
                          >
                            {TYPE_LABELS[res.type] || "Resource"}
                          </span>
                          {res.phase_number && (
                            <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 text-[10px] font-bold">
                              Phase {res.phase_number}
                            </span>
                          )}
                          {res.requiresConcours && (
                            <span className="px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 text-[10px] font-bold border border-amber-200/60">
                              Concours
                            </span>
                          )}
                        </div>

                        {res.type !== "degree" && (
                          <button
                            type="button"
                            onClick={() => handleToggleSaveResource(res)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-primary-600 dark:hover:text-secondary-400 transition-colors cursor-pointer"
                            aria-label={saved ? "Remove saved" : "Save resource"}
                          >
                            {saved ? <BookmarkCheck size={17} className="text-primary-600 dark:text-secondary-400" /> : <Bookmark size={17} />}
                          </button>
                        )}
                      </div>

                      <h4 className="font-bold text-sm sm:text-base text-slate-900 dark:text-white leading-snug">
                        {res.title}
                      </h4>
                      <div className="text-xs font-semibold text-primary-600 dark:text-secondary-400 mt-1">
                        {res.provider}
                      </div>
                      {res.description && (
                        <p className="text-xs text-slate-600 dark:text-slate-400 mt-2 leading-relaxed line-clamp-3">
                          {res.description}
                        </p>
                      )}
                    </div>

                    <div className="space-y-3 pt-3 border-t border-slate-100 dark:border-slate-800">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                        <span className="inline-flex items-center gap-1 capitalize">
                          <Globe size={12} />
                          {res.delivery_mode || "remote"}
                        </span>
                        {res.city && (
                          <span className="inline-flex items-center gap-1">
                            <MapPin size={12} />
                            {res.city}
                          </span>
                        )}
                        {res.duration_label && (
                          <span className="inline-flex items-center gap-1">
                            <Clock size={12} />
                            {res.duration_label}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate">
                          {res.cost_label || (res.cost_type === "free" ? "Free" : "Paid")}
                        </span>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {embedUrl && (
                            <button
                              type="button"
                              onClick={() => setPreviewVideo({ title: res.title, embedUrl })}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 text-xs font-bold hover:opacity-90 cursor-pointer"
                            >
                              <PlayCircle size={13} />
                              <span>Watch</span>
                            </button>
                          )}

                          {res.whatsapp_number ? (
                            <a
                              href={`https://wa.me/${String(res.whatsapp_number).replace(/\D/g, "")}?text=${encodeURIComponent(
                                `Hello ${res.provider}, I found your "${res.title}" training on Klarify and would like to inquire about enrolling.`
                              )}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={() => trackResourceClick(res, activeEval.track.id)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#25D366] hover:bg-[#20ba56] text-white text-xs font-bold transition-colors"
                            >
                              <MessageCircle size={13} />
                              <span>Enroll</span>
                            </a>
                          ) : isInternal ? (
                            <Link
                              to={resolvedUrl}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-primary-500 hover:bg-primary-600 text-white text-xs font-bold transition-colors"
                            >
                              <span>Explore</span>
                              <ExternalLink size={12} />
                            </Link>
                          ) : (
                            <a
                              href={resolvedUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={() => trackResourceClick(res, activeEval.track.id)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-primary-500 hover:bg-primary-600 text-white text-xs font-bold transition-colors"
                            >
                              <span>Open</span>
                              <ExternalLink size={12} />
                            </a>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="text-center py-12 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6">
              <p className="text-sm font-bold text-slate-800 dark:text-slate-200">
                No resources match that exact filter combination yet.
              </p>
              <button
                type="button"
                onClick={() => {
                  setActiveResourceType("all");
                  setActiveDeliveryMode("all");
                  setFreeOnlyFilter(false);
                }}
                className="mt-3 px-4 py-2 rounded-xl bg-primary-500 text-white text-xs font-bold cursor-pointer"
              >
                Reset Filters
              </button>
            </div>
          )}
        </section>

        {/* Trainer / Creator CTA */}
        <div className="mt-10 p-5 sm:p-6 rounded-3xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h4 className="font-bold text-sm sm:text-base text-slate-900 dark:text-white">
              Do you teach a vocational trade, bootcamp, or skill in Cameroon?
            </h4>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
              Create a free Trainer / Creator account to list your onsite workshops or online video courses directly inside Klarify roadmaps.
            </p>
          </div>
          <Link
            to="/partner/register"
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-slate-900 dark:bg-secondary-500 text-white dark:text-slate-950 font-bold text-xs shrink-0 hover:opacity-90 transition-opacity"
          >
            <span>List Your Training</span>
            <ExternalLink size={13} />
          </Link>
        </div>
      </div>

      {/* Zero-Cost Embedded YouTube/Vimeo Video Preview Modal */}
      {previewVideo && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-3xl bg-slate-900 rounded-3xl overflow-hidden border border-slate-700 shadow-2xl">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-800">
              <h4 className="text-sm font-bold text-white truncate pr-4">{previewVideo.title}</h4>
              <button
                type="button"
                onClick={() => setPreviewVideo(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
                aria-label="Close video preview"
              >
                <X size={18} />
              </button>
            </div>
            <div className="aspect-video w-full bg-black">
              <iframe
                src={previewVideo.embedUrl}
                title={previewVideo.title}
                className="w-full h-full"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            </div>
          </div>
        </div>
      )}
    </Layout>
  );
};

export default SkillResults;
