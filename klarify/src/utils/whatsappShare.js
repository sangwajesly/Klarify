import { trackEvent } from "./analytics";

const SITE_BASE = "https://www.klarifypath.com";

function getProgramRequiresConcours(program) {
  return (
    program.requiresConcours === true ||
    program.requires_concour === true ||
    String(program.requiresConcour).toLowerCase() === "true"
  );
}

function formatTuition(program) {
  const fee = program.tuition_fee_xaf ?? program.tuitionFee;
  if (!fee) return "Public State University / Contact Campus";
  const num = Number(fee);
  if (!Number.isNaN(num) && num > 0) {
    return `${num.toLocaleString()} XAF / year`;
  }
  return String(fee);
}

/**
 * Formats a single university program into a clean, parent-friendly WhatsApp message.
 */
export function formatProgramForWhatsApp(program) {
  if (!program) return "";

  const name = program.name || "University Program";
  const degree = program.degreeObtained || program.degree_obtained || "";
  const titleLine = degree ? `*${name}* (${degree})` : `*${name}*`;
  const university = program.university || "Cameroon University";
  const faculty = program.faculty ? ` - ${program.faculty}` : "";
  const duration =
    program.duration ||
    (program.durations ? `${program.durations} Years` : "3 Years");
  const requiresConc = getProgramRequiresConcours(program);

  let admissionLine = requiresConc
    ? "Entrance Exam (Concours) Required"
    : "Direct Entry (No Concours)";

  if (requiresConc && program.examDetails) {
    const parts = [];
    if (program.examDetails.month) parts.push(`Month: ${program.examDetails.month}`);
    if (program.examDetails.deadline) parts.push(`Deadline: ${program.examDetails.deadline}`);
    if (program.examDetails.fee) {
      const f = Number(program.examDetails.fee);
      parts.push(`Exam Fee: ${!Number.isNaN(f) ? `${f.toLocaleString()} XAF` : program.examDetails.fee}`);
    }
    if (parts.length > 0) {
      admissionLine += ` (${parts.join(" | ")})`;
    }
  }

  const reqSubjects = program.requiredALSubjects || program.required_al_subjects;
  const careers = Array.isArray(program.careers)
    ? program.careers.slice(0, 4).join(", ")
    : "";

  const programUrl = program.id ? `${SITE_BASE}/programs/${program.id}` : `${SITE_BASE}/programs`;

  const lines = [
    `Hello! I found this university program on *Klarify* and wanted to share it with you:`,
    ``,
    `🎓 ${titleLine}`,
    `🏛️ *University:* ${university}${faculty}`,
    `⏳ *Duration:* ${duration}`,
    `💰 *Tuition:* ${formatTuition(program)}`,
    `📝 *Admission:* ${admissionLine}`,
  ];

  if (reqSubjects) {
    lines.push(`📚 *A-Level Subjects:* ${Array.isArray(reqSubjects) ? reqSubjects.join(", ") : reqSubjects}`);
  }
  if (careers) {
    lines.push(`💼 *Career Paths:* ${careers}`);
  }

  lines.push(``, `🔗 Full details: ${programUrl}`);

  return lines.join("\n");
}

/**
 * Formats multiple saved/selected programs into a structured parent/guardian comparison message.
 */
export function formatProgramListForWhatsApp(programs = [], senderName = "") {
  if (!programs || programs.length === 0) return "";
  if (programs.length === 1) return formatProgramForWhatsApp(programs[0]);

  const intro = senderName
    ? `Hello! Here are ${programs.length} university programs *${senderName}* shortlisted on *Klarify*:`
    : `Hello! Here are ${programs.length} university programs I shortlisted on *Klarify* to review together:`;

  const lines = [intro, ""];

  // Keep message concise so WhatsApp URL never truncates on mobile
  const capped = programs.slice(0, 8);
  capped.forEach((p, idx) => {
    const degree = p.degreeObtained || p.degree_obtained;
    const title = degree ? `${p.name} (${degree})` : p.name;
    const duration = p.duration || (p.durations ? `${p.durations} Years` : "3 Years");
    const admission = getProgramRequiresConcours(p) ? "Concours Required" : "Direct Entry";
    const link = p.id ? `${SITE_BASE}/programs/${p.id}` : `${SITE_BASE}/programs`;

    lines.push(`*${idx + 1}. ${title}*`);
    lines.push(`   • University: ${p.university || "Cameroon University"}`);
    lines.push(`   • Duration: ${duration} | Admission: ${admission}`);
    lines.push(`   • Tuition: ${formatTuition(p)}`);
    lines.push(`   • Details: ${link}`);
    lines.push("");
  });

  if (programs.length > 8) {
    lines.push(`(+ ${programs.length - 8} more saved programs on Klarify)`);
    lines.push("");
  }

  lines.push(`Explore more on Klarify: ${SITE_BASE}`);
  return lines.join("\n");
}

/**
 * Formats an Educational Guide link for WhatsApp sharing.
 */
export function formatGuideForWhatsApp(guide) {
  if (!guide) return "";
  const url = `${SITE_BASE}/guides/${guide.slug}`;
  return [
    `📖 *${guide.title}*`,
    ``,
    guide.description || "Read this helpful student guide on Klarify.",
    ``,
    `Read the full guide here: ${url}`,
  ].join("\n");
}

export function openWhatsAppShare(text, meta = {}) {
  if (!text) return;
  trackEvent("whatsapp_share_click", meta);
  const url = `https://wa.me/?text=${encodeURIComponent(text)}`;
  window.open(url, "_blank", "noopener,noreferrer");
}
