import React, { useState, useEffect, useMemo, useRef } from "react";
import { useNavigate, useSearchParams, Link } from "react-router-dom";
import {
  ArrowLeft,
  Eye,
  Edit3,
  Send,
  Save,
  Heading2,
  Heading3,
  Bold,
  Italic,
  Underline,
  Code,
  List,
  ListOrdered,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  Quote,
  Compass,
  Sparkles,
  CheckCircle2,
  Clock,
  Trash2,
  ShieldCheck,
  Loader2,
  AlertCircle,
  Upload,
  Crop,
  Link2,
  Video,
  Image as ImageIcon,
  Minus,
  X,
} from "lucide-react";
import Layout from "../components/Layout";
import SEOHead from "../components/SEOHead";
import { SoftConfirmModal } from "../components/SoftUI";
import { useAuth } from "../context/AuthContext";
import {
  checkIsPlatformAdmin,
  fetchMyGuides,
  fetchGuideBySlug,
  saveGuide,
  deleteGuide,
} from "../services/api";
import { uploadGuideCoverImage } from "../utils/imageCrop";
import {
  renderInlineRichText,
  parseVideoEmbedUrl,
  sanitizeUrl,
} from "../utils/richText";

const CATEGORIES = [
  "Concours",
  "Orientation",
  "Study Tips",
  "Career & Skills",
  "Scholarships",
  "Campus Life",
];

const DEFAULT_COVERS = [
  "https://images.unsplash.com/photo-1523050854058-8df90110c9f1?q=80&w=800&auto=format&fit=crop",
  "https://images.unsplash.com/photo-1434030216411-0b793f4b4173?q=80&w=800&auto=format&fit=crop",
  "https://images.unsplash.com/photo-1522202176988-66273c2fd55f?q=80&w=800&auto=format&fit=crop",
  "https://images.unsplash.com/photo-1517245386807-bb43f82c33c4?q=80&w=800&auto=format&fit=crop",
];

function slugify(text) {
  return String(text || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 80);
}

/**
 * Parse clean Markdown-like guide text into Klarify's structured JSON blocks.
 */
function parseTextToBlocks(rawText) {
  const lines = String(rawText || "").split("\n");
  const blocks = [];
  let listItems = [];
  let listOrdered = false;

  const flushList = () => {
    if (listItems.length > 0) {
      blocks.push({ type: "list", ordered: listOrdered, items: listItems });
      listItems = [];
    }
  };

  for (const rawLine of lines) {
    let line = rawLine.trim();
    if (!line) {
      flushList();
      continue;
    }

    // Extract optional alignment tag: [align:center|right|justify|left]
    let align = undefined;
    const alignMatch = line.match(/^\[align:(left|center|right|justify)\]\s*/i);
    if (alignMatch) {
      const parsedAlign = alignMatch[1].toLowerCase();
      if (parsedAlign !== "left") align = parsedAlign;
      line = line.slice(alignMatch[0].length).trim();
      if (!line) {
        flushList();
        continue;
      }
    }

    if (line.startsWith("### ")) {
      flushList();
      blocks.push({ type: "h3", text: line.slice(4).trim(), ...(align ? { align } : {}) });
    } else if (line.startsWith("## ")) {
      flushList();
      blocks.push({ type: "h2", text: line.slice(3).trim(), ...(align ? { align } : {}) });
    } else if (line === "---" || line === "***") {
      flushList();
      blocks.push({ type: "divider" });
    } else if (line.startsWith("> ")) {
      flushList();
      blocks.push({ type: "blockquote", text: line.slice(2).trim(), ...(align ? { align } : {}) });
    } else if (line.startsWith("[!TIP]")) {
      flushList();
      blocks.push({ type: "callout", text: line.replace("[!TIP]", "").trim() });
    } else if (line === "[!FLOW_CTA]") {
      flushList();
      blocks.push({
        type: "widget",
        widgetType: "flowCta",
        text: "Not sure which program or career path fits you?",
        subtext:
          "Use the Klarify Recommender to match your A-Level subjects or skills with verified programs and roadmaps.",
      });
    } else if (/^\[!EMBED\]\(([^)\s]+)\)$/.test(line)) {
      flushList();
      const m = line.match(/^\[!EMBED\]\(([^)\s]+)\)$/);
      blocks.push({ type: "embed", url: m[1].trim() });
    } else if (/^!\[([^\]]*)\]\(([^)\s]+)\)$/.test(line)) {
      flushList();
      const m = line.match(/^!\[([^\]]*)\]\(([^)\s]+)\)$/);
      blocks.push({ type: "image", alt: m[1].trim(), url: m[2].trim() });
    } else if (line.startsWith("- ") || line.startsWith("* ")) {
      if (listItems.length > 0 && listOrdered) flushList();
      listOrdered = false;
      listItems.push(line.slice(2).trim());
    } else if (/^\d+\.\s+/.test(line)) {
      if (listItems.length > 0 && !listOrdered) flushList();
      listOrdered = true;
      listItems.push(line.replace(/^\d+\.\s+/, "").trim());
    } else {
      flushList();
      blocks.push({ type: "p", text: line, ...(align ? { align } : {}) });
    }
  }
  flushList();
  return blocks;
}

function getAlignClass(align) {
  if (align === "center") return "text-center";
  if (align === "right") return "text-right";
  if (align === "justify") return "text-justify";
  return "text-left";
}

/**
 * Convert structured JSON blocks back into editable prose for editing an existing guide.
 */
