/* v2 layer bootstrap: the app's own utilities, or local equivalents where the
   old bundle keeps them private. Loaded before the other v2 modules. */
var APP = window.__APP || {};
var el = APP.el || function (tag, attrs, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === "class") n.className = v;
    else if (k.startsWith("on") && typeof v === "function") n.addEventListener(k.slice(2), v);
    else if (k === "html") n.innerHTML = v;
    else n.setAttribute(k, v);
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) n.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  return n;
};
var toast = APP.toast || function (msg) { console.log(msg); };
var state = APP.state;
var now = APP.now || (() => Date.now());
var DAY = APP.DAY || 86400000;
var uid = APP.uid || ((p) => (p || "") + Math.random().toString(36).slice(2));
var shuffle = APP.shuffle || ((a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; });
var LEVELS = APP.LEVELS || ["A2", "B1", "B2", "C1"];
var SKILLS = APP.SKILLS || [
  { id: "listening", name: "Listening", icon: "listening" },
  { id: "reading", name: "Reading", icon: "reading" },
  { id: "writing", name: "Writing", icon: "writing" },
  { id: "speaking", name: "Speaking", icon: "speaking" },
  { id: "grammar", name: "Grammar", icon: "grammar" },
  { id: "vocabulary", name: "Vocabulary", icon: "vocabulary" }
];
function lvIdx(lv) { return Math.max(0, PATH_LEVELS.indexOf(lv)); }
function lvAt(i) { return PATH_LEVELS[Math.min(PATH_LEVELS.length - 1, Math.max(0, i))]; }
function startOfDay() { const d = new Date(); d.setHours(0, 0, 0, 0); return d.getTime(); }
function cxNear(lv) { const i = lvIdx(lv); return [lvAt(i - 1), lvAt(i), lvAt(i + 1)].filter((v, k, a) => a.indexOf(v) === k); }

/* the app's database, reached through its own opener (an IDBDatabase) */
var __dbP = null;
function v2db() { if (!__dbP) __dbP = window.__APP.openDb(); return __dbP; }
function v2req(r) {
  return new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
}
var db = {
  get: async (s, k) => v2req((await v2db()).transaction(s, "readonly").objectStore(s).get(k)),
  put: async (s, v) => v2req((await v2db()).transaction(s, "readwrite").objectStore(s).put(v)),
  del: async (s, k) => v2req((await v2db()).transaction(s, "readwrite").objectStore(s).delete(k)),
  all: async (s) => v2req((await v2db()).transaction(s, "readonly").objectStore(s).getAll()),
  byIndex: async (s, i, q) => v2req((await v2db()).transaction(s, "readonly").objectStore(s).index(i).getAll(q))
};
function appRoutes() { return (window.__APP && window.__APP.ROUTES) || []; }
function appTabFor() { return (window.__APP && window.__APP.TAB_FOR) || {}; }
async function v2Fetch(path) {
  const res = await fetch(path, { cache: "no-cache" });
  if (!res.ok) throw new Error("content " + path + " failed: " + res.status);
  return res.json();
}
async function v2CacheGet(path) {
  try { return await db.get("content", path); } catch (e) { return null; }
}
async function v2CachePut(path, json, version) {
  try { await db.put("content", { path, json, version, ts: now() }); } catch (e) {}
}
var speak = (...a) => APP.speak(...a);
var stop = (...a) => APP.stop && APP.stop(...a);
var Recognizer = APP.Recognizer;
function sttAvailable() { return !!(window.SpeechRecognition || window.webkitSpeechRecognition); }
function speakingMetrics(...a) { return APP.speakingMetrics(...a); }
var recordAttempt = (...a) => APP.recordAttempt(...a);
var recordEvent = (...a) => APP.recordEvent(...a);
var saveResult = (...a) => APP.saveResult(...a);
var saveAssessment = (...a) => APP.saveAssessment(...a);
var applyAssessmentLevels = (...a) => APP.applyAssessmentLevels && APP.applyAssessmentLevels(...a);
var allWords = (...a) => APP.allWords(...a);
var addWord = (...a) => APP.addWord(...a);
var gradeWord = (...a) => APP.gradeWord(...a);
var dueWords = (...a) => APP.dueWords(...a);
var attemptsSince = (...a) => APP.attemptsSince(...a);
var createProfile = (...a) => APP.createProfile(...a);
var setProfile = (...a) => APP.setProfile(...a);

