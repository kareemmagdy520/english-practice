
(() => {
  function sourceLine(item) {
    const s = item && item.source;
    if (!s || !(s.title || s.attribution)) return el("span", { style: "display:none" });
    const text = s.attribution || [s.title, s.author, s.license].filter(Boolean).join(" \xB7 ");
    const row = el("div", { class: "tiny faint" }, "Source: " + text);
    if (s.url) {
      row.append(" ", el("a", { href: s.url, target: "_blank", rel: "noopener", class: "tiny" }, "open original"));
    }
    return row;
  }
  var __defProp = Object.defineProperty;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __esm = (fn, res, err) => function __init() {
    if (err) throw err[0];
    try {
      return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
    } catch (e) {
      throw err = [e], e;
    }
  };
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };

  // js/db.js
  function openDb() {
    if (_db) return Promise.resolve(_db);
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VER);
      req.onupgradeneeded = () => {
        const database = req.result;
        for (const [name, def] of Object.entries(STORES)) {
          let s;
          if (!database.objectStoreNames.contains(name)) s = database.createObjectStore(name, { keyPath: def.keyPath });
          else s = req.transaction.objectStore(name);
          for (const [iname, kp] of def.idx || []) {
            if (!s.indexNames.contains(iname)) s.createIndex(iname, kp);
          }
        }
      };
      req.onsuccess = () => {
        _db = req.result;
        resolve(_db);
      };
      req.onerror = () => reject(req.error);
      req.onblocked = () => reject(new Error("IndexedDB blocked by another tab"));
    });
  }
  function tx(store, mode) {
    return _db.transaction(store, mode).objectStore(store);
  }
  function uid(prefix = "") {
    const rnd = globalThis.crypto && crypto.randomUUID ? crypto.randomUUID().replace(/-/g, "").slice(0, 20) : Math.random().toString(36).slice(2) + Date.now().toString(36);
    return prefix + rnd;
  }
  var DB_NAME, DB_VER, STORES, _db, reqP, db;
  var init_db = __esm({
    "js/db.js"() {
      DB_NAME = "engp";
      DB_VER = 3;
      STORES = {
        meta: { keyPath: "k" },
        profiles: { keyPath: "id" },
        settings: { keyPath: "profileId" },
        events: { keyPath: "id", idx: [["byProfileTs", ["profileId", "ts"]]] },
        attempts: { keyPath: "id", idx: [["byProfileTs", ["profileId", "ts"]], ["byProfileSkill", ["profileId", "skill"]]] },
        results: { keyPath: "id", idx: [["byProfileTs", ["profileId", "ts"]], ["byProfileSkill", ["profileId", "skill"]]] },
        assessments: { keyPath: "id", idx: [["byProfileTs", ["profileId", "ts"]]] },
        skillState: { keyPath: ["profileId", "skill"] },
        vocab: { keyPath: "id", idx: [["byProfile", ["profileId"]], ["byProfileDue", ["profileId", "due"]]] },
        writing: { keyPath: "id", idx: [["byProfileTs", ["profileId", "ts"]]] },
        speaking: { keyPath: "id", idx: [["byProfileTs", ["profileId", "ts"]]] },
        levelHistory: { keyPath: "id", idx: [["byProfileTs", ["profileId", "ts"]]] },
        content: { keyPath: "path" },
        chunks: { keyPath: "id", idx: [["byDue", ["due"]]] },
        errors: { keyPath: "id" }
      };
      _db = null;
      reqP = (r) => new Promise((res, rej) => {
        r.onsuccess = () => res(r.result);
        r.onerror = () => rej(r.error);
      });
      db = {
        async get(store, key) {
          return reqP(tx(store, "readonly").get(key));
        },
        async put(store, val) {
          return reqP(tx(store, "readwrite").put(val));
        },
        async del(store, key) {
          return reqP(tx(store, "readwrite").delete(key));
        },
        async all(store) {
          return reqP(tx(store, "readonly").getAll());
        },
        async count(store) {
          return reqP(tx(store, "readonly").count());
        },
        async byIndex(store, index, query) {
          return reqP(tx(store, "readonly").index(index).getAll(query));
        },
        async byRange(store, index, lower, upper) {
          return reqP(tx(store, "readonly").index(index).getAll(IDBKeyRange.bound(lower, upper)));
        },
        async clearStore(store) {
          return reqP(tx(store, "readwrite").clear());
        }
      };
    }
  });

  // js/levels.js
  function overallLevel(skillLevels = {}) {
    const vals = Object.values(skillLevels).filter(Boolean).map(lvIdx).sort((a, b) => a - b);
    if (!vals.length) return null;
    if (vals.length < 3) return lvAt(Math.round(vals.reduce((a, b) => a + b, 0) / vals.length));
    return lvAt(vals[Math.floor((vals.length - 1) / 2)]);
  }
  var LEVELS, LV_NAME, SKILLS, SKILL, ASSESSED_SKILLS, lvIdx, lvAt;
  var init_levels = __esm({
    "js/levels.js"() {
      LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"];
      LV_NAME = { A1: "Beginner", A2: "Elementary", B1: "Intermediate", B2: "Upper Intermediate", C1: "Advanced", C2: "Proficient" };
      SKILLS = [
        { id: "listening", name: "Listening", ar: "\u0627\u0644\u0627\u0633\u062A\u0645\u0627\u0639", icon: "listening", desc: "Understand real speech at your level" },
        { id: "reading", name: "Reading", ar: "\u0627\u0644\u0642\u0631\u0627\u0621\u0629", icon: "reading", desc: "Read texts and answer on them" },
        { id: "writing", name: "Writing", ar: "\u0627\u0644\u0643\u062A\u0627\u0628\u0629", icon: "writing", desc: "Write, then get checked line by line" },
        { id: "speaking", name: "Speaking", ar: "\u0627\u0644\u062A\u062D\u062F\u062B", icon: "speaking", desc: "Speak on a prompt, measure what you said" },
        { id: "grammar", name: "Grammar", ar: "\u0627\u0644\u0642\u0648\u0627\u0639\u062F", icon: "grammar", desc: "Fix the patterns you keep missing" },
        { id: "vocabulary", name: "Vocabulary", ar: "\u0627\u0644\u0645\u0641\u0631\u062F\u0627\u062A", icon: "vocabulary", desc: "Words that come back until they stick" }
      ];
      SKILL = Object.fromEntries(SKILLS.map((s) => [s.id, s]));
      ASSESSED_SKILLS = SKILLS.map((s) => s.id);
      lvIdx = (lv) => Math.max(0, LEVELS.indexOf(lv));
      lvAt = (i) => LEVELS[Math.min(LEVELS.length - 1, Math.max(0, i))];
    }
  });

  // js/util.js
  function el(tag, attrs = {}, ...kids) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v === null || v === void 0 || v === false) continue;
      if (k === "class") n.className = v;
      else if (k === "html") n.innerHTML = v;
      else if (k === "text") n.textContent = v;
      else if (k.startsWith("on") && typeof v === "function") n.addEventListener(k.slice(2).toLowerCase(), v);
      else if (k === "dataset") Object.assign(n.dataset, v);
      else n.setAttribute(k, v === true ? "" : v);
    }
    for (const kid of kids.flat()) {
      if (kid === null || kid === void 0 || kid === false) continue;
      n.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
    }
    return n;
  }
  function fmtMin(ms) {
    const m = Math.round(ms / 6e4);
    if (m < 1) return ms > 0 ? "<1m" : "0m";
    if (m < 60) return `${m}m`;
    const h = Math.floor(m / 60), r = m % 60;
    return r ? `${h}h ${r}m` : `${h}h`;
  }
  function fmtDate(ts) {
    return new Date(ts).toLocaleDateString(void 0, { day: "numeric", month: "short" });
  }
  function fmtDateFull(ts) {
    return new Date(ts).toLocaleDateString(void 0, { day: "numeric", month: "short", year: "numeric" });
  }
  function pct(a, b) {
    return b ? Math.round(a / b * 100) : 0;
  }
  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
  function sample(arr, n) {
    return shuffle(arr).slice(0, n);
  }
  function toast(msg, ms = 2400) {
    const t = document.getElementById("toast");
    if (!t) return;
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(toast._t);
    toast._t = setTimeout(() => {
      t.hidden = true;
    }, ms);
  }
  function sheet(node) {
    const back = el("div", { class: "sheet-backdrop" });
    const s = el("div", { class: "sheet" }, node);
    back.append(s);
    function close() {
      back.remove();
      document.removeEventListener("keydown", onKey);
    }
    function onKey(e) {
      if (e.key === "Escape") close();
    }
    back.addEventListener("click", (e) => {
      if (e.target === back) close();
    });
    document.addEventListener("keydown", onKey);
    document.body.append(back);
    return { close, node: s };
  }
  var now, dayKey, startOfDay, DAY;
  var init_util = __esm({
    "js/util.js"() {
      now = () => Date.now();
      dayKey = (ts = Date.now()) => {
        const d = new Date(ts);
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      };
      startOfDay = (ts = Date.now()) => {
        const d = new Date(ts);
        d.setHours(0, 0, 0, 0);
        return d.getTime();
      };
      DAY = 864e5;
    }
  });

  // js/store.js
  var store_exports = {};
  __export(store_exports, {
    DEFAULT_SETTINGS: () => DEFAULT_SETTINGS,
    addWord: () => addWord,
    allWords: () => allWords,
    applyAssessmentLevels: () => applyAssessmentLevels,
    applyTheme: () => applyTheme,
    assessmentsAll: () => assessmentsAll,
    attemptsSince: () => attemptsSince,
    checkPin: () => checkPin,
    createProfile: () => createProfile,
    dueWords: () => dueWords,
    eventsSince: () => eventsSince,
    getSkill: () => getSkill,
    gradeWord: () => gradeWord,
    hashPin: () => hashPin,
    initState: () => initState,
    levelHistoryAll: () => levelHistoryAll,
    listProfiles: () => listProfiles,
    recordAttempt: () => recordAttempt,
    recordEvent: () => recordEvent,
    refreshPracticeLevel: () => refreshPracticeLevel,
    resultsSince: () => resultsSince,
    saveAssessment: () => saveAssessment,
    saveResult: () => saveResult,
    saveSettings: () => saveSettings,
    setProfile: () => setProfile,
    signOut: () => signOut,
    state: () => state,
    todayRange: () => todayRange
  });
  async function initState() {
    const last = await db.get("meta", "session");
    if (last && last.profileId) {
      const p = await db.get("profiles", last.profileId);
      if (p) await setProfile(p);
    }
    return state.profile;
  }
  async function listProfiles() {
    const all = await db.all("profiles");
    return all.sort((a, b) => (b.lastLoginAt || 0) - (a.lastLoginAt || 0));
  }
  async function createProfile({ name, pin, avatar }) {
    const id = uid("p_");
    const salt = uid();
    const pinHash = pin ? await hashPin(pin, salt) : null;
    const profile = { id, name: name.trim(), avatar: avatar || "\u{1F989}", salt, pinHash, createdAt: now(), lastLoginAt: now() };
    await db.put("profiles", profile);
    await db.put("settings", { profileId: id, ...DEFAULT_SETTINGS });
    await db.put("meta", { k: "session", profileId: id });
    await setProfile(profile);
    return profile;
  }
  async function hashPin(pin, salt) {
    const data = new TextEncoder().encode(`${salt}:${pin}`);
    const buf = await crypto.subtle.digest("SHA-256", data);
    return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
  }
  async function checkPin(profile, pin) {
    if (!profile.pinHash) return true;
    return await hashPin(pin, profile.salt) === profile.pinHash;
  }
  async function setProfile(profile) {
    state.profile = profile;
    const s = await db.get("settings", profile.id);
    state.settings = { ...DEFAULT_SETTINGS, ...s || {} };
    await db.put("settings", state.settings);
    state.skillState = {};
    for (const sk of SKILLS) {
      const st = await db.get("skillState", [profile.id, sk.id]);
      state.skillState[sk.id] = st || {
        profileId: profile.id,
        skill: sk.id,
        verifiedLevel: null,
        practiceLevel: null,
        verifiedAt: null,
        evidence: { items: 0, correct: 0 },
        checkedAt: null
      };
    }
    profile.lastLoginAt = now();
    await db.put("profiles", profile);
    await db.put("meta", { k: "session", profileId: profile.id });
    applyTheme(state.settings.theme);
    return state.profile;
  }
  async function signOut() {
    state.profile = null;
    state.settings = null;
    state.skillState = {};
    await db.put("meta", { k: "session", profileId: null });
  }
  async function saveSettings(patch) {
    state.settings = { ...state.settings, ...patch };
    await db.put("settings", state.settings);
    applyTheme(state.settings.theme);
    return state.settings;
  }
  function applyTheme(theme) {
    const sys = window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
    const t = theme === "system" ? sys : theme;
    document.documentElement.dataset.theme = t;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", t === "light" ? "#f4f2ee" : "#0a0d12");
  }
  async function recordEvent({ skill, kind, durationMs = 0, items = 0, correct = 0, level = null, topic = null, tags = [], note = "" }) {
    const ev = {
      id: uid("e_"),
      profileId: state.profile.id,
      ts: now(),
      skill,
      kind,
      durationMs: Math.max(0, Math.round(durationMs)),
      items,
      correct,
      level,
      topic,
      tags,
      note
    };
    await db.put("events", ev);
    return ev;
  }
  async function recordAttempt({ skill, itemId, itemType, level, topic = null, correct, tags = [], ms = 0, noAccuracy = false }) {
    const a = { id: uid("a_"), profileId: state.profile.id, ts: now(), skill, itemId, itemType, level, topic, correct: !!correct, tags, ms, noAccuracy };
    await db.put("attempts", a);
    return a;
  }
  async function saveResult({ skill, contentId, level, topic, answers, score, total, timeMs }) {
    const r = { id: uid("r_"), profileId: state.profile.id, ts: now(), skill, contentId, level, topic, answers, score, total, timeMs };
    await db.put("results", r);
    return r;
  }
  async function saveAssessment(rec) {
    const a = { id: uid("as_"), profileId: state.profile.id, ts: now(), ...rec };
    await db.put("assessments", a);
    return a;
  }
  function getSkill(skill) {
    return state.skillState[skill];
  }
  async function applyAssessmentLevels(levels, { type = "placement", confidence = {} } = {}) {
    const changed = [];
    for (const [skill, lv] of Object.entries(levels)) {
      if (!lv || !SKILL[skill]) continue;
      const st = state.skillState[skill];
      const from = st.verifiedLevel;
      st.verifiedLevel = lv;
      st.verifiedAt = now();
      st.practiceLevel = lv;
      st.evidence = { items: 0, correct: 0, since: now() };
      state.skillState[skill] = st;
      await db.put("skillState", st);
      if (from !== lv) {
        const h = { id: uid("lh_"), profileId: state.profile.id, ts: now(), skill, from, to: lv, reason: type, confidence: confidence[skill] || null };
        await db.put("levelHistory", h);
        changed.push({ skill, from, to: lv });
      }
    }
    return changed;
  }
  async function refreshPracticeLevel(skill) {
    const st = state.skillState[skill];
    if (!st || !st.verifiedLevel) return st;
    const recent = (await db.byIndex("attempts", "byProfileSkill", [state.profile.id, skill])).slice(-14);
    if (recent.length < 8) return st;
    const acc = recent.filter((a) => a.correct).length / recent.length;
    const atLevel = recent.filter((a) => a.level === st.practiceLevel);
    const accAt = atLevel.length >= 5 ? atLevel.filter((a) => a.correct).length / atLevel.length : acc;
    let next = st.practiceLevel || st.verifiedLevel;
    if (accAt >= 0.85 && recent.length >= 10) next = lvAt(lvIdx(st.verifiedLevel) + 1);
    else if (accAt < 0.55) next = lvAt(Math.max(0, lvIdx(st.verifiedLevel) - 1));
    else next = st.verifiedLevel;
    if (next !== st.practiceLevel) {
      const h = { id: uid("lh_"), profileId: state.profile.id, ts: now(), skill, from: st.practiceLevel, to: next, reason: "practice-drift", confidence: Math.round(accAt * 100) / 100 };
      await db.put("levelHistory", h);
    }
    st.practiceLevel = next;
    state.skillState[skill] = st;
    await db.put("skillState", st);
    return st;
  }
  async function addWord(entry, source = "manual") {
    const existing = (await db.byIndex("vocab", "byProfile", [state.profile.id])).find((v) => v.word.toLowerCase() === entry.word.toLowerCase());
    if (existing) return { word: existing, isNew: false };
    const w = {
      id: uid("w_"),
      profileId: state.profile.id,
      word: entry.word,
      pos: entry.pos || "",
      level: entry.level || null,
      ar: entry.ar || "",
      def: entry.def || "",
      example: entry.example || "",
      syn: entry.syn || [],
      ant: entry.ant || [],
      col: entry.col || [],
      fam: entry.fam || [],
      addedAt: now(),
      source,
      due: now(),
      interval: 0,
      ease: 2.5,
      reps: 0,
      lapses: 0,
      lastGrade: null,
      lastReviewed: null
    };
    await db.put("vocab", w);
    return { word: w, isNew: true };
  }
  async function allWords() {
    return db.byIndex("vocab", "byProfile", [state.profile.id]);
  }
  async function dueWords(limit = 40) {
    const all = await allWords();
    const t = now();
    return all.filter((w) => w.due <= t).sort((a, b) => a.due - b.due).slice(0, limit);
  }
  async function gradeWord(wordId, grade) {
    const w = await db.get("vocab", wordId);
    if (!w) return null;
    let { ease, interval, reps, lapses } = w;
    if (grade === 0) {
      lapses += 1;
      interval = 0;
      ease = Math.max(1.3, ease - 0.2);
    } else {
      if (reps === 0) interval = grade === 1 ? 1 : grade === 2 ? 2 : 4;
      else interval = Math.max(1, Math.round(interval * (grade === 1 ? 1.2 : grade === 2 ? ease : ease * 1.35)));
      ease = Math.min(3, ease + (grade === 3 ? 0.12 : grade === 1 ? -0.08 : 0.02));
      reps += 1;
    }
    w.ease = Math.round(ease * 100) / 100;
    w.interval = interval;
    w.reps = reps;
    w.lapses = lapses;
    w.lastGrade = grade;
    w.lastReviewed = now();
    w.due = now() + (grade === 0 ? 10 * 6e4 : interval * DAY);
    await db.put("vocab", w);
    return w;
  }
  async function eventsSince(ts) {
    return db.byRange("events", "byProfileTs", [state.profile.id, ts], [state.profile.id, now() + 1]);
  }
  async function attemptsSince(ts, skill) {
    const rows = await db.byRange("attempts", "byProfileTs", [state.profile.id, ts], [state.profile.id, now() + 1]);
    return skill ? rows.filter((r) => r.skill === skill) : rows;
  }
  async function resultsSince(ts) {
    return db.byRange("results", "byProfileTs", [state.profile.id, ts], [state.profile.id, now() + 1]);
  }
  async function assessmentsAll() {
    const rows = await db.byRange("assessments", "byProfileTs", [state.profile.id, 0], [state.profile.id, now() + 1]);
    return rows.sort((a, b) => a.ts - b.ts);
  }
  async function levelHistoryAll() {
    const rows = await db.byRange("levelHistory", "byProfileTs", [state.profile.id, 0], [state.profile.id, now() + 1]);
    return rows.sort((a, b) => a.ts - b.ts);
  }
  function todayRange() {
    const s = startOfDay();
    return [s, s + DAY];
  }
  var state, DEFAULT_SETTINGS;
  var init_store = __esm({
    "js/store.js"() {
      init_db();
      init_levels();
      init_util();
      state = {
        profile: null,
        settings: null,
        skillState: {},
        // skill -> {profileId, skill, verifiedLevel, practiceLevel, verifiedAt, evidence}
        offline: !navigator.onLine,
        swReady: false
      };
      DEFAULT_SETTINGS = {
        theme: "dark",
        ttsRate: 0.92,
        ttsVoiceURI: "",
        dailyGoalMin: 15,
        arabicHelp: true,
        reduceMotion: false,
        showLevelBadge: true
      };
    }
  });

  // js/views/welcome.js
  var welcome_exports = {};
  __export(welcome_exports, {
    render: () => render
  });
  async function render(root) {
    const profiles = await listProfiles();
    root.append(
      el(
        "section",
        { class: "stack", style: "max-width:520px;margin:6vh auto 0" },
        el(
          "div",
          { class: "stack-sm" },
          el(
            "div",
            { class: "row", style: "gap:10px" },
            el("span", { class: "brand-dot" }),
            el("span", { class: "section-label" }, "English practice")
          ),
          el("h1", { style: "font-size:2rem" }, "Practice, not a course."),
          el("p", { class: "muted" }, "Assessment first, then the four skills, vocabulary that comes back, and progress measured from what you actually did. Everything is stored on this device.")
        ),
        profiles.length ? profileList(profiles) : null,
        newProfileCard(),
        el(
          "p",
          { class: "tiny faint center", style: "margin-top:6px" },
          "Local profile on this device. Cross-device sync needs a server (not built yet)."
        )
      )
    );
  }
  function profileList(profiles) {
    return el(
      "div",
      { class: "card stack" },
      el("div", { class: "section-label" }, "Continue as"),
      el("div", { class: "list" }, ...profiles.map((p) => el(
        "button",
        {
          class: "list-row",
          type: "button",
          onclick: () => pick(p)
        },
        el("span", { class: "badge-level", style: "background:var(--surface-3);color:var(--text)" }, p.avatar || (p.name || "K")[0].toUpperCase()),
        el(
          "span",
          { class: "grow" },
          el("div", { class: "t" }, p.name),
          el("div", { class: "tiny muted" }, p.pinHash ? "PIN protected" : "No PIN")
        ),
        el("span", { class: "faint" }, "\u2192")
      )))
    );
  }
  async function pick(p) {
    if (p.pinHash) {
      const pin = prompt(`PIN for ${p.name}`);
      if (pin === null) return;
      if (!await checkPin(p, pin)) {
        toast("Wrong PIN");
        return;
      }
    }
    await setProfile(p);
    location.hash = "/home";
  }
  function newProfileCard() {
    const name = el("input", { class: "field", placeholder: "Your name", maxlength: "24", autocomplete: "off" });
    const pin = el("input", { class: "field", placeholder: "PIN (optional, 4+ digits)", inputmode: "numeric", maxlength: "8", type: "password" });
    const avatar = el("input", { class: "field", placeholder: "Initial", maxlength: "2", style: "max-width:110px;text-transform:uppercase" });
    const btn = el("button", { class: "btn primary block", type: "button" }, "Create profile");
    btn.addEventListener("click", async () => {
      const n = name.value.trim();
      if (n.length < 2) {
        toast("Type a name first");
        name.focus();
        return;
      }
      if (pin.value && pin.value.length < 4) {
        toast("PIN needs 4 digits or none");
        return;
      }
      btn.disabled = true;
      try {
        await createProfile({ name: n, pin: pin.value || null, avatar: (avatar.value || n[0] || "K").toUpperCase() });
        location.hash = "/home";
      } catch (e) {
        toast("Could not create profile");
        btn.disabled = false;
      }
    });
    return el(
      "div",
      { class: "card stack" },
      el("div", { class: "section-label" }, "New profile"),
      el("div", { class: "stack-sm" }, name, pin, el("div", { class: "row" }, avatar, btn))
    );
  }
  var init_welcome = __esm({
    "js/views/welcome.js"() {
      init_util();
      init_store();
    }
  });

  // js/content.js
  var CX_BASE = "./content/";
  async function cxFetch(path) {
    const res = await fetch(path, { cache: "no-cache" });
    if (!res.ok) throw new Error("content " + path + " failed: " + res.status);
    return res.json();
  }
  async function cxCacheGet(path) {
    try {
      return await db.get("content", path);
    } catch (e) {
      return null;
    }
  }
  async function cxCachePut(path, json, version) {
    try {
      await db.put("content", { path, json, version, ts: now() });
    } catch (e) {
    }
  }
  async function cxIndex() {
    if (cxIdx) return cxIdx;
    const path = CX_BASE + "index.json";
    try {
      const fresh = await cxFetch(path);
      cxIdx = fresh;
      cxCachePut(path, fresh, fresh.version);
      return fresh;
    } catch (e) {
      const hit = await cxCacheGet(path);
      if (hit && hit.json) {
        cxIdx = hit.json;
        return hit.json;
      }
      throw e;
    }
  }
  async function cxChunk(rel) {
    if (cxChunks.has(rel)) return cxChunks.get(rel);
    const index = await cxIndex();
    const path = CX_BASE + rel;
    const hit = await cxCacheGet(path);
    if (hit && hit.version === index.version) {
      cxChunks.set(rel, hit.json);
      return hit.json;
    }
    try {
      const fresh = await cxFetch(path);
      cxChunks.set(rel, fresh);
      cxCachePut(path, fresh, index.version);
      return fresh;
    } catch (e) {
      if (hit && hit.json) {
        cxChunks.set(rel, hit.json);
        return hit.json;
      }
      throw e;
    }
  }
  function cxNear(level) {
    const i = lvIdx(level);
    return [lvAt(i - 1), lvAt(i), lvAt(i + 1)].filter((v, k, a) => a.indexOf(v) === k);
  }
  var content = {
    async index() {
      return cxIndex();
    },
    async counts() {
      return (await cxIndex()).counts;
    },
    // metadata for a skill's library (no passage text), straight from the manifest
    async list(skill) {
      const index = await cxIndex();
      return ((index.skills || {})[skill] || {}).items || [];
    },
    // one full activity, fetching only the level+topic file that holds it
    async get(skill, id) {
      const rows = await content.list(skill);
      const row = rows.find((r) => r.id === id);
      if (!row) return null;
      const doc = await cxChunk(row.chunk);
      const key = skill === "reading" ? "passages" : skill === "listening" ? "scripts" : "prompts";
      return (doc[key] || []).find((x) => x.id === id) || null;
    },
    // a full activity near a level, from metadata only
    async pick(skill, level, { exclude = [], filter = null } = {}) {
      const rows = (await content.list(skill)).filter((r) => !exclude.includes(r.id) && (!filter || filter(r)));
      if (!rows.length) return null;
      const exact = rows.filter((r) => r.level === level);
      const pool = exact.length ? exact : rows;
      const row = pool[Math.floor(Math.random() * pool.length)];
      return content.get(skill, row.id);
    },
    async grammarTopics() {
      return (await cxIndex()).grammar.topics || [];
    },
    async grammarItems(levels) {
      const index = await cxIndex();
      const have = index.grammar.levels || {};
      const want = (levels || Object.keys(have)).filter((lv) => have[lv]);
      const docs = await Promise.all(want.map((lv) => cxChunk("grammar/" + lv + ".json")));
      return docs.reduce((all, d) => all.concat(d.items || []), []);
    },
    async vocab(levels) {
      const index = await cxIndex();
      const have = index.vocab.levels || {};
      const want = (levels || Object.keys(have)).filter((lv) => have[lv]);
      const docs = await Promise.all(want.map((lv) => cxChunk("vocab/" + lv + ".json")));
      return docs.reduce((all, d) => all.concat(d.words || []), []);
    },
    async vocabDict() {
      const doc = await cxChunk("vocab/dict.json");
      return doc.words || [];
    },
    clear() {
      cxIdx = null;
      cxChunks.clear();
    }
  };
  var cxIdx, cxChunks;
  var init_content = __esm({
    "js/content.js"() {
      init_db();
      init_levels();
      init_util();
      cxIdx = null;
      cxChunks = /* @__PURE__ */ new Map();
    }
  });

  // js/grammarGen.js
  var grammarGen_exports = {};
  __export(grammarGen_exports, {
    generate: () => generate
  });
  function mcq({ id, level, topic, tags, q, correct, distractors, explain }) {
    const options = shuffle([correct, ...distractors.slice(0, 3)]);
    return { id, level, topic, tags, q, options, answer: options.indexOf(correct), explain, generated: true };
  }
  function generate(level = "B1", n = 6) {
    const pool = [];
    for (const lv of LEVELS) {
      if (Math.abs(lvIdx(lv) - lvIdx(level)) <= 1 && GENS[lv]) pool.push(...GENS[lv]);
    }
    const out = [];
    for (let i = 0; i < n && pool.length; i++) out.push(pick2(pool)());
    return out;
  }
  var NOUNS, VERBS3, IRREG, TIMES, ADJ, PLACES, pick2, GENS;
  var init_grammarGen = __esm({
    "js/grammarGen.js"() {
      init_util();
      init_levels();
      NOUNS = [
        ["apple", "an"],
        ["idea", "an"],
        ["hour", "an"],
        ["university", "a"],
        ["office", "an"],
        ["hotel", "a"],
        ["engineer", "an"],
        ["mistake", "a"],
        ["email", "an"],
        ["problem", "a"],
        ["answer", "an"],
        ["question", "a"]
      ];
      VERBS3 = [
        ["go", "goes"],
        ["work", "works"],
        ["study", "studies"],
        ["watch", "watches"],
        ["finish", "finishes"],
        ["try", "tries"],
        ["carry", "carries"],
        ["miss", "misses"],
        ["teach", "teaches"],
        ["fly", "flies"],
        ["do", "does"],
        ["have", "has"]
      ];
      IRREG = [
        ["go", "went"],
        ["see", "saw"],
        ["take", "took"],
        ["write", "wrote"],
        ["speak", "spoke"],
        ["make", "made"],
        ["give", "gave"],
        ["come", "came"],
        ["know", "knew"],
        ["think", "thought"],
        ["buy", "bought"],
        ["send", "sent"]
      ];
      TIMES = ["yesterday", "last week", "two days ago", "last month", "on Monday"];
      ADJ = [
        ["easy", "easier"],
        ["big", "bigger"],
        ["good", "better"],
        ["bad", "worse"],
        ["expensive", "more expensive"],
        ["difficult", "more difficult"],
        ["happy", "happier"],
        ["busy", "busier"]
      ];
      PLACES = [["the airport", "at"], ["Cairo", "in"], ["the office", "at"], ["Egypt", "in"], ["the station", "at"], ["London", "in"]];
      pick2 = (a) => a[Math.floor(Math.random() * a.length)];
      GENS = {
        A1: [
          () => {
            const [n, art] = pick2(NOUNS);
            return mcq({ id: `gen_an_${n}`, level: "A1", topic: "articles", tags: ["article-a-an"], q: `Choose the correct article: ___ ${n}.`, correct: art, distractors: [art === "a" ? "an" : "a", "the", "\u2014"], explain: `\u201C${n}\u201D starts with a ${art === "an" ? "vowel" : "consonant"} sound, so \u201C${art}\u201D.` });
          },
          () => {
            const [b, t] = pick2(VERBS3);
            const subj = pick2(["He", "She", "My brother", "The manager"]);
            return mcq({ id: `gen_3s_${b}`, level: "A1", topic: "present-simple", tags: ["third-person-s"], q: `${subj} ___ every day.`, correct: t, distractors: [b, `${b}ing`, `is ${b}`], explain: `Third person singular: ${b} \u2192 ${t}.` });
          },
          () => {
            const [place, prep] = pick2(PLACES);
            return mcq({ id: `gen_prep_${place}`, level: "A1", topic: "prepositions-place", tags: ["preposition"], q: `I arrived ___ ${place} at six.`, correct: prep, distractors: [prep === "in" ? "at" : "in", "to", "on"], explain: `We arrive in a city or country, at a building or point: ${prep} ${place}.` });
          }
        ],
        A2: [
          () => {
            const [b, p] = pick2(IRREG);
            const t = pick2(TIMES);
            return mcq({ id: `gen_past_${b}`, level: "A2", topic: "past-simple", tags: ["tense-past"], q: `I ___ to the office ${t}. (${b})`, correct: p, distractors: [b, `${b}ed`, `was ${b}`], explain: `Irregular past: ${b} \u2192 ${p}.` });
          },
          () => {
            const [a, c] = pick2(ADJ);
            return mcq({ id: `gen_cmp_${a}`, level: "A2", topic: "comparatives", tags: ["comparative"], q: `This option is ___ than the other one. (${a})`, correct: c, distractors: [`more ${a}`, `${a}er`, `most ${a}`], explain: `Comparative of \u201C${a}\u201D is \u201C${c}\u201D.` });
          },
          () => mcq({ id: "gen_much_many", level: "A2", topic: "quantifiers", tags: ["countability"], q: "How ___ documents did you send?", correct: "many", distractors: ["much", "a lot", "few"], explain: "documents is countable \u2192 many." })
        ],
        B1: [
          () => {
            const v = pick2(["review", "sign", "check"]);
            return mcq({ id: `gen_pass_${v}`, level: "B1", topic: "passive", tags: ["passive"], q: `The contract ___ before the meeting. (${v})`, correct: `was ${v}ed`, distractors: [`${v}ed`, `is ${v}`, `has ${v}`], explain: "Past passive: was/were + past participle." });
          },
          () => mcq({ id: "gen_for_since", level: "B1", topic: "present-perfect", tags: ["present-perfect", "preposition-time"], q: "I have worked here ___ 2019.", correct: "since", distractors: ["for", "from", "during"], explain: "since + starting point; for + period." }),
          () => mcq({ id: "gen_cond1", level: "B1", topic: "conditionals-1", tags: ["conditionals"], q: "If the client ___ today, we will start tomorrow.", correct: "confirms", distractors: ["will confirm", "confirmed", "is confirming"], explain: "First conditional: if + present simple, will + verb." })
        ],
        B2: [
          () => mcq({ id: "gen_cond3", level: "B2", topic: "conditionals-3", tags: ["conditionals"], q: "If we ___ the clause, we would not have lost the case.", correct: "had checked", distractors: ["checked", "have checked", "would check"], explain: "Third conditional: if + past perfect, would have + participle." }),
          () => mcq({ id: "gen_hedge", level: "B2", topic: "hedging", tags: ["register"], q: "Which is the most professional way to disagree in an email?", correct: "I am not entirely convinced that this approach will work.", distractors: ["That is wrong.", "No way.", "You are mistaken."], explain: "Hedged disagreement keeps the relationship and the register." }),
          () => mcq({ id: "gen_prep_dep", level: "B2", topic: "prepositions-dependent", tags: ["preposition"], q: "The outcome depends ___ how the court interprets the clause.", correct: "on", distractors: ["of", "from", "in"], explain: "depend on." })
        ],
        C1: [
          () => mcq({ id: "gen_inv", level: "C1", topic: "inversion", tags: ["inversion"], q: "Not only ___ the deadline, but the report was also incomplete.", correct: "did they miss", distractors: ["they missed", "they did miss", "missed they"], explain: "After \u201Cnot only\u201D, invert subject and auxiliary." }),
          () => mcq({ id: "gen_subj", level: "C1", topic: "subjunctive", tags: ["subjunctive", "register"], q: "The committee recommended that the contract ___ revised.", correct: "be", distractors: ["is", "was", "will be"], explain: "Mandative subjunctive after recommend: that it be." }),
          () => mcq({ id: "gen_precision", level: "C1", topic: "precision", tags: ["register"], q: "Which wording is least ambiguous in a contract?", correct: "Payment shall be made within thirty (30) days of the invoice date.", distractors: ["Payment will be made soon.", "Payment is expected promptly.", "Payment will follow in due course."], explain: "A fixed period and a clear reference point remove ambiguity." })
        ]
      };
    }
  });

  // js/engine.js
  function practiceLevel(skill) {
    const st = getSkill(skill);
    return st && (st.practiceLevel || st.verifiedLevel) || "A2";
  }
  async function seenIds(skill) {
    const rows = await db.byIndex("results", "byProfileSkill", [state.profile.id, skill]);
    return new Set(rows.map((r) => r.contentId));
  }
  async function nextActivity(skill, { exclude = [], forceLevel = null } = {}) {
    const lv = forceLevel || practiceLevel(skill);
    const seen = await seenIds(skill);
    const items = await content.list(skill);
    if (!items.length) return null;
    const scored = items.map((it) => {
      const d = Math.abs(lvIdx(it.level) - lvIdx(lv));
      let w = d === 0 ? 70 : d === 1 && lvIdx(it.level) > lvIdx(lv) ? 20 : d === 1 ? 12 : 2;
      if (seen.has(it.id)) w *= 0.15;
      if (exclude.includes(it.id)) w = 0;
      return { it, w };
    }).filter((x) => x.w > 0);
    let chosen = null;
    if (!scored.length) {
      chosen = items[Math.floor(Math.random() * items.length)];
    } else {
      const total = scored.reduce((a, b) => a + b.w, 0);
      let r = Math.random() * total;
      for (const s of scored) {
        r -= s.w;
        if (r <= 0) {
          chosen = s.it;
          break;
        }
      }
      if (!chosen) chosen = scored[0].it;
    }
    return await content.get(skill, chosen.id);
  }
  async function grammarPool(level, { tags = [], limit = 20 } = {}) {
    const gen = (await Promise.resolve().then(() => (init_grammarGen(), grammarGen_exports))).generate(level, 8);
    const saved = await content.grammarItems(cxNear(level));
    let pool = [...saved, ...gen];
    pool = pool.filter((it) => lvIdx(it.level) <= lvIdx(level) + 1 && lvIdx(it.level) >= lvIdx(level) - 1);
    if (tags.length) {
      const targeted = pool.filter((it) => (it.tags || []).some((t) => tags.includes(t)));
      pool = targeted.length >= limit ? targeted : pool;
    }
    return shuffle(pool).slice(0, limit);
  }
  async function vocabQuiz(level, n = 8) {
    const words = await content.vocab(cxNear(level));
    const known = new Set((await allWords()).map((w) => w.word.toLowerCase()));
    let pool = words.filter((w) => lvIdx(w.level) <= lvIdx(level) + 1);
    if (pool.length < 4) pool = words;
    const picks = sample(pool, n);
    return picks.map((w) => {
      const others = sample(pool.filter((x) => x.word !== w.word), 3).map((x) => x.ar);
      const options = shuffle([w.ar, ...others]);
      return {
        id: `vq_${w.word}`,
        skill: "vocabulary",
        level: w.level,
        topic: "meaning",
        q: `What does \u201C${w.word}\u201D mean?`,
        options,
        answer: options.indexOf(w.ar),
        explain: `${w.word} (${w.pos}) \u2014 ${w.def}${w.example ? ` Example: ${w.example}` : ""}`,
        tags: ["vocab-meaning"],
        word: w.word,
        known: known.has(w.word.toLowerCase())
      };
    });
  }
  async function weakTags(limit = 5) {
    const rows = await attemptsSince(now() - 30 * DAY);
    const tally = /* @__PURE__ */ new Map();
    for (const a of rows) {
      if (a.correct) continue;
      for (const t of a.tags || []) tally.set(t, (tally.get(t) || 0) + 1);
    }
    return [...tally.entries()].sort((a, b) => b[1] - a[1]).slice(0, limit).map(([tag, n]) => ({ tag, n }));
  }
  function tagLabel(tag) {
    return tag.replace(/-/g, " ");
  }
  async function planSession(minutes, { skills = null } = {}) {
    const pool = skills && skills.length ? skills : SKILLS.map((s) => s.id);
    const blocks = [];
    if (minutes <= 5) return [{ skill: pool[0] || "vocabulary", minutes: 5 }];
    const per = minutes <= 10 ? 5 : minutes <= 15 ? 7 : minutes <= 30 ? 10 : 15;
    const order = shuffle(pool);
    let left = minutes;
    let i = 0;
    while (left >= 3) {
      const m = Math.min(per, left);
      blocks.push({ skill: order[i % order.length], minutes: m });
      left -= m;
      i += 1;
    }
    return blocks;
  }
  var init_engine = __esm({
    "js/engine.js"() {
      init_content();
      init_store();
      init_db();
      init_levels();
      init_util();
    }
  });

  // js/analytics.js
  async function todaySummary() {
    const s = startOfDay();
    const evs = await eventsSince(s);
    const bySkill = {};
    let total = 0;
    for (const e of evs) {
      bySkill[e.skill] = (bySkill[e.skill] || 0) + e.durationMs;
      total += e.durationMs;
    }
    const words = await allWords();
    return {
      minutes: Math.round(total / 6e4),
      bySkill,
      activities: evs.length,
      wordsAdded: words.filter((w) => w.addedAt >= s).length,
      wordsReviewed: words.filter((w) => (w.lastReviewed || 0) >= s).length
    };
  }
  async function dailySeries(days = 14) {
    const from = startOfDay() - (days - 1) * DAY;
    const evs = await eventsSince(from);
    const map = /* @__PURE__ */ new Map();
    for (let i = 0; i < days; i++) {
      const k = dayKey(from + i * DAY);
      map.set(k, { day: k, ts: from + i * DAY, ms: 0, bySkill: {}, items: 0, correct: 0 });
    }
    for (const e of evs) {
      const row2 = map.get(dayKey(e.ts));
      if (!row2) continue;
      row2.ms += e.durationMs;
      row2.bySkill[e.skill] = (row2.bySkill[e.skill] || 0) + e.durationMs;
    }
    const atts = await attemptsSince(from);
    for (const a of atts) {
      const row2 = map.get(dayKey(a.ts));
      if (!row2) continue;
      row2.items += 1;
      row2.correct += a.correct ? 1 : 0;
    }
    return [...map.values()];
  }
  async function streak() {
    const evs = await eventsSince(0);
    const days = new Set(evs.map((e) => dayKey(e.ts)));
    let n = 0;
    let d = startOfDay();
    if (!days.has(dayKey(d))) d -= DAY;
    while (days.has(dayKey(d))) {
      n += 1;
      d -= DAY;
    }
    return n;
  }
  async function accuracyBySkill(days = 30) {
    const atts = (await attemptsSince(now() - days * DAY)).filter((a) => !a.noAccuracy);
    const out = {};
    for (const a of atts) {
      const o = out[a.skill] = out[a.skill] || { n: 0, correct: 0 };
      o.n += 1;
      o.correct += a.correct ? 1 : 0;
    }
    for (const k of Object.keys(out)) out[k].acc = pct(out[k].correct, out[k].n);
    return out;
  }
  async function weaknessReport() {
    const atts = (await attemptsSince(now() - 60 * DAY)).filter((a) => !a.noAccuracy);
    const tags = /* @__PURE__ */ new Map();
    const types = /* @__PURE__ */ new Map();
    for (const a of atts) {
      const t = types.get(a.itemType || "item") || { n: 0, correct: 0 };
      t.n += 1;
      t.correct += a.correct ? 1 : 0;
      types.set(a.itemType || "item", t);
      if (a.correct) continue;
      for (const tag of a.tags || []) tags.set(tag, (tags.get(tag) || 0) + 1);
    }
    const words = await allWords();
    const leeches = words.filter((w) => w.lapses >= 2).sort((a, b) => b.lapses - a.lapses).slice(0, 8);
    const weakTypes = [...types.entries()].map(([k, v]) => ({ type: k, ...v, acc: pct(v.correct, v.n) })).filter((x) => x.n >= 4).sort((a, b) => a.acc - b.acc).slice(0, 4);
    return {
      tags: [...tags.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([tag, n]) => ({ tag, n })),
      leeches,
      weakTypes,
      totalMisses: atts.filter((a) => !a.correct).length,
      totalItems: atts.length
    };
  }
  async function compareWindows(days = 7) {
    const end = now();
    const mid = end - days * DAY;
    const start = end - 2 * days * DAY;
    const cur = await eventsSince(mid);
    const prev = (await eventsSince(start)).filter((e) => e.ts < mid);
    const curA = (await attemptsSince(mid)).filter((a) => !a.noAccuracy);
    const prevA = (await attemptsSince(start)).filter((a) => a.ts < mid && !a.noAccuracy);
    const sum = (rows) => rows.reduce((a, e) => a + e.durationMs, 0);
    return {
      days,
      curMs: sum(cur),
      prevMs: sum(prev),
      curAcc: curA.length ? pct(curA.filter((a) => a.correct).length, curA.length) : null,
      prevAcc: prevA.length ? pct(prevA.filter((a) => a.correct).length, prevA.length) : null,
      curItems: curA.length,
      prevItems: prevA.length,
      curActivities: cur.length,
      prevActivities: prev.length,
      hasData: cur.length > 0 || prev.length > 0,
      hasBoth: cur.length > 0 && prev.length > 0
    };
  }
  async function report(rangeDays = 7) {
    const from = now() - rangeDays * DAY;
    const evs = await eventsSince(from);
    const atts = (await attemptsSince(from)).filter((a) => !a.noAccuracy);
    const bySkill = {};
    for (const e of evs) {
      const o = bySkill[e.skill] = bySkill[e.skill] || { ms: 0, activities: 0, items: 0, correct: 0 };
      o.ms += e.durationMs;
      o.activities += 1;
    }
    for (const a of atts) {
      const o = bySkill[a.skill] = bySkill[a.skill] || { ms: 0, activities: 0, items: 0, correct: 0 };
      o.items += 1;
      o.correct += a.correct ? 1 : 0;
    }
    for (const k of Object.keys(bySkill)) bySkill[k].acc = bySkill[k].items ? pct(bySkill[k].correct, bySkill[k].items) : null;
    const words = (await allWords()).filter((w2) => w2.addedAt >= from);
    const days = new Set(evs.map((e) => dayKey(e.ts)));
    const w = await weaknessReport();
    return {
      rangeDays,
      totalMs: evs.reduce((a, e) => a + e.durationMs, 0),
      activities: evs.length,
      bySkill,
      words: words.length,
      activeDays: days.size,
      tags: w.tags.slice(0, 5),
      leeches: w.leeches.slice(0, 5),
      items: atts.length,
      correct: atts.filter((a) => a.correct).length
    };
  }
  function lineChart(points, { w = 320, h = 90, max = null, labelEvery = 0 } = {}) {
    const vals = points.map((p) => p.v);
    const mx = max || Math.max(1, ...vals);
    const step = points.length > 1 ? w / (points.length - 1) : w;
    const y = (v) => h - v / mx * (h - 8) - 4;
    const path = points.map((p, i) => `${i === 0 ? "M" : "L"}${(i * step).toFixed(1)},${y(p.v).toFixed(1)}`).join(" ");
    const grid = [0.25, 0.5, 0.75].map((f) => `<line class="grid-l" x1="0" x2="${w}" y1="${(h * f).toFixed(1)}" y2="${(h * f).toFixed(1)}"/>`).join("");
    const dots = points.map((p, i) => `<circle class="dot" cx="${(i * step).toFixed(1)}" cy="${y(p.v).toFixed(1)}" r="2.6"/>`).join("");
    const labels = labelEvery ? points.map((p, i) => i % labelEvery === 0 ? `<text class="lbl" x="${(i * step).toFixed(1)}" y="${h + 12}" text-anchor="middle">${p.l || ""}</text>` : "").join("") : "";
    return `<svg class="chart" viewBox="0 0 ${w} ${h + (labelEvery ? 16 : 4)}" preserveAspectRatio="none" role="img">
    ${grid}<path class="ln" d="${path}"/>${dots}${labels}</svg>`;
  }
  var init_analytics = __esm({
    "js/analytics.js"() {
      init_db();
      init_store();
      init_util();
      init_levels();
    }
  });

  // js/icons.js
  function icon(name, size = 18, cls = "") {
    const span = document.createElement("span");
    span.className = `ic ${cls}`.trim();
    span.style.display = "inline-flex";
    span.style.width = `${size}px`;
    span.style.height = `${size}px`;
    span.innerHTML = `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${PATHS[name] || PATHS.practice}</svg>`;
    return span;
  }
  var PATHS;
  var init_icons = __esm({
    "js/icons.js"() {
      PATHS = {
        listening: '<path d="M4 13a8 8 0 0 1 16 0"/><path d="M4 13v3a2 2 0 0 0 2 2h1v-6H6a2 2 0 0 0-2 2Z"/><path d="M20 13v3a2 2 0 0 1-2 2h-1v-6h1a2 2 0 0 1 2 2Z"/><path d="M17 18v1a3 3 0 0 1-3 3h-2"/>',
        reading: '<path d="M12 6.5C10.5 5.2 8.5 4.7 6 4.7c-1 0-2 .1-3 .4v13c1-.3 2-.4 3-.4 2.5 0 4.5.5 6 1.8"/><path d="M12 6.5c1.5-1.3 3.5-1.8 6-1.8 1 0 2 .1 3 .4v13c-1-.3-2-.4-3-.4-2.5 0-4.5.5-6 1.8"/><path d="M12 6.5v13"/>',
        writing: '<path d="M4 20h4l10-10a2.8 2.8 0 0 0-4-4L4 16v4Z"/><path d="M13.5 6.5 17.5 10.5"/>',
        speaking: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0"/><path d="M12 18v3"/><path d="M9 21h6"/>',
        grammar: '<path d="M4 6h16"/><path d="M4 12h9"/><path d="M4 18h5"/><circle cx="18" cy="15" r="3"/>',
        vocabulary: '<path d="M4 18 8.5 6l4.5 12"/><path d="M6 14h5"/><path d="M16 12v6"/><path d="M16 12h1.5a1.5 1.5 0 0 1 0 3H16"/>',
        home: '<path d="M4 11 12 4l8 7"/><path d="M6 10v9h12v-9"/>',
        practice: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4"/><circle cx="12" cy="12" r="4"/>',
        words: '<path d="M5 4h9l5 5v11H5z"/><path d="M14 4v5h5"/><path d="M8 13h7M8 17h5"/>',
        progress: '<path d="M4 19V5"/><path d="M4 19h16"/><path d="M8 16v-4M12 16V8M16 16v-6"/>',
        profile: '<circle cx="12" cy="8" r="3.5"/><path d="M5 20a7 7 0 0 1 14 0"/>'
      };
    }
  });

  // js/components.js
  function statTile(label, value, sub) {
    return el(
      "div",
      { class: "card tight stack-sm" },
      el("div", { class: "kpi" }, el("span", { class: "v" }, value), el("span", { class: "l" }, label)),
      sub ? el("div", { class: "tiny muted" }, sub) : null
    );
  }
  function sectionTitle(text, right = null) {
    return el("div", { class: "row-between" }, el("div", { class: "section-label" }, text), right);
  }
  function progressBar(value, max = 100, cls = "") {
    const bar = el("div", { class: `bar ${cls}` }, el("i"));
    bar.querySelector("i").style.width = `${Math.max(0, Math.min(100, value / max * 100))}%`;
    return bar;
  }
  function quizCard({ items, skill, itemType = "mcq", title = "", onDone, backHref = null }) {
    const wrap = el("div", { class: "stack" });
    let i = 0;
    const results = [];
    const header = el("div", { class: "stack-sm" });
    const body = el("div", { class: "stack" });
    wrap.append(header, body);
    function renderHeader() {
      header.innerHTML = "";
      header.append(
        el(
          "div",
          { class: "row-between" },
          el(
            "div",
            { class: "row", style: "gap:8px" },
            el("span", { class: "chip" }, icon(SKILL[skill] && SKILL[skill].icon || "practice", 14)),
            el("span", { class: "small muted" }, title || SKILL[skill] && SKILL[skill].name || "")
          ),
          el("span", { class: "mono small muted" }, `${Math.min(i + 1, items.length)}/${items.length}`)
        ),
        progressBar(i, items.length)
      );
    }
    function renderItem() {
      const it = items[i];
      if (!it) return finish();
      renderHeader();
      body.innerHTML = "";
      const isTF = it.type === "tf";
      const options = isTF ? ["True", "False"] : it.options;
      const correctIdx = isTF ? it.answer ? 0 : 1 : it.answer;
      const optEls = [];
      let answered = false;
      const explain = el("div", { class: "card flat tight stack-sm", hidden: true });
      const qCard = el(
        "div",
        { class: "card stack" },
        el(
          "div",
          { class: "row", style: "gap:8px" },
          el("span", { class: "pill pill-accent" }, it.level || ""),
          it.topic ? el("span", { class: "tiny faint" }, it.topic) : null
        ),
        el("h3", { style: "font-size:1.12rem;line-height:1.35" }, it.q),
        el("div", { class: "stack-sm" }, ...options.map((o, idx) => {
          const b = el(
            "button",
            { class: "opt", type: "button" },
            el("span", { class: "k" }, String.fromCharCode(65 + idx)),
            el("span", { class: "grow" }, o)
          );
          b.addEventListener("click", () => choose(idx));
          optEls.push(b);
          return b;
        })),
        explain
      );
      function choose(idx) {
        if (answered) return;
        answered = true;
        const correct = idx === correctIdx;
        optEls.forEach((b, k) => {
          b.dataset.state = k === correctIdx ? "correct" : k === idx ? "wrong" : "dim";
        });
        results.push({ id: it.id, correct });
        recordAttempt({
          skill,
          itemId: it.id,
          itemType: it.type === "tf" ? "true-false" : it.type || itemType,
          level: it.level,
          topic: it.topic || null,
          correct,
          tags: it.tags || []
        }).catch(() => {
        });
        explain.hidden = false;
        explain.innerHTML = "";
        explain.append(
          el(
            "div",
            { class: `row small ${correct ? "good" : "bad"}`, style: "font-weight:650" },
            correct ? "\u2713 Correct" : `\u2715 Not quite \u2014 the answer is \u201C${options[correctIdx]}\u201D`
          ),
          it.explain ? el("div", { class: "small muted" }, it.explain) : null,
          el(
            "div",
            { class: "row", style: "gap:8px;margin-top:4px" },
            el(
              "button",
              { class: "btn primary sm", type: "button", onclick: () => {
                i += 1;
                renderItem();
              } },
              i + 1 >= items.length ? "See results" : "Next \u2192"
            )
          )
        );
      }
      body.append(qCard);
    }
    function finish() {
      const correct = results.filter((r) => r.correct).length;
      header.innerHTML = "";
      body.innerHTML = "";
      body.append(el(
        "div",
        { class: "card stack center" },
        el("div", { class: "section-label" }, "Done"),
        el("h2", {}, `${correct} / ${results.length}`),
        el("p", { class: "muted" }, results.length ? `${Math.round(correct / results.length * 100)}% correct. Saved to your progress.` : "Nothing answered."),
        el(
          "div",
          { class: "row", style: "justify-content:center;gap:8px;flex-wrap:wrap" },
          onDone ? el("button", { class: "btn primary", type: "button", onclick: () => onDone({ correct, total: results.length }) }, "Continue") : null,
          backHref ? el("a", { class: "btn ghost", href: backHref }, "Back") : null
        )
      ));
      if (onDone) onDone({ correct, total: results.length, auto: true });
    }
    renderItem();
    return wrap;
  }
  function shortAnswer({ item, skill, onNext }) {
    const wrap = el("div", { class: "card stack" });
    const ta = el("textarea", { class: "field", rows: "3", placeholder: "Write your answer in English\u2026" });
    const out = el("div", { class: "stack-sm", hidden: true });
    const btn = el("button", { class: "btn primary", type: "button" }, "Check");
    btn.addEventListener("click", () => {
      const text = ta.value.trim();
      if (!text) {
        toast("Write something first");
        return;
      }
      const lower = text.toLowerCase();
      const hits = (item.accept || []).filter((k) => lower.includes(k.toLowerCase()));
      const ok = hits.length > 0;
      btn.disabled = true;
      recordAttempt({ skill, itemId: item.id || "short", itemType: "self-check", level: item.level || null, topic: item.topic || null, correct: ok, tags: ["self-check"], noAccuracy: true }).catch(() => {
      });
      out.hidden = false;
      out.innerHTML = "";
      out.append(
        el("div", { class: "row small warn", style: "font-weight:650" }, ok ? "\u2713 Contains the key idea \u2014 check it against the model answer yourself" : "\u25B3 Compare your answer with the model answer"),
        el("div", { class: "tiny faint" }, "Open answers are not scored by the app. They are not counted in your accuracy numbers."),
        item.model ? el("div", { class: "small" }, el("span", { class: "muted" }, "Model answer: "), item.model) : null,
        item.explain ? el("div", { class: "tiny muted" }, item.explain) : null,
        el("button", { class: "btn sm", type: "button", onclick: () => onNext && onNext() }, "Next \u2192")
      );
    });
    wrap.append(el("h3", { style: "font-size:1.05rem" }, item.q), ta, el("div", { class: "row" }, btn), out);
    return wrap;
  }
  var init_components = __esm({
    "js/components.js"() {
      init_util();
      init_store();
      init_levels();
      init_icons();
    }
  });

  // js/views/home.js
  var home_exports = {};
  __export(home_exports, {
    render: () => render2
  });
  async function render2(root) {
    const today = await todaySummary();
    const st = await streak();
    const words = await allWords();
    const assessments = await assessmentsAll();
    const weak = await weakTags(3);
    const skillLevels = {};
    for (const s of SKILLS) {
      const row2 = getSkill(s.id);
      skillLevels[s.id] = row2 && row2.verifiedLevel || null;
    }
    const overall = overallLevel(skillLevels);
    const measured = SKILLS.filter((s) => skillLevels[s.id]);
    const lastAssess = assessments[assessments.length - 1];
    const series = await dailySeries(7);
    const goal = state.settings && state.settings.dailyGoalMin || 15;
    const hero = el(
      "div",
      { class: "card stack" },
      el(
        "div",
        { class: "hero" },
        ring(overall),
        el(
          "div",
          { class: "stack-sm", style: "flex:1" },
          el("div", {}, el("span", { class: "section-label" }, "Verified level")),
          el("h1", { style: "font-size:1.7rem" }, overall ? `${overall} \xB7 ${LV_NAME[overall]}` : "Not measured yet"),
          el("div", { class: "small muted" }, lastAssess ? `From your placement test on ${fmtDate(lastAssess.ts)} \xB7 ${measured.length} of 6 skills measured` : "Take the placement test once and every skill gets its own level.")
        )
      ),
      el("div", { class: "hr" }),
      el(
        "div",
        { class: "row-between" },
        el("div", { class: "small muted" }, `Today: ${today.minutes} min of ${goal} min goal \xB7 ${today.activities} activities`),
        el("span", { class: "pill " + (today.minutes >= goal ? "pill-good" : "") }, today.minutes >= goal ? "goal met" : `${Math.max(0, goal - today.minutes)} min left`)
      ),
      sparkline(series)
    );
    const actions = el(
      "div",
      { class: "grid grid-2" },
      actionCard("Start practicing", "Pick a time, get a mixed session", "#/practice"),
      actionCard("Speaking", "Speak on a prompt, get real metrics", "#/speaking"),
      actionCard("Give me something new", "Next unseen activity at your level", "#/practice?new=1"),
      actionCard("Surprise me", "Random useful activity", "#/practice?surprise=1")
    );
    const skillGrid = el(
      "div",
      { class: "card stack" },
      sectionTitle("Skills", el("a", { class: "tiny muted", href: "#/progress" }, "History \u2192")),
      el("div", { class: "list" }, ...SKILLS.map((s) => {
        const row2 = getSkill(s.id);
        const pl = practiceLevel(s.id);
        return el(
          "a",
          { class: "list-row", href: `#/${s.id}` },
          el("span", { class: "badge-level" + (row2 && row2.verifiedLevel ? "" : " na") }, row2 && row2.verifiedLevel || "\u2014"),
          el(
            "span",
            { class: "grow" },
            el("div", { class: "t row", style: "gap:8px" }, icon(s.icon, 16), s.name),
            el("div", { class: "tiny muted" }, row2 && row2.verifiedLevel ? `practising at ${pl}` : "not measured")
          ),
          el("span", { class: "faint" }, "\u2192")
        );
      }))
    );
    const weakCard = weak.length ? el(
      "div",
      { class: "card stack" },
      sectionTitle("What to fix first"),
      el("div", { class: "row wrap", style: "gap:6px" }, ...weak.map((w) => el("a", { class: "chip", href: `#/grammar?topic=${w.tag}` }, `${tagLabel(w.tag)} \xB7 ${w.n} misses`))),
      el("div", { class: "tiny faint" }, "Counted from your own wrong answers in the last 30 days.")
    ) : null;
    const wordsCard = el(
      "div",
      { class: "card stack" },
      sectionTitle("Words", el("a", { class: "tiny muted", href: "#/vocab" }, "All words \u2192")),
      el("div", { class: "small muted" }, words.length ? `${words.length} saved \xB7 ${words.filter((w) => w.due <= now()).length} due now` : "No words yet. Tap any word inside a reading text."),
      el("div", { class: "row wrap", style: "gap:6px" }, ...words.slice(-6).reverse().map((w) => el("span", { class: "chip" }, `${w.word} \xB7 ${w.ar || ""}`)))
    );
    root.append(el(
      "div",
      { class: "stack" },
      hero,
      actions,
      el(
        "div",
        { class: "grid grid-3 stats" },
        statTile("Minutes today", String(today.minutes), `${today.activities} activities`),
        statTile("Day streak", String(st), st > 1 ? "days in a row" : "today counts"),
        statTile("Words", String(words.length), `${words.filter((w) => w.due <= now()).length} due`)
      ),
      skillGrid,
      weakCard,
      wordsCard
    ));
    if (!assessments.length) {
      root.prepend(el(
        "div",
        { class: "card stack", style: "border-color:var(--accent)" },
        el("div", { class: "section-label" }, "First step"),
        el("h3", {}, "Measure each skill separately"),
        el("p", { class: "small muted" }, "A placement test for grammar, vocabulary, reading, listening, writing and speaking. About 12 minutes. You can skip writing and speaking and do them later."),
        el("a", { class: "btn primary", href: "#/assess" }, "Start the placement test")
      ));
    }
    function actionCard(title, sub, href) {
      return el(
        "a",
        { class: "card stack-sm", href, style: "text-decoration:none" },
        el("div", { class: "row-between" }, el("h3", { style: "font-size:1rem" }, title), el("span", { class: "faint" }, "\u2192")),
        el("div", { class: "tiny muted" }, sub)
      );
    }
  }
  function ring(level) {
    const idx = level ? lvIdx(level) + 1 : 0;
    const total = LEVELS.length;
    const r = 40, c = 2 * Math.PI * r;
    const on = idx / total * c;
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 96 96");
    svg.setAttribute("class", "ring");
    svg.innerHTML = `<circle cx="48" cy="48" r="${r}" fill="none" stroke="var(--surface-3)" stroke-width="8"/>
    <circle cx="48" cy="48" r="${r}" fill="none" stroke="var(--accent)" stroke-width="8" stroke-linecap="round" stroke-dasharray="${on} ${c}" transform="rotate(-90 48 48)"/>
    <text x="48" y="52" text-anchor="middle" font-size="20">${level || "\u2014"}</text>
    <text x="48" y="66" text-anchor="middle" font-size="8" fill="var(--faint)">${idx}/${total}</text>`;
    return svg;
  }
  function sparkline(series) {
    const max = Math.max(1, ...series.map((s) => s.ms));
    const total = series.reduce((a, s) => a + s.ms, 0);
    return el(
      "div",
      { class: "stack-sm" },
      el("div", { class: "spark" }, ...series.map((s) => {
        const i = el("i", { title: `${fmtDate(s.ts)}: ${Math.round(s.ms / 6e4)} min` });
        i.style.height = `${Math.max(2, s.ms / max * 100)}%`;
        if (s.ms > 0) i.classList.add("on");
        return i;
      })),
      el("div", { class: "row-between tiny faint" }, el("span", {}, "last 7 days"), el("span", {}, total > 0 ? `${Math.round(total / 6e4)} min` : "no practice yet"))
    );
  }
  var init_home = __esm({
    "js/views/home.js"() {
      init_util();
      init_store();
      init_levels();
      init_engine();
      init_analytics();
      init_components();
      init_icons();
    }
  });

  // js/act/readingAct.js
  async function dictionary() {
    if (dict) return dict;
    const words = await content.vocabDict();
    dict = new Map(words.map((w) => [w.word.toLowerCase(), w]));
    return dict;
  }
  async function mountReading(root, passage, { onDone = null } = {}) {
    const started = now();
    const d = await dictionary();
    const known = new Set((await allWords()).map((w) => w.word.toLowerCase()));
    const wrap = el("div", { class: "stack" });
    const glossed = new Map((passage.glossary || []).map((g) => [g.w.toLowerCase(), g]));
    function wordNode(raw) {
      const clean = raw.toLowerCase().replace(/[^a-z'\-]/g, "");
      const g = glossed.get(clean);
      const entry = d.get(clean);
      if (!g && !entry) return document.createTextNode(raw);
      const span = el("span", { class: "w", role: "button", tabindex: "0", title: "Tap for the meaning" }, raw);
      const open = async () => {
        const info = g || entry;
        const body = el(
          "div",
          { class: "stack" },
          el(
            "div",
            { class: "row-between" },
            el("h3", {}, raw.replace(/[^A-Za-z'\-]/g, "")),
            info.level ? el("span", { class: "pill pill-accent" }, info.level) : null
          ),
          info.ar ? el("div", { class: "small" }, el("span", { class: "muted" }, "Arabic: "), info.ar) : null,
          el("div", { class: "small" }, el("span", { class: "muted" }, "Definition: "), info.def || "\u2014"),
          info.example ? el("div", { class: "small muted" }, `\u201C${info.example}\u201D`) : null,
          entry && entry.syn && entry.syn.length ? el("div", { class: "tiny muted" }, `Synonyms: ${entry.syn.join(", ")}`) : null,
          entry && entry.col && entry.col.length ? el("div", { class: "tiny muted" }, `Collocations: ${entry.col.join(", ")}`) : null,
          el(
            "div",
            { class: "row", style: "gap:8px" },
            el("button", {
              class: "btn primary sm",
              type: "button",
              onclick: async (ev) => {
                const { isNew } = await addWord({
                  word: raw.replace(/[^A-Za-z'\-]/g, ""),
                  pos: entry && entry.pos || "",
                  level: info.level || passage.level,
                  ar: info.ar || "",
                  def: info.def || "",
                  example: info.example || "",
                  syn: entry && entry.syn || [],
                  col: entry && entry.col || [],
                  fam: entry && entry.fam || []
                }, `reading:${passage.id}`);
                toast(isNew ? "Added to My Words" : "Already in My Words");
                ev.target.textContent = "In My Words";
                ev.target.disabled = true;
              }
            }, known.has(clean) ? "In My Words" : "Add to My Words")
          )
        );
        sheet(body);
      };
      span.addEventListener("click", open);
      span.addEventListener("keydown", (e) => {
        if (e.key === "Enter") open();
      });
      return span;
    }
    const paras = passage.text.split(/\n{2,}/);
    const passageEl = el(
      "div",
      { class: "passage" },
      ...paras.map((p) => el("p", {}, ...p.split(/(\s+)/).map((tok) => /^\s+$/.test(tok) ? document.createTextNode(tok) : wordNode(tok))))
    );
    wrap.append(el(
      "div",
      { class: "card stack" },
      el(
        "div",
        { class: "row-between wrap" },
        el(
          "div",
          { class: "row", style: "gap:8px" },
          el("span", { class: "pill pill-accent" }, passage.level),
          el("span", { class: "chip" }, passage.topic),
          el("span", { class: "chip" }, `\u2248${passage.minutes} min`)
        ),
        el("span", { class: "tiny faint" }, "Tap an underlined word")
      ),
      el("h2", { style: "font-size:1.3rem" }, passage.title),
      sourceLine(passage),
      passageEl
    ));
    if (passage.glossary && passage.glossary.length) {
      wrap.append(el(
        "div",
        { class: "card flat tight stack-sm" },
        el("div", { class: "section-label" }, "Words in this text"),
        el(
          "div",
          { class: "row wrap", style: "gap:6px" },
          ...passage.glossary.map((g) => el("button", {
            class: "chip",
            type: "button",
            onclick: () => {
              const node = Array.from(passageEl.querySelectorAll(".w")).find((n) => n.textContent.toLowerCase().startsWith(g.w.split(" ")[0].toLowerCase()));
              if (node) node.click();
            }
          }, `${g.w} \xB7 ${g.ar}`))
        )
      ));
    }
    const quizHost = el("div", { class: "stack" });
    wrap.append(el("div", { class: "section-label" }, "Questions"), quizHost);
    const mcqItems = [];
    const shortItems = [];
    passage.questions.forEach((q, i) => {
      const item = { ...q, id: `${passage.id}_q${i}`, level: passage.level, topic: passage.topic, tags: ["reading-comprehension"] };
      if (q.type === "short") shortItems.push(item);
      else mcqItems.push(item);
    });
    let mcqDone = { correct: 0, total: 0 };
    let shortDone = { correct: 0, total: 0 };
    let finished = false;
    async function complete() {
      if (finished) return;
      finished = true;
      const correct = mcqDone.correct;
      const total = mcqDone.total;
      const durationMs = now() - started;
      await saveResult({ skill: "reading", contentId: passage.id, level: passage.level, topic: passage.topic, answers: [], score: correct, total, timeMs: durationMs });
      await recordEvent({ skill: "reading", kind: "passage", durationMs, items: total, correct, level: passage.level, topic: passage.topic, tags: ["reading-comprehension"], note: `${passage.title}${shortItems.length ? ` (+${shortItems.length} written answer${shortItems.length > 1 ? "s" : ""}, self-checked)` : ""}` });
      if (onDone) onDone({ correct, total });
    }
    if (mcqItems.length) {
      quizHost.append(quizCard({
        items: mcqItems,
        skill: "reading",
        title: passage.title,
        onDone: (r) => {
          mcqDone = r;
          if (!shortItems.length) complete();
        }
      }));
    }
    if (shortItems.length) {
      let idx = 0;
      const host = el("div", { class: "stack" });
      quizHost.append(el("div", { class: "card stack" }, el("div", { class: "section-label" }, "Written question"), host));
      const show = (k) => {
        host.innerHTML = "";
        host.append(shortAnswer({
          item: shortItems[k],
          skill: "reading",
          onNext: () => {
            shortDone.total += 1;
            if (k + 1 >= shortItems.length) complete();
            else show(k + 1);
          }
        }));
      };
      show(0);
    }
    if (!mcqItems.length && !shortItems.length) complete();
    return wrap;
  }
  var dict;
  var init_readingAct = __esm({
    "js/act/readingAct.js"() {
      init_util();
      init_content();
      init_store();
      init_components();
      dict = null;
    }
  });

  // js/speech.js
  var speech_exports = {};
  __export(speech_exports, {
    Recognizer: () => Recognizer,
    englishVoices: () => englishVoices,
    hasVoices: () => hasVoices,
    initVoices: () => initVoices,
    pickVoice: () => pickVoice,
    speak: () => speak,
    speaking: () => speaking,
    speakingMetrics: () => speakingMetrics,
    startRecording: () => startRecording,
    stop: () => stop,
    sttAvailable: () => sttAvailable,
    sttNeedsNetwork: () => sttNeedsNetwork,
    ttsAvailable: () => ttsAvailable
  });
  function initVoices() {
    if (!("speechSynthesis" in window)) return [];
    const load = () => {
      voices = window.speechSynthesis.getVoices().filter((v) => /^en(-|_|$)/i.test(v.lang));
    };
    load();
    window.speechSynthesis.onvoiceschanged = load;
    setTimeout(load, 300);
    ready = true;
    return voices;
  }
  function englishVoices() {
    if (!Array.isArray(voices) || !voices.length) initVoices();
    return Array.isArray(voices) ? voices : [];
  }
  function ttsAvailable() {
    return "speechSynthesis" in window;
  }
  function hasVoices() {
    return englishVoices().length > 0;
  }
  function pickVoice(preferredURI, genderHint) {
    const list = englishVoices();
    if (!list.length) return null;
    if (preferredURI) {
      const v = list.find((x) => x.voiceURI === preferredURI);
      if (v) return v;
    }
    const pool = list.filter((v) => !genderHint || (genderHint === "female" ? /female|samantha|karen|serena|zira|susan|fiona|moira/i.test(v.name) : /male|daniel|alex|david|george|fred|arthur/i.test(v.name)));
    return pool[0] || list[0];
  }
  /* Speech: the app ships no recorded audio, it speaks with the browser voice.
     iOS and Safari need the pipeline unlocked by a real tap, short utterances
     (long text is cut off) and a resumed engine after a cancel. */
  var ttsUnlocked = false;
  var ttsWarned = false;
  function ttsWarn() {
    if (ttsWarned) return;
    ttsWarned = true;
    try { if (window.__APP && window.__APP.toast) window.__APP.toast("Audio did not start. Check the silent switch and tap Play again."); } catch (e) {}
  }
  function unlockTts() {
    if (ttsUnlocked || !("speechSynthesis" in window)) return;
    ttsUnlocked = true;
    try {
      const u = new SpeechSynthesisUtterance(" ");
      u.volume = 0;
      u.rate = 1;
      window.speechSynthesis.speak(u);
      window.speechSynthesis.resume();
    } catch (e) {}
  }
  try { document.addEventListener("pointerdown", unlockTts, { passive: true }); } catch (e) {}
  try { document.addEventListener("touchend", unlockTts, { passive: true }); } catch (e) {}
  function speakChunks(text) {
    const t = String(text == null ? "" : text).replace(/\s+/g, " ").trim();
    if (!t) return [];
    if (t.length <= 170) return [t];
    const out = [];
    let buf = "";
    for (const part of t.split(/(?<=[.!?])\s+/)) {
      const joined = buf ? buf + " " + part : part;
      if (joined.length <= 170) { buf = joined; continue; }
      if (buf) out.push(buf);
      let rest = part;
      while (rest.length > 170) {
        let cut = rest.lastIndexOf(" ", 170);
        if (cut < 60) cut = 170;
        out.push(rest.slice(0, cut));
        rest = rest.slice(cut).trim();
      }
      buf = rest;
    }
    if (buf) out.push(buf);
    return out;
  }
  function speak(text, { rate = 0.95, voiceURI = "", onEnd = null, onStart = null, pitch = 1 } = {}) {
    if (!("speechSynthesis" in window)) { ttsWarn(); return null; }
    unlockTts();
    const parts = speakChunks(text);
    if (!parts.length) return null;
    const v = pickVoice(voiceURI);
    try {
      if (window.speechSynthesis.speaking || window.speechSynthesis.pending) window.speechSynthesis.cancel();
    } catch (e) {}
    try { window.speechSynthesis.resume(); } catch (e) {}
    let i = 0;
    let started = false;
    const watchdog = setTimeout(() => { if (!started) ttsWarn(); }, 1600);
    const next = () => {
      if (i >= parts.length) { clearTimeout(watchdog); currentUtt = null; if (onEnd) onEnd(); return; }
      const u = new SpeechSynthesisUtterance(parts[i++]);
      if (v) u.voice = v;
      u.rate = Math.max(0.5, Math.min(1.5, rate));
      u.pitch = pitch;
      u.lang = v ? v.lang : "en-US";
      u.onstart = () => { started = true; clearTimeout(watchdog); if (onStart) onStart(); };
      u.onend = next;
      u.onerror = (e) => {
        if (e && (e.error === "interrupted" || e.error === "canceled")) return;
        clearTimeout(watchdog); ttsWarn(); currentUtt = null; if (onEnd) onEnd();
      };
      currentUtt = u;
      try { window.speechSynthesis.speak(u); } catch (err) { clearTimeout(watchdog); ttsWarn(); currentUtt = null; if (onEnd) onEnd(); }
    };
    next();
    return { text: parts.join(" ") };
  }
  function stop() {
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    currentUtt = null;
  }
  function speaking() {
    return !!currentUtt || "speechSynthesis" in window && window.speechSynthesis.speaking;
  }
  function sttAvailable() {
    return !!(window.SpeechRecognition || window.webkitSpeechRecognition);
  }
  function sttNeedsNetwork() {
    return /Chrome|Chromium|Edg/i.test(navigator.userAgent) && !/Safari\//.test(navigator.userAgent.replace(/Chrome\S*/, ""));
  }
  async function startRecording() {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const chunks = [];
    const rec = new MediaRecorder(stream);
    rec.ondataavailable = (e) => {
      if (e.data.size) chunks.push(e.data);
    };
    const stopped = new Promise((res) => {
      rec.onstop = () => res(new Blob(chunks, { type: rec.mimeType || "audio/webm" }));
    });
    rec.start();
    return {
      stop: async () => {
        rec.stop();
        stream.getTracks().forEach((t) => t.stop());
        return stopped;
      },
      cancel: () => {
        try {
          rec.stop();
        } catch (e) {
        }
        stream.getTracks().forEach((t) => t.stop());
      }
    };
  }
  function speakingMetrics(transcript, durationMs) {
    const text = (transcript || "").trim();
    const words = text ? text.match(/[A-Za-z']+/g) || [] : [];
    const sentences = text ? text.split(/[.!?]+/).filter((s) => s.trim().length > 0) : [];
    const lower = words.map((w) => w.toLowerCase());
    const unique = new Set(lower);
    const fillers = lower.filter((w) => ["um", "uh", "er", "ah", "like", "you", "know"].includes(w));
    const arabic = text.match(/[\u0600-\u06FF]+/g) || [];
    const minutes = Math.max(durationMs / 6e4, 1 / 60);
    const counts = /* @__PURE__ */ new Map();
    for (const w of lower) counts.set(w, (counts.get(w) || 0) + 1);
    const repeated = [...counts.entries()].filter(([w, n]) => n >= 4 && w.length > 3).sort((a, b) => b[1] - a[1]).slice(0, 6);
    return {
      durationMs,
      words: words.length,
      sentences: sentences.length,
      avgSentenceWords: sentences.length ? Math.round(words.length / sentences.length * 10) / 10 : 0,
      wpm: Math.round(words.length / minutes),
      uniqueWords: unique.size,
      diversity: words.length ? Math.round(unique.size / words.length * 100) / 100 : 0,
      fillers: fillers.length,
      fillerRate: words.length ? Math.round(fillers.length / words.length * 1e3) / 10 : 0,
      arabicWords: arabic,
      repeated,
      hasTranscript: words.length > 0
    };
  }
  var voices = [], ready, currentUtt, Recognizer;
  var init_speech = __esm({
    "js/speech.js"() {
      voices = [];
      ready = false;
      currentUtt = null;
      Recognizer = class {
        constructor({ lang = "en-US", onPartial = null, onFinal = null, onError = null, onEnd = null } = {}) {
          const Ctor = window.SpeechRecognition || window.webkitSpeechRecognition;
          this.supported = !!Ctor;
          this.finals = [];
          this.partial = "";
          this.onPartial = onPartial;
          this.onFinal = onFinal;
          this.onError = onError;
          this.onEnd = onEnd;
          if (!Ctor) return;
          const r = new Ctor();
          r.lang = lang;
          r.continuous = true;
          r.interimResults = true;
          r.onresult = (ev) => {
            let interim = "";
            for (let i = ev.resultIndex; i < ev.results.length; i++) {
              const res = ev.results[i];
              if (res.isFinal) {
                const txt = res[0].transcript.trim();
                if (txt) {
                  this.finals.push(txt);
                  if (this.onFinal) this.onFinal(txt);
                }
              } else interim += res[0].transcript;
            }
            this.partial = interim;
            if (this.onPartial) this.onPartial(this.text());
          };
          r.onerror = (e) => {
            if (this.onError) this.onError(e.error || "error");
          };
          r.onend = () => {
            if (this.onEnd) this.onEnd(this.text());
          };
          this.rec = r;
        }
        start() {
          if (this.rec) try {
            this.rec.start();
            return true;
          } catch (e) {
            return false;
          }
          return false;
        }
        stop() {
          if (this.rec) try {
            this.rec.stop();
          } catch (e) {
          }
        }
        abort() {
          if (this.rec) try {
            this.rec.abort();
          } catch (e) {
          }
        }
        text() {
          return (this.finals.join(" ") + " " + this.partial).trim();
        }
      };
    }
  });

  // js/act/listeningAct.js
  function mountListening(root, script, { onDone = null } = {}) {
    const started = now();
    let rate = state.settings && state.settings.ttsRate || 0.92;
    let playing = false;
    let lineIdx = -1;
    const wrap = el("div", { class: "stack" });
    const status = el("div", { class: "tiny muted" }, hasVoices() ? `${englishVoices().length} English voices on this device` : "No English voice found on this device yet");
    const playBtn = el("button", { class: "btn primary", type: "button" }, "\u25B6 Play");
    const stopBtn = el("button", { class: "btn ghost", type: "button", hidden: true }, "\u25A0 Stop");
    const lineLabel = el("div", { class: "tiny faint mono" }, "\u2014");
    const rateSel = el(
      "select",
      { class: "field", style: "width:auto;padding:8px 10px" },
      ...[0.7, 0.85, 0.95, 1.05, 1.2].map((r) => el("option", { value: String(r), selected: Math.abs(r - rate) < 0.02 ? true : null }, `${r}\xD7`))
    );
    const transcriptBox = el("div", { class: "transcript stack-sm", hidden: true });
    const showTranscript = el("button", { class: "btn sm ghost", type: "button" }, "Show transcript");
    const player = el(
      "div",
      { class: "card stack" },
      el(
        "div",
        { class: "row-between wrap" },
        el(
          "div",
          { class: "row", style: "gap:8px" },
          el("span", { class: "pill pill-accent" }, script.level),
          el("span", { class: "chip" }, script.topic),
          el("span", { class: "chip" }, `\u2248${script.minutes} min`)
        ),
        el("div", { class: "row", style: "gap:6px" }, rateSel, showTranscript)
      ),
      el("h2", { style: "font-size:1.25rem" }, script.title),
      sourceLine(script),
      el("p", { class: "small muted" }, "Listen first without reading. Play it twice if you need to, then answer the questions."),
      el("div", { class: "row", style: "gap:10px;flex-wrap:wrap" }, playBtn, stopBtn, lineLabel),
      status,
      transcriptBox
    );
    if (!ttsAvailable()) {
      player.append(el("div", { class: "card flat tight" }, el("div", { class: "small warn" }, "This browser has no speech synthesis. You can still read the transcript and answer the questions.")));
    }
    const lines = script.lines.map((l) => ({ who: l.who, text: l.text }));
    const voices2 = englishVoices();
    function voiceFor(speaker) {
      if (!voices2.length) return { voiceURI: "", pitch: 1 };
      const speakers = [...new Set(lines.map((l) => l.who))];
      const idx = speakers.indexOf(speaker);
      const base = pickVoice(state.settings && state.settings.ttsVoiceURI);
      const female = /female|samantha|karen|serena|zira|susan|fiona|moira/i.test(base && base.name || "");
      return { voiceURI: base && base.voiceURI || "", pitch: idx % 2 === 0 ? 1 : female ? 0.82 : 1.15 };
    }
    function renderTranscript() {
      transcriptBox.innerHTML = "";
      for (const l of lines) {
        transcriptBox.append(el("div", { class: "ln" }, el("div", { class: "who" }, l.who), el("div", {}, l.text)));
      }
    }
    showTranscript.addEventListener("click", () => {
      transcriptBox.hidden = !transcriptBox.hidden;
      showTranscript.textContent = transcriptBox.hidden ? "Show transcript" : "Hide transcript";
      if (!transcriptBox.hidden && !transcriptBox.childElementCount) renderTranscript();
    });
    function playFrom(startAt = 0) {
      if (!ttsAvailable()) {
        toast("No speech engine in this browser");
        return;
      }
      playing = true;
      playBtn.hidden = true;
      stopBtn.hidden = false;
      let i = startAt;
      const next = () => {
        if (!playing) return;
        if (i >= lines.length) {
          finishPlay();
          return;
        }
        lineIdx = i;
        lineLabel.textContent = `${i + 1} / ${lines.length} \xB7 ${lines[i].who}`;
        const v = voiceFor(lines[i].who);
        speak(lines[i].text, { rate, voiceURI: v.voiceURI, pitch: v.pitch, onEnd: () => {
          i += 1;
          setTimeout(next, 120);
        } });
      };
      next();
    }
    function finishPlay() {
      playing = false;
      playBtn.hidden = false;
      stopBtn.hidden = true;
      playBtn.textContent = "\u25B6 Play again";
      lineLabel.textContent = "Finished";
    }
    playBtn.addEventListener("click", () => playFrom(0));
    stopBtn.addEventListener("click", () => {
      playing = false;
      stop();
      finishPlay();
    });
    rateSel.addEventListener("change", () => {
      rate = parseFloat(rateSel.value);
      if (playing) {
        playing = false;
        stop();
        playFrom(lineIdx >= 0 ? lineIdx : 0);
      }
    });
    wrap.append(player);
    const quizHost = el("div", { class: "stack" });
    wrap.append(el("div", { class: "section-label" }, "Questions"), quizHost);
    let recorded = false;
    quizHost.append(quizCard({
      items: script.questions.map((q, i) => ({ ...q, id: `${script.id}_q${i}`, level: script.level, topic: script.topic, tags: ["listening-comprehension"] })),
      skill: "listening",
      title: script.title,
      onDone: async ({ correct, total, auto }) => {
        if (!auto || recorded) return;
        recorded = true;
        const durationMs = now() - started;
        stop();
        await saveResult({ skill: "listening", contentId: script.id, level: script.level, topic: script.topic, answers: [], score: correct, total, timeMs: durationMs });
        await recordEvent({ skill: "listening", kind: "script", durationMs, items: total, correct, level: script.level, topic: script.topic, tags: ["listening-comprehension"], note: script.title });
        if (onDone) onDone({ correct, total });
      }
    }));
    const obs = new MutationObserver(() => {
      if (!document.body.contains(wrap)) {
        stop();
        obs.disconnect();
      }
    });
    obs.observe(document.getElementById("view"), { childList: true });
    return wrap;
  }
  var init_listeningAct = __esm({
    "js/act/listeningAct.js"() {
      init_util();
      init_speech();
      init_store();
      init_components();
    }
  });

  // js/analyze.js
  function rule(re, tag, message, suggest) {
    return { re, tag, message, suggest };
  }
  function misspellRule(text) {
    const out = [];
    const re = /\b([a-zA-Z']+)\b/g;
    let m;
    while (m = re.exec(text)) {
      const w = m[1].toLowerCase();
      if (MISS[w]) out.push({ index: m.index, length: m[1].length, found: m[1], suggest: MISS[w], tag: "spelling", message: `Spelling: \u201C${m[1]}\u201D \u2192 \u201C${MISS[w]}\u201D` });
    }
    return out;
  }
  function thirdPersonRule(text) {
    const out = [];
    const re = new RegExp(`\\b(he|she|it)\\s+(${VERBS_BASE.join("|")})\\b`, "gi");
    let m;
    while (m = re.exec(text)) {
      const v = m[2].toLowerCase();
      const fixed = v.endsWith("y") ? v.slice(0, -1) + "ies" : /(ch|sh|ss|x)$/.test(v) ? v + "es" : v + "s";
      out.push({ index: m.index + m[0].length - v.length, length: v.length, found: m[2], suggest: fixed, tag: "third-person-s", message: `Third person singular: \u201C${m[1]} ${v}\u201D \u2192 \u201C${m[1]} ${fixed}\u201D` });
    }
    return out;
  }
  function detectIssues(text) {
    const issues = [];
    for (const r of RULES) {
      const re = new RegExp(r.re.source, r.re.flags.includes("g") ? r.re.flags : r.re.flags + "g");
      let m;
      while (m = re.exec(text)) {
        const sug = r.suggest(m[0], m);
        if (sug === null || sug === void 0) continue;
        issues.push({ index: m.index, length: m[0].length, found: m[0], suggest: sug, tag: r.tag, message: r.message });
        if (m.index === re.lastIndex) re.lastIndex += 1;
      }
    }
    issues.push(...misspellRule(text));
    issues.push(...thirdPersonRule(text));
    return issues;
  }
  function sentencesOf(text) {
    return text.split(/(?<=[.!?])\s+/).map((s) => s.trim()).filter(Boolean);
  }
  function analyze(text, prompt2 = {}) {
    const clean = String(text || "");
    const words = clean.trim() ? clean.trim().split(/\s+/) : [];
    const sentences = sentencesOf(clean);
    const lower = clean.toLowerCase();
    const wordTokens = lower.match(/[a-z']+/g) || [];
    const unique = new Set(wordTokens);
    const connectors = CONNECTORS.filter((c) => lower.includes(c));
    const b2 = wordTokens.filter((w) => B2_WORDS.has(w)).length;
    const issues = detectIssues(clean);
    for (const s of sentences) {
      const idx = clean.indexOf(s);
      if (idx >= 0 && /^[a-z]/.test(s)) {
        issues.push({ index: idx, length: 1, found: s[0], suggest: s[0].toUpperCase(), tag: "capitalisation", message: "A sentence must start with a capital letter" });
      }
    }
    if (clean.trim() && !/[.!?]\s*$/.test(clean.trim())) {
      issues.push({ index: clean.trimEnd().length - 1, length: 1, found: clean.trim().slice(-1), suggest: clean.trim().slice(-1) + ".", tag: "punctuation", message: "The text does not end with punctuation" });
    }
    const uniq = issues.sort((a, b) => a.index - b.index || b.length - a.length).filter((it, i, arr) => !arr.slice(0, i).some((p) => it.index >= p.index && it.index < p.index + Math.max(1, p.length)));
    const stats = {
      words: words.length,
      sentences: sentences.length,
      avgSentenceLen: sentences.length ? Math.round(words.length / sentences.length * 10) / 10 : 0,
      uniqueWords: unique.size,
      diversity: wordTokens.length ? Math.round(unique.size / wordTokens.length * 100) / 100 : 0,
      connectors: connectors.length,
      b2Share: wordTokens.length ? Math.round(b2 / wordTokens.length * 1e3) / 10 : 0,
      issues: uniq.length,
      per100: words.length ? Math.round(uniq.length / words.length * 1e3) / 10 : 0,
      paragraphs: clean.split(/\n{2,}/).filter((p) => p.trim()).length
    };
    let score = 0;
    if (stats.words >= 40) score += 1;
    if (stats.words >= 90) score += 1;
    if (stats.words >= 150) score += 1;
    if (stats.avgSentenceLen >= 10) score += 1;
    if (stats.avgSentenceLen >= 15) score += 1;
    if (stats.connectors >= 2) score += 1;
    if (stats.connectors >= 4) score += 1;
    if (stats.b2Share >= 1.5) score += 1;
    if (stats.b2Share >= 3) score += 1;
    if (stats.per100 <= 4) score += 1;
    if (stats.per100 <= 2) score += 1;
    if (stats.diversity >= 0.45) score += 1;
    const band = score >= 11 ? "C1" : score >= 9 ? "B2" : score >= 6 ? "B1" : score >= 3 ? "A2" : "A1";
    const checks = [];
    const typeChecks = (TYPE_CHECKS[prompt2.type] || (() => []))(clean, stats);
    for (const c of typeChecks) checks.push({ ...c, kind: "structure" });
    if (prompt2.minWords) checks.push({ item: `Word count \u2265 ${prompt2.minWords}`, pass: stats.words >= prompt2.minWords, note: `You wrote ${stats.words} words.`, kind: "length" });
    if (prompt2.maxWords && stats.words > prompt2.maxWords * 1.4) checks.push({ item: `Word count \u2264 ${prompt2.maxWords}`, pass: false, note: `You wrote ${stats.words} words; the task asked for about ${prompt2.maxWords}.`, kind: "length" });
    checks.push({ item: "No Arabic words", pass: !/[\u0600-\u06FF]/.test(clean), note: "Mixed Arabic words were found.", kind: "language" });
    checks.push({ item: "Connectors used (2+)", pass: stats.connectors >= 2, note: connectors.length ? `Found: ${connectors.join(", ")}` : "No linking words found.", kind: "cohesion" });
    const alternatives = [];
    const ALT = [
      [/\bvery good\b/gi, "excellent / strong"],
      [/\bvery bad\b/gi, "poor / unsatisfactory"],
      [/\ba lot of\b/gi, "considerable / a great deal of"],
      [/\bI think\b/gi, "In my view (formal)"],
      [/\bget\b/gi, "obtain / receive (formal)"],
      [/\bbig\b/gi, "substantial / significant"],
      [/\bthing\b/gi, "matter / issue / element"],
      [/\bgood\b/gi, "effective / appropriate"]
    ];
    for (const [re, better] of ALT) {
      const m = clean.match(re);
      if (m) alternatives.push({ found: m[0], better, times: m.length });
    }
    const tags = [...new Set(uniq.map((i) => i.tag))];
    return { stats, issues: uniq, checks, alternatives, band, tags, annotated: annotate(clean, uniq) };
  }
  function annotate(text, issues) {
    let out = "";
    let cursor = 0;
    for (const it of issues) {
      if (it.index < cursor) continue;
      out += esc(text.slice(cursor, it.index));
      out += `<mark class="err" title="${esc(it.message)}">${esc(text.slice(it.index, it.index + Math.max(1, it.length)))}</mark>`;
      cursor = it.index + Math.max(1, it.length);
    }
    out += esc(text.slice(cursor));
    return out.replace(/\n/g, "<br>");
  }
  function esc(s) {
    return String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  }
  var MISS, CONNECTORS, B2_WORDS, VERBS_BASE, ADJ_NEED_BE, RULES, TYPE_CHECKS, RULE_COUNT;
  var init_analyze = __esm({
    "js/analyze.js"() {
      init_levels();
      MISS = {
        jop: "job",
        recieve: "receive",
        alot: "a lot",
        becuase: "because",
        wich: "which",
        thier: "their",
        definately: "definitely",
        seperate: "separate",
        occured: "occurred",
        goverment: "government",
        enviroment: "environment",
        responsable: "responsible",
        agressive: "aggressive",
        sucess: "success",
        managment: "management",
        buisness: "business",
        adress: "address",
        tomorow: "tomorrow",
        wensday: "Wednesday",
        studing: "studying",
        writting: "writing",
        begining: "beginning",
        neccessary: "necessary",
        accomodate: "accommodate",
        arguement: "argument",
        existance: "existence",
        indepedent: "independent",
        preform: "perform",
        libary: "library",
        intrested: "interested",
        probablly: "probably",
        definatly: "definitely",
        untill: "until",
        allways: "always",
        allready: "already",
        wierd: "weird",
        beleive: "believe",
        calender: "calendar",
        concious: "conscious",
        embarass: "embarrass",
        foriegn: "foreign",
        harrass: "harass",
        knowlege: "knowledge",
        maintainance: "maintenance",
        occassion: "occasion",
        priviledge: "privilege",
        publically: "publicly",
        recomend: "recommend",
        refered: "referred",
        rythm: "rhythm",
        suprise: "surprise",
        tendancy: "tendency",
        tounge: "tongue",
        wheather: "whether"
      };
      CONNECTORS = [
        "however",
        "therefore",
        "moreover",
        "furthermore",
        "in addition",
        "for example",
        "for instance",
        "although",
        "though",
        "whereas",
        "because",
        "since",
        "so that",
        "in order to",
        "as a result",
        "on the other hand",
        "in contrast",
        "nevertheless",
        "nonetheless",
        "consequently",
        "meanwhile",
        "finally",
        "firstly",
        "secondly",
        "in conclusion",
        "to conclude",
        "overall",
        "in summary",
        "despite",
        "in spite of",
        "provided that",
        "unless"
      ];
      B2_WORDS = /* @__PURE__ */ new Set([
        "nevertheless",
        "nonetheless",
        "consequently",
        "whereas",
        "furthermore",
        "moreover",
        "predominantly",
        "substantial",
        "considerable",
        "implication",
        "underlying",
        "mitigate",
        "constraint",
        "framework",
        "criterion",
        "assessment",
        "inadequate",
        "substantiate",
        "presumably",
        "arguably",
        "comprehensive",
        "facilitate",
        "prioritise",
        "allocate",
        "negotiate",
        "enforceable",
        "liability",
        "provision",
        "compliance",
        "ambiguous",
        "discretion",
        "indemnity",
        "breach",
        "terminate",
        "obligation",
        "jurisdiction",
        "precedent"
      ]);
      VERBS_BASE = [
        "go",
        "come",
        "work",
        "live",
        "like",
        "want",
        "need",
        "think",
        "make",
        "take",
        "write",
        "read",
        "speak",
        "say",
        "do",
        "have",
        "know",
        "see",
        "give",
        "get",
        "start",
        "finish",
        "play",
        "study",
        "try",
        "help"
      ];
      ADJ_NEED_BE = ["interested", "tired", "happy", "sad", "angry", "busy", "ready", "sure", "afraid", "good", "late", "hungry"];
      RULES = [
        rule(/[\u0600-\u06FF]+/g, "arabic-mix", "Arabic word inside English text", (m) => "say it in English or leave it out"),
        rule(/\b(i)\b/g, "capitalisation", "\u201Ci\u201D must be capital \u201CI\u201D", () => "I"),
        rule(/\b(dont|doesnt|didnt|cant|wont|im|ive|id|isnt|arent|wasnt|couldnt|shouldnt|wouldnt)\b/gi, "apostrophe", "Missing apostrophe in a contraction", (m) => m.replace(/nt$/i, "n't").replace(/^im$/i, "I'm").replace(/^ive$/i, "I've")),
        rule(/\b(\w+)\s+\1\b/gi, "repetition", "The same word appears twice in a row", (m) => m.split(/\s+/)[0]),
        rule(/\bI am agree\b/gi, "verb-pattern", "\u201Cagree\u201D is a verb: I agree", () => "I agree"),
        rule(/\b(he|she|it)\s+don't\b/gi, "third-person-s", "Third person takes \u201Cdoesn\u2019t\u201D", (m) => m.replace(/don't/i, "doesn't")),
        rule(/\bdidn't\s+(went|saw|had|took|made|came|said|gave|got|was|were)\b/gi, "auxiliary", "After \u201Cdidn\u2019t\u201D, use the base verb", (m) => "didn't " + ({ went: "go", saw: "see", had: "have", took: "take", made: "make", came: "come", said: "say", gave: "give", got: "get", was: "be", were: "be" }[m.split(/\s+/)[1].toLowerCase()] || "")),
        rule(/\bmore\s+(better|easier|worse|bigger|smaller|faster|slower|cheaper)\b/gi, "comparative", "Do not use \u201Cmore\u201D with a comparative form", (m) => m.split(/\s+/)[1]),
        rule(/\bin the same time\b/gi, "preposition", "The phrase is \u201Cat the same time\u201D", () => "at the same time"),
        rule(/\bdiscuss about\b/gi, "verb-pattern", "\u201Cdiscuss\u201D takes no \u201Cabout\u201D", () => "discuss"),
        rule(/\bexplain me\b/gi, "verb-pattern", "\u201Cexplain to me\u201D", () => "explain to me"),
        rule(/\bmarried with\b/gi, "preposition", "\u201Cmarried to\u201D", () => "married to"),
        rule(/\bdepend(s|ed|ing)? of\b/gi, "preposition", "\u201Cdepend on\u201D", (m) => m.replace(/of$/, "on")),
        rule(/\b(informations|advices|equipments|furnitures|homeworks|researches)\b/gi, "countability", "This noun is uncountable: no plural -s", (m) => m.replace(/s$/, "")),
        rule(/\bI have (\d+|twenty|thirty|forty|fifty) years\b/gi, "verb-pattern", "Age uses \u201Cbe\u201D: I am \u2026 years old", (m) => m.replace(/I have/i, "I am") + " old"),
        rule(/\bsince\s+(\d+|two|three|four|five|ten)\s+(years|months|days|weeks)\b/gi, "preposition-time", "Use \u201Cfor\u201D with a period of time", (m) => m.replace(/since/i, "for")),
        rule(/\bevery\s+(weekends|days|mornings|nights)\b/gi, "plural", "\u201Cevery\u201D takes a singular noun", (m) => "every " + m.split(/\s+/)[1].replace(/s$/, "")),
        rule(/\bgo to home\b/gi, "preposition", "\u201Cgo home\u201D, no \u201Cto\u201D", () => "go home"),
        rule(/\b(went|go|goes|going) to home\b/gi, "preposition", "\u201Cgo home\u201D, no \u201Cto\u201D", (m) => m.replace(/\s+to\s+home/i, " home")),
        rule(/\b(in|at) (Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)\b/gi, "preposition-time", "Days take \u201Con\u201D", (m) => m.replace(/^(in|at)/i, "on")),
        rule(/\bon (the )?(morning|afternoon|evening)\b/gi, "preposition-time", "Parts of the day take \u201Cin the\u201D", (m) => "in the " + m.split(/\s+/).pop()),
        rule(/\bat (morning|night)\b/gi, "preposition-time", "\u201Cin the morning\u201D / \u201Cat night\u201D", (m) => m.toLowerCase().includes("night") ? "at night" : "in the morning"),
        rule(new RegExp(`\\bI\\s+(${ADJ_NEED_BE.join("|")})\\b`, "g"), "verb-be", "Adjectives need \u201Cbe\u201D: I am \u2026", (m) => m.replace(/^I\s+/, "I am ")),
        rule(/\bthere is (many|several|two|three|four|five|a lot of)\b/gi, "there-is-are", "Plural subject takes \u201Cthere are\u201D", (m) => m.replace(/there is/i, "there are")),
        rule(/\bmuch (people|things|books|questions|clients|cases)\b/gi, "countability", "Countable plural takes \u201Cmany\u201D", (m) => m.replace(/much/i, "many")),
        rule(/\ba (people|men|women|children|clients|cases)\b/gi, "article", "No \u201Ca\u201D before a plural noun", (m) => m.replace(/^a\s+/i, "")),
        rule(/\b(am|is|are)\s+(lawyer|student|doctor|teacher|engineer|nurse|assistant)\b/gi, "article-a-an", "Singular countable noun needs \u201Ca/an\u201D", (m) => m.replace(/\s+/, " a ")),
        rule(/\ba ([aeiou]\w+)\b/gi, "article-a-an", "Use \u201Can\u201D before a vowel sound", (m) => "an " + m.slice(2)),
        rule(/\ban ([bcdfgjklmnpqrstvwxyz]\w+)\b/gi, "article-a-an", "Use \u201Ca\u201D before a consonant sound", (m) => "a " + m.slice(3)),
        rule(/\bdifferent than\b/gi, "preposition", "\u201Cdifferent from\u201D in careful English", () => "different from"),
        rule(/\baccording to me\b/gi, "register", "Use \u201Cin my opinion\u201D", () => "in my opinion"),
        rule(/\bvery much (good|bad|nice|important)\b/gi, "word-choice", "\u201Cvery\u201D does not combine with these adjectives like this", (m) => "extremely " + m.split(/\s+/).pop()),
        rule(/\b(the most of)\b/gi, "determiner", "Use \u201Cmost of\u201D without \u201Cthe\u201D", () => "most of"),
        rule(/\b(gonna|wanna|gotta)\b/gi, "register", "Spoken form; use \u201Cgoing to / want to / have to\u201D in writing", (m) => ({ gonna: "going to", wanna: "want to", gotta: "have to" })[m.toLowerCase()])
      ];
      TYPE_CHECKS = {
        email: (t, stats) => [
          { item: "Greeting", pass: /^(dear|hi|hello|good morning|good evening)/im.test(t), note: "Start with Dear \u2026 , Hi \u2026 or Hello \u2026" },
          { item: "Purpose in the first two sentences", pass: /\b(i am writing|i'm writing|i write|i would like|i want to|i am contacting|thank you for)\b/i.test(t.split(/\n+/)[0] + " " + (t.split(/\n+/)[1] || "")), note: "Say why you are writing early." },
          { item: "Closing line", pass: /\b(regards|best regards|kind regards|sincerely|yours faithfully|yours sincerely|thank you|many thanks)\b/i.test(t), note: "End with a closing: Regards, Sincerely, \u2026" }
        ],
        report: (t) => [
          { item: "Cause and effect language", pass: /\b(because|due to|as a result|consequently|therefore|which led to|this caused)\b/i.test(t), note: "Reports explain why, not only what." },
          { item: "A recommendation", pass: /\b(recommend|propose|suggest|advise)\b/i.test(t), note: "End with what you recommend." }
        ],
        opinion: (t) => [
          { item: "A stated opinion", pass: /\b(i think|i believe|in my opinion|in my view|i would argue|i agree|i disagree|it seems to me)\b/i.test(t), note: "State your position clearly." },
          { item: "Reasons", pass: /\b(because|since|as|the reason|firstly|secondly)\b/i.test(t), note: "Give reasons, not only claims." },
          { item: "A conclusion", pass: /\b(in conclusion|to conclude|overall|in summary|for these reasons|therefore)\b/i.test(t), note: "Close with a conclusion." }
        ],
        "legal-letter": (t) => [
          { item: "Reference or formal opening", pass: /\b(re:|dear|we refer|further to|i refer)\b/i.test(t), note: "Open with a reference line or a formal salutation." },
          { item: "A stated amount", pass: /\b\d[\d,.]*\s*(egp|pounds|usd|gbp|eur)|\b\d{3,}\b/i.test(t), note: "State the sum precisely." },
          { item: "A deadline", pass: /\bwithin\s+(\d+|seven|ten|fourteen|thirty)\b|\bby\s+\d|\bno later than\b|\b\d{1,2}\s+(january|february|march|april|may|june|july|august|september|october|november|december)\b/i.test(t), note: "Give a clear date or period." },
          { item: "Intended action", pass: /\b(proceedings|legal action|court|claim|without further notice|recover)\b/i.test(t), note: "Say what happens if the deadline passes." }
        ],
        paragraph: (t, s) => [
          { item: "Length in range", pass: s.words >= 40, note: "Write at least a full paragraph." }
        ],
        description: (t, s) => [
          { item: "Past tense used", pass: /\b(was|were|went|saw|visited|took|ate|stayed|liked|enjoyed|met|spent)\b/i.test(t), note: "A past experience needs past verbs." },
          { item: "A reason or opinion", pass: /\b(because|i liked|i enjoyed|my favourite|i loved|the best)\b/i.test(t), note: "Say why you liked it." }
        ],
        diary: (t, s) => [
          { item: "Past tense used", pass: /\b(was|were|went|felt|had|did|said|thought|took)\b/i.test(t), note: "Diary about a past day uses the past." },
          { item: "Feelings mentioned", pass: /\b(felt|happy|tired|angry|worried|relieved|nervous|glad|upset)\b/i.test(t), note: "Say how you felt." }
        ],
        sentence: (t, s) => [
          { item: "At least four sentences", pass: s.sentences >= 4, note: "Write separate sentences." }
        ],
        story: (t, s) => [
          { item: "Told in the past", pass: /\b(was|were|went|saw|found|decided|told|realised|realized|arrived|opened|heard)\b/i.test(t), note: "A story is told in the past." },
          { item: "Sequence words", pass: /\b(first|then|after that|later|finally|suddenly|in the end)\b/i.test(t), note: "Use words that move the story forward." }
        ],
        summary: (t, s) => [
          { item: "Reports, does not argue", pass: !/\b(i think|i believe|in my opinion|i feel)\b/i.test(t), note: "A summary reports what the text says, not what you think." },
          { item: "Reporting verbs", pass: /\b(says|states|argues|explains|reports|claims|notes|shows)\b/i.test(t), note: "Use reporting verbs to carry the author's points." }
        ]
      };
      RULE_COUNT = RULES.length + 2;
    }
  });

  // js/act/writingAct.js
  function mountWriting(root, prompt2, { onDone = null } = {}) {
    const started = now();
    const wrap = el("div", { class: "stack" });
    const key = `engp.draft.${prompt2.id}`;
    const ta = el("textarea", { class: "field", rows: "9", placeholder: "Write here in English\u2026", style: "line-height:1.6" });
    try {
      const saved = localStorage.getItem(key);
      if (saved) ta.value = saved;
    } catch (e) {
    }
    const count = el(
      "div",
      { class: "row-between small muted" },
      el("span", {}, `${ta.value.trim() ? ta.value.trim().split(/\s+/).length : 0} words`),
      el("span", {}, prompt2.minWords ? `target ${prompt2.minWords}${prompt2.maxWords ? "\u2013" + prompt2.maxWords : "+"} words` : "")
    );
    ta.addEventListener("input", () => {
      const n = ta.value.trim() ? ta.value.trim().split(/\s+/).length : 0;
      count.firstChild.textContent = `${n} words`;
      try {
        localStorage.setItem(key, ta.value);
      } catch (e) {
      }
    });
    const checkBtn = el("button", { class: "btn primary", type: "button" }, "Check my writing");
    const out = el("div", { class: "stack" });
    wrap.append(el(
      "div",
      { class: "card stack" },
      el(
        "div",
        { class: "row", style: "gap:8px;flex-wrap:wrap" },
        el("span", { class: "pill pill-accent" }, prompt2.level),
        el("span", { class: "chip" }, prompt2.type),
        el("span", { class: "chip" }, prompt2.topic)
      ),
      el("h2", { style: "font-size:1.2rem" }, prompt2.title),
      el("p", { class: "small" }, prompt2.prompt),
      prompt2.checklist && prompt2.checklist.length ? el(
        "div",
        { class: "stack-sm" },
        el("div", { class: "section-label" }, "What this text must contain"),
        el("ul", { class: "small muted", style: "margin:0;padding-left:18px" }, ...prompt2.checklist.map((c) => el("li", {}, c)))
      ) : null
    ));
    wrap.append(el(
      "div",
      { class: "card stack" },
      ta,
      count,
      el(
        "div",
        { class: "row", style: "gap:8px;flex-wrap:wrap" },
        checkBtn,
        el("button", { class: "btn ghost sm", type: "button", onclick: () => {
          ta.value = "";
          ta.dispatchEvent(new Event("input"));
        } }, "Clear")
      ),
      el("div", { class: "tiny faint" }, "Saved in this browser as a draft. Checks run on your device: grammar rules, spelling list, structure. No AI, no upload.")
    ));
    wrap.append(out);
    let last = null;
    checkBtn.addEventListener("click", async () => {
      const text = ta.value.trim();
      if (text.split(/\s+/).length < 5) {
        toast("Write a few sentences first");
        return;
      }
      const a = analyze(text, prompt2);
      last = { text, a };
      renderResult(a, text);
      const durationMs = now() - started;
      await db.put("writing", {
        id: uid("wr_"),
        profileId: state.profile.id,
        ts: now(),
        promptId: prompt2.id,
        promptTitle: prompt2.title,
        type: prompt2.type,
        level: prompt2.level,
        text,
        band: a.band,
        stats: a.stats,
        issues: a.issues.map((i) => ({ tag: i.tag, found: i.found, suggest: i.suggest, message: i.message })),
        checks: a.checks.map((c) => ({ item: c.item, pass: c.pass })),
        durationMs
      });
      await recordEvent({
        skill: "writing",
        kind: prompt2.type,
        durationMs,
        items: a.checks.length,
        correct: a.checks.filter((c) => c.pass).length,
        level: prompt2.level,
        topic: prompt2.topic,
        tags: a.tags,
        note: prompt2.title
      });
      for (const t of a.tags) {
        await recordAttempt({ skill: "writing", itemId: `${prompt2.id}:${t}`, itemType: "writing-issue", level: prompt2.level, topic: prompt2.topic, correct: false, tags: [t], noAccuracy: true });
      }
      if (onDone) onDone({ text, analysis: a });
    });
    function renderResult(a, text) {
      out.innerHTML = "";
      const issues = a.issues;
      const fixAll = el("button", { class: "btn sm ghost", type: "button", hidden: issues.length ? null : true }, "Apply all fixes");
      fixAll.addEventListener("click", () => {
        let t = ta.value;
        const sorted = issues.slice().sort((x, y) => y.index - x.index);
        for (const it of sorted) {
          const len = Math.max(1, it.length);
          if (t.slice(it.index, it.index + len).toLowerCase() === String(it.found).toLowerCase()) {
            t = t.slice(0, it.index) + it.suggest + t.slice(it.index + len);
          }
        }
        ta.value = t;
        ta.dispatchEvent(new Event("input"));
        toast("Fixes applied. Check it again.");
      });
      const stats = a.stats;
      out.append(el(
        "div",
        { class: "card stack" },
        el(
          "div",
          { class: "row-between" },
          el("div", { class: "section-label" }, "Checks"),
          el("span", { class: "pill pill-accent", title: "Heuristic from measurable text features, not an exam grade" }, `heuristic band ${a.band}`)
        ),
        el(
          "div",
          { class: "grid grid-4" },
          tile("Words", stats.words),
          tile("Sentences", stats.sentences),
          tile("Avg sentence", stats.avgSentenceLen),
          tile("Issues / 100w", stats.per100)
        ),
        el("div", { class: "tiny faint" }, "The band is a heuristic from length, sentence length, linking words and error density. It is not a CEFR exam result."),
        el("div", { class: "hr" }),
        el("div", { class: "stack-sm" }, ...a.checks.map((c) => el(
          "div",
          { class: "row", style: "gap:8px;align-items:flex-start" },
          el("span", { class: c.pass ? "good" : "warn", style: "font-weight:700" }, c.pass ? "\u2713" : "\u25B3"),
          el("div", {}, el("div", { class: "small" }, c.item), c.note && !c.pass ? el("div", { class: "tiny muted" }, c.note) : null)
        )))
      ));
      out.append(el(
        "div",
        { class: "card stack" },
        el(
          "div",
          { class: "row-between" },
          el("div", { class: "section-label" }, `Found ${issues.length} thing${issues.length === 1 ? "" : "s"}`),
          fixAll
        ),
        issues.length ? el("div", {}, ...issues.map((it) => el(
          "div",
          { class: "issue" },
          el("span", { class: "mark" }, "\u270E"),
          el(
            "div",
            { class: "grow stack-sm" },
            el("div", { class: "small" }, it.message),
            el(
              "div",
              { class: "small" },
              el("mark", { class: "err" }, it.found),
              " \u2192 ",
              el("mark", { class: "fix" }, it.suggest)
            ),
            el("div", { class: "tiny faint" }, it.tag)
          )
        ))) : el("div", { class: "small good" }, "No rule fired on this text. That does not prove it is perfect, only that the checks below found nothing."),
        el("div", { class: "hr" }),
        el("div", { class: "section-label" }, "Your text, marked"),
        el("div", { class: "passage small", html: a.annotated })
      ));
      if (a.alternatives.length) {
        out.append(el(
          "div",
          { class: "card stack" },
          el("div", { class: "section-label" }, "More natural wording"),
          ...a.alternatives.map((x) => el("div", { class: "small" }, el("mark", { class: "err" }, x.found), " \u2192 ", el("mark", { class: "fix" }, x.better), x.times > 1 ? el("span", { class: "tiny faint" }, ` (${x.times}\xD7)`) : null)),
          el("div", { class: "tiny faint" }, "Suggestions, not rules: your sentence may be fine in context.")
        ));
      }
      if (prompt2.model) {
        out.append(el(
          "div",
          { class: "card stack" },
          el("div", { class: "section-label" }, "A model answer"),
          el("div", { class: "small muted", style: "white-space:pre-wrap" }, prompt2.model)
        ));
      }
    }
    function tile(label, value) {
      return el("div", { class: "stack-sm" }, el("div", { class: "kpi" }, el("span", { class: "v" }, String(value)), el("span", { class: "l" }, label)));
    }
    return wrap;
  }
  var init_writingAct = __esm({
    "js/act/writingAct.js"() {
      init_util();
      init_analyze();
      init_store();
      init_db();
      init_components();
    }
  });

  // js/act/speakingAct.js
  function mountSpeaking(root, prompt2, { onDone = null } = {}) {
    const started = now();
    const wrap = el("div", { class: "stack" });
    let rec = null;
    let recognizer = null;
    let recorder = null;
    let transcript = "";
    let elapsed = 0;
    let timerId = null;
    let running = false;
    const timerEl = el("div", { class: "mono", style: "font-size:2.4rem;font-weight:700;letter-spacing:-.03em" }, "0:00");
    const targetEl = el("div", { class: "tiny muted" }, `target \u2248 ${prompt2.seconds}s`);
    const recBtn = el("button", { class: "rec", type: "button", title: "Start / stop recording" }, "\u25CF");
    const liveBox = el("div", { class: "transcript small", hidden: true });
    const statusEl = el("div", { class: "tiny muted" }, "");
    const out = el("div", { class: "stack" });
    wrap.append(el(
      "div",
      { class: "card stack" },
      el(
        "div",
        { class: "row", style: "gap:8px;flex-wrap:wrap" },
        el("span", { class: "pill pill-accent" }, prompt2.level),
        el("span", { class: "chip" }, prompt2.mode),
        el("span", { class: "chip" }, prompt2.topic)
      ),
      el("h2", { style: "font-size:1.2rem" }, prompt2.title),
      el("p", { class: "small" }, prompt2.prompt),
      prompt2.hints && prompt2.hints.length ? el("div", { class: "row wrap", style: "gap:6px" }, ...prompt2.hints.map((h) => el("span", { class: "chip" }, h))) : null
    ));
    const panel = el(
      "div",
      { class: "card stack center" },
      timerEl,
      targetEl,
      el("div", { class: "row", style: "justify-content:center" }, recBtn),
      statusEl,
      el("div", { class: "tiny faint" }, "Your recording stays in this page and is discarded when you leave. Nothing is uploaded by this app."),
      liveBox
    );
    wrap.append(panel);
    const sttOk = sttAvailable();
    if (!sttOk) {
      panel.append(el(
        "div",
        { class: "card flat tight" },
        el("div", { class: "small warn" }, "This browser has no speech-to-text. You can still record and time yourself, then type what you said below to get the text metrics.")
      ));
    } else {
      panel.append(el("div", { class: "tiny faint" }, "Speech-to-text in Chrome uses Google\u2019s recognition service, so it needs internet. It is not a pronunciation score."));
    }
    function fmt(ms) {
      const s = Math.floor(ms / 1e3);
      return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
    }
    async function start() {
      running = true;
      recBtn.classList.add("on");
      recBtn.textContent = "\u25A0";
      elapsed = 0;
      transcript = "";
      liveBox.hidden = false;
      liveBox.textContent = "Listening\u2026";
      const t0 = now();
      timerId = setInterval(() => {
        elapsed = now() - t0;
        timerEl.textContent = fmt(elapsed);
      }, 200);
      try {
        recorder = await startRecording();
      } catch (e) {
        statusEl.textContent = "Microphone permission denied. You can still type what you said below.";
      }
      if (sttOk) {
        recognizer = new Recognizer({
          onPartial: (t) => {
            transcript = t;
            liveBox.textContent = t || "Listening\u2026";
          },
          onError: (err) => {
            statusEl.textContent = `Speech recognition error: ${err}. You can type what you said instead.`;
          }
        });
        recognizer.start();
      }
    }
    function stop2() {
      running = false;
      recBtn.classList.remove("on");
      recBtn.textContent = "\u25CF";
      clearInterval(timerId);
      if (recognizer) {
        transcript = recognizer.text() || transcript;
        recognizer.stop();
      }
      if (recorder) recorder.cancel();
      statusEl.textContent = "Stopped.";
      showMetrics();
    }
    recBtn.addEventListener("click", () => {
      if (running) stop2();
      else start();
    });
    const manual = el("textarea", { class: "field", rows: "4", placeholder: "Optional: type what you said, in English\u2026" });
    const manualBtn = el("button", { class: "btn sm", type: "button" }, "Use this text");
    wrap.append(el(
      "div",
      { class: "card stack" },
      el("div", { class: "section-label" }, "If you have no transcript"),
      manual,
      el("div", { class: "row" }, manualBtn)
    ));
    manualBtn.addEventListener("click", () => {
      transcript = manual.value.trim();
      if (!transcript) {
        toast("Type something first");
        return;
      }
      showMetrics();
    });
    async function showMetrics() {
      const dur = elapsed || 1;
      const m = speakingMetrics(transcript, dur);
      out.innerHTML = "";
      out.append(el(
        "div",
        { class: "card stack" },
        el("div", { class: "section-label" }, "What you actually produced"),
        el(
          "div",
          { class: "grid grid-4" },
          tile("Spoken", fmt(dur)),
          tile("Words", m.hasTranscript ? m.words : "\u2014"),
          tile("Words / min", m.hasTranscript ? m.wpm : "\u2014"),
          tile("Sentences", m.hasTranscript ? m.sentences : "\u2014")
        ),
        m.hasTranscript ? el(
          "div",
          { class: "grid grid-4" },
          tile("Avg sentence", m.avgSentenceWords),
          tile("Unique words", m.uniqueWords),
          tile("Fillers", m.fillers),
          tile("Arabic words", m.arabicWords.length)
        ) : el("div", { class: "small muted" }, "No transcript, so text metrics are not available. Duration is real."),
        m.repeated.length ? el("div", { class: "small" }, el("span", { class: "muted" }, "Repeated a lot: "), m.repeated.map((r) => `${r[0]} (${r[1]}\xD7)`).join(", ")) : null,
        el(
          "div",
          { class: "card flat tight" },
          el("div", { class: "small warn" }, "No pronunciation score. Measuring pronunciation needs real audio analysis (phoneme comparison), which is not built. Everything above comes from the transcript.")
        ),
        el("button", {
          class: "btn primary",
          type: "button",
          onclick: async () => {
            const durationMs = dur;
            await db.put("speaking", {
              id: uid("sp_"),
              profileId: state.profile.id,
              ts: now(),
              promptId: prompt2.id,
              promptTitle: prompt2.title,
              mode: prompt2.mode,
              level: prompt2.level,
              durationMs,
              transcript,
              metrics: m
            });
            await recordEvent({ skill: "speaking", kind: prompt2.mode, durationMs, items: m.hasTranscript ? 1 : 0, correct: 0, level: prompt2.level, topic: prompt2.topic, tags: m.arabicWords.length ? ["arabic-mix"] : [], note: prompt2.title });
            toast("Saved to your progress");
            if (onDone) onDone({ metrics: m, durationMs });
          }
        }, "Save this attempt")
      ));
      if (onDone) onDone({ metrics: m, durationMs: dur, preview: true });
    }
    function tile(label, value) {
      return el("div", { class: "stack-sm" }, el("div", { class: "kpi" }, el("span", { class: "v" }, String(value)), el("span", { class: "l" }, label)));
    }
    const obs = new MutationObserver(() => {
      if (!document.body.contains(wrap)) {
        if (recognizer) recognizer.abort();
        if (recorder) recorder.cancel();
        clearInterval(timerId);
        obs.disconnect();
      }
    });
    obs.observe(document.getElementById("view"), { childList: true });
    return wrap;
  }
  var init_speakingAct = __esm({
    "js/act/speakingAct.js"() {
      init_util();
      init_speech();
      init_store();
      init_db();
    }
  });

  // js/views/practice.js
  var practice_exports = {};
  __export(practice_exports, {
    render: () => render3
  });
  async function render3(root, params) {
    if (params.new === "1" || params.surprise === "1") {
      const pool = params.surprise === "1" ? SKILLS : SKILLS.filter((s) => ["reading", "listening", "writing", "speaking"].includes(s.id));
      const skill = pool[Math.floor(Math.random() * pool.length)].id;
      const act = await nextActivity(skill);
      if (act) {
        location.hash = `#/${skill}?id=${act.id}`;
        return;
      }
    }
    let minutes = 10;
    let chosen = [];
    const body = el("div", { class: "stack" });
    const timeRow = el("div", { class: "segmented" }, ...TIMES2.map((t) => el("button", {
      type: "button",
      "aria-pressed": String(t === minutes),
      onclick: (e) => {
        minutes = t;
        for (const b of timeRow.querySelectorAll("button")) b.setAttribute("aria-pressed", String(b === e.target));
      }
    }, t ? `${t} min` : "Unlimited")));
    const skillRow = el(
      "div",
      { class: "row wrap", style: "gap:6px" },
      ...SKILLS.map((s) => el("button", {
        class: "chip",
        type: "button",
        onclick: (e) => {
          const on = e.target.classList.toggle("sel");
          chosen = on ? [...chosen, s.id] : chosen.filter((x) => x !== s.id);
        }
      }, s.name))
    );
    [...skillRow.children].forEach((btn, i) => btn.prepend(icon(SKILLS[i].icon, 14)));
    const startBtn = el("button", { class: "btn primary lg block", type: "button" }, "Start session");
    startBtn.addEventListener("click", () => runSession(body, minutes, chosen));
    body.append(
      el(
        "div",
        { class: "card stack" },
        el("div", { class: "section-label" }, "How long do you have?"),
        timeRow,
        el("div", { class: "section-label", style: "margin-top:8px" }, "Which skills? (empty = all)"),
        skillRow,
        startBtn,
        el("div", { class: "tiny faint" }, "The plan is built from your practice levels and your recent misses. Every block is a real activity, and every answer is saved.")
      ),
      el(
        "div",
        { class: "grid grid-2" },
        ...SKILLS.map((s) => el(
          "a",
          { class: "card stack-sm", href: `#/${s.id}` },
          el(
            "div",
            { class: "row-between" },
            el("div", { class: "row", style: "gap:8px" }, icon(s.icon, 16), el("h3", { style: "font-size:1rem" }, s.name)),
            el("span", { class: "faint" }, "\u2192")
          ),
          el("div", { class: "tiny muted" }, s.desc),
          el("div", { class: "tiny faint" }, `practice level ${practiceLevel(s.id)}`)
        ))
      )
    );
    root.append(el("div", { class: "stack" }, el("h1", {}, "Practice"), body));
  }
  async function runSession(host, minutes, skills) {
    const blocks = minutes === 0 ? (skills.length ? skills : SKILLS.map((s) => s.id)).map((s) => ({ skill: s, minutes: 10 })) : await planSession(minutes, { skills });
    host.innerHTML = "";
    const log = el("div", { class: "stack" });
    host.append(el(
      "div",
      { class: "card stack" },
      el("div", { class: "section-label" }, `Session \xB7 ${minutes === 0 ? "unlimited" : minutes + " min"} \xB7 ${blocks.length} blocks`),
      el("div", { class: "row wrap", style: "gap:6px" }, ...blocks.map((b, i2) => el("span", { class: "chip" }, `${i2 + 1}. ${SKILL[b.skill].name}`)))
    ), log);
    let i = 0;
    async function step() {
      const b = blocks[i];
      if (!b) return finish();
      const host2 = el("div", { class: "stack" });
      log.append(el(
        "div",
        { class: "card stack" },
        el(
          "div",
          { class: "row-between" },
          el("div", { class: "section-label" }, `Block ${i + 1} of ${blocks.length} \xB7 ${SKILL[b.skill].name}`),
          el("span", { class: "tiny faint" }, `\u2248${b.minutes} min`)
        ),
        host2
      ));
      const started = now();
      let moved = false;
      const done = async (score) => {
        if (moved) return;
        moved = true;
        const durationMs = now() - started;
        await recordEvent({ skill: b.skill, kind: "session-block", durationMs, items: score && score.total || 0, correct: score && score.correct || 0, level: practiceLevel(b.skill), topic: "session", tags: [], note: "daily session" });
        i += 1;
        setTimeout(step, 150);
      };
      await mountBlock(host2, b.skill, b.minutes, done);
    }
    function finish() {
      log.append(el(
        "div",
        { class: "card stack center" },
        el("h2", {}, "Session done"),
        el("p", { class: "muted" }, "Every block is saved. Check the numbers on your progress page."),
        el(
          "div",
          { class: "row", style: "justify-content:center;gap:8px;flex-wrap:wrap" },
          el("a", { class: "btn primary", href: "#/progress" }, "See progress"),
          el("a", { class: "btn ghost", href: "#/practice" }, "Another session")
        )
      ));
    }
    step();
  }
  async function mountBlock(host, skill, minutes, done) {
    const lv = practiceLevel(skill);
    const nextBtn = (label) => el("button", { class: "btn block", type: "button", onclick: () => done(null) }, label || "Done with this block");
    if (skill === "grammar") {
      const tags = (await weakTags(3)).map((t) => t.tag);
      const items = await grammarPool(lv, { tags, limit: Math.max(4, Math.min(10, minutes)) });
      let recorded = false;
      host.append(quizCard({ items, skill, onDone: ({ correct, total, auto }) => {
        if (auto && !recorded) {
          recorded = true;
          done({ correct, total });
        }
      } }));
      return;
    }
    if (skill === "vocabulary") {
      const items = await vocabQuiz(lv, Math.max(4, Math.min(10, minutes)));
      let recorded = false;
      host.append(quizCard({ items, skill, onDone: ({ correct, total, auto }) => {
        if (auto && !recorded) {
          recorded = true;
          done({ correct, total });
        }
      } }));
      return;
    }
    if (skill === "reading") {
      const p = await nextActivity("reading");
      host.append(await mountReading(host, p, { onDone: () => host.append(nextBtn()) }));
      return;
    }
    if (skill === "listening") {
      const s = await nextActivity("listening");
      host.append(mountListening(host, s, { onDone: () => host.append(nextBtn()) }));
      return;
    }
    if (skill === "writing") {
      const p = await nextActivity("writing");
      host.append(mountWriting(host, p, { onDone: () => host.append(nextBtn()) }));
      return;
    }
    if (skill === "speaking") {
      const p = await nextActivity("speaking");
      host.append(mountSpeaking(host, p, { onDone: () => host.append(nextBtn()) }));
      return;
    }
  }
  var TIMES2;
  var init_practice = __esm({
    "js/views/practice.js"() {
      init_util();
      init_levels();
      init_engine();
      init_components();
      init_readingAct();
      init_listeningAct();
      init_writingAct();
      init_speakingAct();
      init_store();
      init_icons();
      TIMES2 = [5, 10, 15, 30, 60, 0];
    }
  });

  // js/views/assess.js
  var assess_exports = {};
  __export(assess_exports, {
    render: () => render4
  });
  async function render4(root, params) {
    if (params.run === "1") return run(root);
    intro(root);
  }
  function intro(root) {
    root.append(el(
      "div",
      { class: "stack" },
      el("h1", {}, "Placement test"),
      el(
        "div",
        { class: "card stack" },
        el("p", { class: "small" }, "Six skills, measured separately. Nothing is guessed from a single score: each skill gets its own level, and each level carries its own confidence."),
        el(
          "div",
          { class: "list" },
          row("Grammar & vocabulary", "8 adaptive questions each \u2014 the level moves up or down as you answer"),
          row("Reading & listening", "one real text and one real conversation near your level"),
          row("Writing", "one task, checked by rules and text metrics"),
          row("Speaking", "one prompt, timed; metrics from the transcript"),
          row("Pronunciation", "not measured \u2014 that needs real audio analysis, which is not built")
        ),
        el(
          "div",
          { class: "card flat tight" },
          el("div", { class: "small warn" }, "Honest limits: writing and speaking get a heuristic band with low confidence, because they are not scored by a human or an AI. Pronunciation is left blank on purpose.")
        ),
        el("a", { class: "btn primary block", href: "#/assess?run=1" }, "Start (about 12 minutes)"),
        el("div", { class: "tiny faint center" }, "You can stop at any point; what you finished is saved.")
      )
    ));
  }
  function row(t, s) {
    return el("div", { class: "list-row" }, el(
      "div",
      { class: "grow" },
      el("div", { class: "t small" }, t),
      el("div", { class: "tiny muted" }, s)
    ));
  }
  function runItems(host, items, skill) {
    return new Promise((resolve) => {
      let i = 0, correct = 0;
      const box = el("div", { class: "stack" });
      host.append(box);
      const draw = () => {
        const it = items[i];
        if (!it) {
          box.remove();
          resolve({ correct, total: items.length });
          return;
        }
        box.innerHTML = "";
        const opts = [];
        const isTF = it.type === "tf";
        const choices = isTF ? ["True", "False"] : it.options;
        const answerIdx = isTF ? it.answer ? 0 : 1 : it.answer;
        let answered = false;
        const card = el(
          "div",
          { class: "card stack" },
          el(
            "div",
            { class: "row-between" },
            el("span", { class: "pill pill-accent" }, it.level),
            el("span", { class: "tiny faint mono" }, `${i + 1}/${items.length}`)
          ),
          el("h3", { style: "font-size:1.05rem" }, it.q),
          el("div", { class: "stack-sm" }, ...choices.map((o, k) => {
            const b = el("button", { class: "opt", type: "button" }, el("span", { class: "k" }, String.fromCharCode(65 + k)), el("span", { class: "grow" }, o));
            b.addEventListener("click", () => {
              if (answered) return;
              answered = true;
              const ok = k === answerIdx;
              if (ok) correct += 1;
              opts.forEach((x, j) => {
                x.dataset.state = j === answerIdx ? "correct" : j === k ? "wrong" : "dim";
              });
              recordAttempt({ skill, itemId: it.id, itemType: "placement", level: it.level, topic: it.topic || null, correct: ok, tags: it.tags || [] }).catch(() => {
              });
              setTimeout(() => {
                i += 1;
                draw();
              }, ok ? 300 : 650);
            });
            opts.push(b);
            return b;
          }))
        );
        box.append(card);
      };
      draw();
    });
  }
  async function twoItems(skill, level) {
    if (skill === "grammar") {
      const items = (await content.grammarItems([level])).filter((x) => x.level === level);
      const gen = (await Promise.resolve().then(() => (init_grammarGen(), grammarGen_exports))).generate(level, 4).filter((x) => x.level === level);
      return shuffle([...items, ...gen]).slice(0, 2);
    }
    const near = cxNear(level);
    const words = (await content.vocab(near)).filter((w) => w.level === level);
    const picks = shuffle(words).slice(0, 2);
    const all = (await content.vocab(near)).filter((w) => Math.abs(lvIdx(w.level) - lvIdx(level)) <= 1);
    return picks.map((w) => {
      const others = shuffle(all.filter((x) => x.word !== w.word)).slice(0, 3).map((x) => x.ar);
      const options = shuffle([w.ar, ...others]);
      return { id: `pl_${w.word}`, level: w.level, topic: "meaning", q: `What does \u201C${w.word}\u201D mean?`, options, answer: options.indexOf(w.ar), tags: ["vocab-meaning"], explain: `${w.word}: ${w.def}` };
    });
  }
  async function adaptive(host, skill, startLv) {
    const tally = /* @__PURE__ */ new Map();
    let lv = startLv;
    for (let round = 0; round < 4; round++) {
      const items = await twoItems(skill, lv);
      if (!items.length) break;
      const r = await runItems(host, items, skill);
      const t = tally.get(lv) || { n: 0, correct: 0 };
      t.n += r.total;
      t.correct += r.correct;
      tally.set(lv, t);
      if (r.correct === r.total) lv = lvAt(lvIdx(lv) + 1);
      else if (r.correct === 0) lv = lvAt(lvIdx(lv) - 1);
    }
    let best = null;
    for (const [level, t] of tally) {
      if (t.n >= 2 && t.correct / t.n >= 0.5 && (!best || lvIdx(level) > lvIdx(best))) best = level;
    }
    if (!best) {
      const lowest = [...tally.keys()].sort((a, b) => lvIdx(a) - lvIdx(b))[0] || "A1";
      best = lvAt(Math.max(0, lvIdx(lowest) - 1));
    }
    const evidence = [...tally.entries()].map(([level, t]) => `${level} ${t.correct}/${t.n}`).join(" \xB7 ");
    const totalItems = [...tally.values()].reduce((a, t) => a + t.n, 0);
    const confidence = totalItems >= 8 ? CONF.high : totalItems >= 6 ? CONF.medium : CONF.low;
    return { level: best, confidence, evidence };
  }
  async function run(root) {
    const started = now();
    const results = {};
    const host = el("div", { class: "stack" });
    const status = el("div", { class: "card stack" });
    root.append(el(
      "div",
      { class: "stack" },
      el("div", { class: "row-between" }, el("h1", {}, "Placement test"), el("a", { class: "btn sm ghost", href: "#/home" }, "Stop")),
      status,
      host
    ));
    const setStatus = (title, sub, step, of) => {
      status.innerHTML = "";
      status.append(
        el(
          "div",
          { class: "row-between" },
          el("div", { class: "stack-sm" }, el("div", { class: "section-label" }, `Step ${step} of ${of}`), el("h3", {}, title)),
          el("span", { class: "pill pill-accent" }, "in progress")
        ),
        el("div", { class: "small muted" }, sub)
      );
    };
    setStatus("Grammar", "Eight questions. The level rises and falls with your answers.", 1, 6);
    results.grammar = await adaptive(host, "grammar", practiceLevel("grammar") || "A2");
    host.innerHTML = "";
    setStatus("Vocabulary", "Word meanings at your level, same adaptive pattern.", 2, 6);
    results.vocabulary = await adaptive(host, "vocabulary", results.grammar.level);
    host.innerHTML = "";
    const passage = await content.pick("reading", results.grammar.level);
    setStatus("Reading", `${passage.title} \xB7 ${passage.level}. Read the text, then answer.`, 3, 6);
    host.append(el(
      "div",
      { class: "card stack" },
      el("h2", { style: "font-size:1.15rem" }, passage.title),
      el("div", { class: "passage small" }, ...passage.text.split(/\n{2,}/).map((p) => el("p", {}, p)))
    ));
    const readingQs = passage.questions.filter((q) => q.type !== "short").slice(0, 3).map((q, i) => ({ ...q, id: `${passage.id}_pl${i}`, level: passage.level, topic: passage.topic, tags: ["reading-comprehension"] }));
    const readingScore = await runItems(host, readingQs, "reading");
    const rAcc = readingScore.total ? readingScore.correct / readingScore.total : 0;
    results.reading = {
      level: lvAt(lvIdx(passage.level) + (rAcc >= 0.8 ? 1 : rAcc < 0.5 ? -1 : 0)),
      confidence: CONF.medium,
      evidence: `${passage.id} ${readingScore.correct}/${readingScore.total}`
    };
    host.innerHTML = "";
    const script = await content.pick("listening", results.reading.level);
    setStatus("Listening", `${script.title} \xB7 ${script.level}. Play it once (twice if you need), then answer.`, 4, 6);
    const playAll = el("button", { class: "btn primary", type: "button" }, "\u25B6 Play the conversation");
    playAll.addEventListener("click", async () => {
      const { speak: speak2 } = await Promise.resolve().then(() => (init_speech(), speech_exports));
      let i = 0;
      const nextLine = () => {
        if (i >= script.lines.length) {
          playAll.textContent = "\u25B6 Play again";
          return;
        }
        const line = script.lines[i];
        i += 1;
        speak2(line.text, { rate: 0.92, pitch: 1, onEnd: () => setTimeout(nextLine, 100) });
      };
      nextLine();
    });
    host.append(el(
      "div",
      { class: "card stack" },
      el("div", { class: "row", style: "gap:8px" }, el("span", { class: "pill pill-accent" }, script.level), el("span", { class: "chip" }, script.topic)),
      playAll,
      el("div", { class: "tiny faint" }, "Audio comes from the device voice, so no download is needed.")
    ));
    const listenQs = script.questions.filter((q) => q.type !== "short").slice(0, 3).map((q, i) => ({ ...q, id: `${script.id}_pl${i}`, level: script.level, topic: script.topic, tags: ["listening-comprehension"] }));
    const listenScore = await runItems(host, listenQs, "listening");
    const lAcc = listenScore.total ? listenScore.correct / listenScore.total : 0;
    results.listening = {
      level: lvAt(lvIdx(script.level) + (lAcc >= 0.8 ? 1 : lAcc < 0.5 ? -1 : 0)),
      confidence: CONF.medium,
      evidence: `${script.id} ${listenScore.correct}/${listenScore.total}`
    };
    host.innerHTML = "";
    const wPrompt = await content.pick("writing", results.reading.level, { filter: (p) => p.type !== "sentence" });
    setStatus("Writing", `${wPrompt.title} \xB7 ${wPrompt.level}. One text, checked when you press the button.`, 5, 6);
    const writing = await new Promise((resolve) => {
      let settled = false;
      const skip = el("button", { class: "btn ghost block", type: "button" }, "Skip writing for now");
      skip.addEventListener("click", () => {
        if (!settled) {
          settled = true;
          resolve(null);
        }
      });
      host.append(skip);
      const wnode = mountWriting(host, wPrompt, { onDone: ({ analysis }) => {
        if (!settled) {
          settled = true;
          resolve(analysis);
        }
      } });
      if (wnode) host.append(wnode);
    });
    results.writing = writing ? { level: writing.band, confidence: CONF.low, evidence: `${writing.stats.words} words, ${writing.issues.length} issues` } : { level: null, confidence: CONF.none, evidence: "skipped" };
    host.innerHTML = "";
    const sPrompt = await content.pick("speaking", results.listening.level);
    setStatus("Speaking", `${sPrompt.title} \xB7 ${sPrompt.level}. Speak for about ${sPrompt.seconds}s, or type what you said.`, 6, 6);
    const speaking2 = await new Promise((resolve) => {
      let settled = false;
      const skip = el("button", { class: "btn ghost block", type: "button" }, "Skip speaking for now");
      skip.addEventListener("click", () => {
        if (!settled) {
          settled = true;
          resolve(null);
        }
      });
      host.append(skip);
      const node = mountSpeaking(host, sPrompt, { onDone: (r) => {
        if (!settled && r && r.metrics && r.metrics.hasTranscript) {
          settled = true;
          resolve(r.metrics);
        }
      } });
      if (node) host.append(node);
    });
    results.speaking = speaking2 ? { level: estimateSpeakingLevel(speaking2), confidence: CONF.low, evidence: `${speaking2.words} words, ${speaking2.wpm} wpm` } : { level: null, confidence: CONF.none, evidence: "skipped" };
    host.innerHTML = "";
    results.pronunciation = { level: null, confidence: CONF.none, evidence: "needs real audio analysis (not built)" };
    await saveAssessment({
      type: "placement",
      durationMs: now() - started,
      results: Object.fromEntries(Object.entries(results).map(([k, v]) => [k, { level: v.level, confidence: v.confidence, evidence: v.evidence }]))
    });
    const levels = {};
    for (const [k, v] of Object.entries(results)) if (v.level) levels[k] = v.level;
    await applyAssessmentLevels(levels, { type: "placement", confidence: Object.fromEntries(Object.entries(results).map(([k, v]) => [k, v.confidence])) });
    for (const s of Object.keys(levels)) await refreshPracticeLevel(s);
    showResults(root, results, started);
  }
  function estimateSpeakingLevel(m) {
    let score = 0;
    if (m.words >= 25) score += 1;
    if (m.words >= 60) score += 1;
    if (m.words >= 110) score += 1;
    if (m.wpm >= 60) score += 1;
    if (m.wpm >= 90) score += 1;
    if (m.avgSentenceWords >= 8) score += 1;
    if (m.avgSentenceWords >= 12) score += 1;
    if (m.diversity >= 0.5) score += 1;
    if (m.fillers <= 3) score += 1;
    return score >= 7 ? "B2" : score >= 5 ? "B1" : score >= 3 ? "A2" : "A1";
  }
  function pickByLevel(list, level) {
    const exact = list.filter((x) => x.level === level);
    if (exact.length) return exact[Math.floor(Math.random() * exact.length)];
    return list.slice().sort((a, b) => Math.abs(lvIdx(a.level) - lvIdx(level)) - Math.abs(lvIdx(b.level) - lvIdx(level)))[0];
  }
  function showResults(root, results, started) {
    const measured = Object.entries(results).filter(([, v]) => v.level);
    const overall = measured.length ? lvAt(Math.round(measured.reduce((a, [, v]) => a + lvIdx(v.level), 0) / measured.length)) : null;
    const sorted = measured.slice().sort((a, b) => lvIdx(a[1].level) - lvIdx(b[1].level));
    const weakest = sorted[0];
    const strongest = sorted[sorted.length - 1];
    root.innerHTML = "";
    root.append(el(
      "div",
      { class: "stack" },
      el(
        "div",
        { class: "card stack" },
        el("div", { class: "section-label" }, "Result"),
        el("h1", {}, overall ? `${overall} \xB7 ${LV_NAME[overall]}` : "Not enough data"),
        el("p", { class: "small muted" }, `Overall is the average of the ${measured.length} skills measured in ${Math.max(1, Math.round((now() - started) / 6e4))} min. Each skill keeps its own level.`),
        el("div", { class: "list" }, ...Object.entries(results).map(([skill, v]) => el(
          "div",
          { class: "list-row" },
          el("span", { class: "badge-level" + (v.level ? "" : " na") }, v.level || "\u2014"),
          el(
            "span",
            { class: "grow" },
            el("div", { class: "t" }, (SKILLS.find((s) => s.id === skill) || {}).name || skill),
            el("div", { class: "tiny muted" }, v.evidence)
          ),
          el("span", { class: `pill ${v.confidence === "high" ? "pill-good" : v.confidence === "medium" ? "pill-accent" : "pill-warn"}` }, v.confidence)
        )))
      ),
      el(
        "div",
        { class: "card stack" },
        el("div", { class: "section-label" }, "What this says"),
        strongest ? el("div", { class: "small" }, el("span", { class: "good" }, "Strongest: "), `${(SKILLS.find((s) => s.id === strongest[0]) || {}).name} (${strongest[1].level})`) : null,
        weakest ? el("div", { class: "small" }, el("span", { class: "warn" }, "Weakest: "), `${(SKILLS.find((s) => s.id === weakest[0]) || {}).name} (${weakest[1].level}) \u2014 start there.`) : null,
        el("div", { class: "small" }, el("span", { class: "muted" }, "Next target: "), overall ? `${lvAt(lvIdx(overall) + 1)}. Moving up needs stable performance and a re-test, not one good day.` : "take the test again when you have ten minutes."),
        el("div", { class: "tiny faint" }, "Levels are stored with their evidence. Writing and speaking carry low confidence because their band comes from text metrics, not a human or an AI assessment.")
      ),
      el(
        "div",
        { class: "row", style: "gap:8px;flex-wrap:wrap" },
        el("a", { class: "btn primary", href: "#/home" }, "Go to home"),
        el("a", { class: "btn", href: "#/practice" }, "Start practising"),
        el("a", { class: "btn ghost", href: "#/assess" }, "Re-test later")
      )
    ));
  }
  var CONF;
  var init_assess = __esm({
    "js/views/assess.js"() {
      init_util();
      init_content();
      init_levels();
      init_store();
      init_engine();
      init_readingAct();
      init_listeningAct();
      init_writingAct();
      init_speakingAct();
      CONF = { high: "high", medium: "medium", low: "low", none: "none" };
    }
  });

  // js/views/listening.js
  var listening_exports = {};
  __export(listening_exports, {
    render: () => render5
  });
  async function render5(root, params) {
    const meta = await content.list("listening");
    const lv = practiceLevel("listening");
    if (params.id) {
      const s = await content.get("listening", params.id);
      if (!s) {
        root.append(el("div", { class: "empty" }, "Audio not found."));
        return;
      }
      const host = el("div", { class: "stack" });
      root.append(el("div", { class: "row" }, el("a", { class: "btn sm ghost", href: "#/listening" }, "\u2190 Library")), host);
      host.append(mountListening(host, s, {
        onDone: async () => {
          const next = await content.pick("listening", practiceLevel("listening"), { exclude: [s.id] });
          if (!next) return;
          host.append(el(
            "div",
            { class: "card stack" },
            el("h3", {}, "Next listening"),
            el("p", { class: "small muted" }, `${next.title} \xB7 ${next.level}`),
            el(
              "div",
              { class: "row", style: "gap:8px;flex-wrap:wrap" },
              el("a", { class: "btn primary", href: `#/listening?id=${next.id}` }, "Play it"),
              el("a", { class: "btn ghost", href: "#/listening" }, "Library")
            )
          ));
        }
      }));
      return;
    }
    const levels = Object.keys((await content.index()).skills.listening.levels || {});
    let flv = "";
    const listBox = el("div", { class: "list" });
    const counter = el("span", { class: "tiny faint" });
    const byLevel = (a, b) => Math.abs(lvIdx(a.level) - lvIdx(lv)) - Math.abs(lvIdx(b.level) - lvIdx(lv));
    function draw() {
      const rows = meta.filter((s) => !flv || s.level === flv).sort(byLevel);
      counter.textContent = `${rows.length} of ${meta.length} conversations`;
      listBox.innerHTML = "";
      listBox.append(...rows.map((s) => el(
        "a",
        { class: "list-row", href: `#/listening?id=${s.id}` },
        el("span", { class: "badge-level" }, s.level),
        el(
          "span",
          { class: "grow" },
          el("div", { class: "t" }, s.title),
          el("div", { class: "tiny muted" }, `${s.topic} \xB7 ${s.lines} lines \xB7 ${s.questions} questions`)
        ),
        el("span", { class: "faint" }, "\u2192")
      )));
    }
    const levelRow = el(
      "div",
      { class: "row wrap", style: "gap:6px" },
      ...[["", "All"], ...levels.map((v) => [v, v])].map(([value, label]) => el("button", {
        class: "chip" + (value === "" ? " sel" : ""),
        type: "button",
        onclick: (e) => {
          flv = value;
          for (const b of levelRow.children) b.classList.toggle("sel", b === e.target);
          draw();
        }
      }, label))
    );
    draw();
    const first = meta.slice().sort(byLevel)[0];
    root.append(el(
      "div",
      { class: "stack" },
      el(
        "div",
        { class: "row-between" },
        el(
          "div",
          { class: "stack-sm" },
          el("h1", {}, "Listening"),
          el("p", { class: "small muted" }, `${meta.length} conversations, fetched one at a time. Voice: your device's speech engine, so it works offline.`)
        ),
        first ? el("a", { class: "btn primary sm", href: `#/listening?id=${first.id}` }, "Play now") : null
      ),
      !hasVoices() ? el("div", { class: "card flat tight" }, el("div", { class: "small warn" }, "No English voice found on this device. Install one in your system settings (Android: Settings \u2192 Text-to-speech; iOS: Accessibility \u2192 Spoken Content \u2192 Voices), or the audio will be silent.")) : null,
      el(
        "div",
        { class: "card stack" },
        el("div", { class: "row-between" }, el("div", { class: "section-label" }, "Library"), counter),
        levelRow,
        listBox
      )
    ));
  }
  var init_listening = __esm({
    "js/views/listening.js"() {
      init_util();
      init_content();
      init_engine();
      init_store();
      init_listeningAct();
      init_levels();
      init_speech();
    }
  });

  // js/views/reading.js
  var reading_exports = {};
  __export(reading_exports, {
    render: () => render6
  });
  async function render6(root, params) {
    const meta = await content.list("reading");
    const lv = practiceLevel("reading");
    const st = getSkill("reading");
    if (params.id) {
      const p = await content.get("reading", params.id);
      if (!p) {
        root.append(el("div", { class: "empty" }, "Text not found."));
        return;
      }
      const host = el("div", { class: "stack" });
      root.append(el("div", { class: "row" }, el("a", { class: "btn sm ghost", href: "#/reading" }, "\u2190 Library")), host);
      host.append(await mountReading(host, p, {
        onDone: async () => {
          const next = await content.pick("reading", practiceLevel("reading"), { exclude: [p.id] });
          if (!next) return;
          host.append(el(
            "div",
            { class: "card stack" },
            el("h3", {}, "Next text"),
            el("p", { class: "small muted" }, `${next.title} \xB7 ${next.level}`),
            el(
              "div",
              { class: "row", style: "gap:8px;flex-wrap:wrap" },
              el("a", { class: "btn primary", href: `#/reading?id=${next.id}` }, "Read it"),
              el("a", { class: "btn ghost", href: "#/reading" }, "Library")
            )
          ));
        }
      }));
      return;
    }
    const levels = Object.keys((await content.index()).skills.reading.levels || {});
    let flv = "";
    const listBox = el("div", { class: "list" });
    const counter = el("span", { class: "tiny faint" });
    const byLevel = (a, b) => Math.abs(lvIdx(a.level) - lvIdx(lv)) - Math.abs(lvIdx(b.level) - lvIdx(lv));
    function draw() {
      const rows = meta.filter((p) => !flv || p.level === flv).sort(byLevel);
      counter.textContent = `${rows.length} of ${meta.length} texts`;
      listBox.innerHTML = "";
      listBox.append(...rows.map((p) => el(
        "a",
        { class: "list-row", href: `#/reading?id=${p.id}` },
        el("span", { class: "badge-level" }, p.level),
        el(
          "span",
          { class: "grow" },
          el("div", { class: "t" }, p.title),
          el("div", { class: "tiny muted" }, `${p.topic} \xB7 ${p.questions} questions \xB7 \u2248${p.minutes} min`)
        ),
        el("span", { class: "faint" }, "\u2192")
      )));
    }
    const levelRow = el(
      "div",
      { class: "row wrap", style: "gap:6px" },
      ...[["", "All"], ...levels.map((v) => [v, v])].map(([value, label]) => el("button", {
        class: "chip" + (value === "" ? " sel" : ""),
        type: "button",
        onclick: (e) => {
          flv = value;
          for (const b of levelRow.children) b.classList.toggle("sel", b === e.target);
          draw();
        }
      }, label))
    );
    draw();
    const first = meta.slice().sort(byLevel)[0];
    root.append(el(
      "div",
      { class: "stack" },
      el(
        "div",
        { class: "row-between" },
        el(
          "div",
          { class: "stack-sm" },
          el("h1", {}, "Reading"),
          el("p", { class: "small muted" }, `${meta.length} texts. Each one loads when you open it and stays cached for offline. Practice level ${lv}${st.verifiedLevel ? ` \xB7 verified ${st.verifiedLevel}` : ""}.`)
        ),
        first ? el("a", { class: "btn primary sm", href: `#/reading?id=${first.id}` }, "Read now") : null
      ),
      el(
        "div",
        { class: "card stack" },
        el("div", { class: "row-between" }, el("div", { class: "section-label" }, "Library"), counter),
        levelRow,
        listBox
      )
    ));
  }
  var init_reading = __esm({
    "js/views/reading.js"() {
      init_util();
      init_content();
      init_engine();
      init_store();
      init_readingAct();
      init_levels();
    }
  });

  // js/views/writing.js
  var writing_exports = {};
  __export(writing_exports, {
    render: () => render7
  });
  async function render7(root, params) {
    const meta = await content.list("writing");
    const lv = practiceLevel("writing");
    if (params.id) {
      const p = await content.get("writing", params.id);
      if (!p) {
        root.append(el("div", { class: "empty" }, "Prompt not found."));
        return;
      }
      const host = el("div", { class: "stack" });
      root.append(el("div", { class: "row" }, el("a", { class: "btn sm ghost", href: "#/writing" }, "\u2190 Prompts")), host);
      host.append(mountWriting(host, p, {
        onDone: async () => {
          const next = await content.pick("writing", practiceLevel("writing"), { exclude: [p.id] });
          if (!next) return;
          host.append(el(
            "div",
            { class: "card stack" },
            el("h3", {}, "Next writing task"),
            el("p", { class: "small muted" }, `${next.title} \xB7 ${next.level}`),
            el(
              "div",
              { class: "row", style: "gap:8px;flex-wrap:wrap" },
              el("a", { class: "btn primary", href: `#/writing?id=${next.id}` }, "Write it"),
              el("a", { class: "btn ghost", href: "#/writing" }, "Prompts")
            )
          ));
        }
      }));
      return;
    }
    const levels = Object.keys((await content.index()).skills.writing.levels || {});
    let flv = "";
    const listBox = el("div", { class: "list" });
    const counter = el("span", { class: "tiny faint" });
    const byLevel = (a, b) => Math.abs(lvIdx(a.level) - lvIdx(lv)) - Math.abs(lvIdx(b.level) - lvIdx(lv));
    function draw() {
      const rows = meta.filter((p) => !flv || p.level === flv).sort(byLevel);
      counter.textContent = `${rows.length} of ${meta.length} tasks`;
      listBox.innerHTML = "";
      listBox.append(...rows.map((p) => el(
        "a",
        { class: "list-row", href: `#/writing?id=${p.id}` },
        el("span", { class: "badge-level" }, p.level),
        el(
          "span",
          { class: "grow" },
          el("div", { class: "t" }, p.title),
          el("div", { class: "tiny muted" }, `${p.type} \xB7 ${p.topic} \xB7 ${p.minWords}+ words`)
        ),
        el("span", { class: "faint" }, "\u2192")
      )));
    }
    const levelRow = el(
      "div",
      { class: "row wrap", style: "gap:6px" },
      ...[["", "All"], ...levels.map((v) => [v, v])].map(([value, label]) => el("button", {
        class: "chip" + (value === "" ? " sel" : ""),
        type: "button",
        onclick: (e) => {
          flv = value;
          for (const b of levelRow.children) b.classList.toggle("sel", b === e.target);
          draw();
        }
      }, label))
    );
    draw();
    const first = meta.slice().sort(byLevel)[0];
    root.append(el(
      "div",
      { class: "stack" },
      el(
        "div",
        { class: "row-between" },
        el(
          "div",
          { class: "stack-sm" },
          el("h1", {}, "Writing"),
          el("p", { class: "small muted" }, `${meta.length} tasks: emails, reports, opinions, legal letters. Loaded on demand and cached for offline.`)
        ),
        first ? el("a", { class: "btn primary sm", href: `#/writing?id=${first.id}` }, "Write now") : null
      ),
      el(
        "div",
        { class: "card flat tight" },
        el("div", { class: "small muted" }, "Correction is rule-based and on-device: grammar rules, a spelling list, structure checks per task type, and your recurring error tags. No AI, no invented grade.")
      ),
      el(
        "div",
        { class: "card stack" },
        el("div", { class: "row-between" }, el("div", { class: "section-label" }, "Prompts"), counter),
        levelRow,
        listBox
      )
    ));
  }
  var init_writing = __esm({
    "js/views/writing.js"() {
      init_util();
      init_content();
      init_engine();
      init_writingAct();
      init_levels();
    }
  });

  // js/views/speaking.js
  var speaking_exports = {};
  __export(speaking_exports, {
    render: () => render8
  });
  async function render8(root, params) {
    const meta = await content.list("speaking");
    const lv = practiceLevel("speaking");
    if (params.id) {
      const p = await content.get("speaking", params.id);
      if (!p) {
        root.append(el("div", { class: "empty" }, "Task not found."));
        return;
      }
      const host = el("div", { class: "stack" });
      root.append(el("div", { class: "row" }, el("a", { class: "btn sm ghost", href: "#/speaking" }, "\u2190 Tasks")), host);
      host.append(mountSpeaking(host, p, {
        onDone: async () => {
          const next = await content.pick("speaking", practiceLevel("speaking"), { exclude: [p.id] });
          if (!next) return;
          host.append(el(
            "div",
            { class: "card stack" },
            el("h3", {}, "Next speaking task"),
            el("p", { class: "small muted" }, `${next.title} \xB7 ${next.level}`),
            el(
              "div",
              { class: "row", style: "gap:8px;flex-wrap:wrap" },
              el("a", { class: "btn primary", href: `#/speaking?id=${next.id}` }, "Speak"),
              el("a", { class: "btn ghost", href: "#/speaking" }, "Tasks")
            )
          ));
        }
      }));
      return;
    }
    const levels = Object.keys((await content.index()).skills.speaking.levels || {});
    let flv = "";
    const listBox = el("div", { class: "list" });
    const counter = el("span", { class: "tiny faint" });
    const byLevel = (a, b) => Math.abs(lvIdx(a.level) - lvIdx(lv)) - Math.abs(lvIdx(b.level) - lvIdx(lv));
    function draw() {
      const rows = meta.filter((p) => !flv || p.level === flv).sort(byLevel);
      counter.textContent = `${rows.length} of ${meta.length} tasks`;
      listBox.innerHTML = "";
      listBox.append(...rows.map((p) => el(
        "a",
        { class: "list-row", href: `#/speaking?id=${p.id}` },
        el("span", { class: "badge-level" }, p.level),
        el(
          "span",
          { class: "grow" },
          el("div", { class: "t" }, p.title),
          el("div", { class: "tiny muted" }, `${p.mode} \xB7 ${p.topic} \xB7 \u2248${p.seconds}s`)
        ),
        el("span", { class: "faint" }, "\u2192")
      )));
    }
    const levelRow = el(
      "div",
      { class: "row wrap", style: "gap:6px" },
      ...[["", "All"], ...levels.map((v) => [v, v])].map(([value, label]) => el("button", {
        class: "chip" + (value === "" ? " sel" : ""),
        type: "button",
        onclick: (e) => {
          flv = value;
          for (const b of levelRow.children) b.classList.toggle("sel", b === e.target);
          draw();
        }
      }, label))
    );
    draw();
    const first = meta.slice().sort(byLevel)[0];
    root.append(el(
      "div",
      { class: "stack" },
      el(
        "div",
        { class: "row-between" },
        el(
          "div",
          { class: "stack-sm" },
          el("h1", {}, "Speaking"),
          el("p", { class: "small muted" }, `${meta.length} tasks: free talk, interviews, client meetings, negotiation.`)
        ),
        first ? el("a", { class: "btn primary sm", href: `#/speaking?id=${first.id}` }, "Speak now") : null
      ),
      el(
        "div",
        { class: "card flat tight stack-sm" },
        el("div", { class: "small muted" }, sttAvailable() ? "Speech-to-text is available in this browser. It gives you words, speed, sentence length and filler counts from what you actually said. It is not a pronunciation score." : "This browser has no speech-to-text. You can record and time yourself, then type what you said to get the same text metrics."),
        el("div", { class: "tiny faint" }, "The AI conversation partner (natural back-and-forth) needs a paid API. That is Phase 3 and is not enabled.")
      ),
      el(
        "div",
        { class: "card stack" },
        el("div", { class: "row-between" }, el("div", { class: "section-label" }, "Tasks"), counter),
        levelRow,
        listBox
      )
    ));
  }
  var init_speaking = __esm({
    "js/views/speaking.js"() {
      init_util();
      init_content();
      init_engine();
      init_speakingAct();
      init_levels();
      init_speech();
    }
  });

  // js/views/vocab.js
  var vocab_exports = {};
  __export(vocab_exports, {
    render: () => render9
  });
  async function render9(root, params) {
    if (params.mode === "review") {
      renderReview(root);
      return;
    }
    const words = await allWords();
    const counts = await content.counts();
    const due = words.filter((w) => w.due <= now());
    const mastered = words.filter((w) => w.interval >= 21);
    root.append(el(
      "div",
      { class: "stack" },
      el("h1", {}, "Vocabulary"),
      el(
        "div",
        { class: "grid grid-3" },
        tile(words.length, "words saved"),
        tile(due.length, "due now"),
        tile(mastered.length, "long-term")
      ),
      el(
        "div",
        { class: "card stack" },
        el(
          "div",
          { class: "row-between" },
          el(
            "div",
            { class: "stack-sm" },
            el("div", { class: "section-label" }, "Spaced review"),
            el("div", { class: "small muted" }, due.length ? `${due.length} words are due. SM-2 scheduling from your own answers.` : "Nothing due right now. Add words from reading or the bank below.")
          ),
          el("button", { class: "btn primary", type: "button", disabled: due.length ? null : true, onclick: () => {
            location.hash = "#/vocab?mode=review";
          } }, "Review now")
        )
      ),
      el(
        "div",
        { class: "card stack" },
        el("div", { class: "section-label" }, "My Words"),
        words.length ? el("div", { class: "list" }, ...words.sort((a, b) => b.addedAt - a.addedAt).map((w) => el(
          "button",
          {
            class: "list-row",
            type: "button",
            onclick: () => openWord(w)
          },
          el("span", { class: "badge-level" }, w.level || "\u2014"),
          el(
            "span",
            { class: "grow" },
            el("div", { class: "t" }, w.word, el("span", { class: "tiny faint" }, `  ${w.pos || ""}`)),
            el("div", { class: "tiny muted truncate" }, `${w.ar || ""} \xB7 ${w.def || ""}`)
          ),
          el("span", { class: `pill ${w.due <= now() ? "pill-warn" : ""}` }, w.due <= now() ? "due" : `in ${Math.max(1, Math.round((w.due - now()) / DAY))}d`)
        ))) : el("div", { class: "empty" }, el("div", { class: "big" }, "\u25A4"), "No words yet. Tap a word in any text, or add one below.")
      ),
      el("div", { class: "card stack" }, el("div", { class: "section-label" }, "Add a word"), addForm()),
      el(
        "div",
        { class: "card stack" },
        el(
          "div",
          { class: "row-between" },
          el("div", { class: "section-label" }, "Word bank"),
          el("span", { class: "tiny faint" }, `${counts.vocab} words \xB7 ${counts.grammarTopics} grammar topics`)
        ),
        el(
          "div",
          { class: "row wrap", style: "gap:6px" },
          ...["A1", "A2", "B1", "B2", "C1"].map((lv) => el("button", { class: "chip", type: "button", onclick: () => showBank(lv, words) }, lv))
        )
      )
    ));
    function tile(v, l) {
      return el("div", { class: "card tight" }, el("div", { class: "kpi" }, el("span", { class: "v" }, String(v)), el("span", { class: "l" }, l)));
    }
  }
  function addForm() {
    const w = el("input", { class: "field", placeholder: "English word" });
    const ar = el("input", { class: "field", placeholder: "Arabic meaning (optional)" });
    const btn = el("button", { class: "btn sm primary", type: "button" }, "Add");
    btn.addEventListener("click", async () => {
      if (!w.value.trim()) {
        toast("Type a word");
        return;
      }
      const { isNew } = await addWord({ word: w.value.trim(), ar: ar.value.trim(), level: practiceLevel("vocabulary") }, "manual");
      toast(isNew ? "Added" : "Already saved");
      w.value = "";
      ar.value = "";
    });
    return el("div", { class: "stack-sm" }, el("div", { class: "row", style: "gap:8px" }, w, ar), btn);
  }
  function openWord(w) {
    sheet(el(
      "div",
      { class: "stack" },
      el("div", { class: "row-between" }, el("h3", {}, w.word), el("span", { class: "pill pill-accent" }, w.level || "")),
      el("div", { class: "small" }, el("span", { class: "muted" }, "Arabic: "), w.ar || "\u2014"),
      el("div", { class: "small" }, el("span", { class: "muted" }, "Definition: "), w.def || "\u2014"),
      w.example ? el("div", { class: "small muted" }, `\u201C${w.example}\u201D`) : null,
      el("div", { class: "tiny faint" }, `Repetitions: ${w.reps} \xB7 lapses: ${w.lapses} \xB7 ease ${w.ease} \xB7 next in ${Math.max(1, Math.round((w.due - now()) / DAY))} days`)
    ));
  }
  async function showBank(lv, mine) {
    const known = new Set(mine.map((w) => w.word.toLowerCase()));
    const rows = (await content.vocab([lv])).filter((w) => w.level === lv);
    sheet(el(
      "div",
      { class: "stack" },
      el("h3", {}, `Word bank \xB7 ${lv} \xB7 ${rows.length} words`),
      el("div", { class: "list" }, ...rows.map((w) => el(
        "div",
        { class: "list-row" },
        el(
          "div",
          { class: "grow" },
          el("div", { class: "t" }, w.word, el("span", { class: "tiny faint" }, `  ${w.pos}`)),
          el("div", { class: "tiny muted" }, `${w.ar} \xB7 ${w.def}`)
        ),
        known.has(w.word.toLowerCase()) ? el("span", { class: "pill" }, "saved") : el("button", { class: "btn sm", type: "button", onclick: async (e) => {
          await addWord(w, "bank");
          e.target.textContent = "saved";
          e.target.disabled = true;
        } }, "Add")
      )))
    ));
  }
  async function renderReview(root) {
    const due = await dueWords(20);
    if (!due.length) {
      root.append(el("div", { class: "empty" }, el("div", { class: "big" }, "\u2713"), "Nothing due. Come back later or add words.", el("div", { style: "margin-top:12px" }, el("a", { class: "btn", href: "#/vocab" }, "My Words"))));
      return;
    }
    const started = now();
    let i = 0, graded = 0, good = 0;
    const wrap = el("div", { class: "stack" });
    root.append(wrap);
    function card() {
      wrap.innerHTML = "";
      const w = due[i];
      if (!w) return done();
      const reveal = el("div", { class: "stack-sm", hidden: true });
      const grades = el("div", { class: "row wrap", style: "gap:8px;justify-content:center", hidden: true });
      const box = el(
        "div",
        { class: "word-card stack" },
        el(
          "div",
          { class: "row-between" },
          el("span", { class: "pill pill-accent" }, w.level || ""),
          el("span", { class: "tiny faint mono" }, `${i + 1}/${due.length}`)
        ),
        el("div", { class: "srs-face" }, w.word),
        el("div", { class: "tiny muted" }, w.pos || ""),
        el("button", { class: "btn primary block", type: "button", onclick: () => {
          reveal.hidden = false;
          grades.hidden = false;
        } }, "Show meaning"),
        reveal,
        grades
      );
      reveal.append(
        w.ar ? el("div", { class: "small" }, el("span", { class: "muted" }, "Arabic: "), w.ar) : null,
        el("div", { class: "small" }, el("span", { class: "muted" }, "Definition: "), w.def || "\u2014"),
        w.example ? el("div", { class: "small muted" }, `\u201C${w.example}\u201D`) : null,
        w.syn && w.syn.length ? el("div", { class: "tiny muted" }, `Synonyms: ${w.syn.join(", ")}`) : null,
        w.col && w.col.length ? el("div", { class: "tiny muted" }, `Collocations: ${w.col.join(", ")}`) : null
      );
      for (const [label, g] of [["Again", 0], ["Hard", 1], ["Good", 2], ["Easy", 3]]) {
        grades.append(el("button", {
          class: "btn sm",
          type: "button",
          onclick: async () => {
            await gradeWord(w.id, g);
            graded += 1;
            if (g >= 2) good += 1;
            await recordAttempt({ skill: "vocabulary", itemId: w.id, itemType: "srs", level: w.level, topic: "recall", correct: g >= 2, tags: g >= 2 ? [] : ["vocab-recall"] });
            i += 1;
            card();
          }
        }, label));
      }
      wrap.append(el("div", { class: "row" }, el("a", { class: "btn sm ghost", href: "#/vocab" }, "\u2190 Stop")), box);
    }
    async function done() {
      const durationMs = now() - started;
      await recordEvent({ skill: "vocabulary", kind: "srs-review", durationMs, items: graded, correct: good, level: practiceLevel("vocabulary"), topic: "review", tags: ["srs"], note: `${graded} cards` });
      wrap.innerHTML = "";
      wrap.append(el(
        "div",
        { class: "card stack center" },
        el("div", { class: "section-label" }, "Review done"),
        el("h2", {}, `${graded} cards`),
        el("p", { class: "muted" }, `${good} remembered without help.`),
        el("a", { class: "btn primary", href: "#/vocab" }, "Back to words")
      ));
    }
    card();
  }
  var init_vocab = __esm({
    "js/views/vocab.js"() {
      init_util();
      init_content();
      init_store();
      init_engine();
    }
  });

  // js/views/grammar.js
  var grammar_exports = {};
  __export(grammar_exports, {
    render: () => render10
  });
  async function render10(root, params) {
    const topicsAll = await content.grammarTopics();
    const lv = practiceLevel("grammar");
    if (params.topic || params.mixed) {
      const tags = params.topic ? [params.topic] : (await weakTags(4)).map((t) => t.tag);
      const items = await grammarPool(lv, { tags, limit: params.mixed ? 10 : 8 });
      const host = el("div", { class: "stack" });
      root.append(el("div", { class: "row" }, el("a", { class: "btn sm ghost", href: "#/grammar" }, "\u2190 Grammar")), host);
      const started = now();
      const title = params.topic ? `Drill: ${tagLabel(params.topic)}` : "Mixed drill (weak spots first)";
      host.append(el(
        "div",
        { class: "card flat tight" },
        el("div", { class: "small muted" }, `${items.length} items at ${lv}. ${items.filter((i) => i.generated).length} generated from patterns, the rest from the bank.`)
      ));
      let recorded = false;
      host.append(quizCard({
        items,
        skill: "grammar",
        title,
        onDone: async ({ correct, total, auto }) => {
          if (!auto || recorded) return;
          recorded = true;
          const durationMs = now() - started;
          await recordEvent({ skill: "grammar", kind: "drill", durationMs, items: total, correct, level: lv, topic: params.topic || "mixed", tags, note: title });
          host.append(el(
            "div",
            { class: "card stack" },
            el("div", { class: "small" }, `Saved. ${correct}/${total} correct.`),
            el(
              "div",
              { class: "row", style: "gap:8px;flex-wrap:wrap" },
              el("a", { class: "btn primary sm", href: "#/grammar?mixed=1" }, "Another drill"),
              el("a", { class: "btn ghost sm", href: "#/grammar" }, "Topics")
            )
          ));
        }
      }));
      return;
    }
    const atts = (await attemptsSince(now() - 90 * 864e5, "grammar")).filter((a) => !a.noAccuracy);
    const byTopic = /* @__PURE__ */ new Map();
    for (const a of atts) {
      for (const t of a.tags || []) {
        const o = byTopic.get(t) || { n: 0, correct: 0 };
        o.n += 1;
        o.correct += a.correct ? 1 : 0;
        byTopic.set(t, o);
      }
    }
    const weak = await weakTags(6);
    const topics = topicsAll.map((t) => ({ ...t, stat: byTopic.get(t.id) })).sort((a, b) => (a.stat ? a.stat.correct / a.stat.n : -1) - (b.stat ? b.stat.correct / b.stat.n : -1));
    root.append(el(
      "div",
      { class: "stack" },
      el("h1", {}, "Grammar"),
      el(
        "div",
        { class: "card stack" },
        el(
          "div",
          { class: "row-between" },
          el(
            "div",
            { class: "stack-sm" },
            el("div", { class: "section-label" }, "Targeted drill"),
            el("div", { class: "small muted" }, weak.length ? `Built from what you keep getting wrong: ${weak.map((w) => tagLabel(w.tag)).join(", ")}.` : "No misses recorded yet, so this is a mixed drill at your level.")
          ),
          el("a", { class: "btn primary", href: "#/grammar?mixed=1" }, "Start")
        )
      ),
      el(
        "div",
        { class: "card stack" },
        el("div", { class: "section-label" }, `Topics (${topics.length})`),
        el("div", { class: "list" }, ...topics.map((t) => el(
          "a",
          { class: "list-row", href: `#/grammar?topic=${t.id}` },
          el("span", { class: "badge-level", style: t.stat ? "" : "opacity:.55" }, t.level),
          el(
            "span",
            { class: "grow" },
            el("div", { class: "t" }, t.name),
            el("div", { class: "tiny muted" }, t.ar)
          ),
          t.stat ? el("span", { class: `pill ${pct(t.stat.correct, t.stat.n) >= 70 ? "pill-good" : "pill-warn"}` }, `${pct(t.stat.correct, t.stat.n)}% \xB7 ${t.stat.n}`) : el("span", { class: "tiny faint" }, "new")
        )))
      )
    ));
  }
  var init_grammar = __esm({
    "js/views/grammar.js"() {
      init_util();
      init_content();
      init_engine();
      init_store();
      init_components();
    }
  });

  // js/views/progress.js
  var progress_exports = {};
  __export(progress_exports, {
    render: () => render11
  });
  async function render11(root) {
    const series = await dailySeries(14);
    const acc = await accuracyBySkill(30);
    const weak = await weaknessReport();
    const cmp = await compareWindows(7);
    const weekly = await report(7);
    const monthly = await report(30);
    const hist = await levelHistoryAll();
    const assessments = await assessmentsAll();
    const words = await allWords();
    const st = await streak();
    root.append(el(
      "div",
      { class: "stack" },
      el("h1", {}, "Progress"),
      el(
        "div",
        { class: "grid grid-3" },
        kpi("Minutes (7d)", fmtMin(weekly.totalMs)),
        kpi("Items answered (7d)", `${weekly.correct}/${weekly.items}`),
        kpi("Active days (7d)", `${weekly.activeDays}/7`),
        kpi("Words saved", String(words.length)),
        kpi("Day streak", String(st)),
        kpi("Assessments", String(assessments.length))
      ),
      el(
        "div",
        { class: "card stack" },
        el("div", { class: "section-label" }, "Practice time \xB7 last 14 days"),
        chart(series.map((s) => ({ v: Math.round(s.ms / 6e4), l: fmtDate(s.ts) })), { max: Math.max(10, ...series.map((s) => Math.round(s.ms / 6e4))) }),
        el("div", { class: "tiny faint" }, `Total ${fmtMin(series.reduce((a, s) => a + s.ms, 0))}. Bars are minutes actually spent in activities, from your own sessions.`)
      ),
      el(
        "div",
        { class: "card stack" },
        el("div", { class: "section-label" }, "Accuracy by skill \xB7 30 days"),
        el("div", { class: "list" }, ...SKILLS.map((s) => {
          const a = acc[s.id];
          const row2 = getSkill(s.id);
          return el(
            "div",
            { class: "list-row" },
            el("span", { class: "badge-level" + (row2 && row2.verifiedLevel ? "" : " na") }, row2 && row2.verifiedLevel || "\u2014"),
            el(
              "span",
              { class: "grow" },
              el("div", { class: "t" }, s.name),
              el("div", { class: "tiny muted" }, a ? `${a.correct}/${a.n} items \xB7 practice level ${practiceLevel(s.id)}` : "no answers yet")
            ),
            a ? el("span", { class: `pill ${a.acc >= 75 ? "pill-good" : a.acc >= 50 ? "pill-accent" : "pill-warn"}` }, `${a.acc}%`) : el("span", { class: "tiny faint" }, "\u2014")
          );
        }))
      ),
      el(
        "div",
        { class: "card stack" },
        el("div", { class: "section-label" }, "This week vs last week"),
        cmp.hasBoth ? el(
          "div",
          { class: "stack-sm" },
          delta("Practice time", cmp.curMs, cmp.prevMs, (v) => fmtMin(v)),
          delta("Accuracy", cmp.curAcc, cmp.prevAcc, (v) => `${v}%`),
          delta("Activities", cmp.curActivities, cmp.prevActivities, (v) => String(v))
        ) : el("div", { class: "small muted" }, cmp.hasData ? "Only one week of data so far. A comparison needs both weeks." : "No data yet. Practise a few days and this fills in.")
      ),
      el(
        "div",
        { class: "card stack" },
        el("div", { class: "section-label" }, "Where you lose points"),
        weak.tags.length ? el("div", { class: "row wrap", style: "gap:6px" }, ...weak.tags.map((t) => el("a", { class: "chip", href: `#/grammar?topic=${t.tag}` }, `${tagLabel(t.tag)} \xB7 ${t.n}`))) : el("div", { class: "small muted" }, "No repeated misses yet."),
        weak.weakTypes.length ? el(
          "div",
          { class: "stack-sm", style: "margin-top:8px" },
          el("div", { class: "section-label" }, "Weakest question types"),
          ...weak.weakTypes.map((t) => el("div", { class: "row-between small" }, el("span", {}, t.type), el("span", { class: "muted" }, `${t.acc}% of ${t.n}`)))
        ) : null,
        weak.leeches.length ? el(
          "div",
          { class: "stack-sm", style: "margin-top:8px" },
          el("div", { class: "section-label" }, "Words you keep forgetting"),
          el("div", { class: "row wrap", style: "gap:6px" }, ...weak.leeches.map((w) => el("span", { class: "chip" }, `${w.word} (${w.lapses}\xD7)`)))
        ) : null
      ),
      el(
        "div",
        { class: "card stack" },
        el("div", { class: "section-label" }, "Weekly report"),
        reportBlock(weekly, "7 days"),
        el("div", { class: "hr" }),
        el("div", { class: "section-label" }, "Monthly report"),
        reportBlock(monthly, "30 days")
      ),
      el(
        "div",
        { class: "card stack" },
        el("div", { class: "section-label" }, "Level history"),
        hist.length ? el("div", { class: "list" }, ...hist.slice().reverse().slice(0, 12).map((h) => el(
          "div",
          { class: "list-row" },
          el("span", { class: "pill" }, h.skill),
          el(
            "span",
            { class: "grow" },
            el("div", { class: "small" }, `${h.from || "\u2014"} \u2192 ${h.to}`),
            el("div", { class: "tiny muted" }, `${h.reason} \xB7 ${fmtDate(h.ts)}`)
          ),
          h.confidence ? el("span", { class: "tiny faint" }, String(h.confidence)) : null
        ))) : el("div", { class: "small muted" }, "No level changes yet.")
      ),
      el(
        "div",
        { class: "card stack" },
        el("div", { class: "section-label" }, "Assessment history"),
        assessments.length ? el("div", { class: "list" }, ...assessments.slice().reverse().map((a) => el(
          "div",
          { class: "list-row" },
          el("span", { class: "pill pill-accent" }, a.type),
          el(
            "span",
            { class: "grow" },
            el("div", { class: "small" }, fmtDate(a.ts)),
            el("div", { class: "tiny muted" }, Object.entries(a.results || {}).map(([k, v]) => `${k}: ${v.level || "\u2014"}`).join(" \xB7 "))
          ),
          el("span", { class: "tiny faint" }, fmtMin(a.durationMs || 0))
        ))) : el("div", { class: "small muted" }, "No assessments yet.")
      )
    ));
    function kpi(label, value) {
      return el("div", { class: "card tight" }, el("div", { class: "kpi" }, el("span", { class: "v" }, value), el("span", { class: "l" }, label)));
    }
    function chart(points, opts) {
      const d = document.createElement("div");
      d.innerHTML = lineChart(points, { w: 600, h: 120, labelEvery: 2, ...opts });
      return d.firstChild;
    }
    function delta(label, cur, prev, fmt) {
      if (cur === null || prev === null) return el("div", { class: "small muted" }, `${label}: not enough data`);
      const diff = cur - prev;
      return el(
        "div",
        { class: "row-between small" },
        el("span", {}, label),
        el("span", { class: diff > 0 ? "good" : diff < 0 ? "warn" : "muted" }, `${fmt(cur)} (${diff > 0 ? "+" : ""}${fmt(Math.abs(diff)) === fmt(diff) ? fmt(diff) : fmt(diff)})`)
      );
    }
    function reportBlock(r, label) {
      return el(
        "div",
        { class: "stack-sm" },
        el("div", { class: "row-between small" }, el("span", { class: "muted" }, `Last ${label}`), el("span", {}, `${fmtMin(r.totalMs)} \xB7 ${r.activities} activities`)),
        el("div", { class: "row wrap", style: "gap:6px" }, ...Object.entries(r.bySkill).map(([k, v]) => el("span", { class: "chip" }, `${k} ${fmtMin(v.ms)}${v.acc !== null && v.acc !== void 0 ? " \xB7 " + v.acc + "%" : ""}`))),
        el("div", { class: "tiny muted" }, `${r.words} new words \xB7 ${r.activeDays} active days \xB7 ${r.items ? pct(r.correct, r.items) + "% accuracy" : "no items"}`)
      );
    }
  }
  var init_progress = __esm({
    "js/views/progress.js"() {
      init_util();
      init_levels();
      init_store();
      init_analytics();
      init_engine();
    }
  });

  // js/views/profile.js
  var profile_exports = {};
  __export(profile_exports, {
    render: () => render12
  });
  async function render12(root) {
    const p = state.profile;
    const words = await allWords();
    const assessments = await assessmentsAll();
    const evs = await eventsSince(0);
    const totalMs = evs.reduce((a, e) => a + e.durationMs, 0);
    root.append(el(
      "div",
      { class: "stack" },
      el(
        "div",
        { class: "card stack" },
        el(
          "div",
          { class: "row", style: "gap:14px" },
          el("span", { class: "badge-level", style: "width:56px;height:56px;font-size:1.5rem;background:var(--surface-3);color:var(--text)" }, p.avatar || (p.name || "K")[0].toUpperCase()),
          el(
            "div",
            { class: "stack-sm" },
            el("h1", { style: "font-size:1.4rem" }, p.name),
            el("div", { class: "tiny muted" }, `Profile since ${fmtDateFull(p.createdAt)}`)
          )
        ),
        el(
          "div",
          { class: "grid grid-3" },
          kpi(String(words.length), "words"),
          kpi(String(assessments.length), "assessments"),
          kpi(fmtMin(totalMs), "total practice")
        )
      ),
      el(
        "div",
        { class: "card stack" },
        el("div", { class: "section-label" }, "Levels"),
        el("div", { class: "list" }, ...SKILLS.map((s) => {
          const row2 = state.skillState[s.id];
          return el(
            "div",
            { class: "list-row" },
            el("span", { class: "badge-level" + (row2 && row2.verifiedLevel ? "" : " na") }, row2 && row2.verifiedLevel || "\u2014"),
            el(
              "span",
              { class: "grow" },
              el("div", { class: "t" }, s.name),
              el("div", { class: "tiny muted" }, row2 && row2.verifiedLevel ? `practice ${practiceLevel(s.id)}` : "not measured")
            ),
            el("a", { class: "btn sm ghost", href: `#/${s.id}` }, "Practise")
          );
        }))
      ),
      el(
        "div",
        { class: "card stack" },
        el("div", { class: "section-label" }, "Data"),
        el("div", { class: "small muted" }, "Everything is stored in this browser (IndexedDB). Export a JSON backup before clearing browser data or switching device."),
        el(
          "div",
          { class: "row", style: "gap:8px;flex-wrap:wrap" },
          el("button", { class: "btn", type: "button", onclick: exportData }, "Export my data"),
          el(
            "label",
            { class: "btn", style: "cursor:pointer" },
            "Import a backup",
            el("input", { type: "file", accept: "application/json", style: "display:none", onchange: importData })
          ),
          el("a", { class: "btn ghost", href: "#/settings" }, "Settings")
        )
      ),
      el(
        "div",
        { class: "card stack" },
        el("div", { class: "section-label" }, "Account"),
        el("div", { class: "tiny muted" }, "Local profile only. There is no server, so no password reset and no sync between devices yet."),
        el(
          "div",
          { class: "row", style: "gap:8px;flex-wrap:wrap" },
          el("button", { class: "btn ghost", type: "button", onclick: async () => {
            await signOut();
            location.hash = "#/welcome";
          } }, "Sign out"),
          el("button", { class: "btn danger", type: "button", onclick: deleteProfile }, "Delete this profile")
        )
      )
    ));
    function kpi(v, l) {
      return el("div", { class: "card tight" }, el("div", { class: "kpi" }, el("span", { class: "v" }, v), el("span", { class: "l" }, l)));
    }
  }
  async function exportData() {
    const pid = state.profile.id;
    const stores = ["profiles", "settings", "events", "attempts", "results", "assessments", "skillState", "vocab", "writing", "speaking", "levelHistory"];
    const out = { app: "engp", version: 1, exportedAt: (/* @__PURE__ */ new Date()).toISOString(), profileId: pid, data: {} };
    for (const s of stores) {
      const rows = await db.all(s);
      out.data[s] = rows.filter((r) => s === "profiles" ? r.id === pid : r.profileId === pid || s === "skillState" && r.profileId === pid);
    }
    const blob = new Blob([JSON.stringify(out, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `english-practice-${(/* @__PURE__ */ new Date()).toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4e3);
    toast("Backup downloaded");
  }
  async function importData(e) {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const text = await file.text();
    try {
      const parsed = JSON.parse(text);
      if (!parsed.data) throw new Error("not a backup file");
      const pid = state.profile.id;
      let n = 0;
      for (const [store, rows] of Object.entries(parsed.data)) {
        for (const r of rows) {
          if (store === "profiles") continue;
          const row2 = { ...r, profileId: pid, id: r.id || `${store}_${Math.random().toString(36).slice(2)}` };
          if (store === "skillState") await db.put(store, { ...row2, profileId: pid });
          else await db.put(store, row2);
          n += 1;
        }
      }
      toast(`Imported ${n} records. Reloading\u2026`);
      setTimeout(() => location.reload(), 900);
    } catch (err) {
      toast("That file is not a valid backup");
    }
  }
  async function deleteProfile() {
    const sure = prompt("Type DELETE to erase this profile and all its data.");
    if (sure !== "DELETE") return;
    const pid = state.profile.id;
    for (const s of ["events", "attempts", "results", "assessments", "vocab", "writing", "speaking", "levelHistory", "settings"]) {
      const rows = await db.all(s);
      for (const r of rows) {
        if (r.profileId === pid) await db.del(s, s === "settings" ? pid : r.id);
      }
    }
    const ss = await db.all("skillState");
    for (const r of ss) if (r.profileId === pid) await db.del("skillState", [r.profileId, r.skill]);
    await db.del("profiles", pid);
    await signOut();
    location.hash = "#/welcome";
  }
  var init_profile = __esm({
    "js/views/profile.js"() {
      init_util();
      init_store();
      init_db();
      init_store();
      init_levels();
      init_engine();
    }
  });

  // js/views/settings.js
  var settings_exports = {};
  __export(settings_exports, {
    render: () => render13
  });
  async function render13(root) {
    const s = state.settings;
    initVoices();
    const voices2 = englishVoices();
    const themeSeg = el("div", { class: "segmented" }, ...["dark", "light", "system"].map((t) => el("button", {
      type: "button",
      "aria-pressed": String(s.theme === t),
      onclick: async (e) => {
        await saveSettings({ theme: t });
        toast(`Theme: ${t}`);
        for (const b of themeSeg.children) b.setAttribute("aria-pressed", String(b === e.target));
      }
    }, t)));
    const rate = el("input", { type: "range", min: "0.6", max: "1.3", step: "0.05", value: String(s.ttsRate), class: "field" });
    const rateLabel = el("span", { class: "small mono" }, `${s.ttsRate}\xD7`);
    rate.addEventListener("input", () => {
      rateLabel.textContent = `${rate.value}\xD7`;
    });
    rate.addEventListener("change", () => saveSettings({ ttsRate: parseFloat(rate.value) }));
    const voiceSel = el(
      "select",
      { class: "field" },
      el("option", { value: "" }, "Automatic"),
      ...voices2.map((v) => el("option", { value: v.voiceURI, selected: s.ttsVoiceURI === v.voiceURI ? true : null }, `${v.name} (${v.lang})`))
    );
    voiceSel.addEventListener("change", () => saveSettings({ ttsVoiceURI: voiceSel.value }));
    const goal = el("input", { class: "field", type: "number", min: "5", max: "180", value: String(s.dailyGoalMin) });
    goal.addEventListener("change", () => saveSettings({ dailyGoalMin: Math.max(5, Math.min(180, parseInt(goal.value || "15", 10))) }));
    const persistBtn = el("button", { class: "btn", type: "button" }, "Ask the browser to keep my data");
    persistBtn.addEventListener("click", async () => {
      if (!navigator.storage || !navigator.storage.persist) {
        toast("Not supported in this browser");
        return;
      }
      const ok = await navigator.storage.persist();
      toast(ok ? "Storage marked persistent" : "Browser declined; data may still be cleared under pressure");
    });
    const storageInfo = el("div", { class: "small muted" }, "Checking storage\u2026");
    if (navigator.storage && navigator.storage.estimate) {
      navigator.storage.estimate().then((e) => {
        storageInfo.textContent = `Using ${(e.usage / 1048576).toFixed(1)} MB of about ${(e.quota / 1048576).toFixed(0)} MB available to this site.`;
      }).catch(() => {
        storageInfo.textContent = "Storage estimate not available.";
      });
    }
    root.append(el(
      "div",
      { class: "stack" },
      el("h1", {}, "Settings"),
      el(
        "div",
        { class: "card stack" },
        el("div", { class: "section-label" }, "Appearance"),
        themeSeg
      ),
      el(
        "div",
        { class: "card stack" },
        el("div", { class: "section-label" }, "Listening voice"),
        el("div", { class: "small muted" }, hasVoices() ? `${voices2.length} English voices on this device.` : "No English voice installed. Android: Settings \u2192 Text-to-speech. iOS: Accessibility \u2192 Spoken Content \u2192 Voices."),
        voiceSel,
        el("div", { class: "row-between" }, el("span", { class: "small" }, "Speed"), rateLabel),
        rate,
        el("button", { class: "btn sm", type: "button", onclick: () => speak("This is the voice you will hear in listening practice. Adjust the speed until it feels right.", { rate: parseFloat(rate.value), voiceURI: voiceSel.value }) }, "Test the voice")
      ),
      el(
        "div",
        { class: "card stack" },
        el("div", { class: "section-label" }, "Daily goal"),
        goal,
        el("div", { class: "tiny faint" }, "Used on the home screen. It does not lock anything.")
      ),
      el(
        "div",
        { class: "card stack" },
        el("div", { class: "section-label" }, "Storage"),
        storageInfo,
        persistBtn,
        el("div", { class: "tiny faint" }, "iOS Safari can clear site data after seven days without use. Export a backup from the profile page if you rely on this.")
      ),
      el(
        "div",
        { class: "card stack" },
        el("div", { class: "section-label" }, "What works without internet"),
        el("div", { class: "small" }, "Reading, grammar, vocabulary, spaced review, writing checks, progress: yes, fully offline."),
        el("div", { class: "small" }, `Listening: offline if your device has an English voice installed (${hasVoices() ? "one is installed" : "none found"}).`),
        el("div", { class: "small" }, `Speaking transcription: ${sttAvailable() ? "available in this browser, but Chrome sends audio to its own service, so it needs internet." : "not available in this browser."}`),
        el("div", { class: "small warn" }, "Not built yet: AI conversation, AI content generation, AI writing feedback, pronunciation scoring. All of them need a paid API and are Phase 3.")
      ),
      el(
        "div",
        { class: "card stack" },
        el("div", { class: "section-label" }, "About"),
        el("div", { class: "small muted" }, "Version 1.0 \xB7 local-first PWA \xB7 no account server, no analytics, no tracking."),
        el("a", { class: "btn ghost sm", href: "#/profile" }, "Back to profile")
      )
    ));
  }
  var init_settings = __esm({
    "js/views/settings.js"() {
      init_util();
      init_store();
      init_speech();
    }
  });

  // js/main.js
  init_db();
  init_store();
  init_util();
  var ROUTES = [
    [/^\/welcome$/, () => Promise.resolve().then(() => (init_welcome(), welcome_exports))],
    [/^\/home$/, () => Promise.resolve().then(() => (init_home(), home_exports))],
    [/^\/practice$/, () => Promise.resolve().then(() => (init_practice(), practice_exports))],
    [/^\/assess$/, () => Promise.resolve().then(() => (init_assess(), assess_exports))],
    [/^\/listening$/, () => Promise.resolve().then(() => (init_listening(), listening_exports))],
    [/^\/reading$/, () => Promise.resolve().then(() => (init_reading(), reading_exports))],
    [/^\/writing$/, () => Promise.resolve().then(() => (init_writing(), writing_exports))],
    [/^\/speaking$/, () => Promise.resolve().then(() => (init_speaking(), speaking_exports))],
    [/^\/vocab$/, () => Promise.resolve().then(() => (init_vocab(), vocab_exports))],
    [/^\/grammar$/, () => Promise.resolve().then(() => (init_grammar(), grammar_exports))],
    [/^\/progress$/, () => Promise.resolve().then(() => (init_progress(), progress_exports))],
    [/^\/profile$/, () => Promise.resolve().then(() => (init_profile(), profile_exports))],
    [/^\/settings$/, () => Promise.resolve().then(() => (init_settings(), settings_exports))]
  ];
  var TAB_FOR = { home: "home", practice: "practice", listening: "practice", reading: "practice", writing: "practice", speaking: "practice", grammar: "practice", vocab: "vocab", progress: "progress", profile: "profile", settings: "profile", assess: "practice" };
  var viewEl = document.getElementById("view");
  var topbar = document.getElementById("topbar");
  var tabs = document.getElementById("tabs");
  var backBtn = document.getElementById("btn-back");
  function go(path) {
    if (location.hash === `#${path}`) render14();
    else location.hash = path;
  }
  function parse() {
    const raw = location.hash.replace(/^#/, "") || "/home";
    const [path, qs] = raw.split("?");
    const params = Object.fromEntries(new URLSearchParams(qs || ""));
    return { path: path || "/home", params };
  }
  var _busy = false;
  var _again = false;
  async function render14() {
    if (_busy) {
      _again = true;
      return;
    }
    _busy = true;
    try {
      await doRender();
    } finally {
      _busy = false;
      if (_again) {
        _again = false;
        render14();
      }
    }
  }
  async function doRender() {
    const { path, params } = parse();
    const found = ROUTES.find(([re]) => re.test(path));
    if (!found) {
      location.hash = "/home";
      return;
    }
    const mod = await found[1]();
    const name = path.split("/")[1];
    if (!state.profile && name !== "welcome") {
      location.hash = "/welcome";
      return;
    }
    if (state.profile && name === "welcome") {
      location.hash = "/home";
      return;
    }
    topbar.hidden = name === "welcome";
    tabs.hidden = !state.profile;
    const tabKey = TAB_FOR[name];
    for (const a of tabs.querySelectorAll("a")) {
      if (a.dataset.tab === tabKey) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    }
    backBtn.hidden = !(params.back === "1") || ["home", "practice", "run", "path", "library", "vocab", "progress", "profile", "settings"].includes(name);
    backBtn.style.display = backBtn.hidden ? "none" : "";
    viewEl.innerHTML = "";
    window.scrollTo(0, 0);
    try {
      await mod.render(viewEl, params);
    } catch (err) {
      console.error(err);
      viewEl.append(el(
        "div",
        { class: "card" },
        el("h2", {}, "Something broke on this screen"),
        el("p", { class: "muted" }, String(err && err.message || err)),
        el("button", { class: "btn", onclick: () => location.reload() }, "Reload")
      ));
    }
  }
  document.getElementById("btn-theme").addEventListener("click", async () => {
    const { saveSettings: saveSettings2 } = await Promise.resolve().then(() => (init_store(), store_exports));
    const order = ["dark", "light", "system"];
    const next = order[(order.indexOf(state.settings && state.settings.theme || "dark") + 1) % 3];
    await saveSettings2({ theme: next });
    toast(`Theme: ${next}`);
  });
  backBtn.addEventListener("click", () => history.back());
  window.addEventListener("hashchange", render14);
  window.addEventListener("online", () => {
    state.offline = false;
    document.getElementById("offline-pill").hidden = true;
    toast("Back online");
  });
  window.addEventListener("offline", () => {
    state.offline = true;
    document.getElementById("offline-pill").hidden = false;
  });
  /* Bridge for the v2 learning layer: everything the new screens need,
     taken from the scope that actually owns it. */
  try {
    window.__APP = Object.assign({}, store_exports, speech_exports, {
      el: el, toast: toast, state: state, ROUTES: ROUTES, TAB_FOR: TAB_FOR,
      openDb: openDb, icon: icon, lvIdx: lvIdx, lvAt: lvAt, LEVELS: LEVELS,
      SKILLS: SKILLS, SKILL: SKILL, shuffle: shuffle, now: now, uid: uid,
      DAY: DAY, startOfDay: startOfDay, applyTheme: applyTheme
    });
  } catch (e) { console.warn("bridge", e && e.message); }
  async function boot() {
    await openDb();
    await initState();
    applyTheme(state.settings && state.settings.theme || "dark");
    document.getElementById("offline-pill").hidden = !state.offline;
    if (!location.hash) location.hash = state.profile ? "/home" : "/welcome";
    await render14();
    if ("serviceWorker" in navigator) {
      try {
        const reg = await navigator.serviceWorker.register("./sw.js", { scope: "./" });
        state.swReady = true;
        window.__swReg = reg;
      } catch (e) {
        console.warn("SW registration failed", e);
      }
    }
  }
  boot();
})();


