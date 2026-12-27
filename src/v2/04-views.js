/* Screens: the hub, the path, the session runner, the library, placement. */
var V2_GOAL_KEY = "dailyGoal";
var v2Queue = [];
var v2QueueIndex = 0;
var v2SessionStats = { done: 0, correct: 0, minutes: 0 };

async function v2Goal() {
  const row = await db.get("meta", V2_GOAL_KEY);
  return (row && row.v) || { activities: 12, minutes: 20 };
}
async function v2SetGoal(g) { await db.put("meta", { k: V2_GOAL_KEY, v: g, ts: now() }); }

async function v2Today() {
  const t = todaySummary ? await todaySummary() : { minutes: 0, activities: 0 };
  const s = startOfDay();
  const rows = await attemptsSince(s).catch(() => []);
  const types = new Set((rows || []).map((r) => r.itemType));
  return { minutes: t.minutes || 0, activities: (rows || []).length, types: types.size, correct: (rows || []).filter((r) => r.correct).length };
}

function v2Ring(value, max, label, sub) {
  const pct = Math.max(0, Math.min(1, max ? value / max : 0));
  const r = 42, c = 2 * Math.PI * r;
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 100 100");
  svg.setAttribute("class", "ring");
  svg.innerHTML = '<circle cx="50" cy="50" r="' + r + '" fill="none" stroke="var(--surface-3)" stroke-width="9"/>' +
    '<circle cx="50" cy="50" r="' + r + '" fill="none" stroke="var(--accent)" stroke-width="9" stroke-linecap="round" stroke-dasharray="' + (pct * c) + ' ' + c + '" transform="rotate(-90 50 50)"/>' +
    '<text x="50" y="50" text-anchor="middle" font-size="22" fill="var(--text)">' + label + '</text>' +
    '<text x="50" y="66" text-anchor="middle" font-size="9" fill="var(--faint)">' + (sub || "") + '</text>';
  return svg;
}