/* small UI pieces the old bundle keeps private */
function sheet(node) {
  const back = el("div", { class: "sheet-backdrop", onclick: (e) => { if (e.target === back) back.remove(); } },
    el("div", { class: "sheet card" }, el("button", { class: "btn sm ghost", type: "button", onclick: () => back.remove() }, "Close"), node));
  document.body.append(back);
  return back;
}
function progressBar(value, max = 100) {
  const pct = max ? Math.max(0, Math.min(100, (value / max) * 100)) : 0;
  return el("div", { class: "bar" }, el("i", { style: "width:" + pct + "%" }));
}
function statTile(label, value, sub) {
  return el("div", { class: "card flat tight stack-sm" },
    el("div", { class: "section-label" }, label),
    el("div", { style: "font-size:1.25rem;font-weight:650" }, value),
    sub ? el("div", { class: "tiny faint" }, sub) : null);
}
function sectionTitle(text, right) {
  return el("div", { class: "row-between" }, el("div", { class: "section-label" }, text), right || null);
}
/* a small rule-based writing check: only rules that are always right */
function analyze(text) {
  const clean = String(text || "");
  const words = clean.trim() ? clean.trim().split(/\s+/) : [];
  const sentences = clean.split(/[.!?]+/).map((s) => s.trim()).filter(Boolean);
  const issues = [];
  const add = (m, s) => issues.push({ message: m, suggest: s || "" });
  if (/\bi\b/.test(clean)) add("Write I with a capital letter.", clean.replace(/\bi\b/g, "I"));
  if (/\s,|\s\./.test(clean)) add("No space before a comma or a full stop.");
  if (/\s{2,}/.test(clean)) add("Double space: keep one.");
  if (/\b(dont|cant|wont|isnt|didnt|doesnt|im|ive|id)\b/i.test(clean)) add("Apostrophe missing in a contraction.");
  if (/\balot\b/i.test(clean)) add("Write a lot as two words.");
  if (/\bmore better\b/i.test(clean)) add("more better: use better.");
  if (/\bdiscuss about\b/i.test(clean)) add("discuss about: use discuss.");
  if (/\bdepends of\b/i.test(clean)) add("depends of: use depends on.");
  if (/\binformations\b|\badvices\b|\bequipments\b/i.test(clean)) add("These nouns have no plural form.");
  if (/\bhe go\b|\bshe go\b|\bit go\b/i.test(clean)) add("Third person singular needs -s: he goes.");
  if (/\bI am agree\b/i.test(clean)) add("I am agree: use I agree.");
  if (/\bwent to home\b/i.test(clean)) add("go home takes no to.");
  if (/\b(\w+) \1\b/i.test(clean)) add("A word is repeated twice.");
  for (const s of sentences) if (/^[a-z]/.test(s)) add("A sentence starts with a small letter: " + s.slice(0, 24));
  if (words.length && words.length < 25) add("This is short for the task. Add one more idea.");
  return { words: words.length, sentences: sentences.length, issues };
}
async function todaySummary() {
  const s = startOfDay();
  const rows = (await attemptsSince(s)) || [];
  return { activities: rows.length, minutes: 0, correct: rows.filter((r) => r.correct).length };
}
async function streak() {
  const rows = (await attemptsSince(0)) || [];
  const days = new Set(rows.map((r) => new Date(r.ts).toDateString()));
  let n = 0;
  const d = new Date();
  for (;;) {
    if (days.has(d.toDateString())) { n += 1; d.setDate(d.getDate() - 1); } else break;
  }
  return n;
}
