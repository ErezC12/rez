"use strict";
/* Niggun – UI. Talks to app/server.py over a small JSON API. */

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ------------------------------------------------------------ icons */
const ICONS = {
  library: '<path d="M4 19V5M8 19V5M12 19l4-14 4 14" />',
  download: '<path d="M12 4v11"/><path d="M7 10.5l5 5 5-5"/><path d="M5 20h14"/>',
  spark: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  music: '<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  tag: '<path d="M3 12V4h8l9 9-8 8z"/><circle cx="7.5" cy="8.5" r="1.3"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="M20.5 20.5l-4.8-4.8"/>',
  grid: '<rect x="4" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5"/>',
  list: '<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1"/><circle cx="4.5" cy="12" r="1"/><circle cx="4.5" cy="18" r="1"/>',
  play: '<path d="M8 5.5v13l11-6.5z" fill="currentColor"/>',
  pause: '<rect x="6.5" y="5" width="4" height="14" rx="1" fill="currentColor"/><rect x="13.5" y="5" width="4" height="14" rx="1" fill="currentColor"/>',
  shuffle: '<path d="M16 4h4v4"/><path d="M4 20L20 4"/><path d="M20 16v4h-4"/><path d="M15 15l5 5"/><path d="M4 4l5 5"/>',
  repeat: '<path d="M17 2l3 3-3 3"/><path d="M4 11V9a4 4 0 0 1 4-4h12"/><path d="M7 22l-3-3 3-3"/><path d="M20 13v2a4 4 0 0 1-4 4H4"/>',
  next: '<path d="M6 5.5v13l9-6.5z" fill="currentColor"/><path d="M18 5.5v13"/>',
  prev: '<path d="M18 5.5v13l-9-6.5z" fill="currentColor"/><path d="M6 5.5v13"/>',
  volume: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4.5 4.5 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11"/>',
  mute: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M16 9.5l5 5M21 9.5l-5 5"/>',
  folder: '<path d="M3 7.5A2 2 0 0 1 5 5.5h4l2 2h8a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  folderFill: '<path d="M3 7.5A2 2 0 0 1 5 5.5h4l2 2h8a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" fill="currentColor" stroke="none"/>',
  video: '<rect x="2.5" y="6" width="13" height="12" rx="2"/><path d="M21.5 8l-6 4 6 4z"/>',
  log: '<path d="M4 6h16M4 12h16M4 18h10"/>',
  x: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
  retry: '<path d="M20 12a8 8 0 1 1-2.6-5.9"/><path d="M20 4v5h-5"/>',
  show: '<path d="M3 7.5A2 2 0 0 1 5 5.5h4l2 2h8a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M10 13.5h6M13.5 11l2.5 2.5-2.5 2.5"/>',
  more: '<circle cx="5" cy="12" r="1.6" fill="currentColor"/><circle cx="12" cy="12" r="1.6" fill="currentColor"/><circle cx="19" cy="12" r="1.6" fill="currentColor"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  external: '<path d="M14 4h6v6M20 4l-9 9"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
  clip: '<rect x="6" y="4" width="12" height="17" rx="2"/><path d="M9 4.5V3h6v1.5"/><path d="M9 10h6M9 14h4"/>',
  down: '<path d="M6 9.5l6 6 6-6"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4L6 18M18 6l1.4-1.4"/>',
  moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>',
  heart: '<path d="M12 20s-7.5-4.6-9.2-9.3C1.6 7.4 3.8 4.5 7 4.5c2 0 3.3 1.1 5 3 1.7-1.9 3-3 5-3 3.2 0 5.4 2.9 4.2 6.2C19.5 15.4 12 20 12 20z"/>',
  heartFill: '<path d="M12 20s-7.5-4.6-9.2-9.3C1.6 7.4 3.8 4.5 7 4.5c2 0 3.3 1.1 5 3 1.7-1.9 3-3 5-3 3.2 0 5.4 2.9 4.2 6.2C19.5 15.4 12 20 12 20z" fill="currentColor"/>',
  trophy: '<path d="M8 4h8v6a4 4 0 0 1-8 0z"/><path d="M16 5h3v2a3 3 0 0 1-3 3M8 5H5v2a3 3 0 0 0 3 3"/><path d="M12 14v4M8.5 20h7"/>',
  flame: '<path d="M12 21c-4 0-7-2.8-7-6.6 0-3.4 2.4-5.4 3.6-8 .4 1.7 1.4 3 2.6 3.6C11 6.8 12.2 4.6 14.5 3c-.2 2.8 1 4.6 2.4 6.3 1.3 1.5 2.1 3 2.1 5.1C19 18.2 16 21 12 21z"/>',
  history: '<path d="M3.5 12a8.5 8.5 0 1 0 2.5-6"/><path d="M3 4v4h4"/><path d="M12 8v4.5l3 1.8"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7"/>',
  wand: '<path d="M4 20L16 8M14 6l4 4"/><path d="M18 2v3M16.5 3.5h3M6 4v2M5 5h2M20 14v2M19 15h2"/>',
};
const ic = (n, size = 18) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${ICONS[n] || ""}</svg>`;
function paintIcons(root = document) {
  root.querySelectorAll("[data-i]").forEach((el) => {
    if (el.dataset.p === el.dataset.i) return;
    const size = el.classList.contains("empty-ic") ? 30 : el.classList.contains("main") ? 20 : 18;
    el.querySelector(":scope > svg")?.remove();
    el.insertAdjacentHTML("afterbegin", ic(el.dataset.i, size));
    el.dataset.p = el.dataset.i;
  });
}
function setIcon(el, name) { el.dataset.i = name; paintIcons(el.parentNode); }

/* ------------------------------------------------------------ api */
async function api(path, body) {
  const opt = body === undefined ? {} : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
  const r = await fetch(path, opt);
  if (!r.ok) throw new Error("HTTP " + r.status);
  return r.json();
}

/* ------------------------------------------------------------ state */
const S = {
  tab: localStorage.getItem("tab") || "library",
  st: null,
  libVersion: -1,
  songs: [],
  genres: [],
  dups: [],
  filter: localStorage.getItem("filter") || "all",
  search: "",
  sort: localStorage.getItem("sort") || "added",
  view: localStorage.getItem("view") || "grid",
  selQ: null,
  logOpen: false,
  sg: { data: null, sel: new Set(), decade: "all", min: 1, lastCount: -1, lastYears: -1 },
  lists: { favorites: [], playlists: [], plays: {}, fav: new Set(), version: -1 },
  pl: { list: [], cur: null, next: [], history: [], shuffle: localStorage.getItem("shuffle") === "1", repeat: localStorage.getItem("repeat") || "all" },
};
const DECADE_ORDER = ["50s", "60s", "70s", "80s", "90s", "2000s", "2010s", "2020s"];
const decadeLabel = (d) => (!d ? "שנה לא ידועה" : /^\d\ds$/.test(d) ? "שנות ה-" + d.slice(0, 2) : "שנות ה-" + d.slice(0, 4));

/* ------------------------------------------------------------ toast / dialogs / menu */
let toastT = null;
function toast(msg, kind = "") {
  const t = $("toast");
  t.textContent = msg;
  t.className = "toast show " + kind;
  clearTimeout(toastT);
  toastT = setTimeout(() => (t.className = "toast"), 4200);
}
function openDialog(html) {
  $("dialog").innerHTML = html;
  paintIcons($("dialog"));
  $("overlay").classList.add("open");
}
function closeDialog() { $("overlay").classList.remove("open"); $("dialog").classList.remove("big"); }
$("overlay").addEventListener("mousedown", (e) => { if (e.target === $("overlay")) closeDialog(); });
function confirmBox(title, text, okLabel = "אישור", danger = false) {
  return new Promise((resolve) => {
    openDialog(`<div class="d-head"><h2>${esc(title)}</h2></div><p class="muted" style="line-height:1.6">${text}</p>
      <div class="d-foot"><button class="btn ${danger ? "dark" : "primary"}" id="cbOk">${esc(okLabel)}</button><button class="btn" id="cbNo">ביטול</button></div>`);
    $("cbOk").onclick = () => { closeDialog(); resolve(true); };
    $("cbNo").onclick = () => { closeDialog(); resolve(false); };
  });
}
function openMenu(items, x, y) {
  const m = $("menu");
  m.innerHTML = items.map((it, i) => it === "-" ? "<hr>" : `<button data-k="${i}" class="${it.danger ? "danger" : ""}">${ic(it.icon, 16)}${esc(it.label)}</button>`).join("");
  m.classList.add("open");
  const r = m.getBoundingClientRect();
  m.style.left = Math.max(8, Math.min(x - r.width, innerWidth - r.width - 8)) + "px";
  m.style.top = Math.min(y, innerHeight - r.height - 8) + "px";
  m.onclick = (e) => {
    const b = e.target.closest("button[data-k]");
    if (!b) return;
    m.classList.remove("open");
    items[+b.dataset.k].run();
  };
}
document.addEventListener("mousedown", (e) => { if (!e.target.closest("#menu")) $("menu").classList.remove("open"); });

/* ------------------------------------------------------------ tabs */
function setTab(t) {
  S.tab = t;
  localStorage.setItem("tab", t);
  document.querySelectorAll("#tabs button").forEach((b) => b.classList.toggle("on", b.dataset.tab === t));
  document.querySelectorAll(".tab").forEach((s) => s.classList.toggle("on", s.id === "tab-" + t));
  if (t === "suggest") { loadSuggest(); loadArtistNew(); }
}
$("tabs").onclick = (e) => { const b = e.target.closest("button[data-tab]"); if (b) setTab(b.dataset.tab); };

/* ------------------------------------------------------------ polling */
let failures = 0, swDone = false;
async function poll() {
  try {
    const st = await api("/api/state");
    S.st = st;
    failures = 0;
    $("offline").classList.remove("show");
    document.body.classList.toggle("android", st.platform === "android");
    localStorage.setItem("platform", st.platform);
    if (st.platform === "android" && !swDone && "serviceWorker" in navigator) {
      swDone = true;
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
    renderTop();
    renderDownloads();
    renderClassify();
    renderSync(st);
    renderAppUpdate(st);
    renderDevRequests(st);
    if (st.library.version !== S.libVersion) await loadLibrary();
    if (st.lists !== S.lists.version) await loadLists();
    if (S.tab === "suggest" && (st.suggest.running || st.suggest.count !== S.sg.lastCount || st.suggest.years !== S.sg.lastYears)) await loadSuggest();
  } catch (e) {
    $("engineText").textContent = "אין חיבור לשרת";
    $("engineDot").className = "dot bad";
    if (++failures >= 2 && localStorage.getItem("platform") === "android") $("offline").classList.add("show");
  }
  setTimeout(poll, failures > 3 ? 2500 : 800);
}

function renderTop() {
  const e = S.st.engine;
  const dot = $("engineDot"), txt = $("engineText");
  if (e.busy === "update") { dot.className = "dot warn"; txt.textContent = "מעדכן מנוע…"; }
  else if (!e.version) { dot.className = "dot bad"; txt.textContent = "המנוע לא נמצא"; }
  else {
    const old = e.latest ? engineOutdated(e) : engineAge(e.version) > 60;
    dot.className = old ? "dot warn" : "dot ok";
    txt.textContent = old ? "המנוע יתעדכן בקרוב" : "המנוע מעודכן";
  }
  const waiting = S.st.queue.filter((x) => ["pending", "running", "resolving"].includes(x.status)).length;
  const b = $("dlBadge");
  b.textContent = waiting;
  b.classList.toggle("show", waiting > 0 && S.tab !== "download");
}
function vcmp(a, b) {
  const x = String(a).split(/\D+/).map(Number), y = String(b).split(/\D+/).map(Number);
  for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0);
  return 0;
}
const engineOutdated = (e) => !!(e.version && e.latest && vcmp(e.latest, e.version) > 0);
function engineAge(v) {
  const m = String(v).match(/^(\d{4})\.(\d{2})\.(\d{2})/);
  return m ? Math.floor((Date.now() - new Date(+m[1], +m[2] - 1, +m[3])) / 864e5) : -1;
}

/* ============================================================ LIBRARY */
async function loadLibrary() {
  const d = await api("/api/library");
  S.songs = d.songs;
  S.genres = d.genres;
  S.libVersion = d.version;
  try { S.dups = (await api("/api/library/duplicates")).groups; } catch { S.dups = []; }
  renderLibSide();
  renderLib();
  renderSeedOptions();
  renderPlayer();
}

const songYear = (s) => s.year || "";
const isUnclassified = (s) => !s.year || !s.genre;

// artists: "A feat. B", "A x B", "A vs B" count for each of them; the first one is the main artist.
// "&", "," and "/" stay: they are part of band names (AC/DC, Simon & Garfunkel, Earth, Wind & Fire)
const artistNames = (s) => (s.artist || "").split(/\s+(?:feat\.?|ft\.?|featuring|x|vs\.?|עם)\s+|\s*;\s*/i).map((x) => x.trim()).filter(Boolean);
// one key for every way of writing the same name: "‘Queen", "QUEEN", "queen." and "The Beatles" / "Beatles"
const artistKey = (n) => foldText(n).replace(/^the /, "") || String(n).toLowerCase().trim();
// the same artist written in Hebrew and in English: "הפרויקט של רביבו" = "Revivo Project", "אושר כהן" = "Osher Cohen".
// Every word must sound the same (in any order); words like "the", "של", "להקת" don't count
const NAME_FILLER = new Set("the of and band group של להקת להקה ו".split(" "));
function nameWords(key) {
  return key.split(" ").filter((w) => w && !NAME_FILLER.has(w)).map((w) => {
    const heb = isHeb(w), snd = [soundOf(w)];
    if (heb && w.length >= 3 && /^[הו]/.test(w)) snd.push(soundOf(w.slice(1)));  // הפרויקט = פרויקט
    return { w, heb, snd };
  });
}
function wordsSame(a, b) {
  if (a.heb === b.heb) return a.w === b.w || (Math.min(a.w.length, b.w.length) >= 5 && editDist(a.w, b.w, 1) <= 1);
  return a.snd.some((x) => b.snd.some((y) => x && y && (x === y || (Math.min(x.length, y.length) >= 4 && editDist(x, y, 1) <= 1))));
}
function sameAcrossScripts(ka, kb) {
  if (isHeb(ka) === isHeb(kb)) return false;
  const A = nameWords(ka), B = nameWords(kb);
  if (!A.length || A.length !== B.length) return false;
  const lat = (A[0].heb ? B : A).map((x) => x.snd[0]).join("");
  if (lat.length < (A.length === 1 ? 3 : 2)) return false;  // "Muse" ≠ "משה": a one-word name needs enough sounds
  const used = new Set();
  return A.every((a) => {
    const i = B.findIndex((b, j) => !used.has(j) && wordsSame(a, b));
    if (i < 0) return false;
    used.add(i);
    return true;
  });
}
function artistIndex() {
  const merges = (S.lists && S.lists.artistMerge) || [];
  if (S.artCache && S.artCache.songs === S.songs && S.artCache.merges === merges) return S.artCache.list;
  const m = new Map();
  // "The Revivo Project & Tzipi Shavit", "הפרויקט של רביבו ואיציק קלה", "X, Y": split only when one of the parts
  // is an artist that also has songs on its own, so "Simon & Garfunkel" and "Earth, Wind & Fire" stay one artist
  const solo = new Set(S.songs.flatMap((s) => artistNames(s).map(artistKey)));
  const namesOf = (s) => artistNames(s).flatMap((n) => {
    const parts = n.split(/\s*[,&]\s*|\s+ו(?=[א-ת]{2})/).map((x) => x.trim()).filter(Boolean);
    return parts.length > 1 && parts.some((x) => solo.has(artistKey(x))) ? parts : [n];
  });
  S.songs.forEach((s) => namesOf(s).forEach((n, i) => {
    const k = artistKey(n);
    if (!m.has(k)) m.set(k, { key: k, name: n, songs: [], main: 0, spell: new Map() });
    const a = m.get(k);
    if (!a.songs.includes(s)) a.songs.push(s);
    if (i === 0) a.main++;
    a.spell.set(n, (a.spell.get(n) || 0) + 1);
  }));
  // a spelling mistake ("Qween", "Metalica", "AC DC") joins the artist it sounds like, when that one is
  // written almost the same way; the bigger artist keeps its page
  const byKey = new Map(), kept = [];
  [...m.values()].sort((a, b) => b.songs.length - a.songs.length).forEach((a) => {
    const flat = a.key.replace(/ /g, ""), snd = soundOf(flat);
    const into = flat.length >= 4 && snd.length >= 2 && kept.find((k) => {
      const kf = k.key.replace(/ /g, "");
      if (kf === flat) return true;
      const max = Math.min(flat.length, kf.length) >= 8 ? 2 : 1;
      return (soundOf(kf) === snd && editDist(flat, kf, max) <= max) || sameAcrossScripts(a.key, k.key);
    }) || kept.find((k) => sameAcrossScripts(a.key, k.key));
    if (into) {
      a.songs.forEach((x) => { if (!into.songs.includes(x)) into.songs.push(x); });
      into.main += a.main;
      a.spell.forEach((n, sp) => into.spell.set(sp, (into.spell.get(sp) || 0) + n));
      byKey.set(a.key, into);
    } else {
      kept.push(a);
      byKey.set(a.key, a);
    }
  });
  // artists the user joined by hand ("אחד עם אמן אחר"); [name, into name]
  merges.forEach(([from, to]) => {
    const a = byKey.get(artistKey(from)), b = byKey.get(artistKey(to));
    if (!a || !b || a === b) return;
    a.songs.forEach((x) => { if (!b.songs.includes(x)) b.songs.push(x); });
    b.main += a.main;
    a.spell.forEach((n, sp) => b.spell.set(sp, (b.spell.get(sp) || 0) + n));
    b.manual = (b.manual || []).concat(from, a.manual || []);
    byKey.forEach((v, k) => { if (v === a) byKey.set(k, b); });
    kept.splice(kept.indexOf(a), 1);
  });
  // shown with its most used spelling, in Hebrew when there is one (and never with stray quote marks)
  kept.forEach((a) => {
    const clean = (n) => n.replace(/^[\s‘’“”"`«»„]+|[\s‘’“”"`«»„]+$/g, "");
    const all = [...a.spell], heb = all.filter(([n]) => isHeb(n));
    a.name = clean((heb.length ? heb : all).sort((x, y) => y[1] - x[1] || (clean(y[0]) === y[0]) - (clean(x[0]) === x[0]))[0][0]);
  });
  // a name that only ever shows up as a guest still gets its page, listed after the main artists
  const list = kept.sort((a, b) => b.songs.length - a.songs.length || a.name.localeCompare(b.name, "he"));
  S.artCache = { songs: S.songs, list, byKey, merges };
  return list;
}
const artistByKey = (k) => (artistIndex(), S.artCache.byKey.get(k) || S.artCache.byKey.get(artistKey(k)));

// ---- forgiving search: spelling mistakes (madona → Madonna, beatls → Beatles) and Hebrew ↔ English names
// (אייל גולן → Eyal Golan, מדונה → Madonna). Exact matches come first, the "close enough" ones after them.
const HEB_SOUND = { "ג": "g", "ד": "d", "ה": "h", "ז": "z", "ח": "h", "ט": "t", "כ": "k", "ך": "k", "ל": "l", "מ": "m", "ם": "m",
  "נ": "n", "ן": "n", "ס": "s", "פ": "p", "ף": "p", "צ": "z", "ץ": "z", "ק": "k", "ר": "r", "ש": "s", "ת": "t" };
const isHeb = (t) => /[\u05d0-\u05ea]/.test(t);
const SHORT_WORDS = new Set("the to it is in on of at by be do go oh my me you a i an and or no so we he she all את של על עם זה זו לא כי גם".split(" "));
// the consonants as they sound, so the same name written in Hebrew or in English looks the same
// (ב/v/w are left out: ו is sometimes a vowel and sometimes a v)
function soundOf(t) {
  if (isHeb(t)) {
    let o = "";
    for (const ch of t.replace(/ה$/, "")) o += HEB_SOUND[ch] || (/[a-z0-9]/.test(ch) ? ch : "");
    return o.replace(/(.)\1+/g, "$1");
  }
  return t.replace(/sch|sh/g, "s").replace(/ch|kh/g, "h").replace(/ph|f/g, "p").replace(/th/g, "t").replace(/t[zs]/g, "z")
    .replace(/ck|c|q/g, "k").replace(/x/g, "ks").replace(/j/g, "g").replace(/[bvw]/g, "").replace(/h$/, "")
    .replace(/[aeiouy]/g, "").replace(/(.)\1+/g, "$1");
}
const FINALS = { "ך": "כ", "ם": "מ", "ן": "נ", "ף": "פ", "ץ": "צ" };
const foldText = (t) => String(t ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f\u0591-\u05c7]/g, "")
  .replace(/[ךםןףץ]/g, (c) => FINALS[c]).replace(/[^\p{L}\p{N}]+/gu, " ").replace(/(\p{L})\1+/gu, "$1").trim();
function editDist(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      best = Math.min(best, cur[j]);
    }
    if (best > max) return max + 1;
    prev = cur;
  }
  return prev[b.length];
}
const searchWords = (t) => foldText(t).split(" ").filter(Boolean).map((w) => ({ w, heb: isHeb(w), snd: soundOf(w) }));
const wordsCache = new Map();
function wordsOf(text) {
  let r = wordsCache.get(text);
  if (!r) {
    if (wordsCache.size > 30000) wordsCache.clear();
    wordsCache.set(text, (r = searchWords(text)));
  }
  return r;
}
function wordMatches(q, t) {
  if (t.w.includes(q.w)) return true;
  if (q.heb !== t.heb) {  // אייל ↔ Eyal
    if (q.snd.length >= 2) return t.snd.startsWith(q.snd);
    // one sound only (טוטו = Toto): the words must also be about as long, and not "the" / "to"
    return !!q.snd && q.snd === t.snd && Math.abs(t.w.length - q.w.length) <= 1 && !SHORT_WORDS.has(t.w) && !SHORT_WORDS.has(q.w);
  }
  if (q.w.length < 4) return false;
  const max = q.w.length >= 7 ? 2 : 1;
  return editDist(q.w, t.w, max) <= max || (t.w.length > q.w.length && editDist(q.w, t.w.slice(0, q.w.length), max) <= max);
}
// list → the items that match the search; exact matches first, then the close ones (same order as the list otherwise)
function searchFilter(list, query, textOf) {
  const raw = String(query || "").trim().toLowerCase();
  if (!raw) return list;
  const qw = searchWords(raw);
  const exact = [], close = [];
  for (const x of list) {
    const text = textOf(x);
    if (text.toLowerCase().includes(raw)) exact.push(x);
    else if (qw.length) {
      const tw = wordsOf(text);
      if (qw.every((q) => tw.some((t) => wordMatches(q, t)))) close.push(x);
    }
  }
  return exact.concat(close);
}
const songText = (s) => [s.title, s.artist, s.genre, s.year].join(" ");