/* ---------------- hub ---------------- */
async function v2Home(root) {
  const lv = await currentLevel();
  const prog = await levelProgress();
  const open = openLevels(prog);
  const today = await v2Today();
  const goal = await v2Goal();
  const st = await streak();
  const due = (await dueChunks(20)).length;
  const words = await allWords();
  const dueW = words.filter((w) => (w.due || 0) <= now()).length;
  const misses = await missTags(4);
  const types = (await cx2.types()) || {};
  const story = await v2NextStory();
  root.innerHTML = "";
  const header = el("div", { class: "card stack" },
    el("div", { class: "row-between" },
      el("div", {},
        el("div", { class: "section-label" }, "Level " + lv + " \u00b7 " + (LEVEL_LABEL[lv] || "")),
        el("h1", { style: "font-size:1.35rem" }, "Hello, " + (state.profile && state.profile.name || "Kareem"))),
      v2Ring(today.activities, goal.activities, String(today.activities), "of " + goal.activities)),
    el("div", { class: "row wrap", style: "gap:6px" },
      el("a", { class: "chip", href: "#/words" }, "My words"),
      el("a", { class: "chip", href: "#/report" }, "Weekly report"),
      el("a", { class: "chip", href: "#/exam" }, "Weekly exam"),
      el("a", { class: "chip", href: "#/audio" }, "Hands free"),
      el("a", { class: "chip", href: "#/work" }, "Work mode"),
      el("a", { class: "chip", href: "#/voice" }, "Before / after"),
      el("a", { class: "chip", href: "#/talk" }, "Free talk"),
      el("a", { class: "chip", href: "#/offline" }, "Offline"),
      el("span", { class: "chip" }, today.minutes + " min today"),
      el("span", { class: "chip" }, st + " day streak"),
      el("span", { class: "chip" }, due + words.length ? (due + dueW) + " due for review" : "review clear"),
      el("span", { class: "chip" }, today.types + " types today")),
    el("button", { class: "btn primary", type: "button", onclick: () => v2StartSession() }, "Continue \u2014 mixed session"),
    el("div", { class: "tiny faint" }, "Twelve activities, no type twice in a row, review first."));
  root.append(header);
  try { root.append(await v2HourCard()); } catch (e) { console.warn("hour card", e && e.message); }

  /* path strip */
  const strip = el("div", { class: "card stack" },
    sectionTitle("Your path", el("a", { class: "tiny muted", href: "#/path" }, "Open \u2192")),
    el("div", { class: "row wrap", style: "gap:6px" }, ...PATH_LEVELS.map((l) => {
      const cells = prog[l] || {};
      const done = SKILLS.reduce((n, s) => n + ((cells[s.id] && cells[s.id].done) || 0), 0);
      const isOpen = open.includes(l);
      return el("a", { class: "chip" + (l === lv ? " pill-accent" : ""), href: "#/path", style: isOpen ? "" : "opacity:.45" },
        l + (isOpen ? " \u00b7 " + done : " \u00b7 locked"));
    })));
  root.append(strip);
  root.append(v2GateCard(lv));


  if (misses.length) {
    root.append(el("div", { class: "card stack" },
      sectionTitle("What to fix first"),
      el("div", { class: "row wrap", style: "gap:6px" }, ...misses.map((m) =>
        el("span", { class: "chip" }, m.tag + " \u00b7 " + m.count))),
      el("button", { class: "btn sm", type: "button", onclick: () => v2StartSession({ focus: misses.map((m) => m.tag) }) }, "Drill these now")));
  }

  if (story) {
    root.append(el("div", { class: "card stack" },
      sectionTitle("Continue the story"),
      el("div", { class: "small" }, story.title + " \u00b7 part " + story.part + " of " + story.parts),
      el("button", { class: "btn sm", type: "button", onclick: () => v2RunActivity({ type: "reading", item: story.item, level: story.item.level }, root, () => v2Home(root)) }, "Read the next part")));
  }

  const quick = el("div", { class: "grid grid-2" });
  for (const t of ["reading", "dictation", "speak", "grammar"]) {
    const meta = types[t];
    if (!meta) continue;
    quick.append(el("a", { class: "card stack-sm", href: "#/library/" + t },
      el("div", { class: "row-between" }, el("h3", { style: "font-size:.98rem" }, meta.name), el("span", { class: "faint" }, "\u2192")),
      el("div", { class: "tiny muted" }, meta.count + " activities")));
  }
  root.append(el("div", { class: "stack" }, sectionTitle("Library"), quick));
}

async function v2NextStory() {
  const stories = await cx2.stories();
  if (!stories || !stories.length) return null;
  const rows = await attemptsSince(0).catch(() => []);
  const seen = new Set((rows || []).map((r) => r.itemId));
  const pick = stories.find((s) => s.parts >= 3);
  if (!pick) return null;
  const index = await cx2.index();
  const t = index.types.reading;
  for (const row of t.chunks) {
    const doc = await cx2Chunk(row.path);
    const hit = (doc.items || []).find((it) => (it.story || {}).id === pick.id && !seen.has(it.id));
    if (hit) return { title: pick.title, part: (hit.story || {}).part || 1, parts: pick.parts, item: hit };
  }
  return null;
}