function blocksToText(blocks = []) {
  if (!Array.isArray(blocks)) return "";
  return blocks
    .map((b) => {
      const alignPrefix = b.align && b.align !== "left" ? `[align:${b.align}] ` : "";
      if (b.type === "h2") return `${alignPrefix}## ${b.text}`;
      if (b.type === "h3") return `${alignPrefix}### ${b.text}`;
      if (b.type === "divider") return "---";
      if (b.type === "blockquote") return `${alignPrefix}> ${b.text}`;
      if (b.type === "callout") return `[!TIP] ${b.text}`;
      if (b.type === "embed" && b.url) return `[!EMBED](${b.url})`;
      if (b.type === "image" && b.url) return `![${b.alt || ""}](${b.url})`;
      if (b.type === "widget" && b.widgetType === "flowCta") return "[!FLOW_CTA]";
      if (b.type === "list" && Array.isArray(b.items)) {
        return b.items
          .map((item, idx) => (b.ordered ? `${idx + 1}. ${item}` : `- ${item}`))
          .join("\n");
      }
      return b.text ? `${alignPrefix}${b.text}` : "";
    })
    .filter(Boolean)
    .join("\n\n");
}

function estimateReadTime(text) {
  const words = String(text || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
  const mins = Math.max(2, Math.ceil(words / 200));
  return `${mins} min read`;
}

const GuideEditor = () => {
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const editSlug = searchParams.get("edit");

  const [isAdmin, setIsAdmin] = useState(false);
  const [myGuides, setMyGuides] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeView, setActiveView] = useState("write"); // "write" | "preview" | "my_guides"

  const [editingId, setEditingId] = useState(null);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("Orientation");
  const [description, setDescription] = useState("");
  const [coverImage, setCoverImage] = useState(DEFAULT_COVERS[0]);
  const [selectedCoverFile, setSelectedCoverFile] = useState(null);
  const [cropFocalY, setCropFocalY] = useState("center");
  const [uploadingCover, setUploadingCover] = useState(false);
  const [coverSizeKb, setCoverSizeKb] = useState(null);
  const [coverError, setCoverError] = useState(null);
  const [showUrlInput, setShowUrlInput] = useState(false);
  const fileInputRef = useRef(null);
  const bodyTextareaRef = useRef(null);
  const [activeToolTray, setActiveToolTray] = useState(null); // null | "link" | "embed" | "image"
  const [linkLabel, setLinkLabel] = useState("");
  const [linkUrl, setLinkUrl] = useState("");
  const [embedUrl, setEmbedUrl] = useState("");
  const [inlineImgUrl, setInlineImgUrl] = useState("");
  const [inlineImgCaption, setInlineImgCaption] = useState("");
  const [takeawaysText, setTakeawaysText] = useState("");
  const [bodyText, setBodyText] = useState("");
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState(null); // { type: 'success'|'error', message }
  const [pendingDeleteId, setPendingDeleteId] = useState(null);
  const [deletingDraft, setDeletingDraft] = useState(false);

  const processCoverFile = async (file, focalY = "center") => {
    setCoverError(null);
    if (!file || !file.type.startsWith("image/")) {
      setCoverError("Please choose a JPG, PNG, or WebP image.");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setCoverError("Image is too large (max 10 MB). Please choose a smaller photo.");
      return;
    }

    setUploadingCover(true);
    try {
      const result = await uploadGuideCoverImage(file, user?.id || "anon", focalY);
      setCoverImage(result.url);
      setCoverSizeKb(result.sizeKb || null);
    } catch (err) {
      setCoverError(err.message || "Could not process cover image.");
    } finally {
      setUploadingCover(false);
    }
  };

  const handleCoverFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSelectedCoverFile(file);
    setCropFocalY("center");
    await processCoverFile(file, "center");
    // Reset input value so re-selecting the same file works
    e.target.value = "";
  };

  const handleFocalChange = async (newFocalY) => {
    setCropFocalY(newFocalY);
    if (selectedCoverFile) {
      await processCoverFile(selectedCoverFile, newFocalY);
    }
  };

  useEffect(() => {
    if (!authLoading && !user) {
      navigate("/login", { state: { from: "/guides/write" } });
    }
  }, [authLoading, user, navigate]);

  useEffect(() => {
    const init = async () => {
      if (!user) return;
      setLoading(true);
      try {
        const [adminFlag, authored] = await Promise.all([
          checkIsPlatformAdmin(user),
          fetchMyGuides(user.id),
        ]);
        setIsAdmin(adminFlag);
        setMyGuides(authored);

        if (editSlug) {
          const existing = await fetchGuideBySlug(editSlug);
          if (existing) {
            setEditingId(existing.id);
            setTitle(existing.title || "");
            setCategory(existing.category || "Orientation");
            setDescription(existing.description || "");
            setCoverImage(existing.image || DEFAULT_COVERS[0]);
            setTakeawaysText((existing.takeaways || []).join("\n"));
            setBodyText(blocksToText(existing.content || []));
          }
        }
      } catch (err) {
        console.error("GuideEditor init error:", err);
      } finally {
        setLoading(false);
      }
    };
    init();
  }, [user, editSlug]);

  const parsedBlocks = useMemo(() => parseTextToBlocks(bodyText), [bodyText]);
  const readTime = useMemo(() => estimateReadTime(bodyText), [bodyText]);
  const takeawaysList = useMemo(
    () =>
      takeawaysText
        .split("\n")
        .map((t) => t.replace(/^[-•*]\s*/, "").trim())
        .filter(Boolean),
    [takeawaysText]
  );

  const applyTextareaEdit = (nextText, selStart, selEnd) => {
    setBodyText(nextText);
    requestAnimationFrame(() => {
      const el = bodyTextareaRef.current;
      if (el) {
        el.focus();
        el.setSelectionRange(selStart, selEnd);
      }
    });
  };

  const wrapSelection = (prefix, suffix = prefix, placeholder = "text") => {
    const el = bodyTextareaRef.current;
    const start = el ? el.selectionStart : bodyText.length;
    const end = el ? el.selectionEnd : bodyText.length;
    const selected = bodyText.slice(start, end) || placeholder;
    const next = bodyText.slice(0, start) + prefix + selected + suffix + bodyText.slice(end);
    applyTextareaEdit(next, start + prefix.length, start + prefix.length + selected.length);
  };

  const prefixLines = (prefix, placeholder = "Text here", ordered = false) => {
    const el = bodyTextareaRef.current;
    const start = el ? el.selectionStart : bodyText.length;
    const end = el ? el.selectionEnd : bodyText.length;
    const selected = bodyText.slice(start, end);
    const content = selected || placeholder;
    const formatted = content
      .split("\n")
      .map((line, i) => (ordered ? `${i + 1}. ${line}` : `${prefix}${line}`))
      .join("\n");
    const needsLeadingBreak = start > 0 && bodyText[start - 1] !== "\n" ? "\n\n" : "";
    const needsTrailingBreak = end < bodyText.length && bodyText[end] !== "\n" ? "\n\n" : "";
    const inserted = needsLeadingBreak + formatted + needsTrailingBreak;
    const next = bodyText.slice(0, start) + inserted + bodyText.slice(end);
    const cursorPos = start + inserted.length;
    applyTextareaEdit(next, cursorPos, cursorPos);
  };

  const insertAtCursor = (snippet) => {
    const el = bodyTextareaRef.current;
    const start = el ? el.selectionStart : bodyText.length;
    const end = el ? el.selectionEnd : bodyText.length;
    const needsLeadingBreak = start > 0 && bodyText[start - 1] !== "\n" ? "\n\n" : "";
    const needsTrailingBreak = end < bodyText.length && bodyText[end] !== "\n" ? "\n\n" : "";
    const inserted = needsLeadingBreak + snippet + needsTrailingBreak;
    const next = bodyText.slice(0, start) + inserted + bodyText.slice(end);
    const cursorPos = start + inserted.length;
    applyTextareaEdit(next, cursorPos, cursorPos);
  };

  const openLinkTray = () => {
    const el = bodyTextareaRef.current;
    const selected = el ? bodyText.slice(el.selectionStart, el.selectionEnd) : "";
    setLinkLabel(selected || "");
    setLinkUrl("");
    setActiveToolTray((prev) => (prev === "link" ? null : "link"));
  };

  const handleInsertLink = () => {
    const cleanUrl = sanitizeUrl(linkUrl);
    if (!cleanUrl) return;
    const label = linkLabel.trim() || cleanUrl;
    const el = bodyTextareaRef.current;
    const start = el ? el.selectionStart : bodyText.length;
    const end = el ? el.selectionEnd : bodyText.length;
    const markdown = `[${label}](${cleanUrl})`;
    const next = bodyText.slice(0, start) + markdown + bodyText.slice(end);
    applyTextareaEdit(next, start + markdown.length, start + markdown.length);
    setLinkLabel("");
    setLinkUrl("");
    setActiveToolTray(null);
  };

  const handleInsertEmbed = () => {
    const cleanUrl = sanitizeUrl(embedUrl);
    if (!cleanUrl) return;
    insertAtCursor(`[!EMBED](${cleanUrl})`);
    setEmbedUrl("");
    setActiveToolTray(null);
  };

  const handleInsertInlineImage = () => {
    const cleanUrl = sanitizeUrl(inlineImgUrl);
    if (!cleanUrl) return;
    insertAtCursor(`![${inlineImgCaption.trim() || "Guide image"}](${cleanUrl})`);
    setInlineImgUrl("");
    setInlineImgCaption("");
    setActiveToolTray(null);
  };

  const toggleListLines = (ordered = false) => {
    const el = bodyTextareaRef.current;
    const start = el ? el.selectionStart : bodyText.length;
    const end = el ? el.selectionEnd : bodyText.length;

    // Expand to full line boundaries for the current line / selection
    const lineStart = bodyText.lastIndexOf("\n", Math.max(0, start - 1)) + 1;
    const nextNewline = bodyText.indexOf("\n", end);
    const lineEnd = nextNewline === -1 ? bodyText.length : nextNewline;
    const block = bodyText.slice(lineStart, lineEnd);
    const lines = block.split("\n");

    const allAlreadyFormatted = lines.every((l) =>
      ordered ? /^\d+\.\s/.test(l) : /^[-*]\s/.test(l)
    );

    const formatted = lines
      .map((line, idx) => {
        const cleaned = line.replace(/^([-*]\s+|\d+\.\s+)/, "");
        if (allAlreadyFormatted) return cleaned;
        return ordered ? `${idx + 1}. ${cleaned}` : `- ${cleaned}`;
      })
      .join("\n");

    const next = bodyText.slice(0, lineStart) + formatted + bodyText.slice(lineEnd);
    const cursorPos = lineStart + formatted.length;
    applyTextareaEdit(next, cursorPos, cursorPos);
  };

  const applyAlignment = (align) => {
    const el = bodyTextareaRef.current;
    const start = el ? el.selectionStart : bodyText.length;
    const end = el ? el.selectionEnd : bodyText.length;

    const lineStart = bodyText.lastIndexOf("\n", Math.max(0, start - 1)) + 1;
    const nextNewline = bodyText.indexOf("\n", end);
    const lineEnd = nextNewline === -1 ? bodyText.length : nextNewline;
    const block = bodyText.slice(lineStart, lineEnd);

    const formatted = block
      .split("\n")
      .map((line) => {
        const stripped = line.replace(/^\[align:(left|center|right|justify)\]\s*/i, "");
        if (align === "left") return stripped;
        return `[align:${align}] ${stripped}`;
      })
      .join("\n");

    const next = bodyText.slice(0, lineStart) + formatted + bodyText.slice(lineEnd);
    const cursorPos = lineStart + formatted.length;
    applyTextareaEdit(next, cursorPos, cursorPos);
  };

  const handleEditorKeyDown = (e) => {
    // Smart list continuation on Enter (just like Google Docs / Notion)
    if (e.key === "Enter" && !e.shiftKey && !e.ctrlKey && !e.metaKey) {
      const el = bodyTextareaRef.current;
      if (el && el.selectionStart === el.selectionEnd) {
        const pos = el.selectionStart;
        const lineStart = bodyText.lastIndexOf("\n", Math.max(0, pos - 1)) + 1;
        const currentLine = bodyText.slice(lineStart, pos);

        const bulletMatch = currentLine.match(/^(-|\*)\s+(.*)$/);
        if (bulletMatch) {
          e.preventDefault();
          if (!bulletMatch[2].trim()) {
            // Pressing Enter on an empty bullet exits the list cleanly
            const next = bodyText.slice(0, lineStart) + bodyText.slice(pos);
            applyTextareaEdit(next, lineStart, lineStart);
          } else {
            const insert = "\n- ";
            const next = bodyText.slice(0, pos) + insert + bodyText.slice(pos);
            applyTextareaEdit(next, pos + insert.length, pos + insert.length);
          }
          return;
        }

        const orderedMatch = currentLine.match(/^(\d+)\.\s+(.*)$/);
        if (orderedMatch) {
          e.preventDefault();
          if (!orderedMatch[2].trim()) {
            const next = bodyText.slice(0, lineStart) + bodyText.slice(pos);
            applyTextareaEdit(next, lineStart, lineStart);
          } else {
            const nextNum = parseInt(orderedMatch[1], 10) + 1;
            const insert = `\n${nextNum}. `;
            const next = bodyText.slice(0, pos) + insert + bodyText.slice(pos);
            applyTextareaEdit(next, pos + insert.length, pos + insert.length);
          }
          return;
        }
      }
    }

    if (!(e.ctrlKey || e.metaKey)) return;
    const key = e.key.toLowerCase();
    if (key === "b") {
      e.preventDefault();
      wrapSelection("**", "**", "bold text");
    } else if (key === "i") {
      e.preventDefault();
      wrapSelection("*", "*", "italic text");
    } else if (key === "k") {
      e.preventDefault();
      openLinkTray();
    }
  };

  const handleSave = async (targetStatus) => {
    setFeedback(null);
    if (!title.trim() || !description.trim() || parsedBlocks.length === 0) {
      setFeedback({
        type: "error",
        message: "Please fill in the title, short summary, and guide content before saving.",
      });
      return;
    }

    const finalStatus = isAdmin ? targetStatus : targetStatus === "draft" ? "draft" : "pending_review";
    const isPublished = isAdmin && finalStatus === "published";
    const generatedSlug = editSlug || `${slugify(title)}-${Date.now().toString().slice(-4)}`;

    const payload = {
      slug: generatedSlug,
      title: title.trim(),
      description: description.trim(),
      category,
      image: coverImage.trim() || DEFAULT_COVERS[0],
      takeaways: takeawaysList,
      content: parsedBlocks,
      read_time: readTime,
      author: user?.user_metadata?.full_name || (isAdmin ? "Klarify Editorial Team" : user?.email?.split("@")[0] || "Contributor"),
      author_id: user.id,
      author_role: isAdmin ? "Official Klarify Team" : "Community Contributor",
      date: new Date().toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      }),
      status: finalStatus,
      published: isPublished,
      rejection_reason: null,
    };

    setSaving(true);
    try {
      const saved = await saveGuide(payload, editingId);
      setEditingId(saved.id);
      const updated = await fetchMyGuides(user.id);
      setMyGuides(updated);
      setFeedback({
        type: "success",
        message:
          finalStatus === "published"
            ? "Guide published live on Klarify!"
            : finalStatus === "pending_review"
            ? "Submitted for Admin Review! Once approved by the Klarify team, it will go live."
            : "Draft saved safely.",
      });
    } catch (err) {
      setFeedback({
        type: "error",
        message:
          err.message ||
          "Could not save guide. Make sure guides_cms_schema.sql has been run in Supabase.",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteDraft = (id) => {
    setPendingDeleteId(id);
  };

  const confirmDeleteDraft = async () => {
    if (!pendingDeleteId) return;
    setDeletingDraft(true);
    try {
      await deleteGuide(pendingDeleteId);
      setMyGuides((prev) => prev.filter((g) => g.id !== pendingDeleteId));
      if (editingId === pendingDeleteId) {
        setEditingId(null);
        setTitle("");
        setDescription("");
        setTakeawaysText("");
        setBodyText("");
      }
      setPendingDeleteId(null);
    } catch (err) {
      setFeedback({ type: "error", message: err.message || "Could not delete guide." });
    } finally {
      setDeletingDraft(false);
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
        title="Write an Educational Guide | Klarify CMS"
        description="Contribute academic orientation, concours preparation, scholarship, and career guides to help Cameroonian students."
      />

      <main className="max-w-5xl mx-auto py-6 pb-20">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <div>
            <Link
              to="/guides"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900 dark:hover:text-white mb-2"
            >
              <ArrowLeft size={14} />
              <span>Back to Educational Guides</span>
            </Link>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight flex items-center gap-2.5 flex-wrap">
              <span>{editingId ? "Edit Educational Guide" : "Write an Educational Guide"}</span>
              {isAdmin && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-primary-500 text-white text-[10px] font-black uppercase tracking-wider">
                  <ShieldCheck size={12} />
                  Admin Mode
                </span>
              )}
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
              {isAdmin
                ? "As a Klarify Admin, your guides publish immediately. You can also moderate community submissions."
                : "Share practical advice for Cameroonian students. Guides are reviewed by the Klarify editorial team before publishing."}
            </p>
          </div>

          {isAdmin && (
            <Link
              to="/admin/guides"
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-950 font-bold text-xs shrink-0"
            >
              <ShieldCheck size={15} />
              <span>Admin Moderation Panel</span>
            </Link>
          )}
        </div>

        {/* Mode Tabs */}
        <div className="flex items-center gap-2 mb-6 border-b border-slate-200 dark:border-slate-800 pb-2 overflow-x-auto">
          {[
            { id: "write", label: "Editor", icon: Edit3 },
            { id: "preview", label: "Live Preview", icon: Eye },
            { id: "my_guides", label: `My Guides (${myGuides.length})`, icon: Clock },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeView === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveView(tab.id)}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                  active
                    ? "bg-primary-500 text-white shadow-xs"
                    : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                }`}
              >
                <Icon size={14} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {feedback && (
          <div
            className={`mb-6 p-4 rounded-2xl border text-xs sm:text-sm font-semibold flex items-start gap-2.5 ${
              feedback.type === "success"
                ? "bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300"
                : "bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-800 text-red-700 dark:text-red-300"
            }`}
          >
            {feedback.type === "success" ? (
              <CheckCircle2 size={18} className="shrink-0 mt-0.5" />
            ) : (
              <AlertCircle size={18} className="shrink-0 mt-0.5" />
            )}
            <span>{feedback.message}</span>
          </div>
        )}

        {/* TAB 1: WRITE EDITOR */}
        {activeView === "write" && (
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-5 sm:p-7 space-y-5 shadow-xs">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Guide Title *
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. How to Prepare for ENSP Polytechnique Concours in 6 Months"
                  className="w-full px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Category *
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-900 dark:text-white"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Short Summary / Description *
              </label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="A clear 1-2 sentence summary that appears on the guide card and WhatsApp preview..."
                className="w-full px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
              />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Cover Image (auto-cropped to 16:9 card fit)
                </label>

                {/* 16:9 Live Cropped Preview */}
                <div className="relative aspect-video w-full rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-950 mb-3">
                  {coverImage ? (
                    <img
                      src={coverImage}
                      alt="Guide cover preview"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-xs text-slate-400">
                      No cover selected
                    </div>
                  )}
                  <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-md bg-slate-950/75 text-white text-[10px] font-bold tracking-wide">
                    {coverSizeKb ? `16:9 Optimized (${coverSizeKb} KB)` : "16:9 Preview"}
                  </span>
                  {uploadingCover && (
                    <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-[1px] flex flex-col items-center justify-center gap-2 text-white">
                      <Loader2 size={22} className="animate-spin text-secondary-400" />
                      <span className="text-xs font-bold">Cropping &amp; optimizing...</span>
                    </div>
                  )}
                </div>

                {/* Upload & Crop Controls */}
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleCoverFileChange}
                  className="hidden"
                />

                <div className="flex flex-wrap items-center gap-2 mb-2.5">
                  <button
                    type="button"
                    disabled={uploadingCover}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-primary-500 hover:bg-primary-600 text-white text-xs font-bold transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    <Upload size={14} />
                    <span>{selectedCoverFile ? "Change Photo" : "Upload Cover Photo"}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowUrlInput((prev) => !prev)}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <Link2 size={13} />
                    <span>{showUrlInput ? "Hide URL" : "Paste URL"}</span>
                  </button>
                </div>

                {/* Crop Focal Point Selector (visible when a photo is uploaded) */}
                {selectedCoverFile && (
                  <div className="flex flex-wrap items-center gap-1.5 mb-2.5 p-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800">
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-500 dark:text-slate-400 mr-1">
                      <Crop size={12} />
                      Crop focus:
                    </span>
                    {[
                      { id: "top", label: "Top" },
                      { id: "center", label: "Center" },
                      { id: "bottom", label: "Bottom" },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={uploadingCover}
                        onClick={() => handleFocalChange(opt.id)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                          cropFocalY === opt.id
                            ? "bg-primary-500 text-white"
                            : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                )}

                {coverError && (
                  <p className="text-xs font-semibold text-red-600 dark:text-red-400 mb-2">
                    {coverError}
                  </p>
                )}

                {showUrlInput && (
                  <input
                    type="url"
                    value={coverImage}
                    onChange={(e) => {
                      setSelectedCoverFile(null);
                      setCoverSizeKb(null);
                      setCoverImage(e.target.value);
                    }}
                    placeholder="https://example.com/cover.jpg"
                    className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white mb-2.5"
                  />
                )}

                {/* Preset Cover Thumbnails */}
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[11px] font-semibold text-slate-400">Presets:</span>
                  {DEFAULT_COVERS.map((imgUrl, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        setSelectedCoverFile(null);
                        setCoverSizeKb(null);
                        setCoverError(null);
                        setCoverImage(imgUrl);
                      }}
                      className={`w-14 h-8 rounded-lg overflow-hidden border-2 cursor-pointer transition-opacity ${
                        coverImage === imgUrl
                          ? "border-primary-500 dark:border-secondary-500 opacity-100"
                          : "border-transparent opacity-65 hover:opacity-100"
                      }`}
                    >
                      <img src={imgUrl} alt="" className="w-full h-full object-cover" />
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Key Takeaways (TL;DR Box - one per line, optional)
                </label>
                <textarea
                  rows={8}
                  value={takeawaysText}
                  onChange={(e) => setTakeawaysText(e.target.value)}
                  placeholder={"Start past papers 4 months early\nFocus 60% of revision on Maths & Physics\nVerify your exam center 1 week before"}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-900 dark:text-white leading-relaxed"
                />
              </div>
            </div>

            {/* Blog Post Formatting Toolbar & Canvas */}
            <div>
              <div className="flex items-center justify-between gap-2 mb-2">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  Guide Content * <span className="text-slate-400 font-normal">({readTime})</span>
                </label>
                <span className="hidden sm:inline text-[11px] text-slate-400">
                  Select text and click a control (Ctrl+B bold, Ctrl+I italic, Ctrl+K link)
                </span>
              </div>

              <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 overflow-hidden focus-within:border-primary-500/60 dark:focus-within:border-secondary-500/60 transition-colors">
                {/* Classic Blog Editor Toolbar */}
                <div className="flex flex-wrap items-center gap-1 px-2.5 py-2 bg-slate-50/90 dark:bg-slate-900/90 border-b border-slate-200/80 dark:border-slate-800">
                  {/* Inline Text Styles */}
                  <button
                    type="button"
                    title="Bold (Ctrl+B)"
                    onClick={() => wrapSelection("**", "**", "bold text")}
                    className="p-2 rounded-lg text-slate-700 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <Bold size={15} />
                  </button>
                  <button
                    type="button"
                    title="Italic (Ctrl+I)"
                    onClick={() => wrapSelection("*", "*", "italic text")}
                    className="p-2 rounded-lg text-slate-700 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <Italic size={15} />
                  </button>
                  <button
                    type="button"
                    title="Underline"
                    onClick={() => wrapSelection("__", "__", "underlined text")}
                    className="p-2 rounded-lg text-slate-700 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <Underline size={15} />
                  </button>
                  <button
                    type="button"
                    title="Inline Code / Highlight"
                    onClick={() => wrapSelection("`", "`", "code")}
                    className="p-2 rounded-lg text-slate-700 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <Code size={15} />
                  </button>

                  <span className="w-px h-5 bg-slate-200 dark:bg-slate-700 mx-1" />

                  {/* Structure: Headings, Lists, Quote, Divider */}
                  <button
                    type="button"
                    title="Heading (H2)"
                    onClick={() => prefixLines("## ", "Section Heading")}
                    className="p-2 rounded-lg text-slate-700 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <Heading2 size={15} />
                  </button>
                  <button
                    type="button"
                    title="Subheading (H3)"
                    onClick={() => prefixLines("### ", "Subheading")}
                    className="p-2 rounded-lg text-slate-700 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <Heading3 size={15} />
                  </button>
                  <button
                    type="button"
                    title="Bullet List (press Enter to add items)"
                    onClick={() => toggleListLines(false)}
                    className="p-2 rounded-lg text-slate-700 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <List size={15} />
                  </button>
                  <button
                    type="button"
                    title="Numbered List (press Enter to continue)"
                    onClick={() => toggleListLines(true)}
                    className="p-2 rounded-lg text-slate-700 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <ListOrdered size={15} />
                  </button>
                  <button
                    type="button"
                    title="Blockquote"
                    onClick={() => prefixLines("> ", "Inspiring quote or key takeaway.")}
                    className="p-2 rounded-lg text-slate-700 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <Quote size={15} />
                  </button>
                  <button
                    type="button"
                    title="Divider Line"
                    onClick={() => insertAtCursor("---")}
                    className="p-2 rounded-lg text-slate-700 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <Minus size={15} />
                  </button>

                  <span className="w-px h-5 bg-slate-200 dark:bg-slate-700 mx-1" />

                  {/* Text Alignment */}
                  <button
                    type="button"
                    title="Align Left"
                    onClick={() => applyAlignment("left")}
                    className="p-2 rounded-lg text-slate-700 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <AlignLeft size={15} />
                  </button>
                  <button
                    type="button"
                    title="Align Center"
                    onClick={() => applyAlignment("center")}
                    className="p-2 rounded-lg text-slate-700 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <AlignCenter size={15} />
                  </button>
                  <button
                    type="button"
                    title="Align Right"
                    onClick={() => applyAlignment("right")}
                    className="p-2 rounded-lg text-slate-700 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <AlignRight size={15} />
                  </button>
                  <button
                    type="button"
                    title="Justify Text"
                    onClick={() => applyAlignment("justify")}
                    className="p-2 rounded-lg text-slate-700 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <AlignJustify size={15} />
                  </button>

                  <span className="w-px h-5 bg-slate-200 dark:bg-slate-700 mx-1" />

                  {/* Media & Links */}
                  <button
                    type="button"
                    title="Insert Link (Ctrl+K)"
                    onClick={openLinkTray}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                      activeToolTray === "link"
                        ? "bg-primary-500 text-white"
                        : "text-slate-700 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-slate-800"
                    }`}
                  >
                    <Link2 size={14} />
                    <span className="hidden sm:inline">Link</span>
                  </button>
                  <button
                    type="button"
                    title="Embed YouTube / Vimeo Video"
                    onClick={() => setActiveToolTray((p) => (p === "embed" ? null : "embed"))}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                      activeToolTray === "embed"
                        ? "bg-primary-500 text-white"
                        : "text-slate-700 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-slate-800"
                    }`}
                  >
                    <Video size={14} />
                    <span className="hidden sm:inline">Embed</span>
                  </button>
                  <button
                    type="button"
                    title="Insert Inline Image"
                    onClick={() => setActiveToolTray((p) => (p === "image" ? null : "image"))}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                      activeToolTray === "image"
                        ? "bg-primary-500 text-white"
                        : "text-slate-700 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-slate-800"
                    }`}
                  >
                    <ImageIcon size={14} />
                    <span className="hidden sm:inline">Image</span>
                  </button>

                  <span className="w-px h-5 bg-slate-200 dark:bg-slate-700 mx-1" />

                  {/* Klarify Special Blocks */}
                  <button
                    type="button"
                    title="Tip Callout Box"
                    onClick={() => prefixLines("[!TIP] ", "Practical insider tip for students.")}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-200/60 dark:bg-slate-800 text-[11px] font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                  >
                    <Compass size={13} />
                    <span>Tip</span>
                  </button>
                  <button
                    type="button"
                    title="Insert Klarify Recommender CTA Card"
                    onClick={() => insertAtCursor("[!FLOW_CTA]")}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-secondary-500/20 text-[11px] font-bold text-secondary-800 dark:text-secondary-300 hover:bg-secondary-500/30 cursor-pointer"
                  >
                    <Sparkles size={13} />
                    <span>CTA</span>
                  </button>
                </div>

                {/* Inline Link / Embed / Image Popover Trays */}
                {activeToolTray === "link" && (
                  <div className="px-3 py-2.5 bg-primary-50/60 dark:bg-primary-950/30 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                    <input
                      type="text"
                      value={linkLabel}
                      onChange={(e) => setLinkLabel(e.target.value)}
                      placeholder="Link text (e.g. Official ENSP Portal)"
                      className="flex-1 px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                    />
                    <input
                      type="url"
                      value={linkUrl}
                      onChange={(e) => setLinkUrl(e.target.value)}
                      placeholder="https://example.com"
                      className="flex-1 px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                    />
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={handleInsertLink}
                        className="px-3 py-1.5 rounded-lg bg-primary-500 hover:bg-primary-600 text-white text-xs font-bold cursor-pointer"
                      >
                        Insert Link
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveToolTray(null)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 cursor-pointer"
                      >
                        <X size={14} />
                      </button>
                    </div>
                  </div>
                )}

                {activeToolTray === "embed" && (
                  <div className="px-3 py-2.5 bg-primary-50/60 dark:bg-primary-950/30 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                    <input
                      type="url"
                      value={embedUrl}
                      onChange={(e) => setEmbedUrl(e.target.value)}
                      placeholder="Paste YouTube or Vimeo URL (e.g. https://youtu.be/...)"
                      className="flex-1 px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                    />
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={handleInsertEmbed}
                        className="px-3 py-1.5 rounded-lg bg-primary-500 hover:bg-primary-600 text-white text-xs font-bold cursor-pointer"
                      >
                        Embed
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveToolTray(null)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 cursor-pointer"
                      >
                        <X size={14} />
                      </button>
                    </div>
                  </div>
                )}

                {activeToolTray === "image" && (
                  <div className="px-3 py-2.5 bg-primary-50/60 dark:bg-primary-950/30 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                    <input
                      type="url"
                      value={inlineImgUrl}
                      onChange={(e) => setInlineImgUrl(e.target.value)}
                      placeholder="Image URL (https://...)"
                      className="flex-1 px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                    />
                    <input
                      type="text"
                      value={inlineImgCaption}
                      onChange={(e) => setInlineImgCaption(e.target.value)}
                      placeholder="Caption (optional)"
                      className="flex-1 px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                    />
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={handleInsertInlineImage}
                        className="px-3 py-1.5 rounded-lg bg-primary-500 hover:bg-primary-600 text-white text-xs font-bold cursor-pointer"
                      >
                        Insert
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveToolTray(null)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 cursor-pointer"
                      >
                        <X size={14} />
                      </button>
                    </div>
                  </div>
                )}

                <textarea
                  ref={bodyTextareaRef}
                  rows={14}
                  value={bodyText}
                  onChange={(e) => setBodyText(e.target.value)}
                  onKeyDown={handleEditorKeyDown}
                  placeholder={"Write your guide here...\n\nHighlight any text and click Bold, Italic, Link, Quote, or Embed in the toolbar above."}
                  className="w-full px-4 py-3.5 bg-transparent text-sm text-slate-900 dark:text-white leading-relaxed font-normal focus:outline-none resize-y"
                />
              </div>
            </div>

            {/* Save / Submit Actions */}
            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-4 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSave("draft")}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
              >
                <Save size={14} />
                <span>Save Draft</span>
              </button>

              {isAdmin ? (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleSave("published")}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-secondary-500 hover:bg-secondary-400 text-slate-950 font-black text-xs sm:text-sm shadow-sm disabled:opacity-50 cursor-pointer"
                >
                  <Send size={14} />
                  <span>{saving ? "Publishing..." : "Publish Live Immediately"}</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleSave("pending_review")}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-primary-500 hover:bg-primary-600 text-white font-bold text-xs sm:text-sm shadow-sm disabled:opacity-50 cursor-pointer"
                >
                  <Send size={14} />
                  <span>{saving ? "Submitting..." : "Submit for Admin Review"}</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: LIVE PREVIEW */}
        {activeView === "preview" && (
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs">
            <div className="bg-slate-900 text-white p-6 sm:p-10">
              <span className="px-2.5 py-1 rounded-full bg-secondary-500/20 text-secondary-300 text-[10px] font-bold uppercase tracking-wider">
                {category}
              </span>
              <h2 className="text-2xl sm:text-3xl font-black mt-3 leading-tight">
                {title || "Untitled Guide"}
              </h2>
              <p className="text-xs sm:text-sm text-slate-300 mt-2">{description}</p>
              <div className="text-xs text-slate-400 mt-4">
                By {user?.user_metadata?.full_name || "Author"} &bull; {readTime}
              </div>
            </div>
            <div className="p-6 sm:p-10 max-w-2xl mx-auto space-y-5 text-slate-700 dark:text-slate-300">
              {coverImage && (
                <div className="aspect-video w-full rounded-2xl overflow-hidden border border-slate-200/80 dark:border-slate-800 bg-slate-100 dark:bg-slate-950">
                  <img
                    src={coverImage}
                    alt={title || "Guide cover"}
                    className="w-full h-full object-cover"
                  />
                </div>
              )}
              {takeawaysList.length > 0 && (
                <div className="p-5 rounded-2xl bg-primary-50/70 dark:bg-primary-950/30 border border-primary-200 dark:border-primary-900/50">
                  <h4 className="text-xs font-black uppercase tracking-wider text-primary-700 dark:text-secondary-400 mb-2">
                    Key Takeaways
                  </h4>
                  <ul className="list-disc pl-5 space-y-1 text-sm">
                    {takeawaysList.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </div>
              )}
              {parsedBlocks.map((block, idx) => {
                const alignCls = getAlignClass(block.align);
                if (block.type === "h2")
                  return (
                    <h3 key={idx} className={`text-xl font-black text-slate-900 dark:text-white pt-3 ${alignCls}`}>
                      {renderInlineRichText(block.text)}
                    </h3>
                  );
                if (block.type === "h3")
                  return (
                    <h4 key={idx} className={`text-lg font-extrabold text-slate-800 dark:text-slate-100 pt-2 ${alignCls}`}>
                      {renderInlineRichText(block.text)}
                    </h4>
                  );
                if (block.type === "divider")
                  return <hr key={idx} className="my-6 border-slate-200 dark:border-slate-800" />;
                if (block.type === "image")
                  return (
                    <figure key={idx} className="my-5">
                      <img
                        src={sanitizeUrl(block.url)}
                        alt={block.alt || "Guide illustration"}
                        className="w-full rounded-2xl border border-slate-200/80 dark:border-slate-800 object-cover"
                      />
                      {block.alt && (
                        <figcaption className="text-center text-xs text-slate-400 mt-2">
                          {block.alt}
                        </figcaption>
                      )}
                    </figure>
                  );
                if (block.type === "embed") {
                  const embedSrc = parseVideoEmbedUrl(block.url);
                  if (embedSrc) {
                    return (
                      <div
                        key={idx}
                        className="aspect-video w-full rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-950 my-5"
                      >
                        <iframe
                          src={embedSrc}
                          title="Embedded video"
                          className="w-full h-full"
                          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                          allowFullScreen
                        />
                      </div>
                    );
                  }
                  const safeHref = sanitizeUrl(block.url);
                  return safeHref ? (
                    <a
                      key={idx}
                      href={safeHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs font-bold text-primary-600 dark:text-secondary-400 hover:underline break-all"
                    >
                      {safeHref}
                    </a>
                  ) : null;
                }
                if (block.type === "blockquote")
                  return (
                    <blockquote
                      key={idx}
                      className={`border-l-2 border-secondary-500 pl-4 py-1 italic text-slate-800 dark:text-slate-200 font-medium ${alignCls}`}
                    >
                      "{renderInlineRichText(block.text)}"
                    </blockquote>
                  );
                if (block.type === "callout")
                  return (
                    <div
                      key={idx}
                      className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
                    >
                      {renderInlineRichText(block.text)}
                    </div>
                  );
                if (block.type === "list") {
                  const Tag = block.ordered ? "ol" : "ul";
                  return (
                    <Tag
                      key={idx}
                      className={`${block.ordered ? "list-decimal" : "list-disc"} pl-6 space-y-1.5 text-sm`}
                    >
                      {block.items.map((it, i) => (
                        <li key={i}>{renderInlineRichText(it)}</li>
                      ))}
                    </Tag>
                  );
                }
                if (block.type === "widget")
                  return (
                    <div
                      key={idx}
                      className="p-5 rounded-2xl bg-secondary-50 dark:bg-secondary-950/30 border border-secondary-200 dark:border-secondary-800"
                    >
                      <div className="font-bold text-slate-900 dark:text-white">{block.text}</div>
                      <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">{block.subtext}</p>
                    </div>
                  );
                return (
                  <p key={idx} className={`text-sm sm:text-base leading-relaxed ${alignCls}`}>
                    {renderInlineRichText(block.text)}
                  </p>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 3: MY GUIDES */}
        {activeView === "my_guides" && (
          <div className="space-y-3">
            {myGuides.length > 0 ? (
              myGuides.map((g) => (
                <div
                  key={g.id}
                  className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div>
                    <div className="flex items-center gap-2 mb-1">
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
                      <span className="text-xs text-slate-400">{g.category}</span>
                    </div>
                    <h3 className="font-bold text-sm sm:text-base text-slate-900 dark:text-white">
                      {g.title}
                    </h3>
                    {g.rejection_reason && (
                      <p className="text-xs text-red-500 mt-1">Admin note: {g.rejection_reason}</p>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    {g.status === "published" && (
                      <Link
                        to={`/guides/${g.slug}`}
                        className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-300"
                      >
                        View Live
                      </Link>
                    )}
                    {(isAdmin || g.status !== "published") && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(g.id);
                            setTitle(g.title || "");
                            setCategory(g.category || "Orientation");
                            setDescription(g.description || "");
                            setCoverImage(g.image || DEFAULT_COVERS[0]);
                            setTakeawaysText((g.takeaways || []).join("\n"));
                            setBodyText(blocksToText(g.content || []));
                            setActiveView("write");
                          }}
                          className="px-3 py-1.5 rounded-lg bg-primary-50 dark:bg-primary-950/40 text-primary-700 dark:text-secondary-400 text-xs font-bold cursor-pointer"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteDraft(g.id)}
                          className="p-1.5 rounded-lg bg-red-50 dark:bg-red-950/40 text-red-600 cursor-pointer"
                          title="Delete"
                        >
                          <Trash2 size={14} />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))
            ) : (
              <div className="text-center py-12 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6">
                <p className="text-sm font-bold text-slate-700 dark:text-slate-300">
                  You have not written any guides yet.
                </p>
              </div>
            )}
          </div>
        )}
      </main>
      <SoftConfirmModal
        open={Boolean(pendingDeleteId)}
        title="Delete this guide?"
        message="This guide will be permanently removed and cannot be recovered."
        confirmLabel="Delete Guide"
        loading={deletingDraft}
        onConfirm={confirmDeleteDraft}
        onCancel={() => setPendingDeleteId(null)}
      />
    </Layout>
  );
};

export default GuideEditor;