// ---- smart mixes: playlists that make themselves, a new draw every day
function seededShuffle(arr, seedText) {
  let h = 2166136261;
  for (const ch of seedText) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const rnd = () => { h += 0x6d2b79f5; let t = h; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
const today = () => new Date().toISOString().slice(0, 10);
function mixDefs() {
  const songs = S.songs, plays = S.lists.plays || {}, favs = new Set(S.lists.favorites);
  const day = today(), month = 30 * 86400000, now = Date.now();
  const out = [];
  if (songs.length >= 8) {
    // daily mix: what you love and play most, plus a few you have not heard for a while
    const loved = songs.filter((s) => favs.has(s.id) || (plays[s.id] && plays[s.id].count >= 2));
    const rest = songs.filter((s) => !loved.includes(s));
    const pick = seededShuffle(loved, day + "d").slice(0, 25).concat(seededShuffle(rest, day + "r").slice(0, 15));
    out.push({ key: "mix:daily", label: "☀️ המיקס היומי", list: seededShuffle(pick, day + "m") });
    const old = songs.filter((s) => !plays[s.id] || now - plays[s.id].last > month);
    if (old.length >= 5) out.push({ key: "mix:forgotten", label: "🕰️ מזמן לא שמעת", list: seededShuffle(old, day + "f").slice(0, 40) });
  }
  const favList = songs.filter((s) => favs.has(s.id));
  if (favList.length >= 5) out.push({ key: "mix:favs", label: "💜 מועדפים בערבוב", list: seededShuffle(favList, day + "v") });
  const dec = {};
  songs.forEach((s) => { if (s.decade) (dec[s.decade] = dec[s.decade] || []).push(s); });
  DECADE_ORDER.filter((d) => (dec[d] || []).length >= 8).forEach((d) =>
    out.push({ key: "mix:dec:" + d, label: "🎛️ מיקס " + decadeLabel(d).replace("שנות ה-", "שנות ה־"), list: seededShuffle(dec[d], day + d).slice(0, 40) }));
  return out;
}
function mixByKey(k) {
  if (!S.mixCache || S.mixCache.songs !== S.songs || S.mixCache.day !== today() || S.mixCache.lists !== S.lists) S.mixCache = { songs: S.songs, day: today(), lists: S.lists, defs: mixDefs() };
  return S.mixCache.defs.find((m) => m.key === k);
}
const allMixes = () => (mixByKey(""), S.mixCache.defs);

function filteredSongs(ignoreSearch = false) {
  let list = S.songs.slice();
  const f = S.filter;
  const byId = Object.fromEntries(S.songs.map((x) => [x.id, x]));
  const plays = S.lists.plays || {};
  let special = false;
  if (f === "recent") { list = list.sort((a, b) => b.added - a.added).slice(0, 50); special = true; }
  else if (f === "fav") { list = S.lists.favorites.map((id) => byId[id]).filter(Boolean); special = true; }
  else if (f === "played") { list = list.filter((x) => plays[x.id]).sort((a, b) => plays[b.id].last - plays[a.id].last).slice(0, 50); special = true; }
  else if (f === "top") { list = list.filter((x) => plays[x.id]).sort((a, b) => plays[b.id].count - plays[a.id].count || plays[b.id].last - plays[a.id].last).slice(0, 50); special = true; }
  else if (f.startsWith("pl:")) { const pl = playlistById(f.slice(3)); list = pl ? pl.songs.map((id) => byId[id]).filter(Boolean) : []; special = true; }
  else if (f.startsWith("mix:")) { const m = mixByKey(f); list = m ? m.list.slice() : []; special = true; }
  else if (f.startsWith("artist:")) {
    const a = artistByKey(f.slice(7));
    list = a ? a.songs.slice().sort((x, y) => (x.year || 9999) - (y.year || 9999) || x.title.localeCompare(y.title, "he")) : [];
    special = true;
  }
  else if (f.startsWith("decade:")) list = list.filter((s) => (s.decade || "") === f.slice(7));
  else if (f.startsWith("genre:")) list = list.filter((s) => (s.genre || "") === f.slice(6));
  else if (f === "unclassified") list = list.filter(isUnclassified);
  const by = {
    added: (a, b) => b.added - a.added,
    artist: (a, b) => (a.artist || "~").localeCompare(b.artist || "~", "he") || a.title.localeCompare(b.title, "he"),
    title: (a, b) => a.title.localeCompare(b.title, "he"),
    year: (a, b) => (a.year || 9999) - (b.year || 9999) || (a.artist || "").localeCompare(b.artist || ""),
  }[S.sort];
  if (!special || S.sort !== "added") list.sort(by);
  if (!ignoreSearch && S.search.trim()) list = searchFilter(list, S.search, songText);
  return list;
}

function renderLibSide() {
  const songs = S.songs;
  $("cntAll").textContent = songs.length;
  $("cntRecent").textContent = Math.min(50, songs.length);
  const uncl = songs.filter(isUnclassified).length;
  $("cntUncl").textContent = uncl || "";
  $("cntDups").textContent = S.dups.length || "";
  const dec = {}, gen = {};
  songs.forEach((s) => { dec[s.decade || ""] = (dec[s.decade || ""] || 0) + 1; if (s.genre) gen[s.genre] = (gen[s.genre] || 0) + 1; });
  const decs = DECADE_ORDER.filter((d) => dec[d]).concat(Object.keys(dec).filter((d) => d && !DECADE_ORDER.includes(d)));
  $("decadeList").innerHTML = decs.length ? decs.map((d) => sideItem("decade:" + d, "clock", decadeLabel(d), dec[d])).join("")
    : '<div class="muted" style="font-size:12px;padding:2px 10px">יופיעו אחרי זיהוי השנים</div>';
  const gens = Object.keys(gen).sort((a, b) => gen[b] - gen[a]);
  $("genreList").innerHTML = gens.length ? gens.map((g) => sideItem("genre:" + g, "tag", g, gen[g])).join("")
    : '<div class="muted" style="font-size:12px;padding:2px 10px">יופיעו אחרי זיהוי הז\'אנרים</div>';
  const plays = S.lists.plays || {};
  const have = new Set(songs.map((x) => x.id));
  $("cntFav").textContent = S.lists.favorites.filter((id) => have.has(id)).length || "";
  $("cntArtists").textContent = artistIndex().length || "";
  const mixes = allMixes();
  $("mixList").innerHTML = mixes.length ? mixes.map((m) => sideItem(m.key, "spark", m.label.replace(/^\S+\s/, ""), m.list.length)).join("")
    : '<div class="muted" style="font-size:12px;padding:2px 10px">יופיעו כשיהיו לפחות 8 שירים</div>';
  const playedN = Object.keys(plays).filter((id) => have.has(id)).length;
  $("cntPlayed").textContent = playedN ? Math.min(50, playedN) : "";
  $("cntTop").textContent = playedN ? Math.min(50, playedN) : "";
  $("plList").innerHTML = S.lists.playlists.length
    ? S.lists.playlists.map((p) => sideItem("pl:" + p.id, "list", p.name, p.songs.filter((id) => have.has(id)).length)).join("")
    : '<div class="muted" style="font-size:12px;padding:2px 10px">עוד אין פלייליסטים</div>';
  const chips = [["all", "הכל"], ["fav", "❤️ מועדפים"], ["artists", "🎤 אמנים"]].concat(mixes.map((m) => [m.key, m.label]))
    .concat(S.lists.playlists.map((p) => ["pl:" + p.id, "🎶 " + p.name]))
    .concat([["recent", "חדשים"], ["played", "🕘 לאחרונה"], ["top", "🔥 הכי מושמעים"], ["wrapped", "🏆 הסיכום שלי"]])
    .concat(decs.map((d) => ["decade:" + d, decadeLabel(d).replace("שנות ה-", "")]))
    .concat(gens.map((g) => ["genre:" + g, g]));
  if (uncl) chips.push(["unclassified", "לא מסווגים"]);
  if (S.dups.length) chips.push(["dups", "כפילויות (" + S.dups.length + ")"]);
  $("libChips").innerHTML = chips.map(([f, l]) => `<button class="fchip" data-f="${esc(f)}">${esc(l)}</button>`).join("");
  paintIcons($("tab-library"));
  markSide();
}
const sideItem = (f, icon, label, n) =>
  `<button class="side-item" data-f="${esc(f)}"><span data-i="${icon}"></span><span class="lbl">${esc(label)}</span><span class="cnt">${n}</span></button>`;
function markSide() {
  const f = S.filter.startsWith("artist:") ? "artists" : S.filter;
  document.querySelectorAll(".lib-side .side-item, #libChips .fchip").forEach((b) => b.classList.toggle("on", b.dataset.f === f));
}
$("libChips").addEventListener("click", (e) => {
  const b = e.target.closest(".fchip");
  if (!b) return;
  S.filter = b.dataset.f;
  markSide();
  renderLib();
  scrollLibTop();
});
document.querySelector(".lib-side").addEventListener("click", (e) => {
  const b = e.target.closest(".side-item");
  if (!b || !b.dataset.f) return;
  S.filter = b.dataset.f;
  localStorage.setItem("filter", S.filter);
  markSide();
  renderLib();
  scrollLibTop();
});

/* ---- PC: phones asking to connect – nothing is shared until the owner approves */
function renderDevRequests(st) {
  const box = $("devReq");
  const pend = st.platform === "windows" ? ((st.updates || {}).devices || []).filter((d) => d.status === "pending") : [];
  const d = pend[0];
  const key = d ? d.id : "";
  box.classList.toggle("show", !!d);
  if (box.dataset.k === key) return;
  box.dataset.k = key;
  if (!d) { box.innerHTML = ""; return; }
  box.innerHTML = `<div class="dev-req-t">📱 <b>${esc(d.name)}</b> מבקש להתחבר לספרייה שלך</div>
    <div class="muted dev-req-s">אם תאשר, הטלפון הזה יוכל לבחור ולהעתיק שירים מהספרייה במחשב. אם זה לא טלפון שאתה מכיר – דחה.</div>
    <label class="dev-req-c"><input type="checkbox" id="devSend"> וגם לקבל למחשב שירים שיורדו בטלפון הזה <span class="muted">(מומלץ רק לטלפון שלך)</span></label>
    <div class="dev-req-b"><button class="btn primary" id="devOk">אשר</button><button class="btn" id="devNo">דחה</button></div>`;
  $("devOk").onclick = async () => { await api("/api/devices/set", { id: d.id, status: "ok", send: $("devSend").checked }); toast(`${d.name} אושר`, "ok"); poll0(); };
  $("devNo").onclick = async () => { await api("/api/devices/set", { id: d.id, status: "blocked" }); toast(`${d.name} נחסם`); poll0(); };
}
function devicesSection(st) {
  const list = (st.updates || {}).devices || [];
  if (!list.length) return "";
  const label = { ok: "מאושר", pending: "ממתין לאישור", blocked: "חסום" };
  return `<div class="d-sec">טלפונים מחוברים</div>
    <div class="dev-list">${list.map((d) => `<div class="dev-row">
      <div class="dev-info"><b>📱 ${esc(d.name)}</b><small class="${d.status === "ok" ? "ok" : d.status === "blocked" ? "bad" : "warn"}">${label[d.status] || d.status}${d.status === "ok" && d.send ? " · שולח שירים למחשב" : ""}</small></div>
      ${d.status === "ok"
        ? `<label class="dev-send"><input type="checkbox" data-devsend="${esc(d.id)}" ${d.send ? "checked" : ""}> מקבל ממנו שירים</label>
           <button class="btn sm" data-devst="${esc(d.id)}" data-v="blocked">חסום</button>`
        : `<button class="btn sm primary" data-devst="${esc(d.id)}" data-v="ok">אשר</button>`}
      <button class="ib" data-devdel="${esc(d.id)}" title="הסר מהרשימה">${ic("x", 16)}</button></div>`).join("")}</div>`;
}
document.addEventListener("click", async (e) => {
  const st = e.target.closest("[data-devst]"), del = e.target.closest("[data-devdel]");
  if (st) { await api("/api/devices/set", { id: st.dataset.devst, status: st.dataset.v }); await poll0(); openSettings(); }
  if (del) { await api("/api/devices/set", { id: del.dataset.devdel, remove: true }); await poll0(); openSettings(); }
});
document.addEventListener("change", async (e) => {
  const c = e.target.closest("[data-devsend]");
  if (c) { await api("/api/devices/set", { id: c.dataset.devsend, send: c.checked }); poll0(); }
});

function renderAppUpdate(st) {
  const box = $("appUpdBanner");
  const u = st.updates || {};
  // let the Android app check for updates in the background and notify
  try { if (window.NiggunApp && NiggunApp.setUpdateInfo) NiggunApp.setUpdateInfo(u.pcAddr || "", (st.app || {}).app || ""); } catch {}
  const newVersion = (st.platform === "android" || u.selfUpdate) && u.available;
  const newApk = !newVersion && window.NiggunApp && u.apkReady && st.app && st.app.apk > apkVersion();
  const key = newVersion ? "v" + u.available : newApk ? "a" + st.app.apk : "";
  box.style.display = key ? "block" : "none";
  if (!key || box.dataset.k === key) return;
  box.dataset.k = key;
  box.innerHTML = newVersion
    ? `<div style="display:flex;align-items:center;gap:10px"><div style="flex:1"><b>🎉 גרסה חדשה של Rez (${esc(u.available)})</b>
        <div class="muted" style="font-size:12px">שיפורים ותיקונים חדשים מחכים לך</div></div><button class="btn primary sm" id="appUpdBtn">עדכן</button></div>`
    : `<div style="display:flex;align-items:center;gap:10px"><div style="flex:1"><b>גרסה חדשה של האפליקציה מוכנה</b>
        <div class="muted" style="font-size:12px">לחיצה אחת להתקנה</div></div><button class="btn primary sm" id="appUpdBtn">התקן</button></div>`;
  $("appUpdBtn").onclick = () => (newVersion ? runUpdate() : NiggunApp.installUpdate());
}
// one-tap update (banner / notification): check the PC and install
async function runUpdate() {
  toast("מתעדכן… Rez יופעל מחדש בעוד כמה שניות");
  const r = await api("/api/update/check", {}).catch(() => ({ ok: false }));
  if (!r.ok || !r.newer) { openSettings(); return; }
  const apkNewer = window.NiggunApp && r.latestApk > apkVersion();
  const a = await api("/api/update/apply", {}).catch(() => ({ ok: false, error: "שגיאה" }));
  if (!a.ok) return toast(a.error || "העדכון נכשל", "bad");
  localStorage.setItem("afterUpdate", apkNewer ? "apk" : "1");
  for (let i = 0; i < 30; i++) {
    await sleep(1000);
    try { const h = await fetch("/health").then((x) => x.json()); if (h.version === r.latest) break; } catch {}
  }
  location.reload();
}
// tapped the "new version" notification
window.niggunOpenUpdates = () => runUpdate();

let syncWas = false;
function renderSync(st) {
  const sy = st.updates && st.updates.sync;
  const box = $("syncBanner");
  if (!sy || !sy.running) {
    box.style.display = "none";
    if (syncWas && sy) toast(sy.error ? sy.error : `הועתקו ${sy.copied} שירים מהמחשב` + (sy.playlists ? ` · ${sy.playlists === 1 ? "פלייליסט אחד נוצר" : sy.playlists + " פלייליסטים נוצרו"}` : ""), sy.error ? "bad" : "ok");
    syncWas = false;
    return;
  }
  syncWas = true;
  box.style.display = "block";
  const pct = sy.totalBytes ? Math.round((sy.bytes / sy.totalBytes) * 100) : 0;
  box.innerHTML = `<div style="display:flex;gap:8px;align-items:center"><b style="flex:1">מעתיק מהמחשב… ${sy.done}/${sy.total}</b>
      <span class="muted">${mb(sy.bytes)} / ${mb(sy.totalBytes)}</span><button class="link" id="syncStop">עצור</button></div>
    <div class="bar" style="margin:6px 0 4px"><div style="width:${pct}%"></div></div>
    <div class="muted" style="font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(sy.current)}</div>`;
  $("syncStop").onclick = () => api("/api/sync/stop", {});
}

function renderClassify() {
  const c = S.st.library.classify;
  const uncl = S.songs.filter(isUnclassified).length;
  let h = "";
  if (c.running) {
    const pct = c.total ? Math.round((c.done / c.total) * 100) : 0;
    h = `<b>מזהה שנה וז'אנר…</b> ${c.done}/${c.total}<div class="bar"><div style="width:${pct}%"></div></div><div style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(c.current)}</div>`;
  } else {
    h = `<button class="btn sm" style="width:100%;margin-bottom:6px" id="btnClassify"><span data-i="wand"></span>${uncl ? "זהה שנה וז'אנר (" + uncl + ")" : "הספרייה מסווגת"}</button>
         <button class="btn sm" style="width:100%" id="btnOrganize"><span data-i="folder"></span>סדר את התיקיות עכשיו</button>`;
  }
  const box = $("classifyBox");
  if (box.dataset.h !== h) {
    box.innerHTML = h;
    box.dataset.h = h;
    paintIcons(box);
    if ($("btnClassify")) {
      $("btnClassify").disabled = !uncl;
      $("btnClassify").onclick = () => api("/api/library/classify", {}).then(() => toast("מתחיל לזהות שנה וז'אנר לשירים"));
      $("btnOrganize").onclick = async () => {
        const r = await api("/api/library/organize", {});
        toast(r.ok ? "התיקיות 'לפי עשור' ו'לפי ז'אנר' עודכנו" : "לא הצלחתי לסדר את התיקיות", r.ok ? "ok" : "bad");
      };
    }
  }
}

function coverImg(s, cls = "") {
  return `<img class="${cls}" loading="lazy" src="/cover/${encodeURIComponent(s.id)}" data-vid="${esc(s.videoId || "")}" alt="">`;
}
// cover fallbacks: our cover → YouTube thumbnail → gradient placeholder
document.addEventListener("error", (e) => {
  const img = e.target;
  if (img.tagName !== "IMG" || !img.dataset) return;
  if (img.dataset.vid && !img.dataset.fb) {
    img.dataset.fb = 1;
    img.src = `https://i.ytimg.com/vi/${img.dataset.vid}/mqdefault.jpg`;
  } else {
    img.style.visibility = "hidden";
  }
}, true);

function renderLib() {
  const f = S.filter;
  const title = filterTitle(f);
  $("libTitle").textContent = title;
  $("libActions").style.display = f === "dups" ? "none" : "flex";
  document.querySelectorAll(".pl-only").forEach((b) => (b.style.display = f.startsWith("pl:") ? "" : "none"));
  const body = $("libBody");
  if (f === "dups") return renderDups();
  if (f === "artists") return renderArtists();
  if (f === "wrapped") return renderWrapped();
  const list = filteredSongs();
  $("libMeta").textContent = list.length === 1 ? "שיר אחד" : list.length + " שירים";
  S.visible = list;
  if (!S.songs.length) {
    body.innerHTML = `<div class="empty"><div class="empty-ic" data-i="music"></div><h3>הספרייה ריקה</h3>
      <p>השירים שתוריד יופיעו כאן, מסודרים לפי עשורים וז'אנרים.<br>עבור ללשונית <b>הורדות</b> כדי להתחיל.</p>
      ${S.st && S.st.platform === "android" && (S.st.updates || {}).hasCode
        ? '<button class="btn primary big" style="margin-top:16px" id="emptySync">העתק את השירים מהמחשב</button>'
        : '<button class="btn primary big" style="margin-top:16px" id="emptyFind">חפש שירים להורדה</button>'}</div>`;
    if ($("emptySync")) $("emptySync").onclick = () => openPcLibrary();
    if ($("emptyFind")) $("emptyFind").onclick = () => setTab("download");
    paintIcons(body);
    return;
  }
  if (!list.length) {
    const msg = S.search.trim() ? ["לא נמצאו שירים", "נסה חיפוש אחר."]
      : f === "fav" ? ["עוד אין מועדפים", "לוחצים על ❤️ ליד שיר, או בתפריט ⋯ של השיר."]
      : f.startsWith("pl:") ? ["הפלייליסט ריק", "מוסיפים שירים מהתפריט ⋯ של כל שיר ← \"הוסף לפלייליסט\"."]
      : f === "played" || f === "top" ? ["עוד לא ניגנת שירים", "שיר נספר אחרי 20 שניות של האזנה."]
      : ["לא נמצאו שירים", "נסה קטגוריה אחרת."];
    body.innerHTML = `<div class="empty"><h3>${msg[0]}</h3><p>${msg[1]}</p></div>`;
    return;
  }
  const cur = currentSong();
  const art = f.startsWith("artist:") ? artistByKey(f.slice(7)) : null;
  const back = !f.startsWith("artist:") ? "" : `<div class="art-bar"><button class="btn sm" id="artBack">→ כל האמנים</button>
    ${art ? `<button class="btn sm" id="artMerge">${ic("plus", 14)}אחד עם אמן אחר…</button>` : ""}
    ${art && art.manual ? art.manual.map((n) => `<span class="art-joined" dir="auto">אוחד: ${esc(n)}<button class="ib" data-unmerge="${esc(n)}" title="בטל את האיחוד">${ic("x", 12)}</button></span>`).join("") : ""}</div>`;
  if (S.view === "grid") {
    body.innerHTML = back + `<div class="grid">${list.map((s, i) => `
      <div class="card-song ${cur && cur.id === s.id ? "playing" : ""}" data-idx="${i}">
        <div class="cover">${coverImg(s)}<div class="ph">${esc((s.artist || s.title || "?").trim().charAt(0))}</div>
          <button class="play-ov" data-act="play">${ic(cur && cur.id === s.id && !audio.paused ? "pause" : "play", 20)}</button>
          <button class="menu-btn" data-act="menu">${ic("more", 16)}</button>
          <button class="heart-btn ${isFav(s) ? "on" : ""}" data-act="fav" title="מועדפים">${ic(isFav(s) ? "heartFill" : "heart", 16)}</button></div>
        <div class="t" title="${esc(s.title)}">${esc(s.title)}</div>
        <div class="a">${esc(s.artist || "אמן לא ידוע")}</div>
        <div class="badges">${s.year ? `<span class="badge dec">${s.year}</span>` : ""}${s.genre ? `<span class="badge">${esc(s.genre)}</span>` : ""}${s.lowQuality ? '<span class="badge warn">איכות נמוכה</span>' : ""}${s.kind === "mp4" ? '<span class="badge">וידאו</span>' : ""}</div>
      </div>`).join("")}</div>`;
  } else {
    body.innerHTML = back + `<div class="list"><div class="lrow lhead"><span>#</span><span></span><span>שם</span><span>אמן</span><span>שנה</span><span>ז'אנר</span><span></span></div>
      ${list.map((s, i) => `<div class="lrow ${cur && cur.id === s.id ? "playing" : ""}" data-idx="${i}">
        <span class="n">${i + 1}</span>${coverImg(s)}<span class="lt" title="${esc(s.title)}">${esc(s.title)}</span>
        <span class="la">${esc(s.artist || "")}</span><span class="ly">${songYear(s)}</span><span class="lg">${esc(s.genre || "")}</span>
        <span class="acts"><button class="ib ${isFav(s) ? "fav-on" : ""}" data-act="fav" title="מועדפים">${ic(isFav(s) ? "heartFill" : "heart", 16)}</button><button class="ib" data-act="play" title="נגן">${ic("play", 16)}</button><button class="ib" data-act="menu" title="עוד">${ic("more", 16)}</button></span>
      </div>`).join("")}</div>`;
  }
}
function renderArtists() {
  const body = $("libBody");
  $("libActions").style.display = "none";
  const list = searchFilter(artistIndex(), S.search, (a) => a.name);
  $("libMeta").textContent = list.length === 1 ? "אמן אחד" : list.length + " אמנים";
  S.visible = null;
  if (!list.length) {
    body.innerHTML = `<div class="empty"><h3>${S.songs.length ? "לא נמצאו אמנים" : "עוד אין אמנים"}</h3><p>${S.songs.length ? "נסה חיפוש אחר." : "האמנים יופיעו כאן אחרי שתוריד שירים."}</p></div>`;
    return;
  }
  body.innerHTML = `<div class="art-grid">${list.map((a) => {
    const s = a.songs.find((x) => x.year) || a.songs[0];
    return `<button class="art-card" data-artist="${esc(a.key)}"><span class="art-pic">${coverImg(s)}<span class="ph">${esc(a.name.charAt(0))}</span></span>
      <span class="art-name">${esc(a.name)}</span><span class="art-cnt">${a.songs.length === 1 ? "שיר אחד" : a.songs.length + " שירים"}</span></button>`;
  }).join("")}</div>`;
}
$("libBody").addEventListener("click", (e) => {
  const card = e.target.closest("[data-artist]");
  if (card) { S.filter = "artist:" + card.dataset.artist; S.search = ""; if ($("libSearch")) $("libSearch").value = ""; markSide(); renderLib(); scrollLibTop(); return; }
  if (e.target.closest("#artBack")) { S.filter = "artists"; markSide(); renderLib(); scrollLibTop(); return; }
  if (e.target.closest("#artMerge")) { e.stopPropagation(); return openArtistMerge(artistByKey(S.filter.slice(7))); }
  const un = e.target.closest("[data-unmerge]");
  if (un) { e.stopPropagation(); return artistMerge(un.dataset.unmerge, "", false).then(() => toast("האיחוד בוטל")); }
}, true);
$("libBody").addEventListener("click", (e) => {
  const row = e.target.closest("[data-idx]");
  if (!row || !S.visible) return;
  const s = S.visible[+row.dataset.idx];
  const act = e.target.closest("[data-act]")?.dataset.act;
  if (act === "menu") { const r = e.target.closest("button").getBoundingClientRect(); return songMenu(s, r.right, r.bottom + 4); }
  if (act === "fav") return toggleFav(s);
  const cur = currentSong();
  if (cur && cur.id === s.id) return togglePlay();
  if (S.search.trim()) {
    const ctxList = filteredSongs(true);
    const i = ctxList.findIndex((x) => x.id === s.id);
    playList(ctxList, Math.max(0, i), $("libTitle").textContent);
  } else {
    playList(S.visible, +row.dataset.idx);
  }
});
$("libBody").addEventListener("contextmenu", (e) => {
  const row = e.target.closest("[data-idx]");
  if (!row || !S.visible) return;
  e.preventDefault();
  songMenu(S.visible[+row.dataset.idx], e.clientX, e.clientY);
});

function scrollLibTop() {
  $("libBody").scrollTop = 0;
  document.querySelector(".lib-main").scrollTop = 0;
}

async function artistMerge(from, to, on) {
  await api("/api/lists/artist-merge", { from, to, on });
  await loadLists();
}
function openArtistMerge(a) {
  if (!a) return;
  openDialog(`<div class="d-head"><h2>לאחד את ${esc(a.name)} עם…</h2><button class="ib" id="amX">${ic("x")}</button></div>
    <p class="muted" style="margin:0 0 10px;font-size:13px">בחר את האמן שזה אותו אחד (למשל אותו שם בעברית ובאנגלית). השירים יופיעו אצלו, ואפשר לבטל את זה בכל רגע.</p>
    <input type="text" id="amQ" placeholder="חפש אמן…"><div class="am-list" id="amList"></div>`);
  $("amX").onclick = closeDialog;
  const draw = () => {
    const list = searchFilter(artistIndex().filter((x) => x !== a), $("amQ").value, (x) => x.name);
    $("amList").innerHTML = list.slice(0, 80).map((x) => `<button class="am-row" data-k="${esc(x.key)}"><span dir="auto">${esc(x.name)}</span><span class="muted">${x.songs.length === 1 ? "שיר אחד" : x.songs.length + " שירים"}</span></button>`).join("")
      || `<p class="muted">לא נמצאו אמנים</p>`;
  };
  $("amQ").oninput = draw;
  $("amList").onclick = async (e) => {
    const r = e.target.closest("[data-k]");
    if (!r) return;
    const into = artistByKey(r.dataset.k);
    closeDialog();
    await artistMerge(a.name, into.name, true);
    S.filter = "artist:" + artistKey(into.name);
    markSide(); renderLib();
    toast(a.name + " אוחד עם " + into.name, "ok");
  };
  draw();
  $("amQ").focus();
}

function songMenu(s, x, y) {
  openMenu([
    { icon: "play", label: "נגן", run: () => playList([s], 0) },
    { icon: "next", label: "נגן הבא", run: () => playNext(s) },
    { icon: "list", label: "הוסף לתור", run: () => addToQueue(s) },
    { icon: isFav(s) ? "heartFill" : "heart", label: isFav(s) ? "הסר מהמועדפים" : "הוסף למועדפים", run: () => toggleFav(s) },
    { icon: "plus", label: "הוסף לפלייליסט…", run: () => openAddToPlaylist(s) },
    ...(S.filter.startsWith("pl:") ? [{ icon: "x", label: "הסר מהפלייליסט", run: () => plUpdate(S.filter.slice(3), "remove", { ids: [s.id] }) }] : []),
    { icon: "edit", label: "ערוך פרטים", run: () => openEdit(s) },
    { icon: "wand", label: "זהה שנה וז'אנר מחדש", run: () => api("/api/library/classify", { ids: [s.id] }).then(() => toast("מזהה מחדש את " + s.title)) },
    { icon: "show", label: "הצג בתיקייה", run: () => api("/api/open", { songId: s.id }) },
    "-",
    { icon: "trash", label: "מחק (לסל המחזור)", danger: true, run: () => deleteSong(s) },
  ], x, y);
}

async function deleteSong(s) {
  if (!(await confirmBox("מחיקת שיר", `<b>${esc(s.artist ? s.artist + " - " : "")}${esc(s.title)}</b> יועבר לסל המחזור (אפשר לשחזר משם).`, "מחק", true))) return;
  const r = await api("/api/library/delete", { id: s.id });
  toast(r.ok ? "השיר הועבר לסל המחזור" : "לא הצלחתי למחוק את הקובץ", r.ok ? "ok" : "bad");
}

function openEdit(s) {
  const genres = S.genres.includes(s.genre) || !s.genre ? S.genres : [s.genre, ...S.genres];
  openDialog(`<div class="d-head"><h2>עריכת פרטי שיר</h2><button class="ib" id="edX">${ic("x")}</button></div>
    <label class="field-label">שם השיר</label><input type="text" id="edTitle" value="${esc(s.title)}">
    <label class="field-label">אמן</label><input type="text" id="edArtist" value="${esc(s.artist || "")}">
    <div class="two"><div><label class="field-label">שנת יציאה</label><input type="number" id="edYear" min="1900" max="2100" value="${s.year || ""}"></div>
      <div><label class="field-label">ז'אנר</label><select class="select" id="edGenre"><option value="">לא ידוע</option>${genres.map((g) => `<option ${g === s.genre ? "selected" : ""}>${esc(g)}</option>`).join("")}</select></div></div>
    <p class="muted" style="font-size:12px;margin:12px 0 0">השינויים נכתבים גם לקובץ עצמו (שם הקובץ ותגיות השיר), כך שיופיעו נכון בכל נגן.</p>
    <div class="d-foot"><button class="btn primary" id="edSave">שמור</button><button class="btn" id="edCancel">ביטול</button></div>`);
  $("edX").onclick = $("edCancel").onclick = closeDialog;
  $("edSave").onclick = async () => {
    await api("/api/library/edit", { id: s.id, title: $("edTitle").value, artist: $("edArtist").value, year: $("edYear").value, genre: $("edGenre").value });
    closeDialog();
    toast("הפרטים נשמרו", "ok");
  };
}

function renderDups() {
  const body = $("libBody");
  $("libMeta").textContent = S.dups.length ? S.dups.length + " שירים שמופיעים יותר מפעם אחת" : "";
  if (!S.dups.length) { body.innerHTML = `<div class="empty"><div class="empty-ic" data-i="check"></div><h3>אין כפילויות</h3><p>כל שיר מופיע בספרייה פעם אחת בלבד.</p></div>`; paintIcons(body); return; }
  body.innerHTML = S.dups.map((g, gi) => `<div class="dup-group"><h4>${esc(g[0].artist ? g[0].artist + " - " : "")}${esc(g[0].title)}</h4>
    ${g.map((s, si) => `<div class="dup-row">${coverImg(s, "dupc")}<div class="info"><div class="dup-name">${esc(s.file)}</div>
      <small>${(s.size / 1048576).toFixed(1)} MB${s.lowQuality ? " · איכות נמוכה" : " · איכות מלאה"}${si === 0 ? " · מומלץ להשאיר" : ""}</small></div>
      <button class="ib" data-g="${gi}" data-s="${si}" data-a="play" title="נגן">${ic("play", 16)}</button>
      <button class="btn sm ${si === 0 ? "primary" : ""}" data-g="${gi}" data-s="${si}" data-a="keep">השאר רק את זה</button></div>`).join("")}</div>`).join("");
  body.querySelectorAll(".dupc").forEach((i) => Object.assign(i.style, { width: "44px", height: "44px", borderRadius: "7px", objectFit: "cover" }));
}
$("libBody").addEventListener("click", async (e) => {
  const b = e.target.closest("[data-a]");
  if (!b || S.filter !== "dups") return;
  const g = S.dups[+b.dataset.g], keep = g[+b.dataset.s];
  if (b.dataset.a === "play") return playList([keep], 0);
  const others = g.filter((x) => x !== keep);
  if (!(await confirmBox("הסרת כפילויות", `${others.length === 1 ? "העותק השני יועבר" : others.length + " עותקים יועברו"} לסל המחזור, ויישאר רק <b>${esc(keep.file)}</b>.`, "השאר רק את זה", true))) return;
  for (const o of others) await api("/api/library/delete", { id: o.id });
  toast("הכפילות הוסרה", "ok");
});

$("libSearch").addEventListener("input", (e) => { S.search = e.target.value; renderLib(); });
$("libSort").value = S.sort;
$("libSort").onchange = (e) => { S.sort = e.target.value; localStorage.setItem("sort", S.sort); renderLib(); };
$("viewSeg").onclick = (e) => {
  const b = e.target.closest("button[data-view]");
  if (!b) return;
  S.view = b.dataset.view;
  localStorage.setItem("view", S.view);
  markView();
  renderLib();
};
function markView() { document.querySelectorAll("#viewSeg button").forEach((b) => b.classList.toggle("on", b.dataset.view === S.view)); }
$("btnPlayAll").onclick = () => { const l = filteredSongs(); if (l.length) { S.pl.shuffle = false; savePl(); playList(l, 0); } };
$("btnShuffleAll").onclick = () => { const l = filteredSongs(); if (l.length) { S.pl.shuffle = true; savePl(); playList(l, Math.floor(Math.random() * l.length)); } };
$("btnOpenView").onclick = () => {
  const st = S.st.settings, dir = S.st.library.dir, f = S.filter;
  let p = dir;
  if (f.startsWith("decade:") && st.byDecade) p = dir + "\\לפי עשור\\" + (f.slice(7) || "לא מסווג");
  else if (f.startsWith("genre:") && st.byGenre) p = dir + "\\לפי ז'אנר\\" + f.slice(6);
  api("/api/open", { path: p });
};

/* ============================================================ PLAYER */
const audio = $("audio");
function savePl() { localStorage.setItem("shuffle", S.pl.shuffle ? "1" : "0"); localStorage.setItem("repeat", S.pl.repeat); renderPlayerBtns(); }
function currentSong() { const id = S.pl.cur; return id ? S.songs.find((s) => s.id === id) : null; }
// The play order is a real list: S.pl.next holds what comes after the current song ({id, q}: q = the user queued it).
// In shuffle mode the order is drawn once, so "up next" can be shown and edited.
const shuffled = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
function contextNext() {
  const L = S.pl.list;
  if (S.pl.shuffle) return shuffled(L.filter((id) => id !== S.pl.cur)).map((id) => ({ id }));
  const i = L.indexOf(S.pl.anchor || S.pl.cur);
  return L.slice(i + 1).map((id) => ({ id }));
}
function rebuildNext() { // keep what the user queued, redo the rest (shuffle switched on/off)
  S.pl.next = (S.pl.next || []).filter((x) => x.q).concat(contextNext());
}
function playList(list, idx, ctx) {
  S.pl.ctx = ctx || ($("libTitle").textContent + (S.search.trim() ? " · חיפוש: " + S.search.trim() : ""));
  S.pl.list = list.map((s) => s.id);
  S.pl.cur = S.pl.anchor = S.pl.list[idx];
  S.pl.next = contextNext();
  S.pl.history = [];
  loadCurrent();
}
function playNext(s) { if (!S.pl.cur) return playList([s], 0); S.pl.next.unshift({ id: s.id, q: true }); queueChanged(); toast(`"${s.title}" יתנגן אחרי השיר הזה`, "ok"); }
function addToQueue(s) {
  if (!S.pl.cur) return playList([s], 0);
  let i = 0;
  while (i < S.pl.next.length && S.pl.next[i].q) i++;
  S.pl.next.splice(i, 0, { id: s.id, q: true });
  queueChanged();
  toast(`"${s.title}" נוסף לתור`, "ok");
}
function queueChanged() { if (npOpen()) renderNP(); if ($("unList")) renderQueue(); }
let playTimer = null, playCounted = null;
audio.addEventListener("playing", () => {
  const s = currentSong();
  if (!s || playCounted === s.id) return;
  clearTimeout(playTimer);
  playTimer = setTimeout(() => {
    const c = currentSong();
    if (c && c.id === s.id && !audio.paused) { playCounted = s.id; api("/api/played", { id: s.id, secs: Math.round(audio.duration || 0) }).catch(() => {}); }
  }, 20000);
});
function loadCurrent() {
  if (xf.on && !xf.starting) endFade();
  playCounted = null;
  const s = currentSong();
  if (!s) return;
  audio.src = "/media/" + encodeURIComponent(s.id);
  audio.play().catch(() => {});
  renderPlayer();
  renderLib();
}
function togglePlay() {
  if (!audio.src) { const l = filteredSongs(); if (l.length) playList(l, 0); return; }
  audio.paused ? audio.play() : audio.pause();
}
function next(auto = false) {
  if (!S.pl.cur) return;
  if (auto && S.pl.repeat === "one") { audio.currentTime = 0; audio.play(); return; }
  if (!S.pl.next.length) {
    if (S.pl.repeat !== "all" && auto) { renderPlayer(); return; }
    S.pl.next = (S.pl.shuffle ? shuffled(S.pl.list) : S.pl.list.slice()).map((id) => ({ id }));
    if (!S.pl.next.length) return;
  }
  (S.pl.history = S.pl.history || []).push(S.pl.cur);
  const it = S.pl.next.shift();
  S.pl.cur = it.id;
  if (!it.q) S.pl.anchor = it.id;
  loadCurrent();
}
function prev() {
  if (audio.currentTime > 3 || !S.pl.cur) { audio.currentTime = 0; return; }
  let id = S.pl.history && S.pl.history.pop();
  if (!id) { // nothing played before: the previous song of the list
    const L = S.pl.list, i = L.indexOf(S.pl.cur);
    id = L[(i - 1 + L.length) % Math.max(1, L.length)];
  }
  S.pl.next.unshift({ id: S.pl.cur });
  S.pl.cur = id;
  loadCurrent();
}
const fmt = (t) => (isFinite(t) && t > 0 ? Math.floor(t / 60) + ":" + String(Math.floor(t % 60)).padStart(2, "0") : "0:00");
function renderPlayer() {
  const s = currentSong();
  $("plTitle").textContent = s ? s.title : "לא מתנגן כלום";
  $("plArtist").textContent = s ? (s.artist || "") + (s.year ? " · " + s.year : "") : "בחר שיר מהספרייה";
  const cover = s ? "/cover/" + encodeURIComponent(s.id) : "";
  if ($("plCover").getAttribute("src") !== cover) {
    $("plCover").dataset.fb = "";
    $("plCover").dataset.vid = s?.videoId || "";
    $("plCover").style.visibility = "";
    $("plCover").setAttribute("src", cover);
  }
  setIcon($("plPlay"), audio.paused ? "play" : "pause");
  if ($("plTabCover").getAttribute("src") !== cover) $("plTabCover").setAttribute("src", cover);
  $("plTab").classList.toggle("playing", !!s && !audio.paused);
  setMarquee(s ? [s.title, s.artist, s.year].filter(Boolean).join("  ·  ") : "בחר שיר מהספרייה");
  if (npOpen()) renderNP();
  if (s && "mediaSession" in navigator) {
    navigator.mediaSession.metadata = new MediaMetadata({ title: s.title, artist: s.artist || "", album: s.year ? String(s.year) : "",
      artwork: [{ src: location.origin + cover, sizes: "600x600", type: "image/jpeg" }] });
  }
  document.title = s && !audio.paused ? `${s.title} · Rez ♪` : "Rez ♪";
  pushMedia();
}
// Long names start from their beginning and then scroll so the whole name can be read
let marqueeText = "";
function setMarquee(text) {
  const box = $("plLineBox"), span = $("plLine");
  if (text === marqueeText && box.dataset.w == box.clientWidth) return;
  marqueeText = text;
  box.dataset.w = box.clientWidth;
  span.textContent = text;
  const rtl = /^[^A-Za-z]*[֐-׿]/.test(text);
  box.dir = rtl ? "rtl" : "ltr";
  box.classList.remove("run");
  requestAnimationFrame(() => {
    const extra = span.scrollWidth - box.clientWidth;
    if (extra > 4) {
      box.style.setProperty("--dist", (rtl ? extra : -extra) + "px");
      box.style.setProperty("--dur", Math.max(6, extra / 35 + 4) + "s");
      box.classList.add("run");
    }
  });
}
addEventListener("resize", () => { marqueeText = ""; renderPlayer(); });

let lastPush = "";
function pushMedia() {
  if (!window.NiggunApp || !NiggunApp.media) return;
  const s = currentSong();
  if (!s) return;
  const info = { title: s.title, artist: s.artist || "", album: s.year ? String(s.year) : "", cover: "/cover/" + encodeURIComponent(s.id),
    playing: !audio.paused, pos: Math.round((audio.currentTime || 0) * 1000), dur: Math.round((audio.duration || 0) * 1000) };
  const key = JSON.stringify(info);
  if (key === lastPush) return;
  lastPush = key;
  NiggunApp.media(key);
}
// commands from the notification / lock screen / headset
window.niggunMedia = (cmd, arg) => {
  if (cmd === "play") { if (audio.src) audio.play(); else togglePlay(); }
  else if (cmd === "pause") audio.pause();
  else if (cmd === "next") next(false);
  else if (cmd === "prev") prev();
  else if (cmd === "seek" && audio.duration) audio.currentTime = arg / 1000;
};
function renderPlayerBtns() {
  $("plShuffle").classList.toggle("on", S.pl.shuffle);
  $("plRepeat").classList.toggle("on", S.pl.repeat !== "off");
  $("plRepeat").title = { off: "חזרה: כבויה", all: "חזרה על הרשימה", one: "חזרה על השיר" }[S.pl.repeat];
  $("plRepeat").style.position = "relative";
  $("plRepeat").dataset.one = S.pl.repeat === "one" ? "1" : "";
}
$("plPlay").onclick = togglePlay;
$("plNext").onclick = () => next(false);
$("plPrev").onclick = prev;
$("plShuffle").onclick = () => { S.pl.shuffle = !S.pl.shuffle; savePl(); rebuildNext(); queueChanged(); };
$("plRepeat").onclick = () => { S.pl.repeat = { off: "all", all: "one", one: "off" }[S.pl.repeat]; savePl(); toast($("plRepeat").title); };
audio.addEventListener("play", () => { renderPlayer(); updatePlayingMarks(); });
audio.addEventListener("pause", () => { renderPlayer(); updatePlayingMarks(); });
audio.addEventListener("ended", () => next(true));
audio.addEventListener("loadedmetadata", () => pushMedia());
audio.addEventListener("seeked", () => pushMedia());
audio.addEventListener("error", () => { if (audio.src) { toast("לא הצלחתי לנגן את הקובץ – עובר לשיר הבא", "bad"); setTimeout(() => next(true), 1200); } });
let seeking = false;
function updateSeek() {
  const d = audio.duration || 0, t = audio.currentTime || 0;
  for (const [range, cur, dur] of [["plSeek", "plCur", "plDur"], ["npSeek", "npCur", "npDur"]]) {
    $(dur).textContent = fmt(d);
    if (seeking === range) continue;
    $(cur).textContent = fmt(t);
    const v = d ? Math.round((t / d) * 1000) : 0;
    $(range).value = v;
    $(range).style.setProperty("--p", v / 10 + "%");
  }
}
audio.addEventListener("timeupdate", updateSeek);
audio.addEventListener("durationchange", updateSeek);
for (const [range, cur] of [["plSeek", "plCur"], ["npSeek", "npCur"]]) {
  $(range).addEventListener("input", () => {
    seeking = range;
    $(range).style.setProperty("--p", $(range).value / 10 + "%");
    $(cur).textContent = fmt((($(range).value / 1000) * audio.duration) || 0);
  });
  $(range).addEventListener("change", () => {
    if (audio.duration) audio.currentTime = ($(range).value / 1000) * audio.duration;
    seeking = false;
    updateSeek();
  });
}
$("plVol").value = localStorage.getItem("vol") ?? 80;
audio.volume = $("plVol").value / 100;
$("plVol").addEventListener("input", () => { audio.volume = $("plVol").value / 100; audio.muted = false; localStorage.setItem("vol", $("plVol").value); setIcon($("plMute"), "volume"); });
$("plMute").onclick = () => { audio.muted = !audio.muted; setIcon($("plMute"), audio.muted ? "mute" : "volume"); };
function updatePlayingMarks() {
  const cur = currentSong();
  document.querySelectorAll("#libBody [data-idx]").forEach((el) => {
    const s = S.visible?.[+el.dataset.idx];
    const on = !!(cur && s && s.id === cur.id);
    el.classList.toggle("playing", on);
    const pb = el.querySelector(".play-ov");
    if (pb) pb.innerHTML = ic(on && !audio.paused ? "pause" : "play", 20);
  });
}
if ("mediaSession" in navigator) {
  navigator.mediaSession.setActionHandler("play", () => audio.play());
  navigator.mediaSession.setActionHandler("pause", () => audio.pause());
  navigator.mediaSession.setActionHandler("nexttrack", () => next(false));
  navigator.mediaSession.setActionHandler("previoustrack", prev);
}
document.addEventListener("keydown", (e) => {
  if (e.target.closest("input, textarea, select")) return;
  if (e.code === "Space") { e.preventDefault(); togglePlay(); }
  if (e.key === "Escape") { closeDialog(); $("menu").classList.remove("open"); closeNP(); }
});

/* ============================================================ FAVOURITES & PLAYLISTS */
const isFav = (s) => !!(s && S.lists.fav.has(s.id));
const playlistById = (pid) => S.lists.playlists.find((p) => p.id === pid);
function filterTitle(f) {
  if (f === "all") return "כל השירים";
  if (f === "recent") return "נוספו לאחרונה";
  if (f === "unclassified") return "לא מסווגים";
  if (f === "dups") return "כפילויות";
  if (f === "fav") return "❤️ מועדפים";
  if (f === "played") return "🕘 ניגנת לאחרונה";
  if (f === "top") return "🔥 הכי מושמעים";
  if (f === "wrapped") return "🏆 הסיכום שלי";
  if (f.startsWith("pl:")) return (playlistById(f.slice(3)) || { name: "פלייליסט" }).name;
  if (f.startsWith("decade:")) return decadeLabel(f.slice(7));
  if (f === "artists") return "🎤 אמנים";
  if (f.startsWith("mix:")) return (mixByKey(f) || { label: "מיקס" }).label;
  if (f.startsWith("artist:")) return "🎤 " + ((artistByKey(f.slice(7)) || {}).name || "אמן");
  return f.slice(6);
}
async function loadLists() {
  const d = await api("/api/lists");
  S.lists = { favorites: d.favorites, playlists: d.playlists, plays: d.plays, months: d.months || {}, listen: d.listen || {}, artistMerge: d.artistMerge || [],
    fav: new Set(d.favorites), version: d.version };
  if (S.filter.startsWith("pl:") && !playlistById(S.filter.slice(3))) S.filter = "all";
  renderLibSide();
  renderLib();
  if (npOpen()) renderNP();
}
async function toggleFav(s) {
  const on = !isFav(s);
  on ? S.lists.fav.add(s.id) : S.lists.fav.delete(s.id);
  S.lists.favorites = on ? [s.id, ...S.lists.favorites.filter((x) => x !== s.id)] : S.lists.favorites.filter((x) => x !== s.id);
  renderLib();
  if (npOpen()) renderNP();
  toast(on ? "❤️ נוסף למועדפים" : "הוסר מהמועדפים");
  await api("/api/lists/fav", { id: s.id, on });
}
async function plUpdate(pid, action, extra) {
  await api("/api/lists/update", Object.assign({ pid, action }, extra || {}));
  await loadLists();
}
function askName(title, value, okLabel) {
  return new Promise((resolve) => {
    openDialog(`<div class="d-head"><h2>${esc(title)}</h2></div>
      <input type="text" id="nameIn" maxlength="60" value="${esc(value || "")}" placeholder="למשל: נסיעות, ערב רגוע, אימון…">
      <div class="d-foot"><button class="btn primary" id="nameOk">${esc(okLabel)}</button><button class="btn" id="nameNo">ביטול</button></div>`);
    const inp = $("nameIn");
    setTimeout(() => inp.focus(), 50);
    const done = (v) => { closeDialog(); resolve(v); };
    $("nameOk").onclick = () => done(inp.value.trim() || null);
    $("nameNo").onclick = () => done(null);
    inp.onkeydown = (e) => { if (e.key === "Enter") done(inp.value.trim() || null); };
  });
}
async function newPlaylist(ids) {
  const name = await askName("פלייליסט חדש", "", "צור");
  if (!name) return null;
  const r = await api("/api/lists/create", { name, ids: ids || [] });
  await loadLists();
  toast(`🎶 הפלייליסט "${name}" נוצר`, "ok");
  return r.id;
}
function openAddToPlaylist(s) {
  const pls = S.lists.playlists;
  openDialog(`<div class="d-head"><h2>הוספה לפלייליסט</h2><button class="ib" id="aplX">${ic("x")}</button></div>
    <p class="muted" style="margin:0 0 10px">${esc(s.title)}${s.artist ? " · " + esc(s.artist) : ""}</p>
    <div class="apl-list">${pls.map((p) => `<button class="apl-row ${p.songs.includes(s.id) ? "in" : ""}" data-pid="${p.id}">
      <span class="ck">${ic("check", 14)}</span><span class="grow">${esc(p.name)}</span><span class="muted">${p.songs.length}</span></button>`).join("")
      || '<p class="muted">עוד אין פלייליסטים – צור את הראשון 👇</p>'}</div>
    <div class="d-foot"><button class="btn primary" id="aplNew">${ic("plus", 16)}פלייליסט חדש עם השיר</button><button class="btn" id="aplDone">סיום</button></div>`);
  $("aplX").onclick = $("aplDone").onclick = closeDialog;
  $("aplNew").onclick = async () => { closeDialog(); await newPlaylist([s.id]); };
  $("dialog").querySelectorAll(".apl-row").forEach((b) => (b.onclick = async () => {
    const inIt = b.classList.toggle("in");
    await plUpdate(b.dataset.pid, inIt ? "add" : "remove", { ids: [s.id] });
    toast(inIt ? "נוסף לפלייליסט" : "הוסר מהפלייליסט");
  }));
}
$("btnNewPl").onclick = async () => {
  const pid = await newPlaylist([]);
  if (pid) { S.filter = "pl:" + pid; markSide(); renderLib(); }
};
$("btnPlRename").onclick = async () => {
  const p = playlistById(S.filter.slice(3));
  const name = p && (await askName("שינוי שם", p.name, "שמור"));
  if (name) plUpdate(p.id, "rename", { name });
};
$("btnPlDelete").onclick = async () => {
  const p = playlistById(S.filter.slice(3));
  if (!p || !(await confirmBox("מחיקת פלייליסט", `הפלייליסט <b>${esc(p.name)}</b> יימחק. השירים עצמם נשארים בספרייה.`, "מחק", true))) return;
  S.filter = "all";
  await plUpdate(p.id, "delete");
  markSide();
};

/* ============================================================ LYRICS (Now Playing) */
const L = { on: localStorage.getItem("npLyrics") === "1", id: null, data: null, idx: -1 };
function applyLyricsMode() {
  $("np").classList.toggle("lyrics-on", L.on);
  $("npLyr").classList.toggle("on", L.on);
  if (L.on) loadLyrics();
}
async function loadLyrics() {
  const s = currentSong();
  if (!s) return;
  if (L.id === s.id && L.data) return renderLyrics();
  L.id = s.id;
  L.data = null;
  L.idx = -1;
  $("npLyrics").innerHTML = '<div class="ly-msg">טוען מילים…</div>';
  const d = await api("/api/lyrics/" + encodeURIComponent(s.id) + "?d=" + Math.round(audio.duration || 0)).catch(() => ({ ok: false }));
  if (L.id !== s.id) return;
  L.data = d;
  renderLyrics();
}
function renderLyrics() {
  const d = L.data, box = $("npLyrics");
  box.classList.remove("plain");
  if (!d || !d.ok) box.innerHTML = '<div class="ly-msg">לא הצלחתי לטעון מילים כרגע 📡</div>';
  else if (d.instrumental) box.innerHTML = '<div class="ly-msg">🎻 קטע אינסטרומנטלי – בלי מילים</div>';
  else if (d.synced && d.synced.length) box.innerHTML = d.synced.map((l, i) => `<p data-t="${l[0]}">${esc(l[1] || "♪")}</p>`).join("");
  else if (d.plain) { box.classList.add("plain"); box.innerHTML = d.plain.split("\n").map((l) => `<p>${esc(l) || "&nbsp;"}</p>`).join(""); }
  else box.innerHTML = '<div class="ly-msg">לא נמצאו מילים לשיר הזה 🤷</div>';
  L.idx = -1;
  syncLyrics(true);
}
function syncLyrics(force) {
  const d = L.data;
  if (!L.on || !npOpen() || !d || !d.synced || !d.synced.length) return;
  const t = audio.currentTime + 0.3;
  let i = -1;
  for (let k = 0; k < d.synced.length && d.synced[k][0] <= t; k++) i = k;
  if (i === L.idx && !force) return;
  L.idx = i;
  const ps = $("npLyrics").querySelectorAll("p");
  ps.forEach((p, k) => p.classList.toggle("on", k === i));
  const target = ps[Math.max(0, i)];
  if (target) target.scrollIntoView({ block: "center", behavior: force ? "auto" : "smooth" });
}
audio.addEventListener("timeupdate", () => syncLyrics(false));
$("npLyrics").addEventListener("click", (e) => {
  const p = e.target.closest("p[data-t]");
  if (p) { audio.currentTime = +p.dataset.t; if (audio.paused) audio.play(); }
});
$("npLyr").onclick = () => { L.on = !L.on; localStorage.setItem("npLyrics", L.on ? "1" : "0"); applyLyricsMode(); };
$("npHeart").onclick = () => { const s = currentSong(); if (s) toggleFav(s); };

/* ============================================================ SONG SEARCH */
const F = { timer: 0, seq: 0, results: [], added: new Set(), prev: new Audio(), prevId: null };
$("findQ").addEventListener("input", () => {
  clearTimeout(F.timer);
  F.timer = setTimeout(runFind, 450);
});
$("findQ").addEventListener("keydown", (e) => { if (e.key === "Enter") { clearTimeout(F.timer); runFind(); e.target.blur(); } });
async function runFind() {
  const q = $("findQ").value.trim();
  if (q.length < 2) { $("findRes").innerHTML = ""; return; }
  const seq = ++F.seq;
  $("findRes").innerHTML = '<div class="muted find-hint">מחפש…</div>';
  const r = await api("/api/find?q=" + encodeURIComponent(q)).catch(() => ({ ok: false, results: [] }));
  if (seq !== F.seq) return;
  F.results = r.results || [];
  F.corrected = r.corrected || "";
  renderFind(r.ok ? "" : r.error);
}
function renderFind(err) {
  const box = $("findRes");
  if (err) { box.innerHTML = `<div class="find-hint" style="color:var(--bad)">${esc(err)}</div>`; return; }
  if (!F.results.length) { box.innerHTML = '<div class="muted find-hint">לא נמצאו שירים. נסה לכתוב גם את שם האמן.</div>'; return; }
  const left = findLeft().length;
  box.innerHTML = (F.corrected ? `<div class="find-fix muted">מציג תוצאות עבור <b>${esc(F.corrected)}</b></div>` : "") + (left > 1 ? `<div class="find-all"><span class="muted">${F.results.length} שירים נמצאו</span>
      <button class="btn sm" id="findAll">${ic("download", 14)}הורד את כולם (${left})</button></div>` : "") + F.results.map((x, i) => {
    const state = x.have ? `<span class="badge" title="בספרייה">${ic("check", 13)}<span class="bl">בספרייה</span></span>`
      : F.added.has(x.id) ? `<span class="badge dec" title="נוסף">${ic("check", 13)}<span class="bl">נוסף</span></span>`
      : `<button class="btn sm primary dl-btn" data-add="${i}" title="הורד" aria-label="הורד">${ic("download", 14)}<span class="bl">הורד</span></button>`;
    return `<div class="find-row">
      <button class="find-art" data-prev="${i}" title="האזנה לקטע">${x.art ? `<img src="${esc(x.art)}" alt="" loading="lazy">` : ""}
        <span class="find-play">${ic(F.prevId === x.id && !F.prev.paused ? "pause" : "play", 16)}</span></button>
      <div class="info"><div class="t">${esc(x.title)}</div><div class="s">${esc([x.artist, x.year, x.duration ? fmt(x.duration) : ""].filter(Boolean).join(" · "))}</div></div>
      ${state}</div>`;
  }).join("");
}
// results that are not in the library and were not added yet
const findLeft = () => F.results.filter((x) => !x.have && !F.added.has(x.id));
const findEntry = (x) => { const name = x.artist + " - " + x.title; return { query: name, title: name, match: { artist: x.artist, track: x.title, duration: x.duration } }; };
$("findRes").addEventListener("click", async (e) => {
  if (e.target.closest("#findAll")) {
    const list = findLeft();
    if (!list.length) return;
    if (!(await confirmBox("הורדת כל התוצאות", `${list.length} שירים יתווספו לרשימת ההורדות. אפשר להסיר כל שיר מהרשימה בלחיצה על ✕.`, `הורד ${list.length} שירים`))) return;
    await api("/api/queue/add", { entries: list.map(findEntry) });
    list.forEach((x) => F.added.add(x.id));
    renderFind();
    if (!S.st || !S.st.running) await api("/api/queue/start", {});
    toast(`${list.length} שירים נוספו ומתחילים לרדת`, "ok");
    poll0();
    return;
  }
  const pv = e.target.closest("[data-prev]"), add = e.target.closest("[data-add]");
  if (pv) {
    const x = F.results[+pv.dataset.prev];
    if (!x.preview) return toast("אין קטע להאזנה לשיר הזה");
    if (F.prevId === x.id && !F.prev.paused) { F.prev.pause(); }
    else { if (!audio.paused) audio.pause(); F.prev.src = x.preview; F.prevId = x.id; F.prev.play().catch(() => {}); }
    renderFind();
  }
  if (add) {
    const x = F.results[+add.dataset.add];
    await api("/api/queue/add", { entries: [findEntry(x)] });
    F.added.add(x.id);
    renderFind();
    if (!S.st || !S.st.running) await api("/api/queue/start", {});
    toast(`"${x.title}" נוסף ומתחיל לרדת`, "ok");
    poll0();
  }
});
F.prev.addEventListener("ended", () => { F.prevId = null; renderFind(); });
F.prev.addEventListener("pause", () => renderFind());

/* ============================================================ PC LIBRARY (pick songs to copy) */
/* ------------------------------------------------------------ copy to a USB stick (PC) */
// Pick any mix of decades, genres, artists and playlists; Rez copies just those songs,
// in folders, to the stick. Nothing in the library changes.
function exportGroups() {
  const songs = S.songs, have = new Set(songs.map((x) => x.id)), byId = Object.fromEntries(songs.map((x) => [x.id, x]));
  const g = [];
  const favs = S.lists.favorites.filter((id) => have.has(id));
  const lists = [];
  if (favs.length) lists.push({ key: "fav", label: "❤️ מועדפים", folder: "מועדפים", ids: favs });
  S.lists.playlists.forEach((p) => { const ids = p.songs.filter((id) => have.has(id)); if (ids.length) lists.push({ key: "pl:" + p.id, label: "🎶 " + p.name, folder: p.name, ids }); });
  if (lists.length) g.push({ title: "פלייליסטים", items: lists });
  const dec = {}, gen = {};
  songs.forEach((s) => { if (s.decade) (dec[s.decade] = dec[s.decade] || []).push(s.id); if (s.genre) (gen[s.genre] = gen[s.genre] || []).push(s.id); });
  const decs = DECADE_ORDER.filter((d) => dec[d]).concat(Object.keys(dec).filter((d) => !DECADE_ORDER.includes(d)));
  if (decs.length) g.push({ title: "עשורים", items: decs.map((d) => ({ key: "decade:" + d, label: decadeLabel(d).replace("שנות ה-", ""), folder: decadeLabel(d), ids: dec[d] })) });
  const gens = Object.keys(gen).sort((a, b) => gen[b].length - gen[a].length);
  if (gens.length) g.push({ title: "ז'אנרים", items: gens.map((x) => ({ key: "genre:" + x, label: x, folder: x, ids: gen[x] })) });
  const arts = artistIndex();
  if (arts.length) g.push({ title: "אמנים", artists: true, items: arts.map((a) => ({ key: "artist:" + a.key, label: a.name, folder: a.name, ids: a.songs.map((x) => x.id) })) });
  return { groups: g, byId };
}
async function openExport() {
  const E = (S.exp = S.exp || { sel: [], layout: "groups", dest: "", q: "" });
  const { groups, byId } = exportGroups();
  const items = Object.fromEntries(groups.flatMap((g) => g.items).map((x) => [x.key, x]));
  E.sel = E.sel.filter((k) => items[k]);
  openDialog(`<div class="d-head"><h2>העתקה לדיסק און קי</h2><button class="ib" id="exX">${ic("x")}</button></div>
    <div id="exBody" class="ex-body"></div>`);
  $("dialog").classList.add("big");
  $("exX").onclick = () => { clearInterval(E.timer); closeDialog(); };
  const drives = (await api("/api/export/drives", {}).catch(() => ({ drives: [] }))).drives || [];
  if (!E.dest && drives.length && drives[0].removable) E.dest = drives[0].path;
  // which songs go where: each song once, in the folder of the first choice it belongs to
  const plan = () => {
    const seen = new Set(), out = [];
    E.sel.forEach((k) => items[k].ids.forEach((id) => {
      if (seen.has(id) || !byId[id]) return;
      seen.add(id);
      const s = byId[id];
      const folder = E.layout === "groups" ? items[k].folder : E.layout === "artist" ? (artistNames(s)[0] || "אמן לא ידוע") : "";
      out.push({ id, folder, size: s.size || 0 });
    }));
    return out;
  };
  const render = () => {
    const st = S.st.export || {};
    if (st.running || (st.finished && E.started)) return renderProgress();
    const p = plan(), size = p.reduce((a, x) => a + x.size, 0);
    const drv = drives.find((d) => d.path === E.dest);
    const q = E.q.trim().toLowerCase();
    $("exBody").innerHTML = `
      <div class="ex-step"><b>1. מה להעתיק?</b> <span class="muted">אפשר לבחור כמה שרוצים – למשל 70, 80 ומזרחית</span></div>
      <div class="ex-groups">${groups.map((g) => `<div class="ex-g"><div class="ex-gt">${esc(g.title)}</div>
        ${g.artists ? `<input class="ex-q" id="exQ" placeholder="חיפוש אמן…" value="${esc(E.q)}">` : ""}
        <div class="ex-chips">${g.items.filter((x) => !g.artists || !q || x.label.toLowerCase().includes(q)).slice(0, g.artists && !q ? 40 : 400)
          .map((x) => `<button class="fchip ${E.sel.includes(x.key) ? "on" : ""}" data-k="${esc(x.key)}">${esc(x.label)} <span class="ex-n">${x.ids.length}</span></button>`).join("")}</div></div>`).join("")}</div>
      <div class="ex-sum">${p.length ? `נבחרו <b>${p.length}</b> שירים · <b>${mb(size)}</b>` : "עוד לא נבחר כלום"}
        ${E.sel.length ? `<button class="btn sm" id="exClear">נקה בחירה</button>` : ""}</div>
      <div class="ex-step"><b>2. איך לסדר בתיקיות?</b></div>
      <div class="theme-seg ex-layout">
        <button data-l="groups" class="${E.layout === "groups" ? "on" : ""}">תיקייה לכל בחירה</button>
        <button data-l="artist" class="${E.layout === "artist" ? "on" : ""}">תיקייה לכל אמן</button>
        <button data-l="flat" class="${E.layout === "flat" ? "on" : ""}">הכל ביחד</button></div>
      <div class="muted ex-hint">${E.layout === "groups" ? 'למשל "שנות ה-70", "מזרחית". שיר שמתאים לכמה בחירות מועתק פעם אחת, לתיקייה של הבחירה הראשונה.' : E.layout === "artist" ? "כל אמן בתיקייה משלו." : "כל השירים ישר בתיקייה שבחרת."}</div>
      <div class="ex-step"><b>3. לאן?</b></div>
      <div class="ex-drives">${drives.map((d) => `<button class="ex-drive ${E.dest === d.path ? "on" : ""}" data-d="${esc(d.path)}">
          <span data-i="${d.removable ? "external" : "folder"}"></span><span><b>${esc(d.label || (d.removable ? "דיסק און קי" : "כונן"))} (${d.letter}:)</b>
          <small>${mb(d.free)} פנויים מתוך ${mb(d.total)}</small></span></button>`).join("")}
        <button class="ex-drive ${E.dest && !drv ? "on" : ""}" id="exPick"><span data-i="folder"></span><span><b>${E.dest && !drv ? esc(E.dest) : "תיקייה אחרת…"}</b><small>בחירה מהמחשב</small></span></button></div>
      ${!drives.some((d) => d.removable) ? '<div class="muted ex-hint">לא מצאתי דיסק און קי מחובר. חבר אותו ולחץ <a href="#" id="exRefresh">רענן</a>.</div>' : ""}
      ${drv && size > drv.free ? `<div class="ex-hint" style="color:var(--bad)">אין מספיק מקום בכונן: צריך ${mb(size)} ופנויים ${mb(drv.free)}</div>` : ""}
      <div class="d-foot"><button class="btn primary" id="exGo" ${p.length && E.dest && !(drv && size > drv.free) ? "" : "disabled"}>${ic("external", 16)}העתק ${p.length || ""} שירים</button></div>`;
    paintIcons($("exBody"));
    $("exBody").querySelectorAll(".ex-chips .fchip").forEach((b) => (b.onclick = () => {
      const k = b.dataset.k;
      E.sel = E.sel.includes(k) ? E.sel.filter((x) => x !== k) : E.sel.concat(k);
      render();
    }));
    if ($("exQ")) $("exQ").oninput = (e) => { E.q = e.target.value; const pos = e.target.selectionStart; render(); $("exQ").focus(); $("exQ").setSelectionRange(pos, pos); };
    if ($("exClear")) $("exClear").onclick = () => { E.sel = []; render(); };
    $("exBody").querySelectorAll(".ex-layout button").forEach((b) => (b.onclick = () => { E.layout = b.dataset.l; render(); }));
    $("exBody").querySelectorAll("[data-d]").forEach((b) => (b.onclick = () => { E.dest = b.dataset.d; render(); }));
    $("exPick").onclick = async () => { const r = await api("/api/export/pick", { initial: E.dest }); if (r.path) { E.dest = r.path; render(); } };
    if ($("exRefresh")) $("exRefresh").onclick = (e) => { e.preventDefault(); openExport(); };
    $("exGo").onclick = async () => {
      const r = await api("/api/export/start", { items: plan().map(({ id, folder }) => ({ id, folder })), dest: E.dest });
      if (!r.ok) return toast(r.error || "ההעתקה נכשלה", "bad");
      E.started = true;
      S.st = await api("/api/state");
      render();
    };
  };
  const renderProgress = () => {
    const st = S.st.export || {};
    const pct = st.totalBytes ? Math.round((st.bytes * 100) / st.totalBytes) : 0;
    const n = st.copied + st.skipped + st.failed;
    $("exBody").innerHTML = st.running
      ? `<div class="ex-prog"><h3>מעתיק ${Math.min(n + 1, st.total)} מתוך ${st.total}…</h3><div class="bar"><div class="fill" style="width:${pct}%"></div></div>
          <div class="muted">${esc(st.current || "")}</div><div class="muted">${mb(st.bytes)} מתוך ${mb(st.totalBytes)} · אל תנתק את הדיסק און קי</div>
          <div class="d-foot"><button class="btn" id="exStop">עצור</button></div></div>`
      : `<div class="ex-prog"><h3>${st.failed ? "⚠️ ההעתקה הסתיימה עם שגיאות" : "✅ ההעתקה הסתיימה"}</h3>
          <p>הועתקו <b>${st.copied}</b> שירים${st.skipped ? ` · ${st.skipped} כבר היו שם` : ""}${st.failed ? ` · <span style="color:var(--bad)">${st.failed} נכשלו</span>` : ""} ל-<span dir="ltr">${esc(st.dest)}</span></p>
          ${st.failed && st.error ? `<p class="muted" style="font-size:12px">${esc(st.error)}</p>` : ""}
          <p class="muted">אפשר לנתק את הדיסק און קי (מומלץ דרך "הוצאה בטוחה" של Windows).</p>
          <div class="d-foot"><button class="btn primary" id="exOpen">${ic("folder", 16)}פתח את התיקייה</button><button class="btn" id="exAgain">העתקה נוספת</button></div></div>`;
    paintIcons($("exBody"));
    if ($("exStop")) $("exStop").onclick = () => api("/api/export/stop", {});
    if ($("exOpen")) $("exOpen").onclick = () => api("/api/export/open", {});
    if ($("exAgain")) $("exAgain").onclick = () => { E.started = false; render(); };
  };
  clearInterval(E.timer);
  E.timer = setInterval(async () => {
    if (!$("exBody")) return clearInterval(E.timer);
    const st = S.st.export || {};
    if (!st.running) return;
    S.st = await api("/api/state");
    render();
  }, 700);
  render();
}
$("btnUsb").onclick = () => openExport();

async function openPcLibrary() {
  openDialog(`<div class="d-head"><h2>הספרייה של המחשב</h2><button class="ib" id="pcX">${ic("x")}</button></div>
    <div id="pcBody"><p class="muted">טוען את רשימת השירים מהמחשב…</p></div>`);
  $("dialog").classList.add("big");
  $("pcX").onclick = closeDialog;
  const r = await api("/api/pc/library").catch(() => ({ ok: false, error: "שגיאה" }));
  if (!$("pcBody")) return;
  if (!r.ok) {
    $("pcBody").innerHTML = `<p style="color:var(--bad);line-height:1.6">${esc(r.error)}</p>
      <label class="field-label">קוד העדכון (מופיע בהגדרות של Rez במחשב)</label>
      <input type="text" id="pcCode" inputmode="numeric" placeholder="6 ספרות" style="direction:ltr;text-align:center;letter-spacing:4px">
      <div class="d-foot"><button class="btn primary" id="pcRetry">נסה שוב</button></div>`;
    $("pcRetry").onclick = async () => {
      if ($("pcCode").value.trim()) await api("/api/update/check", { code: $("pcCode").value.trim() });
      openPcLibrary();
    };
    return;
  }
  S.pc = { songs: r.songs, playlists: r.playlists || [], mk: new Set(), sel: new Set(), filter: "all", q: "" };
  renderPc();
}
function pcFiltered() {
  const { songs, filter, q } = S.pc;
  if (filter.startsWith("pl:")) {  // a playlist keeps its own order
    const byId = new Map(songs.map((x) => [x.id, x]));
    const pl = S.pc.playlists[+filter.slice(3)];
    return searchFilter(pl ? pl.songs.map((id) => byId.get(id)).filter(Boolean) : [], q, (x) => [x.title || x.file, x.artist, x.genre, x.year].join(" "));
  }
  const list = songs.filter((x) => filter === "all" || (filter.startsWith("decade:") ? (x.decade || "") === filter.slice(7) : (x.genre || "") === filter.slice(6)))
    .sort((a, b) => (a.artist || "~").localeCompare(b.artist || "~", "he") || (a.title || "").localeCompare(b.title || "", "he"));
  return searchFilter(list, q, (x) => [x.title || x.file, x.artist, x.genre, x.year].join(" "));
}
function renderPc() {
  const P = S.pc, all = P.songs;
  const dec = {}, gen = {};
  all.forEach((x) => { if (x.decade) dec[x.decade] = (dec[x.decade] || 0) + 1; if (x.genre) gen[x.genre] = (gen[x.genre] || 0) + 1; });
  const chip = (f, l, n) => `<button class="fchip ${P.filter === f ? "on" : ""}" data-pf="${esc(f)}">${esc(l)}${n ? " · " + n : ""}</button>`;
  const list = pcFiltered();
  const missing = list.filter((x) => !x.have);
  const allSel = missing.length > 0 && missing.every((x) => P.sel.has(x.id));
  const selSongs = all.filter((x) => P.sel.has(x.id));
  const size = selSongs.reduce((a, x) => a + (x.size || 0), 0);
  $("pcBody").innerHTML = `
    <p class="muted" style="margin:0 0 10px;font-size:12.5px">${all.length} שירים במחשב · ${all.filter((x) => x.have).length} כבר בטלפון. בחר שירים או קטגוריה שלמה להעתקה.</p>
    <div class="pc-chips">${chip("all", "הכל", all.length)}${P.playlists.map((pl, i) => chip("pl:" + i, "🎶 " + pl.name, pl.songs.length)).join("")}${DECADE_ORDER.filter((d) => dec[d]).map((d) => chip("decade:" + d, decadeLabel(d).replace("שנות ה-", ""), dec[d])).join("")}${Object.keys(gen).sort((a, b) => gen[b] - gen[a]).map((g) => chip("genre:" + g, g, gen[g])).join("")}</div>
    <div class="search" style="width:100%;margin:8px 0"><span>${ic("search", 16)}</span><input id="pcQ" placeholder="חיפוש שיר או אמן…" value="${esc(P.q)}">${micBtn("pcQ")}</div>
    ${P.filter.startsWith("pl:") ? `<label class="pc-all pc-mk"><input type="checkbox" id="pcMk" ${P.mk.has(+P.filter.slice(3)) ? "checked" : ""}>
      ליצור בטלפון את הפלייליסט "${esc(P.playlists[+P.filter.slice(3)].name)}"</label>` : ""}
    <label class="pc-all"><input type="checkbox" id="pcAll" ${allSel ? "checked" : ""} ${missing.length ? "" : "disabled"}>
      בחר את כל ${missing.length} השירים החסרים ${P.filter === "all" ? "" : "בקטגוריה הזו"}</label>
    <div class="pc-list">${list.map((x) => `<div class="pc-row ${x.have ? "have" : ""} ${P.sel.has(x.id) ? "sel" : ""}" data-pid="${esc(x.id)}">
        <span class="ck">${ic("check", 14)}</span><img loading="lazy" src="/api/pc/cover/${encodeURIComponent(x.id)}" alt="">
        <div class="info"><div class="t">${esc(x.title || x.file)}</div><div class="s">${esc([x.artist, x.year, x.genre].filter(Boolean).join(" · "))}</div></div>
        ${x.have ? '<span class="badge">כבר בטלפון</span>' : ""}</div>`).join("") || '<p class="muted">אין שירים בסינון הזה</p>'}</div>
    <div class="pc-foot"><span>${selSongs.length ? `נבחרו <b>${selSongs.length}</b> שירים · ${mb(size)}` : "לא נבחרו שירים"}${P.mk.size ? ` · ${P.mk.size === 1 ? "פלייליסט אחד" : P.mk.size + " פלייליסטים"}` : ""}</span>
      <button class="btn primary" id="pcCopy" ${selSongs.length || P.mk.size ? "" : "disabled"}>${ic("download", 16)}${selSongs.length || !P.mk.size ? "העתק לטלפון" : "צור את הפלייליסט"}</button></div>`;
  $("pcBody").querySelectorAll("[data-pf]").forEach((b) => (b.onclick = () => {
    P.filter = b.dataset.pf;
    if (P.filter.startsWith("pl:") && !P.seen?.has(P.filter)) {
      // the first tap on a playlist picks all of it: its missing songs, and the playlist itself
      (P.seen = P.seen || new Set()).add(P.filter);
      P.mk.add(+P.filter.slice(3));
      pcFiltered().filter((x) => !x.have).forEach((x) => P.sel.add(x.id));
    }
    renderPc();
  }));
  if ($("pcMk")) $("pcMk").onchange = (e) => { const i = +P.filter.slice(3); e.target.checked ? P.mk.add(i) : P.mk.delete(i); renderPc(); };
  $("pcQ").oninput = (e) => { P.q = e.target.value; const pos = e.target.selectionStart; renderPc(); $("pcQ").focus(); $("pcQ").setSelectionRange(pos, pos); };
  $("pcAll").onchange = (e) => { missing.forEach((x) => (e.target.checked ? P.sel.add(x.id) : P.sel.delete(x.id))); renderPc(); };
  $("pcBody").querySelector(".pc-list").onclick = (e) => {
    const row = e.target.closest(".pc-row");
    if (!row || row.classList.contains("have")) return;
    const id = row.dataset.pid;
    P.sel.has(id) ? P.sel.delete(id) : P.sel.add(id);
    const keep = $("pcBody").querySelector(".pc-list").scrollTop;
    renderPc();
    $("pcBody").querySelector(".pc-list").scrollTop = keep;
  };
  $("pcCopy").onclick = async () => {
    await api("/api/sync/start", { ids: [...P.sel], playlists: [...P.mk].map((i) => P.playlists[i]) });
    closeDialog();
    setTab("library");
    toast(P.sel.size ? `מעתיק ${P.sel.size} שירים מהמחשב…` : "יוצר את הפלייליסט…");
    if (!P.sel.size) setTimeout(() => loadLists().then(() => toast("הפלייליסט מוכן בספרייה", "ok")), 2500);
  };
}

/* ============================================================ MY SUMMARY */
// The year in Rez: what you played most, your artists, your decade. Built from the listening history.
const MONTHS_HE = ["ינו׳", "פבר׳", "מרץ", "אפר׳", "מאי", "יוני", "יולי", "אוג׳", "ספט׳", "אוק׳", "נוב׳", "דצמ׳"];
const MONTHS_FULL = ["ינואר", "פברואר", "מרץ", "אפריל", "מאי", "יוני", "יולי", "אוגוסט", "ספטמבר", "אוקטובר", "נובמבר", "דצמבר"];
const wrappedYears = () => [...new Set(Object.keys(S.lists.months || {}).map((k) => k.slice(0, 4)))].sort().reverse();
function wrappedData(period) {
  const byId = new Map(S.songs.map((x) => [x.id, x]));
  const counts = new Map(), months = Array(12).fill(0);
  let secs = 0;
  if (period === "all") Object.entries(S.lists.plays || {}).forEach(([id, p]) => counts.set(id, p.count));
  else Object.entries(S.lists.months || {}).forEach(([ym, m]) => {
    if (!ym.startsWith(period + "-")) return;
    Object.entries(m).forEach(([id, n]) => { counts.set(id, (counts.get(id) || 0) + n); if (byId.has(id)) months[+ym.slice(5) - 1] += n; });
    secs += (S.lists.listen || {})[ym] || 0;
  });
  const songs = [...counts].filter(([id]) => byId.has(id)).map(([id, n]) => ({ s: byId.get(id), n })).sort((a, b) => b.n - a.n);
  const total = songs.reduce((a, x) => a + x.n, 0);
  const tally = (keyOf) => {
    const m = new Map();
    songs.forEach(({ s, n }) => { const k = keyOf(s); if (k) m.set(k, (m.get(k) || 0) + n); });
    return [...m].sort((a, b) => b[1] - a[1]);
  };
  return { songs, total, secs, months, artists: tally((x) => artistNames(x)[0]), decades: tally((x) => x.decade), genres: tally((x) => x.genre) };
}
function renderWrapped() {
  const body = $("libBody");
  $("libActions").style.display = "none";
  S.visible = null;
  const years = wrappedYears(), thisYear = String(new Date().getFullYear());
  if (!S.wrPeriod) S.wrPeriod = wrappedData(thisYear).total >= 30 ? thisYear : "all";  // the year, once it has enough in it
  const period = S.wrPeriod, d = wrappedData(period);
  $("libMeta").textContent = period === "all" ? "מאז שהתחלת" : "שנת " + period;
  const chips = `<div class="wr-chips">${[["all", "מאז ההתחלה"]].concat(years.map((y) => [y, "שנת " + y]))
    .map(([k, l]) => `<button class="fchip ${k === period ? "on" : ""}" data-wr="${k}">${l}</button>`).join("")}</div>`;
  if (!d.total) {
    body.innerHTML = chips + `<div class="empty"><div class="empty-ic" data-i="trophy"></div><h3>עוד אין מספיק האזנות</h3><p>כל שיר שמנגנים יותר מ-20 שניות נספר.<br>תחזור לכאן אחרי קצת מוזיקה 🎶</p></div>`;
    paintIcons(body);
    return bindWr();
  }
  const hours = d.secs / 3600, pct = (n) => Math.round((n * 100) / d.total) + "%";
  const top = d.songs.slice(0, 10), maxM = Math.max(...d.months, 1);
  const firstMonth = Object.keys(S.lists.months || {}).sort()[0];
  const artistRow = ([name, n], i) => {
    const a = artistByKey(artistKey(name)), s = a && (a.songs.find((x) => x.year) || a.songs[0]);
    return `<button class="wr-row" data-wa="${esc(artistKey(name))}"><span class="wr-n">${i + 1}</span><span class="wr-pic">${s ? coverImg(s) : ""}</span>
      <span class="info"><span class="t" dir="auto">${esc(name)}</span><span class="s">${pct(n)} מההאזנות</span></span><span class="wr-c">${n}</span></button>`;
  };
  body.innerHTML = chips + `<div class="wr">
    <div class="wr-hero"><div class="wr-kicker">${period === "all" ? "הסיכום שלי ב-Rez" : "השנה שלי ב-Rez · " + period}</div>
      <div class="wr-stats">
        <div><b>${d.total.toLocaleString("he-IL")}</b><span>השמעות</span></div>
        ${period !== "all" && d.secs ? `<div><b>${hours >= 10 ? Math.round(hours) : hours.toFixed(1)}</b><span>שעות האזנה</span></div>` : ""}
        <div><b>${d.songs.length}</b><span>שירים שונים</span></div>
        <div><b>${d.artists.length}</b><span>אמנים</span></div>
      </div>
      ${d.decades[0] ? `<div class="wr-fact">העשור שלך: <b>${esc(decadeLabel(d.decades[0][0]))}</b> (${pct(d.decades[0][1])} מההאזנות)${d.genres[0] ? ` · הז'אנר שלך: <b>${esc(d.genres[0][0])}</b>` : ""}</div>` : ""}
    </div>
    <div class="wr-grid">
      <div class="wr-card"><div class="wr-h"><h3>השירים שלך</h3><span class="grow"></span>
        <button class="btn sm primary" id="wrPlay">${ic("play", 14)}נגן</button><button class="btn sm" id="wrSave">${ic("plus", 14)}שמור כפלייליסט</button></div>
        ${top.map(({ s, n }, i) => `<button class="wr-row" data-wi="${i}"><span class="wr-n">${i + 1}</span><span class="wr-pic">${coverImg(s)}</span>
          <span class="info"><span class="t" dir="auto">${esc(s.title)}</span><span class="s" dir="auto">${esc(s.artist || "")}</span></span><span class="wr-c">${n}</span></button>`).join("")}</div>
      <div class="wr-card"><div class="wr-h"><h3>האמנים שלך</h3></div>${d.artists.slice(0, 8).map(artistRow).join("")}</div>
      ${period !== "all" ? `<div class="wr-card wr-wide"><div class="wr-h"><h3>לאורך השנה</h3></div>
        <div class="wr-bars">${d.months.map((n, i) => `<div class="wr-bar" title="${n} השמעות"><span style="height:${Math.round((n * 100) / maxM)}%"></span><small>${MONTHS_HE[i]}</small></div>`).join("")}</div></div>` : ""}
    </div>
    ${firstMonth ? `<p class="muted wr-note">הסיכום לפי שנים נאסף החל מ${MONTHS_FULL[+firstMonth.slice(5) - 1]} ${firstMonth.slice(0, 4)}.</p>` : ""}
  </div>`;
  bindWr(top.map((x) => x.s), period === "all" ? "הטופ שלי" : "הטופ של " + period);
}
function bindWr(top, label) {
  $("libBody").querySelectorAll("[data-wr]").forEach((b) => (b.onclick = () => { S.wrPeriod = b.dataset.wr; renderWrapped(); }));
  if (!top) return;
  $("wrPlay").onclick = () => playList(top, 0, label);
  $("wrSave").onclick = async () => {
    await api("/api/lists/create", { name: label, ids: top.map((x) => x.id) });
    await loadLists();
    toast(`נשמר הפלייליסט "${label}"`, "ok");
  };
  $("libBody").querySelectorAll("[data-wi]").forEach((r) => (r.onclick = () => playList(top, +r.dataset.wi, label)));
  $("libBody").querySelectorAll("[data-wa]").forEach((r) => (r.onclick = () => { S.filter = "artist:" + r.dataset.wa; markSide(); renderLib(); scrollLibTop(); }));
}

/* ============================================================ BACKUP AND RESTORE */
// Favourites, playlists, listening history and how the app looks. The server keeps a copy every day
// in the music folder; restoring only adds (nothing is deleted).
const UI_PREFS = ["theme", "xfade", "bigUi", "sort", "view", "npLyrics", "shuffle", "repeat", "vol"];
function postPrefs() {
  const prefs = {};
  UI_PREFS.forEach((k) => { const v = localStorage.getItem(k); if (v !== null) prefs[k] = v; });
  api("/api/prefs", { prefs }).catch(() => {});
}
document.addEventListener("visibilitychange", () => { if (document.hidden) postPrefs(); });
setTimeout(postPrefs, 5000);
const fmtWhen = (ms) => new Date(ms).toLocaleString("he-IL", { day: "numeric", month: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit" });
async function loadBackups() {
  const r = await api("/api/backup/list", {}).catch(() => ({ backups: [] }));
  const box = $("bkBox");
  if (!box) return;
  const list = r.backups || [], win = S.st.platform === "windows";
  const folder = (r.folder || "").split(/[\\/]/).pop();
  box.innerHTML = `<p class="muted" style="font-size:12.5px;line-height:1.6;margin:0 0 8px">המועדפים, הפלייליסטים, היסטוריית ההאזנה וההגדרות נשמרים לבד כל יום,
      בתיקייה <b>${esc(folder)}</b> שבתוך תיקיית השירים. במעבר ל${win ? "מחשב" : "טלפון"} חדש מעתיקים את הקובץ לאותה תיקייה שם ולוחצים <b>שחזר</b>.
      השחזור רק מוסיף – הוא לא מוחק כלום.</p>
    <div class="bk-acts"><button class="btn sm" id="bkMake">${ic("download", 14)}גבה עכשיו</button>
      ${win ? `<button class="btn sm" id="bkOpen">${ic("folder", 14)}פתח את התיקייה</button>` : ""}</div>
    ${list.length ? `<div class="bk-list">${list.slice(0, 5).map((b) => `<div class="bk-row"><div class="info"><b>${fmtWhen(b.created)}</b>
        <small>${b.auto ? "אוטומטי" : "ידני"}${b.from ? " · " + esc(b.from) : ""} · ${b.playlists} פלייליסטים · ${b.favorites} מועדפים</small></div>
        <button class="btn sm" data-bk="${esc(b.name)}">שחזר</button></div>`).join("")}</div>` : '<p class="muted" style="font-size:12.5px;margin:8px 0 0">עוד אין גיבויים.</p>'}`;
  $("bkMake").onclick = async () => {
    postPrefs();
    await sleep(300);
    const m = await api("/api/backup/make", {});
    toast(m.ok ? "הגיבוי נשמר" : m.error, m.ok ? "ok" : "bad");
    loadBackups();
  };
  if ($("bkOpen")) $("bkOpen").onclick = () => api("/api/backup/open", {});
  box.querySelectorAll("[data-bk]").forEach((b) => (b.onclick = async () => {
    const it = list.find((x) => x.name === b.dataset.bk);
    if (!(await confirmBox("שחזור מגיבוי", `הגיבוי מ-${esc(fmtWhen(it.created))} יתווסף למה שיש עכשיו: ${it.playlists} פלייליסטים, ${it.favorites} מועדפים והיסטוריית ההאזנה. שום דבר לא יימחק.`, "שחזר"))) return;
    const res = await api("/api/backup/restore", { name: it.name });
    if (!res.ok) return toast(res.error, "bad");
    Object.entries(res.prefs || {}).forEach(([k, v]) => { if (UI_PREFS.includes(k)) localStorage.setItem(k, v); });
    toast(`שוחזר: ${res.playlists} פלייליסטים חדשים, ${res.favorites} מועדפים חדשים`, "ok");
    setTimeout(() => location.reload(), 1500);
  }));
}

/* ============================================================ VOICE SEARCH */
// Phone: Google's speech dialog (app version 8 and up). PC: the browser's own speech recognition.
const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
const voiceNative = () => !!(window.NiggunApp && NiggunApp.voice);
const voiceOk = () => voiceNative() || (!!SpeechRec && !window.NiggunApp);
const micBtn = (target) => voiceOk() ? `<button class="mic-btn" data-mic="${target}" title="חיפוש קולי" aria-label="חיפוש קולי">${ic("mic", 18)}</button>` : "";
const VOICE = { target: null, rec: null };
function voiceInto(target) {
  if (VOICE.rec) { VOICE.rec.abort(); return; }
  VOICE.target = target;
  if (voiceNative()) return NiggunApp.voice();
  const r = new SpeechRec();
  r.lang = "he-IL";
  r.interimResults = true;
  VOICE.rec = r;
  micState(true);
  r.onresult = (e) => {
    const last = e.results[e.results.length - 1];
    voiceText([...e.results].map((x) => x[0].transcript).join(""), last.isFinal);
  };
  r.onerror = (e) => {
    if (e.error === "not-allowed" || e.error === "service-not-allowed") toast("צריך לאשר ל-Rez להשתמש במיקרופון", "bad");
    else if (e.error === "no-speech") toast("לא שמעתי כלום – נסה שוב");
    else if (e.error !== "aborted") toast("החיפוש הקולי לא זמין כרגע", "bad");
  };
  r.onend = () => { VOICE.rec = null; micState(false); };
  try { r.start(); toast("🎤 מקשיב… אמור שם של שיר או אמן"); } catch { VOICE.rec = null; micState(false); }
}
function voiceText(t, final) {
  const el = $(VOICE.target);
  t = (t || "").trim();
  if (!el || !t) return;
  el.value = t;
  el.dispatchEvent(new Event("input"));
  if (final && VOICE.target === "findQ") { clearTimeout(F.timer); runFind(); }
}
window.niggunVoice = (t) => voiceText(t, true);  // the phone app sends what it heard
function micState(on) { document.querySelectorAll(".mic-btn").forEach((b) => b.classList.toggle("on", on && b.dataset.mic === VOICE.target)); }
document.addEventListener("click", (e) => {
  const b = e.target.closest(".mic-btn");
  if (b) { e.preventDefault(); voiceInto(b.dataset.mic); }
});
document.querySelectorAll(".search input#libSearch, .search input#findQ").forEach((inp) => inp.insertAdjacentHTML("afterend", micBtn(inp.id)));

/* ============================================================ CAR MODE */
// Huge buttons and text for the car (or for anyone who wants it simple). Swipe left / right to change songs.
const carOpen = () => $("car").classList.contains("open");
let carLock = null;
function openCar() {
  if (!currentSong()) { const l = filteredSongs(); if (l.length) playList(l, 0); }
  $("car").classList.add("open");
  renderCar();
  try { navigator.wakeLock && navigator.wakeLock.request("screen").then((l) => (carLock = l)).catch(() => {}); } catch {}
}
function closeCar() {
  $("car").classList.remove("open");
  try { carLock && carLock.release(); } catch {}
  carLock = null;
}
function renderCar() {
  if (!carOpen()) return;
  const s = currentSong();
  $("carTitle").textContent = s ? s.title : "בחר שיר";
  $("carArtist").textContent = s ? s.artist || "" : "";
  const cover = s ? "/cover/" + encodeURIComponent(s.id) : "";
  const img = $("carArt");
  if (img.getAttribute("src") !== cover) { img.dataset.fb = ""; img.dataset.vid = s?.videoId || ""; img.style.visibility = ""; img.setAttribute("src", cover); }
  setIcon($("carPlay"), audio.paused ? "play" : "pause");
  $("carClock").textContent = new Date().toLocaleTimeString("he-IL", { hour: "2-digit", minute: "2-digit" });
}
$("npCar").onclick = () => { closeNP(); openCar(); };
$("carX").onclick = closeCar;
$("carPlay").onclick = togglePlay;
$("carNext").onclick = () => next(false);
$("carPrev").onclick = prev;
["play", "pause", "loadstart"].forEach((ev) => audio.addEventListener(ev, renderCar));
audio.addEventListener("timeupdate", () => { if (carOpen()) $("carFill").style.width = (audio.duration ? (audio.currentTime * 100) / audio.duration : 0) + "%"; });
setInterval(() => { if (carOpen()) renderCar(); }, 30000);
(() => {
  let x0 = null;
  $("carMid").addEventListener("pointerdown", (e) => (x0 = e.clientX));
  $("carMid").addEventListener("pointerup", (e) => {
    if (x0 === null) return;
    const dx = e.clientX - x0;
    x0 = null;
    if (Math.abs(dx) > 60) (dx < 0 ? next(false) : prev()); // right-to-left screen: swipe left = next
    else togglePlay();
  });
})();

/* ============================================================ CROSSFADE */
// The last seconds of a song fade out on a second player while the next song fades in.
const fadeAudio = new Audio();
const xfadeSecs = () => +(localStorage.getItem("xfade") || 0);
const xf = { on: false, starting: false, vol: 1, timer: null };
audio.addEventListener("timeupdate", () => {
  const X = xfadeSecs();
  if (!X || xf.on || audio.paused || document.hidden || !isFinite(audio.duration) || audio.duration < X * 3) return;
  if (S.pl.repeat === "one" || audio.duration - audio.currentTime > X) return;
  if (!S.pl.next.length && S.pl.repeat !== "all") return;
  xf.on = true;
  xf.vol = audio.volume;
  fadeAudio.src = audio.src;
  fadeAudio.currentTime = audio.currentTime;
  fadeAudio.volume = xf.vol;
  fadeAudio.play().catch(() => {});
  audio.volume = 0;
  xf.starting = true;
  next(true);
  xf.starting = false;
  const t0 = (xf.t0 = Date.now());
  xf.timer = setInterval(() => {
    const k = Math.min(1, (Date.now() - t0) / (X * 1000));
    fadeAudio.volume = xf.vol * (1 - k);
    audio.volume = xf.vol * k;
    if (k >= 1) endFade();
  }, 60);
});
function endFade() {
  clearInterval(xf.timer);
  fadeAudio.pause();
  fadeAudio.removeAttribute("src");
  if (xf.on) audio.volume = xf.vol;
  xf.on = false;
}
// the user paused during the fade (switching songs itself may report a pause right at the start)
audio.addEventListener("pause", () => { if (xf.on && audio.paused && Date.now() - xf.t0 > 800) endFade(); });

/* ============================================================ UP NEXT (queue) */
function openQueue() {
  openDialog(`<div class="d-head"><h2>הבא בתור</h2><button class="ib" id="unX">${ic("x")}</button></div>
    <div class="un-now" id="unNow"></div><div class="un-list" id="unList"></div>`);
  $("dialog").classList.add("big");
  $("unX").onclick = closeDialog;
  renderQueue();
}
function renderQueue() {
  const box = $("unList");
  if (!box) return;
  const byId = Object.fromEntries(S.songs.map((x) => [x.id, x]));
  const cur = currentSong();
  $("unNow").innerHTML = cur ? `<div class="muted" style="font-size:12px">מתנגן עכשיו · מתוך ${esc(S.pl.ctx || "הספרייה שלי")}</div>
    <div class="un-row now">${coverImg(cur)}<div class="info"><div class="t">${esc(cur.title)}</div><div class="s">${esc(cur.artist || "")}</div></div></div>` : "";
  const items = (S.pl.next || []).slice(0, 150);
  const queued = items.filter((x) => x.q).length;
  box.innerHTML = !items.length ? '<div class="muted" style="padding:14px 4px">אין שירים בהמשך הרשימה.</div>'
    : `<div class="un-head"><span class="muted">${S.pl.shuffle ? "בסדר אקראי · " : ""}${S.pl.next.length} שירים בהמשך</span>
        ${queued ? `<button class="btn sm" id="unClear">נקה את מה שהוספתי (${queued})</button>` : ""}</div>`
      + items.map((it, i) => { const s = byId[it.id]; return s ? `<div class="un-row ${it.q ? "queued" : ""}" data-i="${i}">
        <span class="un-grip" title="גרור כדי לשנות את הסדר">⋮⋮</span>${coverImg(s)}
        <div class="info"><div class="t">${esc(s.title)}${it.q ? ' <span class="badge dec">בתור</span>' : ""}</div><div class="s">${esc(s.artist || "")}</div></div>
        <button class="ib" data-qplay="${i}" title="נגן עכשיו">${ic("play", 16)}</button>
        <button class="ib" data-qdel="${i}" title="הסר">${ic("x", 16)}</button></div>` : ""; }).join("");
  if ($("unClear")) $("unClear").onclick = () => { S.pl.next = S.pl.next.filter((x) => !x.q); queueChanged(); };
}
document.addEventListener("click", (e) => {
  const del = e.target.closest("[data-qdel]"), pl = e.target.closest("[data-qplay]");
  if (del) { S.pl.next.splice(+del.dataset.qdel, 1); queueChanged(); }
  if (pl) { // jump to that song; the songs before it are skipped
    const i = +pl.dataset.qplay;
    (S.pl.history = S.pl.history || []).push(S.pl.cur);
    const it = S.pl.next[i];
    S.pl.next.splice(0, i + 1);
    S.pl.cur = it.id;
    if (!it.q) S.pl.anchor = it.id;
    loadCurrent();
    queueChanged();
  }
});
// drag a row by its grip to change the order
(() => {
  let drag = null;
  document.addEventListener("pointerdown", (e) => {
    const g = e.target.closest(".un-grip");
    if (!g) return;
    const row = g.closest(".un-row");
    e.preventDefault();
    g.setPointerCapture(e.pointerId);
    drag = { row, from: +row.dataset.i, y0: e.clientY, h: row.offsetHeight, to: +row.dataset.i };
    row.classList.add("drag");
  });
  document.addEventListener("pointermove", (e) => {
    if (!drag) return;
    const dy = e.clientY - drag.y0;
    drag.row.style.transform = `translateY(${dy}px)`;
    const n = Math.min(S.pl.next.length, 150) - 1;
    drag.to = Math.max(0, Math.min(n, drag.from + Math.round(dy / drag.h)));
    document.querySelectorAll("#unList .un-row").forEach((r) => {
      const i = +r.dataset.i;
      if (r === drag.row) return;
      const shift = drag.to > drag.from && i > drag.from && i <= drag.to ? -drag.h : drag.to < drag.from && i < drag.from && i >= drag.to ? drag.h : 0;
      r.style.transform = shift ? `translateY(${shift}px)` : "";
    });
    // keep the list scrolling while dragging near its edges
    const box = $("unList"), r = box.getBoundingClientRect();
    if (e.clientY < r.top + 30) box.scrollTop -= 8; else if (e.clientY > r.bottom - 30) box.scrollTop += 8;
  });
  const end = () => {
    if (!drag) return;
    const { from, to } = drag;
    drag = null;
    if (from !== to) {
      const [it] = S.pl.next.splice(from, 1);
      it.q = it.q || to < S.pl.next.filter((x) => x.q).length; // moved in among queued songs
      S.pl.next.splice(to, 0, it);
    }
    renderQueue();
    if (npOpen()) renderNP();
  };
  document.addEventListener("pointerup", end);
  document.addEventListener("pointercancel", end);
})();

/* ============================================================ NOW PLAYING (full screen) */
const npOpen = () => $("np").classList.contains("open");
function openNP() {
  if (!currentSong()) return;
  $("np").classList.add("open");
  renderNP();
}
function closeNP() { $("np").classList.remove("open"); }
function upNextSong() {
  const it = (S.pl.next || [])[0] || (S.pl.repeat === "all" && S.pl.list.length > 1 ? { id: S.pl.list[0] } : null);
  return it ? S.songs.find((x) => x.id === it.id) : null;
}
function renderNP() {
  const s = currentSong();
  if (!s) return;
  const cover = "/cover/" + encodeURIComponent(s.id);
  for (const id of ["npArt", "npBg"]) {
    const img = $(id);
    if (img.getAttribute("src") !== cover) {
      img.dataset.fb = "";
      img.dataset.vid = s.videoId || "";
      img.style.visibility = "";
      img.setAttribute("src", cover);
    }
  }
  $("npTitle").textContent = s.title;
  $("npArtist").textContent = [s.artist, s.year, s.genre].filter(Boolean).join(" · ");
  $("npCtx").textContent = S.pl.ctx || "הספרייה שלי";
  $("npHeart").classList.toggle("on", isFav(s));
  setIcon($("npHeart"), isFav(s) ? "heartFill" : "heart");
  applyLyricsMode();
  setIcon($("npPlay"), audio.paused ? "play" : "pause");
  $("npShuffle").classList.toggle("on", S.pl.shuffle);
  $("npRepeat").classList.toggle("on", S.pl.repeat !== "off");
  const nx = upNextSong();
  $("npUpNext").innerHTML = (nx ? `הבא בתור: <b>${esc(nx.title)}</b>${nx.artist ? " · " + esc(nx.artist) : ""}` : "זה השיר האחרון ברשימה")
    + ` <span class="np-qlink">· הצג את התור</span>`;
  updateSeek();
}
$("npClose").onclick = closeNP;
$("npUpNext").onclick = () => openQueue();
$("plQueue").onclick = () => openQueue();
$("npPlay").onclick = togglePlay;
$("npNext").onclick = () => next(false);
$("npPrev").onclick = prev;
$("npShuffle").onclick = () => { S.pl.shuffle = !S.pl.shuffle; savePl(); rebuildNext(); renderNP(); };
$("npRepeat").onclick = () => { S.pl.repeat = { off: "all", all: "one", one: "off" }[S.pl.repeat]; savePl(); renderNP(); toast($("plRepeat").title); };
$("npMore").onclick = (e) => { const s = currentSong(); if (s) { const r = e.currentTarget.getBoundingClientRect(); songMenu(s, r.right, r.bottom + 4); } };
// tap the player bar (not its buttons) to open the full-screen player
$("player").addEventListener("click", (e) => {
  if ($("player").dragged) { $("player").dragged = false; return; }
  if (!e.target.closest("button, input")) openNP();
});
// swipe up: full-screen player. Swipe right: tuck the player away into a small tab on the screen edge.
(() => {
  const pl = $("player");
  let y0 = null, x0 = 0, dx = 0;
  pl.addEventListener("pointerdown", (e) => {
    if (e.target.closest("input")) return;
    y0 = e.clientY; x0 = e.clientX; dx = 0; pl.dragged = false;
  });
  pl.addEventListener("pointermove", (e) => {
    if (y0 === null) return;
    const dy = e.clientY - y0;
    dx = e.clientX - x0;
    if (!pl.dragged && dy < -35 && Math.abs(dx) < Math.abs(dy)) { y0 = null; openNP(); return; }
    if (pl.dragged || (dx > 14 && dx > Math.abs(dy))) {
      if (!pl.dragged) { pl.dragged = true; try { pl.setPointerCapture(e.pointerId); } catch {} }
      const d = Math.max(0, dx);
      pl.style.transition = "none";
      pl.style.transform = `translateX(${d}px)`;
      pl.style.opacity = String(Math.max(0.35, 1 - d / 420));
    }
  });
  const end = () => {
    if (y0 === null) return;
    y0 = null;
    if (pl.dragged && dx > Math.min(110, pl.clientWidth * 0.28)) parkPlayer(true);
    else { pl.style.transition = ""; pl.style.transform = ""; pl.style.opacity = ""; }
  };
  pl.addEventListener("pointerup", end);
  pl.addEventListener("pointercancel", end);
  // the tab: tap it, or pull it to the left, and the player comes back
  const tab = $("plTab");
  let tx = null;
  tab.addEventListener("pointerdown", (e) => (tx = e.clientX));
  tab.addEventListener("pointerup", (e) => { if (tx !== null && e.clientX - tx < -15) parkPlayer(false); tx = null; });
  tab.addEventListener("click", () => parkPlayer(false));
  $("plTabCover").addEventListener("error", (e) => e.target.removeAttribute("src"));
  try { if (localStorage.getItem("plParked") === "1") document.body.classList.add("parked"); } catch {}
})();
function parkPlayer(on) {
  const pl = $("player");
  if (on === document.body.classList.contains("parked")) return;
  try { localStorage.setItem("plParked", on ? "1" : "0"); } catch {}
  if (on) {
    pl.style.transition = "transform .2s ease, opacity .2s";
    pl.style.transform = "translateX(110%)";
    pl.style.opacity = "0";
    setTimeout(() => { document.body.classList.add("parked"); pl.style.transition = pl.style.transform = pl.style.opacity = ""; }, 200);
  } else {
    document.body.classList.remove("parked");
    pl.style.transition = "none";
    pl.style.transform = "translateX(100%)";
    requestAnimationFrame(() => requestAnimationFrame(() => {
      pl.style.transition = "transform .25s ease";
      pl.style.transform = "";
      setTimeout(() => { pl.style.transition = ""; marqueeText = ""; renderPlayer(); }, 260);
    }));
  }
}

// gestures: swipe the cover left/right to change song, drag the screen down to close
(() => {
  const np = $("np"), wrap = $("npArtWrap"), art = $("npArt");
  let x0 = 0, y0 = 0, axis = "", active = false, onArt = false;
  np.addEventListener("pointerdown", (e) => {
    if (e.target.closest("input, button, .np-lyrics")) return;
    active = true; axis = ""; x0 = e.clientX; y0 = e.clientY; onArt = !!e.target.closest("#npArtWrap");
    art.style.transition = np.style.transition = "none";
  });
  np.addEventListener("pointermove", (e) => {
    if (!active) return;
    const dx = e.clientX - x0, dy = e.clientY - y0;
    if (!axis && Math.hypot(dx, dy) > 10) axis = Math.abs(dx) > Math.abs(dy) && onArt ? "x" : dy > 0 ? "y" : "none";
    if (axis === "x") art.style.transform = `translateX(${dx}px) rotate(${dx / 40}deg)`;
    if (axis === "y") np.style.transform = `translateY(${Math.max(0, dy)}px)`;
  });
  const end = (e) => {
    if (!active) return;
    active = false;
    const dx = e.clientX - x0, dy = e.clientY - y0;
    art.style.transition = np.style.transition = "transform .25s ease";
    if (axis === "x" && Math.abs(dx) > 70) {
      const dir = dx < 0 ? -1 : 1; // swipe left = next song, right = previous
      art.style.transform = `translateX(${dir * innerWidth}px)`;
      setTimeout(() => {
        dir < 0 ? next(false) : prev();
        art.style.transition = "none";
        art.style.transform = `translateX(${-dir * innerWidth * 0.6}px)`;
        requestAnimationFrame(() => requestAnimationFrame(() => { art.style.transition = "transform .25s ease"; art.style.transform = ""; }));
      }, 200);
    } else {
      art.style.transform = "";
    }
    if (axis === "y" && dy > 120) {
      np.style.transform = "translateY(100%)";
      setTimeout(() => { closeNP(); np.style.transition = "none"; np.style.transform = ""; }, 230);
    } else {
      np.style.transform = "";
    }
  };
  np.addEventListener("pointerup", end);
  np.addEventListener("pointercancel", end);
})();

/* ============================================================ DOWNLOADS */
const YT_URL_RE = /(?:https?:\/\/)?(?:[\w-]+\.)*(?:youtube\.com|youtube-nocookie\.com|youtu\.be)\/[^\s"'<>]*/gi;
function videoIdFromUrl(u) {
  let m = u.match(/[?&#]v=([A-Za-z0-9_-]{11})/);
  if (m) return m[1];
  m = u.match(/youtu\.be\/([A-Za-z0-9_-]{11})/i);
  if (m) return m[1];
  m = u.match(/\/(?:shorts|embed|live|v|e)\/([A-Za-z0-9_-]{11})/i);
  return m ? m[1] : null;
}
function parseInput(text) {
  const res = { entries: [], dup: 0, playlists: 0, invalid: 0, links: 0, searches: 0 };
  const seen = new Set();
  (S.st?.queue || []).forEach((it) => { if (it.videoId) seen.add("v:" + it.videoId); if (it.query) seen.add("q:" + it.query.toLowerCase()); });
  for (let row of String(text || "").split(/\r?\n/)) {
    row = row.trim();
    if (!row) continue;
    const urls = row.match(YT_URL_RE);
    if (urls) {
      for (const u of urls) {
        const id = videoIdFromUrl(u);
        if (id) { if (seen.has("v:" + id)) { res.dup++; continue; } seen.add("v:" + id); res.entries.push({ videoId: id }); res.links++; }
        else if (/[?&]list=/.test(u)) res.playlists++;
        else res.invalid++;
      }
      continue;
    }
    if (/https?:\/\/|www\./i.test(row)) { res.invalid++; continue; }
    const q = row.replace(/^\s*(\d{1,3}\s*[.)\-:]|[-*•–])\s*/, "").replace(/"/g, "").trim();
    if (q.length < 2) continue;
    if (seen.has("q:" + q.toLowerCase())) { res.dup++; continue; }
    seen.add("q:" + q.toLowerCase());
    res.entries.push({ query: q });
    res.searches++;
  }
  return res;
}
const plural = (n, one, many) => (n === 1 ? one : n + " " + many);
function renderParse() {
  const p = parseInput($("links").value);
  const parts = [];
  if (p.links) parts.push(`<span class="ok">${plural(p.links, "קישור אחד", "קישורים")}</span>`);
  if (p.searches) parts.push(`<span class="info">${plural(p.searches, "חיפוש לפי שם", "חיפושים לפי שם")}</span>`);
  if (p.dup) parts.push(`<span class="warn">${plural(p.dup, "כפילות תדולג", "כפילויות ידולגו")}</span>`);
  if (p.playlists) parts.push(`<span class="bad">${plural(p.playlists, "קישור לפלייליסט שלם לא נתמך", "קישורים לפלייליסט שלם לא נתמכים")}</span>`);
  if (p.invalid) parts.push(`<span class="bad">${plural(p.invalid, "קישור לא תקין", "קישורים לא תקינים")}</span>`);
  $("parseSummary").innerHTML = parts.length ? parts.join(" · ") : "אפשר להדביק רשימה שלמה, גם עם טקסט מסביב לקישורים.";
  const n = p.entries.length;
  $("btnAdd").disabled = !n;
  $("btnAdd").textContent = n ? `הוסף ${n === 1 ? "שיר אחד" : n + " שירים"} לרשימה` : "הוסף לרשימה";
  return p;
}
async function addFromInput() {
  const p = parseInput($("links").value);
  if (!p.entries.length) return;
  const r = await api("/api/queue/add", { entries: p.entries });
  $("links").value = "";
  renderParse();
  toast(`נוספו ${r.added === 1 ? "שיר אחד" : r.added + " שירים"} לרשימה` + (p.searches ? ` (${p.searches} יאותרו לפי שם)` : ""), "ok");
}
$("links").addEventListener("input", renderParse);
$("links").addEventListener("keydown", (e) => { if (e.ctrlKey && e.key === "Enter") { e.preventDefault(); addFromInput(); } });
$("btnAdd").onclick = addFromInput;
$("btnPaste").onclick = async () => {
  try {
    const t = await navigator.clipboard.readText();
    if (!t) return toast("הלוח ריק");
    $("links").value = ($("links").value.trim() ? $("links").value.trim() + "\n" : "") + t.trim();
    renderParse();
  } catch { toast("אין גישה ללוח – הדבק ידנית בתיבה", "bad"); }
};
$("btnClearInput").onclick = () => { $("links").value = ""; renderParse(); $("links").focus(); };

$("kindSeg").onclick = (e) => {
  const b = e.target.closest("button[data-kind]");
  if (b && !b.disabled) api("/api/settings", { kind: b.dataset.kind }).then(poll0);
};
$("qualityMp3").onchange = (e) => api("/api/settings", { mp3Quality: e.target.value });
$("qualityMp4").onchange = (e) => api("/api/settings", { mp4Quality: e.target.value });
$("folderBox").onclick = async () => {
  if (S.st.platform === "android") return toast("בטלפון השירים נשמרים בתיקיית המוזיקה: Music/" + S.st.settings.outDir.split(/[\/]/).pop());
  if (S.st.running) return toast("אי אפשר להחליף תיקייה בזמן הורדה", "bad");
  toast("פותח את חלון בחירת התיקייה…");
  const r = await api("/api/pick-folder", {});
  if (r.path) { await api("/api/settings", { outDir: r.path }); toast("הספרייה נמצאת עכשיו ב: " + r.path, "ok"); poll0(); }
};
$("btnOpenFolder").onclick = () => api("/api/open", {});
$("btnStart").onclick = () => api(S.st.running ? "/api/queue/stop" : "/api/queue/start", {}).then(poll0);
$("btnRetryFailed").onclick = () => api("/api/queue/retry-failed", {}).then((r) => { if (r.n) toast(r.n === 1 ? "מנסה שוב שיר אחד" : "מנסה שוב " + r.n + " שירים"); poll0(); });
$("btnClearDone").onclick = () => api("/api/queue/clear", { what: "done" }).then(poll0);
$("btnClearAll").onclick = () => api("/api/queue/clear", { what: "all" }).then(poll0);
$("btnLog").onclick = () => setLog(!S.logOpen);
$("btnCloseLog").onclick = () => setLog(false);
$("btnCopyLog").onclick = () => navigator.clipboard.writeText($("drawerText").textContent).then(() => toast("היומן הועתק", "ok"));
function setLog(open) { S.logOpen = open; $("queuePanel").classList.toggle("log", open); $("btnLog").classList.toggle("on", open); refreshLog(); }
async function refreshLog() {
  if (!S.logOpen) return;
  const it = S.st?.queue.find((x) => x.id === S.selQ);
  const d = await api("/api/queue/log?id=" + (it ? it.id : 0));
  $("drawerTitle").textContent = it ? "יומן טכני · " + (it.title || it.query || it.videoId) : "יומן טכני";
  const pre = $("drawerText");
  const bottom = pre.scrollTop + pre.clientHeight >= pre.scrollHeight - 20;
  const text = d.log || (it ? "עדיין אין פלט עבור השורה הזו." : "לחץ על שורה ברשימה כדי לראות את הפלט המלא שלה.");
  if (pre.textContent !== text) { pre.textContent = text; if (bottom) pre.scrollTop = pre.scrollHeight; }
}
setInterval(() => { if (S.logOpen && S.st?.running) refreshLog(); }, 1500);
function poll0() { return api("/api/state").then((st) => { S.st = st; renderDownloads(); renderTop(); }); }

function qView(it) {
  const meta = [it.channel, it.duration ? fmt(it.duration) : ""].filter(Boolean).join(" · ");
  const skip = S.st.settings.skipExisting;
  switch (it.status) {
    case "resolving": return { pill: "מחפש…", pc: "info", sub: "מחפש ביוטיוב: " + it.query, acts: ["remove"] };
    case "pending": return it.exists && skip ? { pill: "קיים", pc: "warn", sub: "כבר נמצא בספרייה – ידולג", sc: "warn", acts: ["remove"] }
      : { pill: "ממתין", pc: "", sub: it.warn || meta, sc: it.warn ? "warn" : "", acts: ["remove"] };
    case "running": return { pill: Math.floor(it.progress) + "%", pc: "run", sub: it.stage, acts: [] };
    case "done": return { pill: "הושלם", pc: "ok", sub: "נשמר: " + it.file.split("\\").pop() + (it.lowQuality ? " · איכות מופחתת" : ""), sc: it.lowQuality ? "warn" : "ok", acts: ["show", "log", "remove"] };
    case "skipped": return { pill: "דולג", pc: "warn", sub: "כבר קיים בספרייה", sc: "warn", acts: ["show", "force", "remove"] };
    case "failed": return { pill: "נכשל", pc: "bad", sub: it.error, sc: "bad", acts: ["retry", "log", "remove"] };
    case "cancelled": return { pill: "בוטל", pc: "", sub: "ההורדה נעצרה – תתחיל מחדש בלחיצה על המשך", acts: ["retry", "remove"] };
  }
  return { pill: it.status, pc: "", sub: "", acts: [] };
}
const QACT = { remove: ["x", "הסר מהרשימה", "danger"], retry: ["retry", "נסה שוב", ""], force: ["retry", "הורד בכל זאת", ""], show: ["show", "הצג בתיקייה", ""], log: ["log", "יומן טכני", ""] };
const qRows = new Map();
function renderDownloads() {
  const st = S.st, q = st.queue, set = st.settings;
  document.querySelectorAll("#kindSeg button").forEach((b) => { b.classList.toggle("on", b.dataset.kind === set.kind); b.disabled = st.running; });
  $("qualityMp3").style.display = set.kind === "mp3" ? "" : "none";
  $("qualityMp4").style.display = set.kind === "mp4" ? "" : "none";
  $("qualityLabel").textContent = set.kind === "mp3" ? "איכות שמע" : "איכות וידאו";
  if (document.activeElement !== $("qualityMp3")) $("qualityMp3").value = set.mp3Quality;
  if (document.activeElement !== $("qualityMp4")) $("qualityMp4").value = set.mp4Quality;
  $("qualityMp3").disabled = $("qualityMp4").disabled = st.running;
  $("folderName").textContent = set.outDir.split("\\").pop();
  $("folderPath").textContent = set.outDir;
  $("folderBox").title = set.outDir;
  const views = [set.byDecade && "'לפי עשור'", set.byGenre && "'לפי ז'אנר'"].filter(Boolean);
  $("orgNote").innerHTML = `${S.songs.length} שירים בספרייה.` + (views.length ? ` השירים מסודרים אוטומטית גם בתת-התיקיות ${views.join(" ו-")} (בלי לתפוס מקום נוסף).` : "");

  $("qCount").textContent = q.length;
  $("qEmpty").style.display = q.length ? "none" : "";
  const box = $("qRows");
  const ids = new Set(q.map((x) => x.id));
  for (const [id, el] of qRows) if (!ids.has(id)) { el.remove(); qRows.delete(id); }
  q.forEach((it, i) => {
    let el = qRows.get(it.id);
    if (!el) { el = document.createElement("div"); el.className = "qrow"; el.dataset.id = it.id; qRows.set(it.id, el); }
    if (box.children[i] !== el) box.insertBefore(el, box.children[i] || null);
    const v = qView(it);
    const title = it.title || it.query || "youtu.be/" + it.videoId;
    const sig = [i, title, v.pill, v.pc, v.sub, v.sc, v.acts.join(), it.videoId, S.selQ === it.id].join("|");
    if (el.dataset.sig !== sig) {
      el.dataset.sig = sig;
      el.classList.toggle("sel", S.selQ === it.id);
      el.innerHTML = `<span class="n">${i + 1}</span><span class="th">${it.videoId ? `<img src="https://i.ytimg.com/vi/${it.videoId}/mqdefault.jpg" alt="">` : ic("search", 20)}</span>
        <div class="info"><div class="t" title="${esc(title)}">${esc(title)}</div><div class="s ${v.sc || ""}" title="${esc(v.sub)}">${esc(v.sub || "")}</div></div>
        <span class="pill ${v.pc}">${esc(v.pill)}</span>
        <span class="acts">${v.acts.map((a) => `<button class="ib ${QACT[a][2]}" data-act="${a}" title="${QACT[a][1]}">${ic(QACT[a][0], 17)}</button>`).join("")}</span>
        <span class="rb" style="width:0"></span>`;
    }
    el.querySelector(".rb").style.width = it.status === "running" ? Math.max(2, it.progress) + "%" : "0";
  });

  const total = q.length, c = (s) => q.filter((x) => x.status === s).length;
  const done = c("done"), skipped = c("skipped"), failed = c("failed"), waiting = c("pending") + c("resolving") + c("cancelled");
  const cur = q.find((x) => x.status === "running");
  const frac = done + skipped + failed + (cur ? cur.progress / 100 : 0);
  $("barFill").style.width = (total ? Math.round((frac * 100) / total) : 0) + "%";
  $("barFill").classList.toggle("complete", total > 0 && done + skipped + failed === total);
  const parts = [];
  if (!total) parts.push("אין שירים ברשימה");
  else {
    parts.push(st.running && cur ? `<b>מוריד ${q.indexOf(cur) + 1} מתוך ${total}</b>` : `<b>${total} ברשימה</b>`);
    if (done) parts.push(`<span class="ok">${done} הושלמו</span>`);
    if (skipped) parts.push(`<span class="warn">${skipped} דולגו</span>`);
    if (failed) parts.push(`<span class="bad">${failed} נכשלו</span>`);
    if (waiting) parts.push(waiting + " ממתינים");
  }
  $("qStats").innerHTML = parts.join(" · ");
  const btn = $("btnStart");
  if (st.running) { btn.className = "btn big dark"; btn.disabled = false; setIcon($("btnStartIc"), "pause"); $("btnStartText").textContent = "עצור"; }
  else {
    btn.className = "btn big primary";
    btn.disabled = !waiting || st.engine.busy === "update";
    setIcon($("btnStartIc"), "download");
    const started = done + failed + skipped + c("cancelled") > 0;
    $("btnStartText").textContent = waiting ? `${started ? "המשך" : "הורד"} ${waiting === 1 ? "שיר אחד" : waiting + " שירים"}` : "הורד";
  }
  $("btnClearAll").disabled = st.running || !total;
  $("btnClearDone").disabled = !(done + skipped);
  $("btnRetryFailed").style.display = failed ? "" : "none";
  // finished run → one summary toast
  if (S.wasRunning && !st.running && st.session && st.session.ended) {
    const s = st.session;
    toast(`הסתיים: ${s.done} הורדו${s.skipped ? `, ${s.skipped} כבר היו בספרייה` : ""}${s.failed ? `, ${s.failed} נכשלו` : ""}`, s.failed ? "bad" : "ok");
  }
  S.wasRunning = st.running;
}
$("qRows").addEventListener("click", (e) => {
  const row = e.target.closest(".qrow");
  if (!row) return;
  const id = +row.dataset.id;
  const act = e.target.closest("[data-act]")?.dataset.act;
  if (!act) { S.selQ = id; renderDownloads(); refreshLog(); return; }
  if (act === "log") { S.selQ = id; setLog(true); return; }
  if (act === "show") { const it = S.st.queue.find((x) => x.id === id); return api("/api/open", { path: it.file, select: true }); }
  api("/api/queue/item", { id, action: act }).then(poll0);
});

/* ============================================================ SUGGESTIONS */
function renderSeedOptions() {
  const sel = $("sgSeeds"), cur = sel.value;
  const dec = {}, gen = {};
  const withVid = S.songs.filter((s) => s.videoId);
  withVid.forEach((s) => { if (s.decade) dec[s.decade] = (dec[s.decade] || 0) + 1; if (s.genre) gen[s.genre] = (gen[s.genre] || 0) + 1; });
  let h = `<option value="all">כל הספרייה (${withVid.length})</option>`;
  const ds = DECADE_ORDER.filter((d) => dec[d]);
  if (ds.length) h += `<optgroup label="עשור">${ds.map((d) => `<option value="decade:${d}">${decadeLabel(d)} (${dec[d]})</option>`).join("")}</optgroup>`;
  const gs = Object.keys(gen).sort((a, b) => gen[b] - gen[a]);
  if (gs.length) h += `<optgroup label="ז'אנר">${gs.map((g) => `<option value="genre:${esc(g)}">${esc(g)} (${gen[g]})</option>`).join("")}</optgroup>`;
  sel.innerHTML = h;
  if ([...sel.options].some((o) => o.value === cur)) sel.value = cur;
}
$("btnSuggest").onclick = async () => {
  const v = $("sgSeeds").value;
  const seeds = S.songs.filter((s) => s.videoId && (v === "all" || (v.startsWith("decade:") ? s.decade === v.slice(7) : s.genre === v.slice(6))));
  if (!seeds.length) return toast("אין שירים מתאימים לבחירה הזו", "bad");
  const r = await api("/api/suggest/start", { ids: seeds.map((s) => s.id), limit: +$("sgLimit").value, label: $("sgSeeds").selectedOptions[0].textContent });
  if (!r.ok) return toast("כבר מחפש הצעות – המתן לסיום", "bad");
  S.sg.sel.clear();
  S.sg.decade = "all";
  S.sg.min = 1;
  loadSuggest();
};
/* ---- new songs from the artists in the library (last 12 months) */
const AN = { d: null, added: new Set(), timer: null };
async function loadArtistNew() {
  const d = await api("/api/artist-new").catch(() => null);
  if (!d) return;
  AN.d = d;
  renderArtistNew();
  clearTimeout(AN.timer);
  if (d.running && S.tab === "suggest") AN.timer = setTimeout(loadArtistNew, 2500);
}
const anLeft = () => (AN.d ? AN.d.results.filter((r) => !r.have && !AN.added.has(r.id)) : []);
function renderArtistNew() {
  const d = AN.d, box = $("anBox");
  if (!d || (!d.results.length && !d.running && !d.ts)) { box.innerHTML = ""; return; }
  const list = d.results.filter((r) => !r.have);
  const left = anLeft().length;
  const when = d.ts ? new Date(d.ts * 1000).toLocaleDateString("he-IL", { day: "numeric", month: "short" }) : "";
  const month = (r) => (r.released ? new Date(r.released).toLocaleDateString("he-IL", { month: "short", year: "numeric" }) : "");
  box.innerHTML = `<div class="an-head"><b>🆕 חדש מהאמנים שלך</b>
      <span class="muted">${d.running ? `בודק את האמנים שלך… ${d.done}/${d.total}` : `שירים שיצאו בשנה האחרונה · נבדק ${when}`}</span>
      <span class="grow"></span>
      ${left > 1 ? `<button class="btn sm" id="anAll">${ic("download", 14)}הורד את כולם (${left})</button>` : ""}
      ${!d.running ? `<button class="link" id="anRefresh">בדוק שוב</button>` : ""}</div>
    ${list.length ? `<div class="an-row">${list.map((r) => `<div class="an-card">
        <button class="find-art an-art" data-anprev="${r.id}" title="האזנה לקטע">${r.art ? `<img src="${esc(r.art)}" alt="" loading="lazy">` : ""}
          <span class="find-play">${ic(F.prevId === r.id && !F.prev.paused ? "pause" : "play", 18)}</span></button>
        <div class="t" title="${esc(r.title)}">${esc(r.title)}</div><div class="s">${esc(r.artist)} · ${month(r)}</div>
        ${AN.added.has(r.id) ? `<span class="badge dec">${ic("check", 13)} נוסף</span>`
          : `<button class="btn sm primary" data-anadd="${r.id}">${ic("download", 14)}הורד</button>`}</div>`).join("")}</div>`
      : `<div class="muted an-empty">${d.running ? "" : "לא מצאתי שירים חדשים מהשנה האחרונה של האמנים שיש לך – או שכבר יש לך את כולם 🎉"}</div>`}`;
}
$("anBox").addEventListener("click", async (e) => {
  const d = AN.d;
  if (!d) return;
  if (e.target.closest("#anRefresh")) { await api("/api/artist-new/refresh", {}); AN.d.running = true; renderArtistNew(); setTimeout(loadArtistNew, 1500); return; }
  const pv = e.target.closest("[data-anprev]"), add = e.target.closest("[data-anadd]"), all = e.target.closest("#anAll");
  if (pv) {
    const r = d.results.find((x) => String(x.id) === pv.dataset.anprev);
    if (!r || !r.preview) return toast("אין קטע להאזנה לשיר הזה");
    if (F.prevId === r.id && !F.prev.paused) F.prev.pause();
    else { if (!audio.paused) audio.pause(); F.prev.src = r.preview; F.prevId = r.id; F.prev.play().catch(() => {}); }
    renderArtistNew();
    return;
  }
  const list = all ? anLeft() : add ? d.results.filter((x) => String(x.id) === add.dataset.anadd) : [];
  if (!list.length) return;
  if (all && !(await confirmBox("הורדת כל השירים החדשים", `${list.length} שירים יתווספו לרשימת ההורדות.`, `הורד ${list.length} שירים`))) return;
  await api("/api/queue/add", { entries: list.map(findEntry) });
  list.forEach((r) => AN.added.add(r.id));
  renderArtistNew();
  if (!S.st || !S.st.running) await api("/api/queue/start", {});
  toast(list.length === 1 ? `"${list[0].title}" נוסף ומתחיל לרדת` : `${list.length} שירים נוספו ומתחילים לרדת`, "ok");
  poll0();
});
F.prev.addEventListener("pause", () => { if (S.tab === "suggest") renderArtistNew(); });

async function loadSuggest() {
  const d = await api("/api/suggest");
  S.sg.data = d;
  S.sg.lastCount = d.results.length;
  S.sg.lastYears = d.state.years;
  renderSuggest();
}
function sgFiltered() {
  const d = S.sg.data;
  if (!d) return [];
  return d.results.filter((r) => r.count >= S.sg.min && (S.sg.decade === "all" || (r.decade || "") === S.sg.decade));
}
function renderSuggest() {
  const d = S.sg.data;
  const st = d?.state || {};
  $("btnSuggest").disabled = !!st.running;
  $("sgFoot").style.display = d && d.results.length ? "" : "none"; // the selection bar only when there is something to select
  let status = "";
  if (st.running && st.phase === "mixes") {
    status = `סורק מיקסים של ${esc(st.label)}… ${st.done}/${st.total} · נמצאו ${d.results.length} הצעות<div class="bar"><div style="width:${(st.done / Math.max(1, st.total)) * 100}%"></div></div>`;
  } else if (st.running) {
    status = `מזהה שנה וז'אנר להצעות המובילות… ${st.years}/${Math.min(60, d.results.length)}<div class="bar"><div style="width:${(st.years / Math.max(1, Math.min(60, d.results.length))) * 100}%"></div></div>`;
  } else if (d && d.results.length) {
    status = `נמצאו <b>${d.results.length}</b> הצעות לפי ${esc(st.label || "הספרייה")}. בחר את השירים שתרצה להוריד.`;
  } else status = "בחר על אילו שירים לבסס את ההצעות ולחץ <b>מצא הצעות</b>.";
  $("sgStatus").innerHTML = status;

  const res = d?.results || [];
  const decs = {};
  res.forEach((r) => (decs[r.decade || ""] = (decs[r.decade || ""] || 0) + 1));
  const chip = (attr, val, label, on) => `<button class="fchip ${on ? "on" : ""}" data-${attr}="${esc(val)}">${esc(label)}</button>`;
  $("sgFilters").innerHTML = !res.length ? "" :
    chip("dec", "all", "כל העשורים", S.sg.decade === "all") +
    DECADE_ORDER.filter((x) => decs[x]).map((x) => chip("dec", x, `${decadeLabel(x)} (${decs[x]})`, S.sg.decade === x)).join("") +
    (decs[""] ? chip("dec", "", `לא זוהתה שנה (${decs[""]})`, S.sg.decade === "") : "") +
    `<span class="fsep"></span>` + chip("min", 1, "כל ההצעות", S.sg.min === 1) + chip("min", 2, "מופיע ב-2+ מיקסים", S.sg.min === 2) + chip("min", 3, "3+ מיקסים", S.sg.min === 3);

  const list = sgFiltered();
  const maxC = Math.max(1, ...res.map((r) => r.count));
  $("sgList").innerHTML = list.length ? list.map((r) => `<div class="srow ${S.sg.sel.has(r.videoId) ? "sel" : ""}" data-v="${r.videoId}">
      <span class="ck">${ic("check", 14)}</span><img src="https://i.ytimg.com/vi/${r.videoId}/mqdefault.jpg" alt="" loading="lazy">
      <div class="info"><div class="t">${esc(r.artist ? r.artist + " - " + r.track : r.title)}</div>
        <div class="s">${[r.channel, r.duration ? fmt(r.duration) : ""].filter(Boolean).map(esc).join(" · ")}</div></div>
      ${r.year ? `<span class="badge dec">${r.year}</span>` : ""}${r.genre ? `<span class="badge">${esc(r.genre)}</span>` : ""}
      <div class="score" title="${esc("מופיע במיקסים של: " + r.seeds.join(", "))}">${r.count === 1 ? "מיקס אחד" : r.count + " מיקסים"}
        <div class="dots">${Array.from({ length: Math.min(6, maxC) }, (_, i) => `<i class="${i < r.count ? "f" : ""}"></i>`).join("")}</div></div>
      <button class="ib" data-yt="${r.videoId}" title="האזן ביוטיוב">${ic("external", 16)}</button>
    </div>`).join("")
    : `<div class="empty"><div class="empty-ic" data-i="spark"></div><h3>${res.length ? "אין הצעות בסינון הזה" : "עדיין אין הצעות"}</h3>
       <p>Rez ימצא שירים דומים לאלה שכבר יש לך.<br>אפשר לבסס את ההצעות על כל הספרייה, או רק על עשור או ז'אנר מסוים.</p></div>`;
  paintIcons($("sgList"));
  const n = S.sg.sel.size;
  $("sgSelInfo").textContent = n ? `נבחרו ${n} שירים` : list.length ? `${list.length} הצעות מוצגות` : "";
  $("sgAdd").disabled = !n;
  $("sgAddText").textContent = n ? `הוסף ${n === 1 ? "שיר אחד" : n + " שירים"} להורדה` : "הוסף להורדה";
}
$("sgFilters").onclick = (e) => {
  const b = e.target.closest(".fchip");
  if (!b) return;
  if (b.dataset.dec !== undefined) S.sg.decade = b.dataset.dec;
  if (b.dataset.min !== undefined) S.sg.min = +b.dataset.min;
  renderSuggest();
};
$("sgList").onclick = (e) => {
  const yt = e.target.closest("[data-yt]");
  if (yt) { window.open("https://www.youtube.com/watch?v=" + yt.dataset.yt, "_blank"); return; }
  const row = e.target.closest(".srow");
  if (!row) return;
  const v = row.dataset.v;
  S.sg.sel.has(v) ? S.sg.sel.delete(v) : S.sg.sel.add(v);
  renderSuggest();
};
$("sgSelAll").onclick = () => { sgFiltered().forEach((r) => S.sg.sel.add(r.videoId)); renderSuggest(); };
$("sgSelNone").onclick = () => { S.sg.sel.clear(); renderSuggest(); };
$("sgAdd").onclick = async () => {
  const pick = S.sg.data.results.filter((r) => S.sg.sel.has(r.videoId));
  const r = await api("/api/queue/add", { entries: pick.map((x) => ({ videoId: x.videoId, title: x.artist ? x.artist + " - " + x.track : x.title, channel: x.channel, duration: x.duration })) });
  S.sg.data.results = S.sg.data.results.filter((x) => !S.sg.sel.has(x.videoId));
  S.sg.sel.clear();
  renderSuggest();
  toast(`נוספו ${r.added} שירים לרשימת ההורדה`, "ok");
  setTab("download");
};

/* ============================================================ SETTINGS */
function openSettings() {
  const st = S.st, s = st.settings, e = st.engine;
  const age = engineAge(e.version);
  const sw = (k, title, sub) => `<label class="sw"><input type="checkbox" data-k="${k}" ${s[k] ? "checked" : ""}><span class="tr"></span><span><b>${title}</b><small>${sub}</small></span></label>`;
  openDialog(`<div class="d-head"><h2>הגדרות</h2><button class="ib" id="setX">${ic("x")}</button></div>
    <div class="d-sec">קבצים</div>
    ${sw("cleanNames", "שמות קבצים נקיים", 'מסיר תוספות כמו "(Official Video)" ו-"[4K]" משם הקובץ')}
    ${sw("embedMeta", "תמונת עטיפה ופרטי שיר", "שם אמן, שם שיר ותמונה יוצגו בכל נגן ובטלפון")}
    ${sw("skipExisting", "דלג על שירים שכבר בספרייה", "שיר שכבר הורד לא יורד שוב")}
    <div class="d-sec">ארגון חכם</div>
    ${sw("smartNames", "תיקון שמות לפי מאגר מוזיקה", 'אחרי זיהוי השיר, הקובץ נקרא "אמן - שם השיר" בכתיב הרשמי, עם שנה וז\'אנר בתוך הקובץ')}
    ${sw("byDecade", "תיקיות לפי עשור", "70s, 80s, 90s… בתוך תיקיית הספרייה, בלי לתפוס מקום נוסף בדיסק")}
    ${sw("byGenre", "תיקיות לפי ז'אנר", "רוק, פופ, ישראלי… בתוך תיקיית הספרייה, בלי לתפוס מקום נוסף בדיסק")}
    <div class="d-sec">מנוע ההורדה מיוטיוב</div>
    <div style="display:flex;align-items:center;gap:10px"><div style="flex:1">
      <b>${e.busy === "update" ? "⏳ מתעדכן…" : !e.version ? "⚠️ המנוע לא נמצא" : engineOutdated(e) ? "🔄 יש גרסה חדשה – תותקן אוטומטית" : "✅ המנוע מעודכן"}</b>
      <div class="muted" style="font-size:12.5px;line-height:1.6">רכיב חיצוני (yt-dlp) שמתעדכן לבד ברקע בכל פעם שיוטיוב משתנה. גרסה ${esc(e.version || "—")}${st.hasNode ? " · איכות מלאה" : ""}</div></div>
      ${engineOutdated(e) && !e.busy ? `<button class="btn" id="setUpd" ${st.running ? "disabled" : ""}><span data-i="retry"></span>עדכן עכשיו</button>` : ""}</div>
    <div class="d-sec">ניגון</div>
    <div class="muted" style="font-size:12.5px;margin:0 0 6px">מעבר חלק בין שירים – סוף השיר נבלע בתחילת השיר הבא</div>
    <div class="theme-seg" id="xfSeg">
      ${[[0, "כבוי"], [3, "3 שניות"], [6, "6 שניות"], [10, "10 שניות"]].map(([v, l]) => `<button data-x="${v}" class="${xfadeSecs() === v ? "on" : ""}">${l}</button>`).join("")}
    </div>
    <div class="d-sec">תצוגה</div>
    <div class="theme-seg" id="themeSeg">
      <button data-theme="system">${ic("settings", 16)}לפי המכשיר</button>
      <button data-theme="light">${ic("sun", 16)}בהיר</button>
      <button data-theme="dark">${ic("moon", 16)}כהה</button>
    </div>
    ${st.platform === "android" ? `<div class="muted" style="font-size:12.5px;margin:12px 0 6px">גודל הממשק – "לפי המכשיר" מגדיל אוטומטית כשהגופן בטלפון מוגדל</div>
    <div class="theme-seg" id="bigSeg">
      <button data-big="auto">${ic("settings", 16)}לפי המכשיר</button>
      <button data-big="off">רגיל</button>
      <button data-big="on">מוגדל</button>
    </div>` : ""}
    <div class="d-sec">גיבוי ושחזור</div>
    <div id="bkBox"><p class="muted" style="font-size:12.5px">טוען…</p></div>
    ${updatesSection(st)}
    <div class="d-sec">התחברות (cookies.txt)</div>
    <p class="muted" style="font-size:12.5px;line-height:1.6;margin:0">${st.hasCookies ? "נמצא קובץ cookies.txt בתיקיית bin. משמש רק כשיוטיוב דורש התחברות (למשל סרטון מוגבל גיל). הקובץ מכיל פרטי התחברות לחשבון – אל תעביר אותו לאחרים." : "לא נמצא קובץ cookies.txt. רוב השירים יורדים בלעדיו."}</p>`);
  $("setX").onclick = closeDialog;
  $("dialog").querySelectorAll("input[data-k]").forEach((i) => (i.onchange = () => api("/api/settings", { [i.dataset.k]: i.checked }).then(poll0)));
  if ($("setUpd")) $("setUpd").onclick = async () => { const r = await api("/api/engine/update", {}); toast(r.ok ? "מעדכן את המנוע…" : "אי אפשר לעדכן עכשיו", r.ok ? "" : "bad"); closeDialog(); };
  bindUpdates(st);
  loadBackups();
  const markTheme = () => $("themeSeg").querySelectorAll("button").forEach((b) => b.classList.toggle("on", b.dataset.theme === themePref()));
  $("themeSeg").onclick = (e) => {
    const b = e.target.closest("button[data-theme]");
    if (!b) return;
    localStorage.setItem("theme", b.dataset.theme);
    applyTheme();
    markTheme();
  };
  markTheme();
  $("xfSeg").onclick = (e) => {
    const b = e.target.closest("button[data-x]");
    if (!b) return;
    localStorage.setItem("xfade", b.dataset.x);
    $("xfSeg").querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b));
  };
  if ($("bigSeg")) {
    const markBig = () => $("bigSeg").querySelectorAll("button").forEach((b) => b.classList.toggle("on", b.dataset.big === bigPref()));
    $("bigSeg").onclick = (e) => {
      const b = e.target.closest("button[data-big]");
      if (!b) return;
      localStorage.setItem("bigUi", b.dataset.big);
      applyBig();
      markBig();
    };
    markBig();
  }
}

/* ------------------------------------------------------------ app updates */
const apkVersion = () => (window.NiggunApp && NiggunApp.version ? NiggunApp.version() : 0);
function updatesSection(st) {
  const u = st.updates || {}, v = (st.app || {}).app || "";
  if (st.platform !== "android") {
    const self = u.selfUpdate ? `<div class="d-sec">עדכונים</div>
      <div class="muted" style="font-size:12.5px;margin-bottom:8px">גרסה ${esc(v)} · עדכונים מגיעים מהאינטרנט – תקבל הודעה כשיש גרסה חדשה.</div>
      <div style="display:flex;gap:8px"><button class="btn" id="updCheck"><span data-i="retry"></span>בדוק עדכונים</button></div>
      <div id="updResult" class="muted" style="font-size:13px;margin-top:10px;line-height:1.6"></div>` : "";
    return self + `<div class="d-sec">עדכונים לטלפון</div>
      <label class="sw"><input type="checkbox" data-k="phoneUpdates" ${st.settings.phoneUpdates ? "checked" : ""}><span class="tr"></span>
        <span><b>אפשר לטלפון לקבל עדכונים מהמחשב</b><small>כשהטלפון בבית, באותה רשת ויי-פיי, הוא יכול למשוך מכאן את הגרסה האחרונה של Rez (גרסה ${esc(v)}).</small></span></label>
      ${u.on ? `<div class="card" style="margin:6px 0 0;padding:12px 14px;background:#f6f3ff;border-color:#e2dbff">
        <div style="font-size:13px">קוד לטלפון: <b style="font-size:20px;letter-spacing:3px;direction:ltr;display:inline-block">${esc(u.code)}</b></div>
        <div class="muted" style="font-size:12px;margin-top:4px">כתובת המחשב: <span dir="ltr">${esc((u.ips || [])[0] || "?")}</span> · אם Windows שואל, אשר גישה לרשת פרטית.</div></div>`
        : u.error ? `<p class="muted" style="color:var(--bad)">${esc(u.error)}</p>` : ""}
      ${devicesSection(st)}`;
  }
  const apk = apkVersion();
  return `<div class="d-sec">עדכונים</div>
    <div class="muted" style="font-size:12.5px;margin-bottom:8px">גרסה ${esc(v)}${apk ? " · אפליקציה " + apk : ""}${u.pcAddr ? " · מחשב: " + esc(u.pcAddr) : ""}</div>
    ${window.NiggunApp ? `<div class="muted" style="font-size:12.5px;margin-bottom:8px">נגן בשורת ההתראות: ${NiggunApp.media ? "<b style='color:var(--ok)'>פעיל</b>" : "<b style='color:var(--warn)'>דורש עדכון של האפליקציה</b>"}</div>` : ""}
    <p class="muted" style="font-size:12.5px;line-height:1.6;margin:0">עדכונים מגיעים מהאינטרנט – תקבל התראה כשיש גרסה חדשה.</p>
    <div style="display:flex;gap:8px;margin-top:10px"><button class="btn" id="updCheck"><span data-i="retry"></span>בדוק עדכונים</button></div>
    <div id="updResult" class="muted" style="font-size:13px;margin-top:10px;line-height:1.6"></div>
    <div class="d-sec">שירים מהמחשב</div>
    <p class="muted" style="font-size:12.5px;line-height:1.6;margin:0 0 10px">מעתיק לטלפון, דרך הוויי-פיי הביתי, כל שיר שיש בספרייה במחשב ועדיין אין כאן – עם השם, השנה, הז'אנר והעטיפה.</p>
    ${u.hasCode ? `<div class="pair-st ${u.pair === "ok" ? "ok" : u.pair === "pending" ? "warn" : u.pair ? "bad" : ""}">${
        u.pair === "ok" ? "✅ הטלפון מחובר למחשב" : u.pair === "pending" ? "⏳ ממתין לאישור – פתח את Rez במחשב ואשר את הטלפון הזה"
        : u.pair === "blocked" ? "⛔ המחשב לא אישר את הטלפון הזה" : u.pair === "update" ? "צריך לעדכן את Rez במחשב" : ""}</div>` : ""}
    <label class="field-label">שם הטלפון (כך הוא יופיע במחשב)</label>
    <input type="text" id="devName" value="${esc(u.deviceName || "")}" maxlength="40" style="margin-bottom:10px">
    <label class="sw"><input type="checkbox" data-k="sendToPc" ${st.settings.sendToPc ? "checked" : ""}><span class="tr"></span>
      <span><b>שלח למחשב שירים שהורדתי בטלפון</b><small>בוויי-פיי הביתי, רק אם המחשב אישר לקבל מהטלפון הזה. ${
        u.send && u.send.running ? "שולח עכשיו: " + esc(u.send.current || "…") : u.send && u.send.error ? `<span style="color:var(--bad)">${esc(u.send.error)}</span>`
        : u.send && u.send.sent ? `נשלחו ${u.send.sent} שירים` : ""}</small></span></label>
    ${u.hasCode ? "" : `<label class="field-label">קוד מהמחשב (מופיע בהגדרות של Rez במחשב)</label><input type="text" id="updCode" inputmode="numeric" placeholder="6 ספרות" style="direction:ltr;text-align:center;letter-spacing:4px;margin-bottom:10px">`}
    <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn primary" id="pcBrowseBtn"><span data-i="library"></span>בחר שירים מהמחשב</button>
      <button class="btn" id="syncBtn"><span data-i="download"></span>העתק את כל החסרים</button></div>
    <div class="d-sec">פח</div>
    <div style="display:flex;align-items:center;gap:10px"><div class="muted" style="flex:1;font-size:12.5px" id="trashInfo">${trashText(u.trash)}</div>
      <button class="btn danger" id="trashBtn" ${u.trash && u.trash.count ? "" : "disabled"}><span data-i="trash"></span>רוקן</button></div>`;
}
const mb = (b) => (b >= 1073741824 ? (b / 1073741824).toFixed(1) + "GB" : Math.round((b || 0) / 1048576) + "MB");
const trashText = (t) => (t && t.count ? `${t.count} שירים שנמחקו (${mb(t.size)}) – אפשר לשחזר אותם עד שמרוקנים` : "הפח ריק");
function bindUpdates(st) {
  if (!$("updCheck")) return;
  if ($("pcBrowseBtn")) $("pcBrowseBtn").onclick = async () => {
    if ($("updCode") && $("updCode").value.trim()) await api("/api/update/check", { code: $("updCode").value.trim() });
    openPcLibrary();
  };
  if ($("syncBtn")) $("syncBtn").onclick = async () => {
    if ($("updCode") && $("updCode").value.trim()) await api("/api/update/check", { code: $("updCode").value.trim() });
    await api("/api/sync/start", {});
    closeDialog();
    setTab("library");
    toast("מתחיל להעתיק שירים מהמחשב…");
  };
  if ($("devName")) $("devName").onchange = (e) => api("/api/settings", { deviceName: e.target.value.trim().slice(0, 40) });
  if ($("trashBtn")) $("trashBtn").onclick = async () => {
    const t = st.updates.trash;
    if (!(await confirmBox("ריקון הפח", `${t.count} שירים (${mb(t.size)}) יימחקו לצמיתות מהטלפון. אי אפשר לשחזר אותם אחרי זה.`, "מחק לצמיתות", true))) return;
    await api("/api/trash/empty", {});
    toast("הפח רוקן", "ok");
  };
  $("updCheck").onclick = async () => {
    const box = $("updResult");
    box.textContent = "מחפש עדכונים…";
    const body = $("updCode") ? { code: $("updCode").value.trim() } : {};
    const r = await api("/api/update/check", body).catch(() => ({ ok: false, error: "שגיאה" }));
    if (!r.ok) { box.innerHTML = `<span style="color:var(--bad)">${esc(r.error)}</span>`; return; }
    const apkNewer = window.NiggunApp && r.latestApk > apkVersion();
    let h = r.newer ? `נמצאה גרסה חדשה: <b>${esc(r.latest)}</b> (מותקנת ${esc(r.current)}).` : `Rez מעודכן (גרסה ${esc(r.current)}).`;
    if (r.newer) h += `<br><button class="btn primary" id="updApply" style="margin-top:8px">עדכן עכשיו</button>`;
    else if (apkNewer && st.updates.apkReady) h += `<br>יש גרסה חדשה של האפליקציה עצמה.<br><button class="btn primary" id="updApk" style="margin-top:8px">עדכן את האפליקציה</button>`;
    box.innerHTML = h;
    if ($("updApply")) $("updApply").onclick = async () => {
      box.textContent = "מוריד ומתקין… Rez יופעל מחדש בעוד כמה שניות.";
      const a = await api("/api/update/apply", {}).catch(() => ({ ok: false, error: "שגיאה" }));
      if (!a.ok) { box.innerHTML = `<span style="color:var(--bad)">${esc(a.error)}</span>`; return; }
      localStorage.setItem("afterUpdate", apkNewer ? "apk" : "1");
      for (let i = 0; i < 30; i++) {
        await sleep(1000);
        try { const h2 = await fetch("/health").then((x) => x.json()); if (h2.version === r.latest) break; } catch {}
      }
      location.reload();
    };
    if ($("updApk")) $("updApk").onclick = () => NiggunApp.installUpdate();
  };
}
// after a self-update that also carries a new app version, offer to install it
setTimeout(() => {
  const flag = localStorage.getItem("afterUpdate");
  if (!flag) return;
  localStorage.removeItem("afterUpdate");
  toast("Rez עודכן לגרסה החדשה", "ok");
  if (flag === "apk" && window.NiggunApp) setTimeout(() => NiggunApp.installUpdate(), 1500);
}, 1500);

/* ------------------------------------------------------------ Android app hooks */
// "Share" from YouTube -> Niggun: add the link and start downloading
window.niggunShared = async (text) => {
  setTab("download");
  const p = parseInput(text);
  if (!p.entries.length) { $("links").value = text; renderParse(); return toast("לא נמצא קישור יוטיוב בטקסט ששותף", "bad"); }
  // YouTube shares "title + link": when there is a link, use only the link
  const entries = p.links ? p.entries.filter((e) => e.videoId) : p.entries;
  const r = await api("/api/queue/add", { entries });
  if (!S.st || !S.st.running) await api("/api/queue/start", {});
  toast(r.added ? "השיר נוסף ומתחיל לרדת" : "השיר כבר ברשימה", "ok");
  poll0();
};
// Android back button: close what is open first, then go back to the library
window.niggunBack = () => {
  if (carOpen()) { closeCar(); return true; }
  if (npOpen()) { closeNP(); return true; }
  if ($("overlay").classList.contains("open")) { closeDialog(); return true; }
  if ($("menu").classList.contains("open")) { $("menu").classList.remove("open"); return true; }
  if (S.tab !== "library") { setTab("library"); return true; }
  return false;
};
if (window.NiggunApp) {
  document.body.classList.add("in-app");
  $("btnOpenTermux").addEventListener("click", (e) => { e.preventDefault(); NiggunApp.retry(); });
}
$("btnSettings").onclick = openSettings;
$("engineChip").onclick = openSettings;

$("btnRetry").onclick = () => { failures = 0; poll0().then(() => $("offline").classList.remove("show")).catch(() => toast("Rez עדיין לא פועל", "bad")); };
if (localStorage.getItem("platform") === "android") document.body.classList.add("android");
if (matchMedia("(max-width: 760px)").matches && !localStorage.getItem("view")) S.view = "grid";

/* ============================================================ theme */
// "system" follows the phone / Windows setting; the Android app can also report it directly
const themePref = () => localStorage.getItem("theme") || "system";
const darkQuery = matchMedia("(prefers-color-scheme: dark)");
function applyTheme() {
  const pref = themePref();
  let dark = pref === "dark";
  if (pref === "system") {
    dark = darkQuery.matches;
    try { if (window.NiggunApp && NiggunApp.systemDark) dark = NiggunApp.systemDark(); } catch {}
  }
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  document.querySelector('meta[name="theme-color"]').setAttribute("content", dark ? "#0f0e17" : "#15131f");
  try { if (window.NiggunApp && NiggunApp.setBars) NiggunApp.setBars(dark); } catch {}
}
darkQuery.addEventListener("change", applyTheme);
window.niggunTheme = applyTheme; // called by the Android app when the phone switches day/night
applyTheme();

/* ============================================================ large text */
// When the phone's font size is enlarged (common for older eyes) the layout gets roomier:
// icon-only buttons, names on two lines and a player that folds into one slim row.
// At the normal font size nothing changes.
const bigPref = () => localStorage.getItem("bigUi") || "auto";
function fontZoom() {
  try { if (window.NiggunApp && NiggunApp.fontScale) return Math.max(50, NiggunApp.fontScale()) / 100; } catch {}
  // fallback (older app): with line-height 1 a line is exactly as tall as the font really renders
  const p = document.createElement("div");
  p.style.cssText = "position:absolute;visibility:hidden;left:0;top:0;font-size:20px;line-height:1;white-space:nowrap;padding:0;border:0";
  p.textContent = "Rez";
  document.body.appendChild(p);
  const z = p.offsetHeight / 20;
  p.remove();
  return z > 0.5 ? z : 1;
}
function applyBig() {
  const z = fontZoom(), pref = bigPref();
  const big = pref === "on" || (pref === "auto" && z >= 1.15);
  document.documentElement.style.setProperty("--tz", Math.max(1, z).toFixed(3));
  document.body.classList.toggle("big", big);
  applyMini();
}
function applyMini() {
  const mini = document.body.classList.contains("big") && localStorage.getItem("plMini") !== "0";
  document.body.classList.toggle("mini", mini);
  $("plFold").title = mini ? "הצג את הנגן המלא" : "הקטן את הנגן";
  marqueeText = "";
  renderPlayer();
}
$("plFold").onclick = () => {
  localStorage.setItem("plMini", document.body.classList.contains("mini") ? "0" : "1");
  applyMini();
};
window.niggunFontChanged = applyBig; // the Android app calls this when the phone's font size changes
applyBig();

/* ============================================================ start */
paintIcons();
markView();
renderPlayerBtns();
setTab(S.tab);
renderParse();
poll();
setInterval(() => api("/api/ping", {}).catch(() => {}), 20000);