/* ---------------- path ---------------- */
async function v2Path(root) {
  const lv = await currentLevel();
  await v2GateInit();
  const prog = await levelProgress();
  const open = openLevels(prog);
  root.innerHTML = "";
  root.append(el("div", { class: "card stack" },
    el("div", { class: "section-label" }, "The path"),
    el("h1", { style: "font-size:1.3rem" }, "A2 \u2192 B1 \u2192 B2 \u2192 C1"),
    el("p", { class: "small muted" }, "A level opens on performance: every skill in the level below has to reach its target with recent accuracy above the bar. The size of the library is not a requirement, and a promotion test can open the next level at any time.")));
  for (const l of PATH_LEVELS) {
    const isOpen = open.includes(l);
    const g = gateFor(l);
    const cells = prog[l] || {};
    const card = el("div", { class: "card stack", style: isOpen ? "" : "opacity:.55" },
      el("div", { class: "row-between" },
        el("h2", { style: "font-size:1.1rem" }, l + " \u00b7 " + (LEVEL_LABEL[l] || "")),
        el("span", { class: "pill" + (l === lv ? " pill-accent" : "") }, l === lv ? "current" : isOpen ? "open" : "locked")),
      el("div", { class: "tiny muted" }, "Target: " + g.need + " activities per skill at " + Math.round(g.acc * 100) + "% recent accuracy."),
      el("div", { class: "tiny faint" }, (function () { const r = v2Readiness(l); return "Readiness " + r.pct + "%" + (r.missing.length ? " \u00b7 missing " + r.missing.slice(0, 2).join(" \u00b7 ") : " \u00b7 every skill clears it"); })()));
    for (const s of SKILLS) {
      const c = cells[s.id] || { done: 0 };
      card.append(el("div", { class: "row-between tiny" }, el("span", {}, s.name), el("span", { class: "muted" }, c.done + "/" + g.need)));
      card.append(progressBar(Math.min(c.done, g.need), g.need));
    }
    if (isOpen) card.append(el("button", { class: "btn sm", type: "button", onclick: async () => { await setCurrentLevel(l); toast("Working at " + l); v2Path(root); } }, l === lv ? "Practice " + l : "Work at " + l));
    if (l === lv && PATH_LEVELS.indexOf(l) < PATH_LEVELS.length - 1) {
      card.append(el("div", { class: "row wrap", style: "gap:8px" },
        el("a", { class: "btn sm primary", href: "#/upgrade" }, "Promotion test \u00b7 " + PATH_LEVELS[PATH_LEVELS.indexOf(l) + 1]),
        el("button", { class: "btn sm ghost", type: "button", onclick: () => v2DrillWeak(v2Readiness(l)) }, "Drill the weak skill")));
    }
    root.append(card);
  }
}

/* ---------------- session ---------------- */
async function v2StartSession(opts = {}) {
  const lv = await currentLevel();
  toast("Building your session\u2026");
  const queue = await buildQueue({ level: lv, size: 12, minutes: 20 });
  if (!queue.length) { toast("No content for this level yet"); return; }
  v2Queue = queue; v2QueueIndex = 0;
  v2SessionStats = { done: 0, correct: 0, minutes: 0 };
  location.hash = "/run";
}

async function v2RunActivity(entry, root, onDone) {
  root.innerHTML = "";
  root.append(el("div", { class: "row-between small muted", style: "margin-bottom:6px" },
    el("span", {}, V2_LABEL[entry.type] || entry.type),
    el("button", { class: "btn sm ghost", type: "button", onclick: () => location.hash = "/home" }, "End")));
  const holder = el("div", { class: "stack" });
  root.append(holder);
  await v2Run(holder, entry, (res) => {
    v2SessionStats.done += 1;
    v2SessionStats.correct += res && res.correct ? 1 : 0;
    v2SessionStats.minutes += (res && res.minutes) || 1;
    onDone && onDone(res);
  });
}

async function v2RunView(root) {
  if (!v2Queue.length) { v2StartSession(); return; }
  if (v2QueueIndex >= v2Queue.length) return v2SessionSummary(root);
  const entry = v2Queue[v2QueueIndex];
  root.innerHTML = "";
  root.append(el("div", { class: "row-between small muted" },
    el("span", {}, "Activity " + (v2QueueIndex + 1) + " of " + v2Queue.length),
    el("span", {}, (V2_LABEL[entry.type] || entry.type) + " \u00b7 " + (entry.level || ""))));
  root.append(progressBar(v2QueueIndex, v2Queue.length));
  const holder = el("div", { class: "stack" });
  root.append(holder);
  await v2Run(holder, entry, () => { v2QueueIndex += 1; v2RunView(root); });
}

