import React, { useState, useEffect } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { ArrowLeft, ArrowRight, Compass, Share2, Sparkles, ShieldCheck } from "lucide-react";
import Layout from "../components/Layout";
import SEOHead from "../components/SEOHead";
import {
  fetchGuideBySlug,
  fetchFeaturedInstitutions,
  fetchGuides,
  checkIsPlatformAdmin,
} from "../services/api";
import { useAuth } from "../context/AuthContext";
import { formatGuideForWhatsApp, openWhatsAppShare } from "../utils/whatsappShare";
import {
  renderInlineRichText,
  parseVideoEmbedUrl,
  sanitizeUrl,
} from "../utils/richText";

// Interactive Stream Matcher Widget within the dynamic template
const StreamMatcherWidget = () => {
  const [selectedGroup, setSelectedGroup] = useState("science");

  const combinations = {
    science: {
      title: "Science Stream (PCM, MCB, PMCs, etc.)",
      description:
        "Passed Mathematics, Physics, Chemistry, or Biology? Your options are usually technical, medical, or research-based.",
      options: [
        {
          name: "Medicine & Health Sciences",
          details:
            "Requires Biology & Chemistry. If you passed these, you can sit for the National Medical Exams or apply for Nursing / Medical Lab degrees directly.",
        },
        {
          name: "Engineering & Tech",
          details:
            "Requires Mathematics & Physics. Perfect for Computer Engineering, Electrical Engineering, or Software Engineering.",
        },
        {
          name: "General Sciences",
          details:
            "Chemistry, Biochemistry, or Physics degrees. Offered as direct entry at state universities.",
        },
      ],
    },
    commercial: {
      title: "Commercial Stream (Eco, Accounting, Maths, etc.)",
      description:
        "Economics, Accounting, and Business Management passes set you up for management, finance, and logistics.",
      options: [
        {
          name: "Accounting & Finance",
          details:
            "Direct entry in major public and private campuses. Always a high-demand career path.",
        },
        {
          name: "Business Administration",
          details: "Covers management, human resources, and marketing.",
        },
        {
          name: "Logistics & Supply Chain",
          details:
            "Douala and Limbe ports create thousands of logistics jobs. HND programs are popular here.",
        },
      ],
    },
    arts: {
      title: "Arts & Humanities (LIT, HIS, PHI, etc.)",
      description:
        "Literature, History, and Philosophy passes prepare you for communication, law, administration, and letters.",
      options: [
        {
          name: "English Common Law",
          details:
            "Highly respected pathway at University of Buea and University of Bamenda. No concours needed.",
        },
        {
          name: "Journalism & Mass Communication",
          details:
            "Great for writing and public speaking. Offers paths into media, PR, and advertising.",
        },
        {
          name: "Bilingual Letters / Linguistics",
          details:
            "Perfect if you pass French and English. Opens doors to translation and teaching careers.",
        },
      ],
    },
  };

  return (
    <div className="bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-700/80 rounded-2xl p-5 my-6 text-slate-700 dark:text-slate-300">
      <div className="flex gap-2 border-b border-slate-200 dark:border-slate-700 pb-3 mb-4 overflow-x-auto">
        {Object.keys(combinations).map((group) => (
          <button
            key={group}
            onClick={() => setSelectedGroup(group)}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold capitalize transition-all cursor-pointer ${
              selectedGroup === group
                ? "bg-slate-950 text-white"
                : "bg-slate-200/60 dark:bg-slate-700/60 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:bg-slate-700"
            }`}
          >
            {group}
          </button>
        ))}
      </div>

      <div className="space-y-3 text-left">
        <h4 className="font-extrabold text-slate-900 dark:text-white text-sm">
          {combinations[selectedGroup].title}
        </h4>
        <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed mb-4">
          {combinations[selectedGroup].description}
        </p>

        <div className="space-y-3">
          {combinations[selectedGroup].options.map((opt, idx) => (
            <div
              key={idx}
              className="p-3.5 bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-700/60 rounded-xl"
            >
              <strong className="text-slate-950 text-xs sm:text-sm block mb-0.5">
                {opt.name}
              </strong>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                {opt.details}
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

const GuideDetails = () => {
  const { slug } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [article, setArticle] = useState(null);
  const [loading, setLoading] = useState(true);
  const [relatedGuides, setRelatedGuides] = useState([]);
  const [featuredPartner, setFeaturedPartner] = useState(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [readProgress, setReadProgress] = useState(0);

  useEffect(() => {
    if (user) checkIsPlatformAdmin(user).then(setIsAdmin);
    else setIsAdmin(false);
  }, [user]);

  useEffect(() => {
    const onScroll = () => {
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      if (docHeight <= 0) return;
      const pct = Math.min(100, Math.max(0, (window.scrollY / docHeight) * 100));
      setReadProgress(pct);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    setLoading(true);

    Promise.all([
      fetchGuideBySlug(slug),
      fetchGuides(),
      fetchFeaturedInstitutions(),
    ])
      .then(([currArticle, allGuides, partners]) => {
        setArticle(currArticle || null);

        if (currArticle && allGuides) {
          const candidates = allGuides.filter((g) => g.slug !== slug);
          let matched = candidates.filter(
            (g) => g.category === currArticle.category,
          );
          if (matched.length < 2) {
            const leftovers = candidates.filter(
              (g) => g.category !== currArticle.category,
            );
            matched = [...matched, ...leftovers];
          }
          setRelatedGuides(matched.slice(0, 2));
        }

        if (partners && partners.length > 0) {
          const randomIndex = Math.floor(Math.random() * partners.length);
          setFeaturedPartner(partners[randomIndex]);
        }

        setLoading(false);
      })
      .catch((err) => {
        console.error("Error loading guide details and integrations:", err);
        setLoading(false);
      });
  }, [slug]);

  if (loading) {
    return (
      <Layout noPadding={true}>
        <div className="min-h-screen bg-slate-900 text-white flex flex-col justify-center items-center">
          <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-b-2 border-secondary-500 mb-4" />
          <p className="text-slate-400 text-sm">Loading guide...</p>
        </div>
      </Layout>
    );
  }

  if (!article) {
    return (
      <Layout noPadding={false}>
        <div className="min-h-[60vh] flex flex-col items-center justify-center text-center p-6 bg-slate-50 dark:bg-slate-950">
          <h2 className="text-2xl font-bold text-slate-800 dark:text-slate-200">
            Article Not Found
          </h2>
          <p className="text-slate-500 dark:text-slate-400 mt-2">
            The guide you are looking for does not exist or has been moved.
          </p>
          <Link
            to="/guides"
            className="mt-6 px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold rounded-xl"
          >
            Back to Guides Library
          </Link>
        </div>
      </Layout>
    );
  }

  const articleSchema = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: article.title,
    description: article.description,
    image: article.image,
    author: {
      "@type": "Person",
      name: article.author,
    },
    publisher: {
      "@type": "Organization",
      name: "Klarify",
      logo: "https://www.klarifypath.com/klarify-logo.png",
    },
  };

  return (
    <Layout noPadding={true}>
      <SEOHead
        title={`${article.title} | Klarify Guides`}
        description={article.description}
        canonicalUrl={`https://www.klarifypath.com/guides/${article.slug}`}
        type="article"
        structuredData={articleSchema}
      />

      {/* Reading Progress Bar */}
      <div className="sticky top-0 left-0 right-0 h-1 bg-slate-200/40 dark:bg-slate-800 z-50">
        <div
          className="h-full bg-secondary-500 transition-all duration-150"
          style={{ width: `${readProgress}%` }}
        />
      </div>

      {/* Guide Header Banner */}
      <section className="bg-slate-950 text-white border-b border-slate-900 pt-14 sm:pt-20 pb-12 sm:pb-14 px-6 relative overflow-hidden">
        <div className="absolute top-0 right-0 w-80 h-80 bg-secondary-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="max-w-2xl mx-auto z-10 relative">
          <Link
            to="/guides"
            className="inline-flex items-center gap-1.5 text-xs text-secondary-600 dark:text-secondary-400 font-bold uppercase tracking-widest mb-5 hover:text-secondary-500 dark:text-secondary-300 transition-colors"
          >
            <ArrowLeft size={12} />
            Back to Educational Guides
          </Link>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white leading-tight mb-4">
            {article.title}
          </h1>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5 text-xs text-slate-400 font-medium">
              <span>By {article.author}</span>
              {article.author_role && (
                <span className="px-2 py-0.5 rounded-full bg-white/10 text-secondary-300 text-[10px] font-bold">
                  {article.author_role}
                </span>
              )}
              <span>&bull;</span>
              <span>{article.readTime}</span>
              <span>&bull;</span>
              <span>{article.date}</span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  openWhatsAppShare(formatGuideForWhatsApp(article), {
                    location: "guide_details",
                    slug: article.slug,
                  })
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#25D366] hover:bg-[#20ba56] text-white text-xs font-bold transition-colors cursor-pointer"
              >
                <Share2 size={13} />
                <span>Share</span>
              </button>
              {isAdmin && (
                <Link
                  to={`/guides/write?edit=${article.slug}`}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-bold"
                >
                  <ShieldCheck size={13} className="text-secondary-400" />
                  <span>Edit</span>
                </Link>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Clean Single-Column Reading Body (Medium style) */}
      <article className="bg-white dark:bg-slate-900 py-10 sm:py-12 px-6">
        <div className="max-w-2xl mx-auto text-slate-700 dark:text-slate-300 text-sm sm:text-base leading-relaxed space-y-6">
          {article.image && (
            <div className="aspect-video w-full rounded-2xl overflow-hidden border border-slate-200/80 dark:border-slate-800 bg-slate-100 dark:bg-slate-800">
              <img
                src={article.image}
                alt={article.title}
                className="w-full h-full object-cover"
              />
            </div>
          )}
          {article.takeaways && article.takeaways.length > 0 && (
            <div className="p-5 rounded-2xl bg-primary-50/70 dark:bg-primary-950/30 border border-primary-200/80 dark:border-primary-900/50">
              <div className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-primary-700 dark:text-secondary-400 mb-2.5">
                <Sparkles size={14} />
                <span>Key Takeaways</span>
              </div>
              <ul className="list-disc pl-5 space-y-1.5 text-xs sm:text-sm text-slate-700 dark:text-slate-300">
                {article.takeaways.map((point, idx) => (
                  <li key={idx}>{point}</li>
                ))}
              </ul>
            </div>
          )}
          {article.content.map((block, idx) => {
            const alignClass =
              block.align === "center"
                ? "text-center"
                : block.align === "right"
                ? "text-right"
                : block.align === "justify"
                ? "text-justify"
                : "";
            switch (block.type) {
              case "p":
                return (
                  <p key={idx} className={`${block.fontStyle || ""} ${alignClass}`.trim()}>
                    {renderInlineRichText(block.text)}
                  </p>
                );
              case "h2":
                return (
                  <h2
                    key={idx}
                    className={`text-xl sm:text-2xl font-black text-slate-900 dark:text-white pt-6 ${alignClass}`}
                  >
                    {renderInlineRichText(block.text)}
                  </h2>
                );
              case "h3":
                return (
                  <h3
                    key={idx}
                    className={`text-lg sm:text-xl font-extrabold text-slate-800 dark:text-slate-100 pt-4 ${alignClass}`}
                  >
                    {renderInlineRichText(block.text)}
                  </h3>
                );
              case "divider":
                return (
                  <hr
                    key={idx}
                    className="my-8 border-slate-200 dark:border-slate-800"
                  />
                );
              case "image":
                return (
                  <figure key={idx} className="my-6">
                    <img
                      src={sanitizeUrl(block.url)}
                      alt={block.alt || article.title}
                      loading="lazy"
                      className="w-full rounded-2xl border border-slate-200/80 dark:border-slate-800 object-cover"
                    />
                    {block.alt && (
                      <figcaption className="text-center text-xs text-slate-400 mt-2">
                        {block.alt}
                      </figcaption>
                    )}
                  </figure>
                );
              case "embed": {
                const embedSrc = parseVideoEmbedUrl(block.url);
                if (embedSrc) {
                  return (
                    <div
                      key={idx}
                      className="aspect-video w-full rounded-2xl overflow-hidden border border-slate-200/80 dark:border-slate-800 bg-slate-950 my-6"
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
                    className="block p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs sm:text-sm font-bold text-primary-600 dark:text-secondary-400 hover:underline break-all my-4"
                  >
                    {safeHref}
                  </a>
                ) : null;
              }
              case "blockquote":
                return (
                  <blockquote
                    key={idx}
                    className="border-l-2 border-secondary-500 pl-5 py-1 italic text-slate-800 dark:text-slate-200 font-medium my-8"
                  >
                    "{renderInlineRichText(block.text)}"
                  </blockquote>
                );
              case "callout":
                return (
                  <div
                    key={idx}
                    className="p-5 bg-slate-50 dark:bg-slate-950 border border-slate-200/60 dark:border-slate-700/60 rounded-2xl flex gap-3 text-sm my-6"
                  >
                    <Compass
                      className="text-secondary-600 dark:text-secondary-400 shrink-0 mt-0.5"
                      size={18}
                    />
                    <p className="text-slate-600 dark:text-slate-400">
                      {renderInlineRichText(block.text)}
                    </p>
                  </div>
                );
              case "list": {
                const Tag = block.ordered ? "ol" : "ul";
                return (
                  <Tag
                    key={idx}
                    className={`${block.ordered ? "list-decimal" : "list-disc"} pl-6 space-y-2 text-slate-600 dark:text-slate-400 text-sm sm:text-base`}
                  >
                    {block.items.map((item, itemIdx) => (
                      <li key={itemIdx}>{renderInlineRichText(item)}</li>
                    ))}
                  </Tag>
                );
              }
              case "widget":
                if (block.widgetType === "flowCta") {
                  return (
                    <div
                      key={idx}
                      className="my-8 p-6 bg-secondary-50 dark:bg-secondary-950/30 border border-secondary-200 dark:border-secondary-800 rounded-2xl"
                    >
                      <h4 className="font-bold text-slate-900 dark:text-white text-base">
                        {block.text}
                      </h4>
                      <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
                        {block.subtext}
                      </p>
                      <button
                        onClick={() => navigate("/flow")}
                        className="mt-4 inline-flex items-center gap-1.5 bg-secondary-500 hover:bg-secondary-400 text-slate-950 font-bold font-bold text-xs px-4 py-2 rounded-xl transition-all shadow-sm cursor-pointer border-none"
                      >
                        Explore Recommended Programs
                        <ArrowRight size={14} />
                      </button>
                    </div>
                  );
                }
                if (block.widgetType === "streamMatcher") {
                  return <StreamMatcherWidget key={idx} />;
                }
                return null;
              default:
                return null;
            }
          })}

          {/* Sponsored Partner Placement Card */}
          {featuredPartner && (
            <div className="my-8 p-6 bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-700/80 rounded-2xl flex flex-col sm:flex-row items-start justify-between gap-6">
              <div className="space-y-2">
                <div className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md bg-secondary-100 dark:bg-secondary-900/30/80 text-secondary-700 dark:text-secondary-400 text-[10px] font-bold uppercase tracking-wider">
                  Featured Partner Campus
                </div>
                <h4 className="font-bold text-slate-900 dark:text-white text-base">
                  {featuredPartner.name}
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed max-w-md">
                  Looking for alternative admission pathways? Explore
                  direct-entry degrees, expert training programs, and HND
                  courses at {featuredPartner.campus} in {featuredPartner.city}.
                </p>
              </div>
              <div className="flex sm:flex-col gap-2 w-full sm:w-auto shrink-0 pt-2 sm:pt-0">
                {featuredPartner.whatsapp_number && (
                  <a
                    href={`https://wa.me/${featuredPartner.whatsapp_number}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 sm:flex-none text-center px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-xl shadow-xs transition-colors border-none decoration-none"
                  >
                    Admission Chat
                  </a>
                )}
                {featuredPartner.website_url && (
                  <a
                    href={
                      featuredPartner.website_url.startsWith("http")
                        ? featuredPartner.website_url
                        : `https://${featuredPartner.website_url}`
                    }
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 sm:flex-none text-center px-4 py-2 bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 text-slate-700 dark:text-slate-300 font-bold text-xs rounded-xl transition-colors border-none decoration-none"
                  >
                    Visit Website
                  </a>
                )}
              </div>
            </div>
          )}

          {/* Bottom CTA block */}
          <div className="pt-8 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div>
              <p className="text-xs text-slate-400 uppercase tracking-widest font-black">
                Orientation Tool
              </p>
              <h4 className="font-extrabold text-slate-900 dark:text-white text-base mt-0.5">
                Let Klarify help you explore your options
              </h4>
            </div>
            <button
              onClick={() => navigate("/flow")}
              className="px-5 py-3 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-xl shadow-xs transition-colors cursor-pointer shrink-0 border-none"
            >
              Start Subject Assessment &rarr;
            </button>
          </div>
        </div>
      </article>

      {/* Related Guides Section */}
      {relatedGuides.length > 0 && (
        <section className="bg-slate-50 dark:bg-slate-950 py-16 px-6 border-t border-slate-100 dark:border-slate-800">
          <div className="max-w-2xl mx-auto">
            <h3 className="text-xl font-extrabold text-slate-900 dark:text-white mb-8 tracking-tight">
              Related Guides
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
              {relatedGuides.map((item) => (
                <div
                  key={item.id}
                  onClick={() => navigate(`/guides/${item.slug}`)}
                  className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 shadow-2xs overflow-hidden flex flex-col hover:shadow-md hover:border-secondary-500/20 transition-all duration-300 cursor-pointer group"
                >
                  <div className="aspect-video w-full overflow-hidden bg-slate-100 dark:bg-slate-800 border-b border-slate-100 dark:border-slate-800">
                    <img
                      src={item.image}
                      alt={item.title}
                      className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-500"
                    />
                  </div>
                  <div className="p-5 flex-1 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center gap-1.5 text-[10px] text-slate-500 dark:text-slate-400 mb-2 font-bold uppercase tracking-wider">
                        <span>{item.category}</span>
                        <span>&bull;</span>
                        <span>{item.readTime}</span>
                      </div>
                      <h4 className="font-extrabold text-slate-900 dark:text-white group-hover:text-secondary-600 dark:text-secondary-400 transition-colors text-sm sm:text-base leading-snug tracking-tight mb-2">
                        {item.title}
                      </h4>
                      <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed line-clamp-2">
                        {item.description}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}
    </Layout>
  );
};

export default GuideDetails;
