import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ShieldCheck,
  Building2,
  BookOpen,
  Bookmark,
  Compass,
  FileText,
  CheckCircle2,
  XCircle,
  Trash2,
  Loader2,
  RefreshCw,
  Plus,
  TrendingUp,
  Phone,
  MapPin,
  AlertCircle,
  Eye,
  Sparkles,
  Wrench,
} from "lucide-react";
import {
  fetchAdminOverview,
  adminUpdateInstitutionStatus,
  adminUpdateResourceStatus,
  adminDeleteResource,
} from "../services/api";
import { CAREER_TRACKS } from "../services/skillGapEngine";

const TRACK_NAMES = CAREER_TRACKS.reduce((acc, t) => {
  acc[t.id] = t.name;
  return acc;
}, {});

const AdminCommandCenter = ({ user, onSwitchToStudentView }) => {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [activeTab, setActiveTab] = useState("overview"); // overview | partners | trainings | guides
  const [busyId, setBusyId] = useState(null);

  const loadOverview = async (forceRefresh = false) => {
    setLoading(true);
    setError("");
    try {
      const res = await fetchAdminOverview({ forceRefresh });
      setData(res);
    } catch (err) {
      setError(
        err?.response?.data?.detail ||
          err.message ||
          "Could not load admin telemetry. Ensure the backend is deployed and running."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOverview(false);
  }, []);

  const handleInstitutionStatus = async (instId, nextStatus) => {
    setBusyId(instId);
    try {
      await adminUpdateInstitutionStatus(instId, nextStatus);
      await loadOverview();
    } catch (err) {
      setError(err?.response?.data?.detail || err.message || "Update failed.");
    } finally {
      setBusyId(null);
    }
  };

  const handleResourceStatus = async (resId, updates) => {
    setBusyId(resId);
    try {
      await adminUpdateResourceStatus(resId, updates);
      await loadOverview();
    } catch (err) {
      setError(err?.response?.data?.detail || err.message || "Update failed.");
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteResource = async (resId, title) => {
    if (!window.confirm(`Permanently delete "${title}"?`)) return;
    setBusyId(resId);
    try {
      await adminDeleteResource(resId);
      await loadOverview();
    } catch (err) {
      setError(err?.response?.data?.detail || err.message || "Delete failed.");
    } finally {
      setBusyId(null);
    }
  };

  const metrics = data?.metrics || {};
  const tiers = data?.tier_breakdown || { STARTER: 0, PRO: 0, FEATURED: 0 };
  const topBookmarked = data?.top_bookmarked_programs || [];
  const topTracks = data?.top_career_tracks || [];
  const institutions = data?.institutions || [];
  const creatorResources = data?.creator_resources || [];
  const recentGuides = data?.recent_guides || [];

  const totalPending =
    (metrics.pending_institutions || 0) +
    (metrics.guides_pending || 0) +
    (metrics.pending_creator_resources || 0);

  return (
    <div className="max-w-7xl mx-auto py-4 sm:py-6 pb-16">
      {/* Executive Admin Workspace Header */}
      <div className="bg-slate-900 text-white rounded-3xl p-5 sm:p-7 shadow-xl border border-slate-800 mb-6 relative overflow-hidden">
        <img
          src="/klarify-mark-white.png"
          alt=""
          aria-hidden="true"
          className="absolute -right-8 -bottom-8 w-44 h-44 opacity-5 pointer-events-none select-none"
        />
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-5 relative z-10">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-secondary-500/20 border border-secondary-500/30 text-secondary-400 flex items-center justify-center shrink-0">
              <ShieldCheck size={28} />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2 mb-1">
                <span className="px-2.5 py-0.5 rounded-full bg-secondary-500 text-slate-950 text-[10px] font-black uppercase tracking-wider">
                  Platform Admin
                </span>
                {totalPending > 0 && (
                  <span className="px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300 text-[10px] font-bold uppercase tracking-wider">
                    {totalPending} Needs Review
                  </span>
                )}
              </div>
              <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-white">
                Klarify Admin Command Center
              </h1>
              <p className="text-xs text-slate-300 mt-0.5">
                Signed in as <strong className="text-white">{user?.email}</strong>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
            <button
              type="button"
              onClick={loadOverview}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 text-xs font-bold text-slate-200 cursor-pointer"
            >
              <RefreshCw size={13} className={loading ? "animate-spin" : ""} />
              <span>Refresh</span>
            </button>
            <Link
              to="/guides/write"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-secondary-500 hover:bg-secondary-400 text-slate-950 text-xs font-black shadow-sm"
            >
              <Plus size={14} />
              <span>Write Official Guide</span>
            </Link>
            <button
              type="button"
              onClick={onSwitchToStudentView}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-slate-300 cursor-pointer"
            >
              <Eye size={13} />
              <span>Student View</span>
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div className="mb-6 p-4 rounded-2xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 text-xs sm:text-sm flex items-start gap-2.5">
          <AlertCircle size={18} className="shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {loading && !data ? (
        <div className="flex justify-center items-center py-20 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800">
          <Loader2 className="animate-spin text-primary-500" size={30} />
        </div>
      ) : (
        <>
          {/* Cohesive Executive Metrics Strip */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs mb-6 grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 divide-x divide-slate-100 dark:divide-slate-800 overflow-hidden">
            <div className="p-4 sm:p-5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                Programs & GCE Base
              </span>
              <div className="text-2xl font-black text-slate-900 dark:text-white mt-1">
                {(metrics.total_programs || 0).toLocaleString()}
              </div>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                {(metrics.total_gce_records || 0).toLocaleString()} GCE records
              </span>
            </div>

            <div className="p-4 sm:p-5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                Partner Institutions
              </span>
              <div className="text-2xl font-black text-slate-900 dark:text-white mt-1">
                {metrics.total_institutions || 0}
              </div>
              <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold">
                {metrics.verified_institutions || 0} verified
              </span>
              {metrics.pending_institutions > 0 && (
                <span className="text-[11px] text-amber-600 dark:text-amber-400 font-semibold ml-2">
                  &bull; {metrics.pending_institutions} pending
                </span>
              )}
            </div>

            <div className="p-4 sm:p-5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                Student Engagement
              </span>
              <div className="text-2xl font-black text-slate-900 dark:text-white mt-1">
                {(metrics.total_saved_programs || 0) + (metrics.total_saved_roadmaps || 0)}
              </div>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                {metrics.total_saved_programs || 0} saved programs &bull; {metrics.total_saved_roadmaps || 0} roadmaps
              </span>
            </div>

            <div className="p-4 sm:p-5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                Skills & Guides Catalog
              </span>
              <div className="text-2xl font-black text-slate-900 dark:text-white mt-1">
                {metrics.total_learning_resources || 0}
              </div>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                {metrics.total_career_tracks || 0} tracks &bull; {metrics.guides_published || 0} guides live
              </span>
            </div>
          </div>

          {/* Segmented Navigation Tabs */}
          <div className="flex gap-2 mb-6 overflow-x-auto pb-1 hide-scrollbar border-b border-slate-200/80 dark:border-slate-800">
            {[
              { id: "overview", label: "Overview & Demand" },
              {
                id: "partners",
                label: `Partners (${institutions.length})`,
                badge: metrics.pending_institutions,
              },
              {
                id: "trainings",
                label: `Creator Trainings (${creatorResources.length})`,
                badge: metrics.pending_creator_resources,
              },
              {
                id: "guides",
                label: `Guides (${metrics.guides_published || 0})`,
                badge: metrics.guides_pending,
              },
            ].map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-4 py-2.5 text-xs sm:text-sm font-bold rounded-xl transition-all cursor-pointer whitespace-nowrap mb-1.5 ${
                    active
                      ? "bg-primary-500 text-white shadow-xs"
                      : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                  }`}
                >
                  <span>{tab.label}</span>
                  {tab.badge > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[10px] font-black">
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* TAB 1: OVERVIEW & DEMAND INSIGHTS */}
          {activeTab === "overview" && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Top Bookmarked Programs */}
              <div className="lg:col-span-7 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="font-extrabold text-sm sm:text-base text-slate-900 dark:text-white flex items-center gap-2">
                    <TrendingUp size={18} className="text-primary-500 dark:text-secondary-400" />
                    <span>Most Bookmarked Programs (Student Demand)</span>
                  </h2>
                  <span className="text-[11px] text-slate-400">Live saves</span>
                </div>

                {topBookmarked.length > 0 ? (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {topBookmarked.map((item, idx) => (
                      <div key={item.program_id} className="py-3 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="font-bold text-xs sm:text-sm text-slate-900 dark:text-white truncate">
                            {idx + 1}. {item.name}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {item.university}{item.faculty ? ` • ${item.faculty}` : ""}
                          </div>
                        </div>
                        <span className="px-2.5 py-1 rounded-full bg-primary-50 dark:bg-primary-950/40 text-primary-700 dark:text-secondary-400 text-xs font-extrabold shrink-0">
                          {item.saves} {item.saves === 1 ? "save" : "saves"}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500 py-6 text-center">
                    No student program bookmarks recorded yet.
                  </p>
                )}
              </div>

              {/* Right Column: Tiers + Popular Tracks */}
              <div className="lg:col-span-5 space-y-6">
                {/* Partner Monetization Breakdown */}
                <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6">
                  <h2 className="font-extrabold text-sm sm:text-base text-slate-900 dark:text-white mb-4 flex items-center gap-2">
                    <Sparkles size={17} className="text-secondary-600 dark:text-secondary-400" />
                    <span>Partner Subscription Tiers</span>
                  </h2>
                  <div className="grid grid-cols-3 gap-2.5 text-center">
                    {[
                      { label: "STARTER", count: tiers.STARTER, color: "bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200" },
                      { label: "PRO", count: tiers.PRO, color: "bg-primary-50 dark:bg-primary-950/40 text-primary-700 dark:text-secondary-400" },
                      { label: "FEATURED", count: tiers.FEATURED, color: "bg-secondary-500/20 text-secondary-800 dark:text-secondary-300" },
                    ].map((t) => (
                      <div key={t.label} className={`p-3 rounded-xl ${t.color}`}>
                        <div className="text-xl font-black">{t.count}</div>
                        <div className="text-[10px] font-bold uppercase tracking-wider mt-0.5">
                          {t.label}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Popular Career Tracks */}
                <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6">
                  <h2 className="font-extrabold text-sm sm:text-base text-slate-900 dark:text-white mb-3 flex items-center gap-2">
                    <Compass size={17} className="text-primary-500 dark:text-secondary-400" />
                    <span>Top Saved Career Roadmaps</span>
                  </h2>
                  {topTracks.length > 0 ? (
                    <div className="space-y-2">
                      {topTracks.map((tr) => (
                        <div key={tr.track_id} className="flex items-center justify-between text-xs py-1.5 border-b border-slate-100 dark:border-slate-800 last:border-0">
                          <span className="font-semibold text-slate-800 dark:text-slate-200">
                            {TRACK_NAMES[tr.track_id] || tr.track_id}
                          </span>
                          <span className="font-bold text-primary-600 dark:text-secondary-400">
                            {tr.roadmaps} saved
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500 py-4">
                      As students save Track Roadmaps, the most popular skills and trades will rank here.
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: PARTNERS & INSTITUTIONS VERIFICATION */}
          {activeTab === "partners" && (
            <div className="space-y-3">
              {institutions.length > 0 ? (
                institutions.map((inst) => {
                  const isVerified = inst.verification_status === "VERIFIED";
                  const busy = busyId === inst.id;
                  return (
                    <div
                      key={inst.id}
                      className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2 mb-1">
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${
                              isVerified
                                ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300"
                                : "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300"
                            }`}
                          >
                            {inst.verification_status || "PENDING"}
                          </span>
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10px] font-bold uppercase">
                            {inst.subscription_tier || "STARTER"}
                          </span>
                          {inst.partner_type && (
                            <span className="text-[11px] text-slate-400 capitalize">
                              {inst.partner_type.replace("_", " ")}
                            </span>
                          )}
                        </div>
                        <h3 className="font-bold text-sm sm:text-base text-slate-900 dark:text-white">
                          {inst.name}
                        </h3>
                        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400 mt-1">
                          <span className="inline-flex items-center gap-1">
                            <MapPin size={12} />
                            {inst.city || "Cameroon"} ({inst.campus || "Main Campus"})
                          </span>
                          {inst.whatsapp_number && (
                            <span className="inline-flex items-center gap-1">
                              <Phone size={12} />
                              +{inst.whatsapp_number}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {!isVerified ? (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleInstitutionStatus(inst.id, "VERIFIED")}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                          >
                            <CheckCircle2 size={14} />
                            <span>Verify Partner</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleInstitutionStatus(inst.id, "PENDING")}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 text-xs font-bold disabled:opacity-50 cursor-pointer"
                          >
                            <XCircle size={14} />
                            <span>Set Pending</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="text-center py-12 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6">
                  <p className="text-sm font-bold text-slate-600 dark:text-slate-400">
                    No registered partner institutions yet.
                  </p>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: CREATOR TRAININGS MODERATION */}
          {activeTab === "trainings" && (
            <div className="space-y-3">
              {creatorResources.length > 0 ? (
                creatorResources.map((res) => {
                  const busy = busyId === res.id;
                  return (
                    <div
                      key={res.id}
                      className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div>
                        <div className="flex flex-wrap items-center gap-2 mb-1">
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${
                              res.is_approved
                                ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300"
                                : "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300"
                            }`}
                          >
                            {res.is_approved ? "Approved" : "Pending Review"}
                          </span>
                          <span className="text-[11px] font-bold text-primary-600 dark:text-secondary-400">
                            {TRACK_NAMES[res.track_id] || res.track_id}
                          </span>
                          <span className="text-[11px] text-slate-400 capitalize">
                            {res.delivery_mode} &bull; {res.city || "Online"}
                          </span>
                        </div>
                        <h3 className="font-bold text-sm sm:text-base text-slate-900 dark:text-white">
                          {res.title}
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          Provider: {res.provider} &bull; {res.cost_label || "Contact"}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {!res.is_approved ? (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleResourceStatus(res.id, { is_approved: true, is_active: true })}
                            className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
                          >
                            <CheckCircle2 size={13} />
                            <span>Approve</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleResourceStatus(res.id, { is_approved: false })}
                            className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 text-xs font-bold cursor-pointer"
                          >
                            <XCircle size={13} />
                            <span>Unapprove</span>
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleDeleteResource(res.id, res.title)}
                          className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-bold cursor-pointer"
                        >
                          <Trash2 size={13} />
                          <span>Delete</span>
                        </button>
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="text-center py-12 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6">
                  <Wrench size={30} className="mx-auto text-slate-300 dark:text-slate-700 mb-2" />
                  <p className="text-sm font-bold text-slate-600 dark:text-slate-400">
                    No independent trainer submissions awaiting review.
                  </p>
                </div>
              )}
            </div>
          )}

          {/* TAB 4: EDUCATIONAL GUIDES MODERATION SHORTCUT */}
          {activeTab === "guides" && (
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 mb-4 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <h2 className="font-extrabold text-base text-slate-900 dark:text-white flex items-center gap-2">
                    <FileText size={18} className="text-primary-500 dark:text-secondary-400" />
                    <span>Educational Guides ({recentGuides.length})</span>
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {metrics.guides_published || 0} published &bull; {metrics.guides_pending || 0} pending review
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Link
                    to="/admin/guides"
                    className="px-4 py-2 rounded-xl bg-primary-500 hover:bg-primary-600 text-white text-xs font-bold"
                  >
                    Open Full Guides Console
                  </Link>
                  <Link
                    to="/guides/write"
                    className="px-4 py-2 rounded-xl bg-secondary-500 hover:bg-secondary-400 text-slate-950 text-xs font-black"
                  >
                    Write Official Guide
                  </Link>
                </div>
              </div>

              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {recentGuides.map((g) => (
                  <div key={g.id} className="py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="font-bold text-xs sm:text-sm text-slate-900 dark:text-white truncate">
                        {g.title}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {g.author} &bull; {g.category} &bull;{" "}
                        <span className="uppercase font-bold">{(g.status || (g.published ? "published" : "pending")).replace("_", " ")}</span>
                      </div>
                    </div>
                    <Link
                      to={`/guides/write?edit=${g.slug}`}
                      className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-300 shrink-0"
                    >
                      Edit
                    </Link>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default AdminCommandCenter;