async function v2SessionSummary(root) {
  const goal = await v2Goal();
  const today = await v2Today();
  root.innerHTML = "";
  root.append(el("div", { class: "card stack center" },
    el("div", { class: "section-label" }, "Session done"),
    el("h1", {}, v2SessionStats.done + " activities"),
    el("p", { class: "muted" }, v2SessionStats.correct + " right \u00b7 about " + v2SessionStats.minutes + " minutes"),
    el("div", { class: "row wrap", style: "gap:6px;justify-content:center" },
      el("span", { class: "chip" }, today.activities + "/" + goal.activities + " today"),
      el("span", { class: "chip" }, today.minutes + " min")),
    el("div", { class: "row", style: "gap:8px;justify-content:center;flex-wrap:wrap" },
      el("button", { class: "btn primary", type: "button", onclick: () => v2StartSession() }, "Another session"),
      el("a", { class: "btn ghost", href: "#/home" }, "Home"))));
  v2Queue = []; v2QueueIndex = 0;
}

/* ---------------- library ---------------- */
var v2FieldFilter = "all";
async function v2Library(root, typeId) {
  const types = await cx2.types();
  const lv = await currentLevel();
  const open = openLevels(await levelProgress());
  root.innerHTML = "";
  if (!typeId) {
    root.append(el("div", { class: "card stack" },
      el("div", { class: "section-label" }, "Library"),
      el("h1", { style: "font-size:1.3rem" }, "Every kind of practice"),
      el("p", { class: "tiny faint" }, ((await cx2.totals()) || {}).activities + " activities in the library across four levels"),
      el("p", { class: "small muted" }, Object.keys(types).length + " types. The session mixes them; here you can pick one.")));
    for (const [id, meta] of Object.entries(types)) {
      const lvls = Object.keys(meta.levels || {}).sort((a, b) => PATH_LEVELS.indexOf(a) - PATH_LEVELS.indexOf(b));
      const locked = !lvls.some((l) => open.includes(l));
      root.append(el("a", { class: "card stack-sm", href: "#/library/" + id, style: locked ? "opacity:.5" : "" },
        el("div", { class: "row-between" }, el("h3", { style: "font-size:1rem" }, meta.name), el("span", { class: "tiny faint" }, meta.count + "")),
        el("div", { class: "tiny muted" }, meta.desc),
        el("div", { class: "tiny faint" }, "levels: " + lvls.join(" \u00b7 ") + (locked ? " (locked)" : ""))));
    }
    return;
  }
  const meta = types[typeId];
  if (!meta) { root.append(el("div", { class: "card" }, "Unknown type")); return; }
  const fields = Object.keys(meta.fields || {}).filter((f) => f !== "general");
  if (fields.length) {
    const chips = el("div", { class: "row wrap", style: "gap:6px" },
      ...[["all", "all topics"], ...fields.map((f) => [f, f])].map(([f, label]) =>
        el("button", { class: "chip" + (v2FieldFilter === f ? " pill-accent" : ""), type: "button", onclick: () => { v2FieldFilter = f; v2Library(root, typeId); } }, label + (meta.fields[f] ? " \u00b7 " + meta.fields[f] : ""))));
    root.append(el("div", { class: "card stack" }, sectionTitle("Topic buckets"), chips));
  }
  const lvls = Object.keys(meta.levels || {}).sort((a, b) => PATH_LEVELS.indexOf(a) - PATH_LEVELS.indexOf(b)).filter((l) => open.includes(l));
  const pick = lvls.includes(lv) ? lv : lvls[lvls.length - 1] || lv;
  root.append(el("div", { class: "card stack" },
    el("div", { class: "section-label" }, meta.skill),
    el("h1", { style: "font-size:1.25rem" }, meta.name),
    el("p", { class: "small muted" }, meta.desc),
    el("div", { class: "row wrap", style: "gap:6px" },
      ...Object.entries(meta.levels || {}).map(([l, n]) => el("span", { class: "chip" }, l + " \u00b7 " + n))),
    el("button", { class: "btn primary", type: "button", onclick: async () => {
      const item = await cx2.pick(typeId, pick, {});
      if (!item) { toast("Nothing at this level yet"); return; }
      v2RunActivity({ type: typeId, item, level: item.level }, root, () => v2Library(root, typeId));
    } }, "Start one at " + pick)));
  const rows = await cx2.chunks(typeId, pick);
  const list = el("div", { class: "stack-sm" });
  for (const row of rows.slice(0, 30)) {
    list.append(el("button", { class: "btn sm ghost", type: "button", style: "justify-content:space-between", onclick: async () => {
      const doc = await cx2Chunk(row.path);
      const items = doc.items || [];
      const item = items[Math.floor(Math.random() * items.length)];
      if (item) v2RunActivity({ type: typeId, item, level: item.level }, root, () => v2Library(root, typeId));
    } }, el("span", {}, row.topic + " \u00b7 " + row.level), el("span", { class: "faint" }, String(row.count))));
  }
  root.append(el("div", { class: "card stack" }, sectionTitle("By topic"), list));
}

