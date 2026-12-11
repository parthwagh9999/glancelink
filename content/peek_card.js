// GlanceLink — Shadow DOM Floating Preview Card
(() => {
  if (window.__glPeekCard) return;
  window.__glPeekCard = true;

  let cfg = {
    trigger: "alt_hover",
    preferReader: false,
    disabledDomains: [],
    enabled: true,
    theme: "auto",
    readerFontSize: 15
  };
  let hoverTimer = null;
  let hostEl = null;
  let docked = false;
  let activePeek = null;
  let onDragMove = null;
  let onDragUp = null;

  const hostDomain = location.hostname.replace(/^www\./, "").toLowerCase();
  chrome.storage.local.get("glCfg", ({ glCfg }) => {
    if (glCfg) cfg = { ...cfg, ...glCfg };
  });
  chrome.storage.onChanged.addListener((c) => {
    if (c.glCfg?.newValue) cfg = { ...cfg, ...c.glCfg.newValue };
  });

  function isDisabled() {
    return !cfg.enabled || (cfg.disabledDomains || []).includes(hostDomain);
  }

  function validLink(a) {
    if (!a || !a.href) return null;
    if (!/^https?:/i.test(a.href)) return null;
    if (a.href.split("#")[0] === location.href.split("#")[0]) return null;
    return a.href;
  }

  function closePeek() {
    if (onDragMove) window.removeEventListener("mousemove", onDragMove);
    if (onDragUp) window.removeEventListener("mouseup", onDragUp);
    onDragMove = null;
    onDragUp = null;
    hostEl?.remove();
    hostEl = null;
    docked = false;
    activePeek = null;
  }

  async function openPeek(url, x, y, forceReader = false, keepDock = false) {
    const prevDock = keepDock ? docked : false;
    closePeek();
    docked = prevDock;
    activePeek = { url, x, y, forceReader };
    hostEl = document.createElement("div");
    hostEl.id = "glancelink-host";
    const sh = hostEl.attachShadow({ mode: "open" });

    const w = Math.min(680, window.innerWidth - 40);
    const h = Math.min(480, window.innerHeight - 40);
    const left = Math.max(16, Math.min(x - w / 2, window.innerWidth - w - 16));
    const top = Math.max(16, Math.min(y + 16, window.innerHeight - h - 16));
    const fontSize = Math.min(20, Math.max(12, Number(cfg.readerFontSize) || 15));
    const darkClass = cfg.theme === "dark" ? "force-dark" : cfg.theme === "light" ? "force-light" : "";

    sh.innerHTML = `<style>
      .card{position:fixed;left:${left}px;top:${top}px;width:${w}px;height:${h}px;z-index:2147483647;
        background:rgba(255,255,255,0.98);color:#0F172A;border:1px solid #E2E8F0;border-radius:16px;
        box-shadow:0 24px 64px rgba(15,23,42,0.22);display:flex;flex-direction:column;overflow:hidden;
        font-family:-apple-system,BlinkMacSystemFont,"SF Pro Text",sans-serif;transition:all 0.2s cubic-bezier(0.22,1,0.36,1);}
      @media(prefers-color-scheme:dark){.card:not(.force-light){background:rgba(15,23,42,0.98);color:#F8FAFC;border-color:#334155;}}
      .card.force-dark{background:rgba(15,23,42,0.98);color:#F8FAFC;border-color:#334155;}
      .card.docked{left:auto!important;right:0!important;top:0!important;width:42vw!important;height:100vh!important;border-radius:16px 0 0 16px;}
      .bar{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 12px;border-bottom:1px solid rgba(148,163,184,0.25);background:rgba(248,250,252,0.78);cursor:move;}
      @media(prefers-color-scheme:dark){.card:not(.force-light) .bar{background:rgba(30,41,59,0.88);}}
      .card.force-dark .bar{background:rgba(30,41,59,0.88);}
      .url{font-size:12px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1;opacity:0.85;}
      .btns{display:flex;gap:5px;}
      button{border:1px solid rgba(148,163,184,0.35);background:transparent;color:inherit;border-radius:9999px;padding:4px 9px;font-size:11px;font-weight:600;cursor:pointer;}
      button:hover{background:#4F46E5;color:#fff;border-color:#4F46E5;}
      .body{flex:1;overflow:auto;position:relative;display:flex;flex-direction:column;}
      iframe{width:100%;height:100%;border:none;background:#fff;}
      .reader{padding:20px 24px;line-height:1.65;font-size:${fontSize}px;max-width:620px;margin:0 auto;width:100%;box-sizing:border-box;}
      .reader .site{font-size:11px;text-transform:uppercase;letter-spacing:0.06em;opacity:0.6;margin-bottom:4px;font-weight:700;}
      .reader h2{margin:0 0 8px;font-size:1.35em;line-height:1.3;}
      .reader h3{margin:16px 0 8px;font-size:1.08em;line-height:1.35;}
      .reader .desc{opacity:0.8;font-size:0.9em;margin-bottom:14px;padding-bottom:10px;border-bottom:1px solid rgba(148,163,184,0.25);}
      .reader p{margin:0 0 12px;}
      .reader ul{margin:0 0 12px;padding-left:20px;}
      .reader li{margin:0 0 6px;}
      .img-wrap{display:grid;place-items:center;height:100%;padding:16px;}
      .img-wrap img{max-width:100%;max-height:100%;border-radius:10px;}
      .load{padding:32px;text-align:center;opacity:0.75;font-size:13px;}
    </style>
    <div class="card ${darkClass}" id="card">
      <div class="bar" id="dragBar">
        <span class="url" id="urlTxt"></span>
        <div class="btns">
          <button id="readerBtn" title="Toggle Reader View (R)">Reader</button>
          <button id="dockBtn" title="Split-Peek Dock (D)">Dock</button>
          <button id="copyBtn" title="Copy URL (C)">Copy</button>
          <button id="openBtn" title="Open Tab (Enter)">Open ↗</button>
          <button id="closeBtn" title="Close (Esc)">✕</button>
        </div>
      </div>
      <div class="body" id="body"><div class="load">Loading instant preview...</div></div>
    </div>`;

    try {
      const parsed = new URL(url);
      sh.getElementById("urlTxt").textContent = parsed.hostname + parsed.pathname;
    } catch {
      sh.getElementById("urlTxt").textContent = url;
    }
    const card = sh.getElementById("card");
    const body = sh.getElementById("body");
    if (docked) card.classList.add("docked");

    const dragBar = sh.getElementById("dragBar");
    let dragOffX = 0, dragOffY = 0, dragging = false;
    dragBar.addEventListener("mousedown", (ev) => {
      if (docked || ev.target.closest?.("button")) return;
      dragging = true;
      const r = card.getBoundingClientRect();
      dragOffX = ev.clientX - r.left;
      dragOffY = ev.clientY - r.top;
      card.style.transition = "none";
    });
    onDragMove = (ev) => {
      if (!dragging) return;
      card.style.left = Math.max(8, Math.min(ev.clientX - dragOffX, window.innerWidth - 120)) + "px";
      card.style.top = Math.max(8, Math.min(ev.clientY - dragOffY, window.innerHeight - 80)) + "px";
    };
    onDragUp = () => {
      if (dragging) { dragging = false; card.style.transition = ""; }
    };
    window.addEventListener("mousemove", onDragMove);
    window.addEventListener("mouseup", onDragUp);

    sh.getElementById("closeBtn").addEventListener("click", closePeek);
    sh.getElementById("openBtn").addEventListener("click", () => {
      chrome.runtime.sendMessage({ type: "OPEN_TAB", url }).catch(() => window.open(url, "_blank"));
      closePeek();
    });
    sh.getElementById("dockBtn").addEventListener("click", () => {
      docked = !docked;
      card.classList.toggle("docked", docked);
    });
    const copyBtn = sh.getElementById("copyBtn");
    let copyResetTimer = null;
    copyBtn.addEventListener("click", () => {
      navigator.clipboard.writeText(url).then(() => {
        copyBtn.textContent = "Copied!";
        clearTimeout(copyResetTimer);
        copyResetTimer = setTimeout(() => { copyBtn.textContent = "Copy"; }, 1500);
      }).catch(() => {
        copyBtn.textContent = "Failed";
        clearTimeout(copyResetTimer);
        copyResetTimer = setTimeout(() => { copyBtn.textContent = "Copy"; }, 1500);
      });
    });
    sh.getElementById("readerBtn").addEventListener("click", () => openPeek(url, x, y, !forceReader, true));

    document.documentElement.appendChild(hostEl);

    const res = await chrome.runtime.sendMessage({
      type: "FETCH_PEEK",
      url,
      forceReader: forceReader || cfg.preferReader
    }).catch(() => null);

    if (!hostEl) return;
    body.textContent = "";
    if (!res?.ok) {
      const d = document.createElement("div");
      d.className = "load";
      d.textContent = res?.error || "Preview blocked or offline. Click 'Open ↗' to view in a full tab.";
      body.appendChild(d);
      return;
    }
    if (res.isImage) {
      const wrap = document.createElement("div");
      wrap.className = "img-wrap";
      const im = document.createElement("img");
      im.src = res.finalUrl;
      wrap.appendChild(im);
      body.appendChild(wrap);
    } else if (res.isBinary) {
      const d = document.createElement("div");
      d.className = "load";
      d.textContent = `Non-HTML content (${res.contentType || "file"}). Click 'Open ↗' to view in a full tab.`;
      body.appendChild(d);
    } else if (!res.frameBlocked && !forceReader && !cfg.preferReader) {
      const ifr = document.createElement("iframe");
      ifr.src = res.finalUrl;
      ifr.setAttribute("sandbox", "allow-same-origin allow-scripts allow-forms");
      body.appendChild(ifr);
    } else {
      const r = document.createElement("div");
      r.className = "reader";
      if (res.reader?.siteName) {
        const site = document.createElement("div");
        site.className = "site";
        site.textContent = res.reader.siteName;
        r.appendChild(site);
      }
      const h2 = document.createElement("h2");
      h2.textContent = res.reader?.title || res.finalUrl;
      r.appendChild(h2);
      if (res.reader?.description) {
        const desc = document.createElement("div");
        desc.className = "desc";
        desc.textContent = res.reader.description;
        r.appendChild(desc);
      }
      const blocks = res.reader?.blocks || [];
      if (!blocks.length) {
        const fallback = document.createElement("p");
        fallback.textContent = res.reader?.description
          ? "Dynamic page — summary shown above. Click 'Open ↗' to view full interactive content."
          : "No readable text extracted. Click 'Open ↗' to open in a full tab.";
        r.appendChild(fallback);
      } else {
        let openUl = null;
        for (const blk of blocks) {
          if (blk.type === "li") {
            if (!openUl) {
              openUl = document.createElement("ul");
              r.appendChild(openUl);
            }
            const li = document.createElement("li");
            li.textContent = blk.text;
            openUl.appendChild(li);
          } else {
            openUl = null;
            const el = document.createElement(blk.type === "h" ? "h3" : "p");
            el.textContent = blk.text;
            r.appendChild(el);
          }
        }
      }
      body.appendChild(r);
    }
  }

  document.addEventListener("mouseover", (e) => {
    if (isDisabled()) return;
    const matchAltHover = cfg.trigger === "alt_hover" && e.altKey;
    const matchShiftHover = cfg.trigger === "shift_hover" && e.shiftKey;
    if (!matchAltHover && !matchShiftHover) return;
    const a = e.target.closest?.("a");
    const url = validLink(a);
    if (!url) return;
    clearTimeout(hoverTimer);
    hoverTimer = setTimeout(() => openPeek(url, e.clientX, e.clientY), 240);
  }, { passive: true });

  document.addEventListener("mouseout", () => clearTimeout(hoverTimer), { passive: true });

  document.addEventListener("click", (e) => {
    if (isDisabled()) return;
    const triggerByAltClick = (cfg.trigger === "alt_click" || cfg.trigger === "alt_hover") && e.altKey;
    if (!triggerByAltClick) return;
    const a = e.target.closest?.("a");
    const url = validLink(a);
    if (!url) return;
    e.preventDefault();
    openPeek(url, e.clientX, e.clientY);
  }, true);

  document.addEventListener("keydown", (e) => {
    if (!hostEl || !activePeek) return;
    const ae = document.activeElement;
    if (ae && (ae.tagName === "INPUT" || ae.tagName === "TEXTAREA" || ae.isContentEditable)) return;
    const k = e.key.toLowerCase();
    if (e.key === "Escape") { closePeek(); }
    else if (k === "d") { hostEl.shadowRoot?.getElementById("dockBtn")?.click(); }
    else if (k === "r") { hostEl.shadowRoot?.getElementById("readerBtn")?.click(); }
    else if (k === "c") { hostEl.shadowRoot?.getElementById("copyBtn")?.click(); }
    else if (e.key === "Enter") { e.preventDefault(); hostEl.shadowRoot?.getElementById("openBtn")?.click(); }
  });
})();
