// GlanceLink Popup Controller
const $ = (id) => document.getElementById(id);

const DEFAULT_GL_CFG = {
  enabled: true,
  trigger: "alt_hover",
  preferReader: false,
  disabledDomains: [],
  theme: "auto",
  readerFontSize: 15
};

let toastTimer = null;
function toast(m) {
  const t = $("toast");
  t.textContent = m;
  t.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove("show"), 1700);
}

async function getCfg() {
  const { glCfg } = await chrome.storage.local.get("glCfg");
  return { ...DEFAULT_GL_CFG, ...(glCfg || {}) };
}

async function saveCfg(patch) {
  const next = { ...(await getCfg()), ...patch };
  await chrome.storage.local.set({ glCfg: next });
  await render();
}

function getWebHost(url = "") {
  try {
    const u = new URL(url);
    if (!/^https?:$/i.test(u.protocol)) return "";
    return u.hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return "";
  }
}

async function ensureActiveTabInjected() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.id && getWebHost(tab.url)) {
    chrome.runtime.sendMessage({ type: "ENSURE_CONTENT", tabId: tab.id }).catch(() => {});
  }
}

async function render() {
  const c = await getCfg();
  document.documentElement.dataset.theme = c.theme;
  $("enabledToggle").checked = c.enabled;
  $("readerToggle").checked = c.preferReader;

  document.querySelectorAll("#trigGroup .seg-btn").forEach((b) => b.classList.toggle("active", b.dataset.t === c.trigger));
  document.querySelectorAll("#fontGroup .seg-btn").forEach((b) => b.classList.toggle("active", Number(b.dataset.fs) === Number(c.readerFontSize)));
  document.querySelectorAll("#themeGroup .seg-btn").forEach((b) => b.classList.toggle("active", b.dataset.th === c.theme));

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const h = getWebHost(tab?.url);
  $("internalBanner").classList.toggle("hidden", Boolean(h));

  if (h) {
    $("muteSiteBtn").disabled = false;
    const muted = (c.disabledDomains || []).includes(h);
    $("muteSiteBtn").textContent = muted ? `Unmute ${h}` : `Mute on ${h}`;
  } else {
    $("muteSiteBtn").disabled = true;
    $("muteSiteBtn").textContent = "Unavailable on this page";
  }

  const ml = $("mutedList");
  ml.textContent = "";
  const mutedList = c.disabledDomains || [];
  if (!mutedList.length) {
    const em = document.createElement("span");
    em.className = "empty-inline";
    em.textContent = "No muted websites.";
    ml.appendChild(em);
  } else {
    mutedList.forEach((dom) => {
      const pill = document.createElement("span");
      pill.className = "pill muted";
      pill.style.cursor = "pointer";
      pill.textContent = `${dom} ×`;
      pill.title = `Unmute ${dom}`;
      pill.addEventListener("click", async () => {
        const latest = await getCfg();
        await saveCfg({ disabledDomains: (latest.disabledDomains || []).filter((x) => x !== dom) });
        toast(`Unmuted ${dom}`);
      });
      ml.appendChild(pill);
    });
  }
}

$("enabledToggle").addEventListener("change", (e) => saveCfg({ enabled: e.target.checked }));
$("readerToggle").addEventListener("change", (e) => saveCfg({ preferReader: e.target.checked }));
document.querySelectorAll("#trigGroup .seg-btn").forEach((b) => b.addEventListener("click", () => saveCfg({ trigger: b.dataset.t })));
document.querySelectorAll("#fontGroup .seg-btn").forEach((b) => b.addEventListener("click", () => saveCfg({ readerFontSize: Number(b.dataset.fs) })));
document.querySelectorAll("#themeGroup .seg-btn").forEach((b) => b.addEventListener("click", () => saveCfg({ theme: b.dataset.th })));

$("muteSiteBtn").addEventListener("click", async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const h = getWebHost(tab?.url);
  if (!h) return toast("Unavailable on internal pages");
  const c = await getCfg();
  const isMuted = (c.disabledDomains || []).includes(h);
  const next = isMuted ? c.disabledDomains.filter((x) => x !== h) : [...(c.disabledDomains || []), h];
  await saveCfg({ disabledDomains: next });
  await render();
  toast(isMuted ? `Unmuted ${h}` : `Muted on ${h}`);
});

$("clearMutedBtn").addEventListener("click", async () => {
  await saveCfg({ disabledDomains: [] });
  toast("Cleared all muted sites");
});

$("resetBtn").addEventListener("click", async () => {
  await chrome.storage.local.set({ glCfg: { ...DEFAULT_GL_CFG } });
  await render();
  toast("Settings restored to defaults");
});

ensureActiveTabInjected();
render();