/* ---------------- placement ---------------- */
async function v2Assess(root) {
  root.innerHTML = "";
  root.append(el("div", { class: "card stack" },
    el("div", { class: "section-label" }, "Placement"),
    el("h1", { style: "font-size:1.25rem" }, "Where do you start?"),
    el("p", { class: "small muted" }, "Fifteen questions across the four levels. It takes about six minutes and sets your starting level in each skill."),
    el("button", { class: "btn primary", type: "button", onclick: () => v2RunPlacement(root) }, "Start")));
}

async function v2RunPlacement(root) {
  const items = [];
  for (const lv of PATH_LEVELS) {
    const g = await cx2.pick("grammar", lv, {});
    const v = await cx2.pick("vgap", lv, {});
    const r = await cx2.pick("reading", lv, {});
    if (g) items.push({ type: "grammar", item: g });
    if (v) items.push({ type: "vgap", item: v });
    if (r && r.questions && r.questions.length) items.push({ type: "reading", item: Object.assign({}, r, { questions: r.questions.slice(0, 1) }) });
  }
  if (!items.length) { toast("No placement items available"); return; }
  const byLevel = {};
  let i = 0;
  const view = el("div", { class: "stack" });
  root.innerHTML = "";
  root.append(el("div", { class: "row-between small muted" }, el("span", {}, "Placement"), el("span", {}, "3 items per level")));
  root.append(view);
  const step = async () => {
    if (i >= items.length) return finishPlacement();
    const entry = items[i];
    view.innerHTML = "";
    view.append(el("div", { class: "tiny faint" }, (i + 1) + " / " + items.length + " \u00b7 " + entry.item.level));
    const holder = el("div", { class: "stack" });
    view.append(holder);
    await v2Run(holder, entry, (res) => {
      const lv = entry.item.level;
      byLevel[lv] = byLevel[lv] || { c: 0, t: 0 };
      byLevel[lv].t += 1;
      byLevel[lv].c += res && res.correct ? 1 : 0;
      i += 1;
      step();
    });
  };
  async function finishPlacement() {
    let best = "A2";
    for (const lv of PATH_LEVELS) {
      const r = byLevel[lv];
      if (r && r.t && r.c / r.t >= 0.67) best = lv;
    }
    const levels = {};
    for (const s of SKILLS) levels[s.id] = best;
    try {
      await saveAssessment({ levels, type: "placement", confidence: byLevel, ts: now() });
      if (typeof applyAssessmentLevels === "function") await applyAssessmentLevels(levels, { type: "placement" });
      await setCurrentLevel(best);
    } catch (e) { console.warn(e); }
    view.innerHTML = "";
    view.append(el("div", { class: "card stack center" },
      el("div", { class: "section-label" }, "Result"),
      el("h1", {}, best),
      el("p", { class: "muted" }, "You start at " + best + ". Everything below it stays open for review."),
      el("a", { class: "btn primary", href: "#/home" }, "Go to the hub")));
  }
  step();
}

