// GlanceLink — CORS-Free Metadata & Reader Fallback Service Worker
const NAMED_ENTITIES = {
  nbsp: " ",
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  rsquo: "\u2019",
  lsquo: "\u2018",
  rdquo: "\u201D",
  ldquo: "\u201C",
  mdash: "\u2014",
  ndash: "\u2013",
  hellip: "\u2026",
  copy: "\u00A9",
  reg: "\u00AE",
  trade: "\u2122",
  bull: "\u2022",
  middot: "\u00B7",
  laquo: "\u00AB",
  raquo: "\u00BB"
};

function decodeEntities(str = "") {
  return str
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const cp = parseInt(hex, 16);
      return Number.isFinite(cp) && cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : "";
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const cp = parseInt(dec, 10);
      return Number.isFinite(cp) && cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : "";
    })
    .replace(/&([a-z]+);/gi, (full, name) => NAMED_ENTITIES[name.toLowerCase()] ?? full);
}

function extractMeta(html, attrName, attrVal) {
  const rx1 = new RegExp(`<meta[^>]+${attrName}=["']${attrVal}["'][^>]+content=["']([^"']+)["']`, "i");
  const rx2 = new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+${attrName}=["']${attrVal}["']`, "i");
  const m = html.match(rx1) || html.match(rx2);
  return m ? decodeEntities(m[1]).replace(/\s+/g, " ").trim() : "";
}

function stripHtml(html) {
  const titleM = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const ogTitle = extractMeta(html, "property", "og:title") || extractMeta(html, "name", "twitter:title");
  const title = ogTitle || (titleM ? decodeEntities(titleM[1]).replace(/\s+/g, " ").trim() : "");

  const description =
    extractMeta(html, "name", "description") ||
    extractMeta(html, "property", "og:description") ||
    extractMeta(html, "name", "twitter:description");

  const siteName = extractMeta(html, "property", "og:site_name");

  let body = html
    .replace(/<(script|style|noscript|svg|nav|footer|header|aside|template)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<(h[1-4])\b[^>]*>([\s\S]*?)<\/\1>/gi, (_, _tag, inner) => `\n@@H@@${inner.replace(/<[^>]+>/g, " ")}@@END@@\n`)
    .replace(/<li\b[^>]*>([\s\S]*?)<\/li>/gi, (_, inner) => `\n@@LI@@${inner.replace(/<[^>]+>/g, " ")}@@END@@\n`)
    .replace(/<\/(p|div|blockquote|section|article|tr|br)>/gi, "\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, " ");

  body = decodeEntities(body);

  const blocks = [];
  const paragraphs = [];
  for (const rawLine of body.split("\n")) {
    let type = "p";
    let line = rawLine;
    if (line.includes("@@H@@")) {
      type = "h";
      line = line.replace(/@@H@@|@@END@@/g, "");
    } else if (line.includes("@@LI@@")) {
      type = "li";
      line = line.replace(/@@LI@@|@@END@@/g, "");
    }
    const clean = line.replace(/\s+/g, " ").trim();
    const minLen = type === "h" ? 4 : type === "li" ? 12 : 30;
    if (clean.length < minLen) continue;
    blocks.push({ type, text: clean });
    paragraphs.push(clean);
    if (blocks.length >= 24) break;
  }

  return {
    title,
    description,
    siteName,
    blocks,
    paragraphs
  };
}

function isFrameBlockedByCsp(csp = "") {
  if (!csp) return false;
  const directives = csp.split(";").map((d) => d.trim());
  for (const dir of directives) {
    if (!/^frame-ancestors\b/i.test(dir)) continue;
    const sources = dir.replace(/^frame-ancestors\b/i, "").trim().split(/\s+/).filter(Boolean);
    if (!sources.length) return true;
    // Only allow framing if wildcard '*' is present
    if (!sources.includes("*")) return true;
  }
  return false;
}

async function backfillTabs() {
  const tabs = await chrome.tabs.query({});
  for (const t of tabs) {
    if (!t.id || t.discarded || !t.url || !/^https?:/i.test(t.url)) continue;
    try {
      await chrome.scripting.executeScript({
        target: { tabId: t.id },
        files: ["content/peek_card.js"]
      });
    } catch {}
  }
}

chrome.runtime.onInstalled.addListener(() => {
  backfillTabs();
});

chrome.runtime.onStartup.addListener(() => {
  backfillTabs();
});

chrome.runtime.onMessage.addListener((msg, _s, sendResponse) => {
  if (msg.type === "ENSURE_CONTENT" && msg.tabId) {
    chrome.scripting.executeScript({
      target: { tabId: msg.tabId },
      files: ["content/peek_card.js"]
    }).then(() => sendResponse({ ok: true })).catch(() => sendResponse({ ok: false }));
    return true;
  }

  if (msg.type === "OPEN_TAB" && msg.url) {
    try {
      const u = new URL(msg.url);
      if (/^https?:$/i.test(u.protocol)) {
        chrome.tabs.create({ url: u.href }).then(() => sendResponse({ ok: true })).catch(() => sendResponse({ ok: false }));
      } else {
        sendResponse({ ok: false });
      }
    } catch {
      sendResponse({ ok: false });
    }
    return true;
  }

  if (msg.type !== "FETCH_PEEK") return;
  (async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    try {
      const res = await fetch(msg.url, { redirect: "follow", signal: controller.signal });
      const xfo = (res.headers.get("x-frame-options") || "").toLowerCase();
      const csp = (res.headers.get("content-security-policy") || "").toLowerCase();
      const ct = (res.headers.get("content-type") || "").toLowerCase();
      const len = Number(res.headers.get("content-length") || 0);

      const frameBlocked = Boolean(xfo) || isFrameBlockedByCsp(csp);
      const isImage = ct.startsWith("image/");
      const isHtmlOrText = !ct || ct.includes("text/html") || ct.includes("application/xhtml") || ct.startsWith("text/plain");
      const tooLarge = len > 4 * 1024 * 1024;

      let reader = null;
      let isBinary = false;
      if (!isImage && (frameBlocked || msg.forceReader)) {
        if (!isHtmlOrText || tooLarge) {
          isBinary = true;
        } else {
          const text = await res.text();
          reader = stripHtml(text.slice(0, 600000));
        }
      }
      sendResponse({
        ok: true,
        finalUrl: res.url || msg.url,
        frameBlocked,
        isImage,
        isBinary,
        contentType: ct,
        reader
      });
    } catch (e) {
      const aborted = e?.name === "AbortError";
      sendResponse({ ok: false, error: aborted ? "Preview timed out (6s)" : "Could not load preview" });
    } finally {
      clearTimeout(timer);
    }
  })();
  return true;
});
