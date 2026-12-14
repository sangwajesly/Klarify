import React from "react";

/**
 * Validates that a URL uses a safe protocol (prevents javascript: XSS).
 */
export function sanitizeUrl(rawUrl) {
  const url = String(rawUrl || "").trim();
  if (!url) return "";
  if (url.startsWith("/") || url.startsWith("#")) return url;
  if (/^(https?:|mailto:)/i.test(url)) return url;
  if (/^[a-z0-9.-]+\.[a-z]{2,}/i.test(url)) return `https://${url}`;
  return "";
}

/**
 * Converts a YouTube or Vimeo share/watch URL into a safe embed URL.
 * Returns null if the URL is not a supported video embed.
 */
export function parseVideoEmbedUrl(rawUrl) {
  const url = sanitizeUrl(rawUrl);
  if (!url) return null;

  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^www\./, "").toLowerCase();

    // YouTube: youtube.com/watch?v=ID, youtu.be/ID, youtube.com/shorts/ID, youtube.com/embed/ID
    if (host === "youtu.be") {
      const id = parsed.pathname.slice(1).split("/")[0];
      if (id) return `https://www.youtube.com/embed/${encodeURIComponent(id)}`;
    }
    if (host === "youtube.com" || host === "m.youtube.com" || host === "youtube-nocookie.com") {
      if (parsed.pathname === "/watch") {
        const id = parsed.searchParams.get("v");
        if (id) return `https://www.youtube.com/embed/${encodeURIComponent(id)}`;
      }
      const match = parsed.pathname.match(/^\/(embed|shorts|live)\/([^/?#]+)/);
      if (match && match[2]) {
        return `https://www.youtube.com/embed/${encodeURIComponent(match[2])}`;
      }
    }

    // Vimeo: vimeo.com/123456789
    if (host === "vimeo.com" || host === "player.vimeo.com") {
      const match = parsed.pathname.match(/\/(?:video\/)?(\d+)/);
      if (match && match[1]) {
        return `https://player.vimeo.com/video/${match[1]}`;
      }
    }
  } catch {
    return null;
  }

  return null;
}

/**
 * Renders inline Markdown-like formatting safely as React elements (zero dangerouslySetInnerHTML).
 * Supports: [label](url), **bold**, *italic*, __underline__, `code`.
 */
export function renderInlineRichText(text) {
  if (typeof text !== "string" || !text) return text;

  // Tokenize in a single pass: links, bold, underline, italic, inline code
  const tokenRegex =
    /(\[([^\]]+)\]\(([^)\s]+)\)|\*\*([^*]+)\*\*|__([^_]+)__|\*([^*\n]+)\*|`([^`\n]+)`)/g;

  const nodes = [];
  let lastIndex = 0;
  let match;
  let keyIdx = 0;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }

    if (match[2] !== undefined && match[3] !== undefined) {
      // [label](url)
      const href = sanitizeUrl(match[3]);
      if (href) {
        const isExternal = /^https?:/i.test(href);
        nodes.push(
          <a
            key={`rt-${keyIdx++}`}
            href={href}
            target={isExternal ? "_blank" : undefined}
            rel={isExternal ? "noopener noreferrer" : undefined}
            className="text-primary-600 dark:text-secondary-400 font-semibold underline decoration-primary-500/40 dark:decoration-secondary-400/40 underline-offset-2 hover:decoration-primary-500 transition-colors"
          >
            {match[2]}
          </a>
        );
      } else {
        nodes.push(match[2]);
      }
    } else if (match[4] !== undefined) {
      // **bold**
      nodes.push(
        <strong key={`rt-${keyIdx++}`} className="font-extrabold text-slate-900 dark:text-white">
          {match[4]}
        </strong>
      );
    } else if (match[5] !== undefined) {
      // __underline__
      nodes.push(
        <u key={`rt-${keyIdx++}`} className="decoration-primary-500/60 underline-offset-2">
          {match[5]}
        </u>
      );
    } else if (match[6] !== undefined) {
      // *italic*
      nodes.push(
        <em key={`rt-${keyIdx++}`} className="italic">
          {match[6]}
        </em>
      );
    } else if (match[7] !== undefined) {
      // `code`
      nodes.push(
        <code
          key={`rt-${keyIdx++}`}
          className="px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-primary-700 dark:text-secondary-300 font-mono text-[0.88em]"
        >
          {match[7]}
        </code>
      );
    }

    lastIndex = tokenRegex.lastIndex;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }

  return nodes.length > 0 ? nodes : text;
}