/* ---------------- route wiring ---------------- */
function v2InstallRoutes() {
  const ROUTES = appRoutes();
  const TAB_FOR = appTabFor();
  const routes = [
    [/^\/home$/, () => ({ render: v2Home })],
    [/^\/path$/, () => ({ render: v2Path })],
    [/^\/run$/, () => ({ render: v2RunView })],
    [/^\/library$/, () => ({ render: (r) => v2Library(r, null) })],
    [/^\/library\//, () => ({ render: (r) => v2Library(r, (location.hash.split("?")[0].split("/")[2] || "")) })],
    [/^\/practice$/, () => ({ render: v2Practice })],
    [/^\/assess$/, () => ({ render: v2Placement30 })],
    [/^\/upgrade$/, () => ({ render: v2UpgradeTest })],
    [/^\/hour\/(\d+)$/, () => ({ render: (r) => v2Hour(r, location.hash.split("/")[2]) })],
    [/^\/hour$/, () => ({ render: (r) => v2Hour(r, null) })],
    [/^\/words$/, () => ({ render: v2WordsPage })],
    [/^\/report$/, () => ({ render: v2Report })],
    [/^\/exam$/, () => ({ render: v2Exam })],
    [/^\/audio$/, () => ({ render: v2AudioMode })],
    [/^\/offline$/, () => ({ render: v2Offline })],
    [/^\/work$/, () => ({ render: v2WorkMode })],
    [/^\/voice$/, () => ({ render: v2VoiceCheck })],
    [/^\/talk$/, () => ({ render: v2FreeTalk })],
    [/^\/reading$/, () => ({ render: (r) => v2Library(r, "reading") })],
    [/^\/listening$/, () => ({ render: (r) => v2Library(r, "dictation") })],
    [/^\/writing$/, () => ({ render: (r) => v2Library(r, "writing") })],
    [/^\/speaking$/, () => ({ render: (r) => v2Library(r, "speak") })],
    [/^\/grammar$/, () => ({ render: (r) => v2Library(r, "grammar") })]
  ];
  for (const [re, fn] of routes) {
    const i = ROUTES.findIndex(([r]) => r.source === re.source);
    if (i >= 0) ROUTES[i] = [re, fn];
    else ROUTES.unshift([re, fn]);
  }
  Object.assign(TAB_FOR, { path: "home", run: "practice", library: "practice", practice: "practice", words: "vocab" });
  if (!ROUTES.length) console.warn("v2: routes unavailable, using hash fallback");
}

async function v2Practice(root) {
  const lv = await currentLevel();
  const libraryTotal = ((await cx2.totals()) || {}).activities || 0;
  const goal = await v2Goal();
  const today = await v2Today();
  const types = await cx2.types();
  root.innerHTML = "";
  root.append(el("div", { class: "card stack" },
    el("div", { class: "section-label" }, "Practice"),
    el("h1", { style: "font-size:1.3rem" }, "A session at " + lv),
    el("p", { class: "small muted" }, "Twelve activities from every skill, review first, no type twice in a row."),
    el("p", { class: "tiny faint" }, libraryTotal + " activities in the whole library. Each card below counts every level, not just " + lv + "."),
    el("div", { class: "row wrap", style: "gap:6px" },
      el("span", { class: "chip" }, today.activities + "/" + goal.activities + " today"),
      el("span", { class: "chip" }, today.minutes + " min")),
    el("button", { class: "btn primary", type: "button", onclick: () => v2StartSession() }, "Start the session")));
  const grid = el("div", { class: "grid grid-2" });
  for (const [id, meta] of Object.entries(types)) {
    grid.append(el("a", { class: "card stack-sm", href: "#/library/" + id },
      el("h3", { style: "font-size:.95rem" }, meta.name),
      el("div", { class: "tiny muted" }, meta.count + " activities")));
  }
  root.append(el("div", { class: "stack" }, sectionTitle("One type at a time"), grid));
}

try { v2InstallRoutes(); } catch (e) { console.warn("v2 routes", e && e.message); }

/* Test hook: the app's own objects, reachable from a browser session. */
try { window.__v2 = {
  state, db, cx2, openLevels, levelProgress, currentLevel, setCurrentLevel,
  buildQueue, v2Run, v2RunActivity, v2Home, v2Path, v2Library, v2StartSession,
  v2GateCard, v2Readiness, v2UpgradeTest, v2DrillWeak, gateFor, v2Hour, v2HourCard,
  createProfile, setProfile, allWords, dueChunks, missTags, PATH_LEVELS, SKILLS, V2_LABEL
}; } catch (e) { console.warn("v2 hook", e && e.message); }
