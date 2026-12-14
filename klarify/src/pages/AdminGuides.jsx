import React, { useEffect, useState, useMemo } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ShieldCheck,
  CheckCircle2,
  XCircle,
  Trash2,
  Edit3,
  Eye,
  Plus,
  Loader2,
  AlertCircle,
  ArrowLeft,
  Clock,
} from "lucide-react";
import Layout from "../components/Layout";
import SEOHead from "../components/SEOHead";
import { SoftConfirmModal } from "../components/SoftUI";
import { useAuth } from "../context/AuthContext";
import {
  checkIsPlatformAdmin,
  fetchAllGuidesForAdmin,
  updateGuideStatus,
  deleteGuide,
} from "../services/api";

const STATUS_TABS = [
  { id: "pending_review", label: "Pending Review" },
  { id: "published", label: "Published" },
  { id: "draft", label: "Drafts" },
  { id: "rejected", label: "Rejected" },
  { id: "all", label: "All Guides" },
];

const AdminGuides = () => {
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();

  const [isAdmin, setIsAdmin] = useState(false);
  const [checkingAdmin, setCheckingAdmin] = useState(true);
  const [guides, setGuides] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState("pending_review");
  const [actionBusyId, setActionBusyId] = useState(null);
  const [error, setError] = useState("");
  const [pendingDeleteGuide, setPendingDeleteGuide] = useState(null);

  useEffect(() => {
    if (!authLoading && !user) {
      navigate("/login", { state: { from: "/admin/guides" } });
    }
  }, [authLoading, user, navigate]);

  const loadGuides = async () => {
    setLoading(true);
    setError("");
    try {
      const data = await fetchAllGuidesForAdmin();
      setGuides(data || []);
    } catch (err) {
      setError(
        err.message ||
          "Could not load guides. Make sure guides_cms_schema.sql has been applied in Supabase."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const verify = async () => {
      if (!user) return;
      setCheckingAdmin(true);
      const ok = await checkIsPlatformAdmin(user);
      setIsAdmin(ok);
      setCheckingAdmin(false);
      if (ok) {
        await loadGuides();
      } else {
        setLoading(false);
      }
    };
    verify();
  }, [user]);

  const counts = useMemo(() => {
    const c = { all: guides.length, pending_review: 0, published: 0, draft: 0, rejected: 0 };
    guides.forEach((g) => {
      const s = g.status || (g.published ? "published" : "pending_review");
      if (c[s] !== undefined) c[s] += 1;
    });
    return c;
  }, [guides]);

  const filteredGuides = useMemo(() => {
    if (activeTab === "all") return guides;
    return guides.filter((g) => (g.status || (g.published ? "published" : "pending_review")) === activeTab);
  }, [guides, activeTab]);

  const handleStatusChange = async (guide, nextStatus) => {
    let reason = null;
    if (nextStatus === "rejected") {
      reason = window.prompt("Optional note for the author (why was this rejected?):", "") || null;
    }
    setActionBusyId(guide.id);
    try {
      const updated = await updateGuideStatus(guide.id, nextStatus, reason);
      setGuides((prev) => prev.map((g) => (g.id === guide.id ? updated : g)));
    } catch (err) {
      setError(err.message || "Status update failed.");
    } finally {
      setActionBusyId(null);
    }
  };

  const handleDelete = (guide) => {
    setPendingDeleteGuide(guide);
  };

  const confirmDelete = async () => {
    if (!pendingDeleteGuide) return;
    const guide = pendingDeleteGuide;
    setActionBusyId(guide.id);
    try {
      await deleteGuide(guide.id);
      setGuides((prev) => prev.filter((g) => g.id !== guide.id));
      setPendingDeleteGuide(null);
    } catch (err) {
      setError(err.message || "Delete failed.");
    } finally {
      setActionBusyId(null);
    }
  };

  if (authLoading || checkingAdmin) {
    return (
      <Layout>
        <div className="flex justify-center items-center py-24">
          <Loader2 className="animate-spin text-primary-500" size={32} />
        </div>
      </Layout>
    );
  }

  if (!isAdmin) {
    return (
      <Layout>
        <div className="max-w-lg mx-auto py-20 text-center">
          <ShieldCheck size={44} className="mx-auto text-slate-400 mb-3" />
          <h1 className="text-xl font-extrabold text-slate-900 dark:text-white">
            Admin Access Required
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-2 mb-6">
            This moderation panel is restricted to Klarify Platform Admins (adminklarify@gmail.com).
          </p>
          <Link
            to="/guides"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-primary-500 text-white text-xs font-bold"
          >
            <ArrowLeft size={14} />
            <span>Return to Educational Guides</span>
          </Link>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <SEOHead
        title="Admin Guide Moderation | Klarify"
        description="Approve, edit, unpublish, or delete community and official educational guides on Klarify."
      />

      <main className="max-w-6xl mx-auto py-6 pb-20">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <div>
            <Link
              to="/guides"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900 dark:hover:text-white mb-2"
            >
              <ArrowLeft size={14} />
              <span>Back to Public Guides</span>
            </Link>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
              <ShieldCheck className="text-primary-500 dark:text-secondary-400" size={26} />
              <span>Guides Moderation Console</span>
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              Review community submissions, publish high-quality guides, or delete low-quality content.
            </p>
          </div>

          <Link
            to="/guides/write"
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-secondary-500 hover:bg-secondary-400 text-slate-950 font-black text-xs sm:text-sm shadow-sm shrink-0"
          >
            <Plus size={16} />
            <span>Write Official Guide</span>
          </Link>
        </div>

        {/* Status Tabs */}
        <div className="flex items-center gap-2 overflow-x-auto pb-2 mb-6 border-b border-slate-200 dark:border-slate-800 hide-scrollbar">
          {STATUS_TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                  active
                    ? "bg-primary-500 text-white shadow-xs"
                    : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-800"
                }`}
              >
                <span>{tab.label}</span>
                <span className={`text-[10px] px-1.5 py-0.5 rounded-full ${active ? "bg-white/20" : "bg-slate-100 dark:bg-slate-800"}`}>
                  {counts[tab.id] || 0}
                </span>
              </button>
            );
          })}
        </div>

        {error && (
          <div className="mb-6 p-4 rounded-2xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 text-xs sm:text-sm flex items-start gap-2">
            <AlertCircle size={18} className="shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {loading ? (
          <div className="flex justify-center py-16">
            <Loader2 className="animate-spin text-primary-500" size={28} />
          </div>
        ) : filteredGuides.length > 0 ? (
          <div className="space-y-3">
            {filteredGuides.map((g) => {
              const busy = actionBusyId === g.id;
              return (
                <div
                  key={g.id}
                  className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 mb-1.5">
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${
                          g.status === "published"
                            ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300"
                            : g.status === "rejected"
                            ? "bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300"
                            : g.status === "pending_review"
                            ? "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300"
                            : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400"
                        }`}
                      >
                        {g.status.replace("_", " ")}
                      </span>
                      <span className="text-[11px] font-bold text-primary-600 dark:text-secondary-400">
                        {g.category}
                      </span>
                      <span className="text-[11px] text-slate-400 flex items-center gap-1">
                        <Clock size={11} />
                        {g.readTime}
                      </span>
                    </div>

                    <h3 className="font-bold text-sm sm:text-base text-slate-900 dark:text-white leading-snug">
                      {g.title}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">
                      {g.description}
                    </p>
                    <div className="text-[11px] text-slate-400 mt-2">
                      Author: <strong className="text-slate-600 dark:text-slate-300">{g.author}</strong> ({g.author_role}) &bull; {g.date}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <Link
                      to={`/guides/${g.slug}`}
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-bold hover:bg-slate-200 dark:hover:bg-slate-700"
                    >
                      <Eye size={13} />
                      <span>Preview</span>
                    </Link>

                    <Link
                      to={`/guides/write?edit=${g.slug}`}
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-bold hover:bg-slate-200 dark:hover:bg-slate-700"
                    >
                      <Edit3 size={13} />
                      <span>Edit</span>
                    </Link>

                    {g.status !== "published" ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleStatusChange(g, "published")}
                        className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                      >
                        <CheckCircle2 size={13} />
                        <span>Approve & Publish</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleStatusChange(g, "draft")}
                        className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 text-xs font-bold disabled:opacity-50 cursor-pointer"
                      >
                        <XCircle size={13} />
                        <span>Unpublish</span>
                      </button>
                    )}

                    {g.status === "pending_review" && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleStatusChange(g, "rejected")}
                        className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-orange-50 dark:bg-orange-950/40 text-orange-700 dark:text-orange-300 text-xs font-bold disabled:opacity-50 cursor-pointer"
                      >
                        <XCircle size={13} />
                        <span>Reject</span>
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleDelete(g)}
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                      title="Delete Permanently"
                    >
                      <Trash2 size={13} />
                      <span>Delete</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="text-center py-14 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6">
            <p className="text-sm font-bold text-slate-700 dark:text-slate-300">
              No guides in "{STATUS_TABS.find((t) => t.id === activeTab)?.label}".
            </p>
          </div>
        )}
      </main>
      <SoftConfirmModal
        open={Boolean(pendingDeleteGuide)}
        title="Delete this guide permanently?"
        message={
          pendingDeleteGuide
            ? `"${pendingDeleteGuide.title}" will be permanently removed from Klarify and cannot be recovered.`
            : "This guide will be permanently removed."
        }
        confirmLabel="Delete Guide"
        loading={Boolean(pendingDeleteGuide && actionBusyId === pendingDeleteGuide.id)}
        onConfirm={confirmDelete}
        onCancel={() => setPendingDeleteGuide(null)}
      />
    </Layout>
  );
};

export default AdminGuides;
