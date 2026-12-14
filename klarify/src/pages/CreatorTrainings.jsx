import React, { useEffect, useState, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import {
  Plus,
  Edit3,
  Trash2,
  ArrowLeft,
  Loader2,
  X,
  MapPin,
  Clock,
  Globe,
  Video,
  MessageCircle,
  PauseCircle,
  PlayCircle,
  AlertCircle,
  Sparkles,
} from "lucide-react";
import Layout from "../components/Layout";
import SEOHead from "../components/SEOHead";
import { useAuth } from "../context/AuthContext";
import { supabase } from "../services/supabase";
import { getPartnerProfile } from "../services/api";
import { CAREER_PATHS, CAREER_TRACKS } from "../services/skillGapEngine";

const LISTING_TYPES = [
  { id: "vocational_training", label: "Vocational Training / Workshop" },
  { id: "course", label: "Course" },
  { id: "bootcamp", label: "Bootcamp" },
  { id: "internship", label: "Internship" },
  { id: "fellowship", label: "Fellowship" },
];

const CITIES = ["Douala", "Yaounde", "Buea", "Bamenda", "Bafoussam", "Limbe", "Garoua", "Online"];

const INITIAL_FORM = {
  title: "",
  type: "vocational_training",
  track_id: "soap_cosmetics",
  phase_number: "1",
  delivery_mode: "onsite",
  city: "Douala",
  neighborhood: "",
  cost_type: "paid",
  price_xaf: "",
  cost_label: "",
  duration_label: "4 Weeks",
  cohort_schedule: "",
  description: "",
  whatsapp_number: "",
  url: "",
  video_embed_url: "",
  certificate_offered: true,
};

const CreatorTrainings = () => {
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();

  const [institution, setInstitution] = useState(null);
  const [listings, setListings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [schemaNotice, setSchemaNotice] = useState("");

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [formData, setFormData] = useState(INITIAL_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  const tracksByPath = useMemo(() => {
    return CAREER_PATHS.map((p) => ({
      ...p,
      tracks: CAREER_TRACKS.filter((t) => t.path_id === p.id),
    }));
  }, []);

  const trackNameMap = useMemo(() => {
    return CAREER_TRACKS.reduce((acc, t) => {
      acc[t.id] = t.name;
      return acc;
    }, {});
  }, []);

  useEffect(() => {
    if (!authLoading && !user) {
      navigate("/partner/login");
    }
  }, [authLoading, user, navigate]);

  const loadData = async () => {
    if (!user) return;
    setLoading(true);
    setSchemaNotice("");
    try {
      const profile = await getPartnerProfile(user.id);
      setInstitution(profile);

      const { data, error } = await supabase
        .from("learning_resources")
        .select("*")
        .eq("creator_user_id", user.id)
        .order("created_at", { ascending: false });

      if (error) {
        if (error.code === "42P01" || (error.message || "").includes("learning_resources")) {
          setSchemaNotice(
            "The learning_resources table is ready to be enabled in Supabase (run backend/app/db/skill_recommender_schema.sql)."
          );
        }
        setListings([]);
      } else {
        setListings(data || []);
      }
    } catch (err) {
      console.error("Failed loading creator trainings:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [user]);

  const openModal = (item = null) => {
    setFormError("");
    if (item) {
      setEditingItem(item);
      setFormData({
        title: item.title || "",
        type: item.type || "vocational_training",
        track_id: item.track_id || "soap_cosmetics",
        phase_number: String(item.phase_number || 1),
        delivery_mode: item.delivery_mode || "onsite",
        city: item.city || institution?.city || "Douala",
        neighborhood: item.neighborhood || "",
        cost_type: item.cost_type || "paid",
        price_xaf: item.price_xaf ? String(item.price_xaf) : "",
        cost_label: item.cost_label || "",
        duration_label: item.duration_label || "4 Weeks",
        cohort_schedule: item.cohort_schedule || "",
        description: item.description || "",
        whatsapp_number: item.whatsapp_number || institution?.whatsapp_number || "",
        url: item.url || "",
        video_embed_url: item.video_embed_url || "",
        certificate_offered: Boolean(item.certificate_offered),
      });
    } else {
      setEditingItem(null);
      setFormData({
        ...INITIAL_FORM,
        city: institution?.city || "Douala",
        whatsapp_number: institution?.whatsapp_number || "",
      });
    }
    setIsModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError("");
    if (!formData.title.trim()) {
      setFormError("Please enter a training or course title.");
      return;
    }

    const selectedTrack = CAREER_TRACKS.find((t) => t.id === formData.track_id);
    const priceInt = formData.price_xaf ? parseInt(formData.price_xaf, 10) : null;
    const computedCostLabel =
      formData.cost_label.trim() ||
      (formData.cost_type === "free"
        ? "100% Free"
        : priceInt
        ? `${priceInt.toLocaleString()} XAF`
        : "Contact Trainer");

    const payload = {
      title: formData.title.trim(),
      type: formData.type,
      track_id: formData.track_id,
      path_id: selectedTrack?.path_id || null,
      phase_number: parseInt(formData.phase_number, 10) || 1,
      provider: institution?.name || user?.user_metadata?.full_name || "Independent Trainer",
      delivery_mode: formData.delivery_mode,
      city: formData.delivery_mode === "remote" ? "Online" : formData.city,
      neighborhood: formData.neighborhood.trim() || null,
      cost_type: formData.cost_type,
      price_xaf: priceInt,
      cost_label: computedCostLabel,
      duration_label: formData.duration_label.trim() || "4 Weeks",
      cohort_schedule: formData.cohort_schedule.trim() || null,
      description: formData.description.trim() || null,
      whatsapp_number: formData.whatsapp_number.trim() || null,
      url: formData.url.trim() || null,
      video_embed_url: formData.video_embed_url.trim() || null,
      certificate_offered: formData.certificate_offered,
      institution_id: institution?.id || null,
      creator_user_id: user.id,
      is_approved: institution?.verification_status === "VERIFIED",
      is_active: true,
      updated_at: new Date().toISOString(),
    };

    setSaving(true);
    try {
      if (editingItem) {
        const { error } = await supabase
          .from("learning_resources")
          .update(payload)
          .eq("id", editingItem.id)
          .eq("creator_user_id", user.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("learning_resources").insert([payload]);
        if (error) throw error;
      }
      setIsModalOpen(false);
      await loadData();
    } catch (err) {
      setFormError(err.message || "Could not save training listing.");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (item) => {
    try {
      const { error } = await supabase
        .from("learning_resources")
        .update({ is_active: !item.is_active })
        .eq("id", item.id)
        .eq("creator_user_id", user.id);
      if (!error) {
        setListings((prev) =>
          prev.map((l) => (l.id === item.id ? { ...l, is_active: !l.is_active } : l))
        );
      }
    } catch (err) {
      console.error("Toggle status failed:", err);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm("Delete this training listing permanently?")) return;
    try {
      const { error } = await supabase
        .from("learning_resources")
        .delete()
        .eq("id", id)
        .eq("creator_user_id", user.id);
      if (!error) {
        setListings((prev) => prev.filter((l) => l.id !== id));
      }
    } catch (err) {
      console.error("Delete listing failed:", err);
    }
  };

  if (authLoading || loading) {
    return (
      <Layout>
        <div className="flex justify-center items-center py-24">
          <Loader2 className="animate-spin text-primary-500" size={32} />
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <SEOHead
        title="Creator & Vocational Training Studio | Klarify"
        description="List and manage your onsite workshops, vocational trainings, bootcamps, internships, or online video courses on Klarify."
      />

      <main className="py-6 pb-20 max-w-6xl mx-auto">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <div>
            <button
              type="button"
              onClick={() => navigate("/partner/dashboard")}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900 dark:hover:text-white mb-2 cursor-pointer"
            >
              <ArrowLeft size={14} />
              <span>Back to Dashboard</span>
            </button>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              Creator & Training Studio
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              Publish onsite workshops, vocational trainings, bootcamps, internships, or online video courses straight into Klarify career roadmaps.
            </p>
          </div>

          <button
            type="button"
            onClick={() => openModal()}
            className="inline-flex items-center justify-center gap-2 bg-secondary-500 hover:bg-secondary-400 text-slate-950 font-black text-xs sm:text-sm px-5 py-2.5 rounded-xl shadow-md shadow-secondary-500/25 shrink-0 cursor-pointer"
          >
            <Plus size={17} />
            <span>Create Training Listing</span>
          </button>
        </div>

        {schemaNotice && (
          <div className="mb-6 p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 text-amber-800 dark:text-amber-200 text-xs sm:text-sm flex items-start gap-2.5">
            <AlertCircle size={18} className="shrink-0 mt-0.5" />
            <span>{schemaNotice}</span>
          </div>
        )}

        {/* Listings Grid */}
        {listings.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {listings.map((item) => (
              <div
                key={item.id}
                className={`bg-white dark:bg-slate-900 rounded-2xl border p-5 flex flex-col justify-between gap-4 transition-all ${
                  item.is_active
                    ? "border-slate-200/80 dark:border-slate-800"
                    : "border-slate-200/50 dark:border-slate-800/50 opacity-65"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded-md bg-primary-50 dark:bg-primary-950/40 text-primary-700 dark:text-secondary-400 text-[10px] font-bold uppercase">
                        {trackNameMap[item.track_id] || item.track_id}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                          item.is_approved
                            ? "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300"
                            : "bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300"
                        }`}
                      >
                        {item.is_approved ? "Live in Roadmaps" : "Pending Review"}
                      </span>
                    </div>
                    {!item.is_active && (
                      <span className="text-[10px] font-bold text-slate-400 uppercase">Paused</span>
                    )}
                  </div>

                  <h3 className="font-bold text-base text-slate-900 dark:text-white leading-snug">
                    {item.title}
                  </h3>
                  {item.description && (
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 line-clamp-2">
                      {item.description}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400 mt-3">
                    <span className="inline-flex items-center gap-1 capitalize">
                      <Globe size={13} />
                      {item.delivery_mode}
                    </span>
                    {item.city && (
                      <span className="inline-flex items-center gap-1">
                        <MapPin size={13} />
                        {item.city}{item.neighborhood ? ` (${item.neighborhood})` : ""}
                      </span>
                    )}
                    {item.duration_label && (
                      <span className="inline-flex items-center gap-1">
                        <Clock size={13} />
                        {item.duration_label}
                      </span>
                    )}
                    {item.video_embed_url && (
                      <span className="inline-flex items-center gap-1 text-rose-500 font-semibold">
                        <Video size={13} />
                        Video Linked
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800">
                  <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                    {item.cost_label || "Contact Trainer"}
                  </span>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleToggleActive(item)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-semibold hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                    >
                      {item.is_active ? <PauseCircle size={13} /> : <PlayCircle size={13} />}
                      <span>{item.is_active ? "Pause" : "Resume"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openModal(item)}
                      className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                      title="Edit"
                    >
                      <Edit3 size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(item.id)}
                      className="p-1.5 rounded-lg bg-red-50 dark:bg-red-950/40 text-red-600 hover:bg-red-100 cursor-pointer"
                      title="Delete"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="text-center py-14 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-6">
            <Sparkles className="mx-auto text-secondary-500 mb-3" size={34} />
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">
              No trainings or courses published yet
            </h3>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto mt-1 mb-5">
              List your soap making workshop, catering class, event decor training, bootcamp, or online YouTube/Vimeo course so Klarify can recommend you directly to learners.
            </p>
            <button
              type="button"
              onClick={() => openModal()}
              className="inline-flex items-center gap-2 bg-primary-500 hover:bg-primary-600 text-white font-bold text-xs sm:text-sm px-5 py-2.5 rounded-xl cursor-pointer"
            >
              <Plus size={16} />
              <span>Add Your First Training</span>
            </button>
          </div>
        )}
      </main>

      {/* Create / Edit Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 w-full max-w-2xl max-h-[90vh] overflow-y-auto p-5 sm:p-7 shadow-2xl">
            <div className="flex items-center justify-between pb-4 mb-5 border-b border-slate-100 dark:border-slate-800">
              <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
                {editingItem ? "Edit Training Listing" : "Publish New Training or Course"}
              </h2>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-800 dark:hover:text-white cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {formError && (
              <div className="mb-4 p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-600 dark:text-red-300 text-xs font-semibold">
                {formError}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Training / Course Title *
                </label>
                <input
                  type="text"
                  required
                  value={formData.title}
                  onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                  placeholder="e.g. 2-Week Practical Liquid & Natural Soap Production Workshop"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Listing Type *
                  </label>
                  <select
                    value={formData.type}
                    onChange={(e) => setFormData({ ...formData, type: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                  >
                    {LISTING_TYPES.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Career Track (For Recommendations) *
                  </label>
                  <select
                    value={formData.track_id}
                    onChange={(e) => setFormData({ ...formData, track_id: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                  >
                    {tracksByPath.map((group) => (
                      <optgroup key={group.id} label={group.name}>
                        {group.tracks.map((tr) => (
                          <option key={tr.id} value={tr.id}>
                            {tr.name}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Delivery Mode
                  </label>
                  <select
                    value={formData.delivery_mode}
                    onChange={(e) => setFormData({ ...formData, delivery_mode: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                  >
                    <option value="onsite">Onsite (Physical Center)</option>
                    <option value="remote">Online / Remote</option>
                    <option value="hybrid">Hybrid (Both)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    City
                  </label>
                  <select
                    value={formData.city}
                    onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                    disabled={formData.delivery_mode === "remote"}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white disabled:opacity-50"
                  >
                    {CITIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Neighborhood (Optional)
                  </label>
                  <input
                    type="text"
                    value={formData.neighborhood}
                    onChange={(e) => setFormData({ ...formData, neighborhood: e.target.value })}
                    placeholder="e.g. Bonamoussadi, Molyko"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Cost Type
                  </label>
                  <select
                    value={formData.cost_type}
                    onChange={(e) => setFormData({ ...formData, cost_type: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                  >
                    <option value="paid">Paid Training</option>
                    <option value="free">100% Free</option>
                    <option value="scholarship">Scholarship / Subsidized</option>
                    <option value="stipend">Paid Internship / Stipend</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Fee in XAF (Optional)
                  </label>
                  <input
                    type="number"
                    value={formData.price_xaf}
                    onChange={(e) => setFormData({ ...formData, price_xaf: e.target.value })}
                    placeholder="e.g. 50000"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Duration
                  </label>
                  <input
                    type="text"
                    value={formData.duration_label}
                    onChange={(e) => setFormData({ ...formData, duration_label: e.target.value })}
                    placeholder="e.g. 4 Weeks, 6 Days"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    WhatsApp Enrollment Number
                  </label>
                  <input
                    type="text"
                    value={formData.whatsapp_number}
                    onChange={(e) => setFormData({ ...formData, whatsapp_number: e.target.value })}
                    placeholder="e.g. 237670000000"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    YouTube / Vimeo Video Link (Optional, Free Embed)
                  </label>
                  <input
                    type="url"
                    value={formData.video_embed_url}
                    onChange={(e) => setFormData({ ...formData, video_embed_url: e.target.value })}
                    placeholder="https://youtube.com/watch?v=..."
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  What Learners Will Master (Description)
                </label>
                <textarea
                  rows={3}
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  placeholder="Describe the hands-on skills, tools provided, cohort dates, and certificate..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2.5 rounded-xl bg-secondary-500 hover:bg-secondary-400 text-slate-950 font-black text-xs sm:text-sm shadow-sm disabled:opacity-50 cursor-pointer"
                >
                  {saving ? "Saving..." : editingItem ? "Update Listing" : "Publish Listing"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </Layout>
  );
};

export default CreatorTrainings;
