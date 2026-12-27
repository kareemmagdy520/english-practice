/* The daily hour: one button, a fixed plan, no choosing. Blocks run in order,
   each with its own minutes and its own activity list, a ten second break
   between them, and a summary at the end with tomorrow's plan. If he leaves in
   the middle, the next visit continues from the block he stopped on. */

var HOUR_PLANS = {
  60: [
    { id: "warmup", skill: "vocabulary", name: "Warm up", minutes: 5, types: ["wordReview"], note: "Cards that are due today, nothing new." },
    { id: "listening", skill: "listening", name: "Listening", minutes: 10, types: ["listening", "lcloze", "dictation"], note: "Listen once, answer, then check the words you missed." },
    { id: "shadowing", skill: "listening", name: "Shadowing", minutes: 10, types: ["shadow", "shadow"], note: "Say every line out loud with the audio, same speed." },
    { id: "reading", skill: "reading", name: "Reading", minutes: 10, types: ["reading", "cloze"], note: "Read the whole text first, then answer." },
    { id: "speaking", skill: "speaking", name: "Speaking", minutes: 15, types: ["roleplay", "speak", "roleplay"], note: "Answer out loud in full sentences, not one word." },
    { id: "writing", skill: "writing", name: "Writing", minutes: 5, types: ["writing"], note: "Write it, then fix it with the checklist." },
    { id: "review", skill: "grammar", name: "Review", minutes: 5, types: ["errorfix"], note: "The mistakes you made before, again." }
  ],
  30: [
    { id: "warmup", skill: "vocabulary", name: "Warm up", minutes: 4, types: ["wordReview"], note: "Cards that are due today." },
    { id: "listening", skill: "listening", name: "Listening", minutes: 6, types: ["listening", "lcloze"], note: "Listen once, answer, then check." },
    { id: "shadowing", skill: "listening", name: "Shadowing", minutes: 5, types: ["shadow"], note: "Say every line out loud." },
    { id: "reading", skill: "reading", name: "Reading", minutes: 6, types: ["reading"], note: "Read first, then answer." },
    { id: "speaking", skill: "speaking", name: "Speaking", minutes: 6, types: ["roleplay"], note: "Full sentences, out loud." },
    { id: "writing", skill: "writing", name: "Writing", minutes: 3, types: ["writing"], note: "Short task, then the checklist." }
  ],
  15: [
    { id: "warmup", skill: "vocabulary", name: "Warm up", minutes: 3, types: ["wordReview"], note: "Cards that are due today." },
    { id: "listening", skill: "listening", name: "Listening", minutes: 4, types: ["listening"], note: "Listen once, answer." },
    { id: "reading", skill: "reading", name: "Reading", minutes: 4, types: ["reading"], note: "Read first, then answer." },
    { id: "speaking", skill: "speaking", name: "Speaking", minutes: 4, types: ["speak"], note: "Say it out loud." }
  ]
};

var hourTimer = null;
var hourTick = null;

function nOf(n, word) {
  const one = Number(n) === 1;
  if (one) return n + " " + word;
  const plural = { activity: "activities", answer: "answers", block: "blocks", minute: "minutes", round: "rounds" }[word] || (word + "s");
  return n + " " + plural;
}

function hourKey() { return "hourState_" + v2Pid(); }
function seenKey() { return "hourSeen_" + v2Pid(); }
function roundsKey() { return "hourRounds_" + v2Pid(); }

/* Everything already shown today, so a second round in the same day cannot
   reuse it. Resets by itself when the date changes. */
async function hourSeen() {
  try {
    const row = await db.get("meta", seenKey());
    const v = row && row.v;
    if (v && v.day === todayKey()) return new Set(v.ids || []);
  } catch (e) {}
  return new Set();
}
async function hourSeenAdd(ids) {
  const set = await hourSeen();
  for (const id of ids) set.add(id);
  try { await db.put("meta", { k: seenKey(), v: { day: todayKey(), ids: [...set].slice(-4000) }, ts: now() }); } catch (e) {}
}
async function hourRounds() {
  try {
    const row = await db.get("meta", roundsKey());
    const v = row && row.v;
    if (v && v.day === todayKey()) return v.rounds || [];
  } catch (e) {}
  return [];
}
async function hourRoundAdd(rec) {
  const rounds = await hourRounds();
  rounds.push(rec);
  try { await db.put("meta", { k: roundsKey(), v: { day: todayKey(), rounds }, ts: now() }); } catch (e) {}
  return rounds;
}
function todayKey() { const d = new Date(); return d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate(); }

async function hourLoad() {
  try { const row = await db.get("meta", hourKey()); return (row && row.v) || null; } catch (e) { return null; }
}
async function hourSave(st) {
  try { await db.put("meta", { k: hourKey(), v: st, ts: now() }); } catch (e) {}
}
async function hourClear() { try { await db.del("meta", hourKey()); } catch (e) {} }

function hourStopTimers() { if (hourTimer) clearInterval(hourTimer); if (hourTick) clearInterval(hourTick); hourTimer = null; hourTick = null; }

/* What is weak right now: used to order the plan and to write tomorrow's plan. */
async function hourWeakness() {
  const lv = await currentLevel();
  await v2GateInit();
  const r = v2Readiness(lv);
  const rows = r.rows.slice().sort((a, b) => (a.done / a.need) - (b.done / b.need));
  return { level: lv, readiness: r, weak: rows };
}

/* Pick the activity for one slot of one block. */
/* Words at or below a level, so a block never shows a harder word than the
   level it is working at. */
async function v2WordsUpTo(level) {
  const idx = PATH_LEVELS.indexOf(level);
  const all = (await cx2.vocab(level)) || [];
  const ok = all.filter((w) => PATH_LEVELS.indexOf(w.level) <= idx && PATH_LEVELS.indexOf(w.level) >= 0);
  return ok.length ? ok : all;
}

async function hourPick(block, slot, level, used) {
  const type = block.types[slot];
  const seen = await hourSeen();
  const exclude = [...new Set([...used, ...seen])];
  if (type === "wordReview") {
    /* review only takes cards that are actually due, never fresh ones */
    const words = ((await dueWords(20)) || []).filter((w) => !seen.has("w_" + (w.id || w.word)));
    if (words.length) return { kind: "wordReview", type: "vocab", words, level, ids: words.map((w) => "w_" + (w.id || w.word)) };
    return null;
  }
  let it = await cx2.pick(type, level, { exclude });
  let usedLevel = level;
  let widened = false;
  if (!it) {
    /* the level's pool for this type is dry today: widen to the neighbouring
       levels rather than showing the same activity again */
    for (const lv of cxNear(level)) {
      if (lv === level) continue;
      it = await cx2.pick(type, lv, { exclude });
      if (it) { usedLevel = lv; widened = true; break; }
    }
  }
  if (!it) return null;
  used.add(it.id);
  return { kind: "activity", type, item: it, level: it.level || usedLevel, widened };
}

/* ---------------- the hub card ---------------- */
async function v2HourCard() {
  const st = await hourLoad();
  const rounds = await hourRounds();
  const roundNo = rounds.length + 1;
  const weak = await hourWeakness();
  const card = el("div", { class: "card stack" },
    sectionTitle("Today's hour", el("span", { class: "pill" }, "60 min")),
    el("div", { class: "small muted" }, "Seven blocks in order: warm up, listening, shadowing, reading, speaking, writing, review. Nothing to choose, it just moves."),
    st && !st.done && st.plan === 60
      ? el("div", { class: "card flat tight stack-sm" },
          el("div", { class: "tiny" }, "You stopped at block " + (st.block + 1) + " \u00b7 " + (st.blocks ? st.blocks[st.block].name : "") + ". It continues from there, it does not start over."),
          el("button", { class: "btn primary", type: "button", onclick: () => { location.hash = "/hour"; } }, "Continue today's hour"))
      : el("button", { class: "btn primary", type: "button", onclick: () => { location.hash = "/hour"; } }, rounds.length ? "Start round " + roundNo + " of today" : "Start today's hour"),
    el("div", { class: "row wrap", style: "gap:6px" },
      el("a", { class: "chip", href: "#/hour/30" }, "30 minutes"),
      el("a", { class: "chip", href: "#/hour/15" }, "15 minutes")),
    el("div", { class: "tiny faint" }, rounds.length ? "Round " + rounds.length + " done today. A new round never repeats what you already saw." : ""),
    el("div", { class: "tiny faint" }, "At " + weak.level + " \u00b7 readiness " + weak.readiness.pct + "% \u00b7 weakest: " + weak.weak.slice(0, 2).map((x) => x.name.toLowerCase()).join(", ")));
  return card;
}

/* ---------------- the hour itself ---------------- */
async function v2Hour(root, minutesArg) {
  hourStopTimers();
  await v2GateInit();
  const wanted = [60, 30, 15].includes(Number(minutesArg)) ? Number(minutesArg) : null;
  let st = await hourLoad();
  if (st && st.done && st.day === todayKey()) { await hourClear(); st = null; }
  if (!st || (wanted && st.plan !== wanted && st.block === 0 && !st.actDone)) {
    if (st && st.done) st = null;
    if (!st) {
      const weak = await hourWeakness();
      const plan = wanted || (st && st.plan) || 60;
      const blocks = HOUR_PLANS[plan].map((b) => ({ id: b.id, skill: b.skill, name: b.name, minutes: b.minutes, types: b.types, note: b.note }));
      st = { plan, blocks, block: 0, slot: 0, day: todayKey(), startedTs: now(), done: false,
             results: {}, used: [], actDone: 0, level: weak.level, order: weak.weak.map((w) => w.skill) };
      await hourSave(st);
    }
  }
  st.level = st.level || (await currentLevel());
  await hourRender(root, st);
}

async function hourRender(root, st) {
  hourStopTimers();
  if (st.done) return hourSummary(root, st);
  const block = st.blocks[st.block];
  if (!block) { st.done = true; await hourSave(st); return hourSummary(root, st); }
  const totalMin = st.blocks.reduce((n, b) => n + b.minutes, 0);
  const doneMin = st.blocks.slice(0, st.block).reduce((n, b) => n + b.minutes, 0);
  root.innerHTML = "";
  const head = el("div", { class: "card stack-sm" },
    el("div", { class: "row-between small" },
      el("span", { class: "section-label" }, "Block " + (st.block + 1) + " of " + st.blocks.length + " \u00b7 " + block.name),
      el("span", { class: "pill" }, block.minutes + " min")),
    progressBar(doneMin + (block.minutes * Math.min(1, st.slot / Math.max(1, block.types.length))), totalMin),
    el("div", { class: "tiny faint" }, doneMin + " of " + totalMin + " minutes done \u00b7 " + st.level + " \u00b7 " + (st.blocks.length - st.block) + " blocks left"),
    el("div", { class: "small muted" }, block.note));
  root.append(head);

  const holder = el("div", { class: "stack" });
  root.append(holder);
  const used = new Set(st.used || []);
  const entry = await hourPick(block, st.slot, st.level, used);
  if (!entry) {
    /* nothing for this slot: move on rather than showing an empty screen */
    st.slot += 1;
    await hourSave(st);
    if (st.slot >= block.types.length) return hourEndBlock(root, st);
    return hourRender(root, st);
  }
  const label = el("div", { class: "tiny faint" }, "Activity " + (st.slot + 1) + " of " + block.types.length + " in this block");
  root.insertBefore(label, holder);
  await v2Run(holder, entry, async (res) => {
    const skill = block.skill;
    const cell = st.results[skill] = st.results[skill] || { c: 0, t: 0 };
    cell.t += 1;
    if (res && res.correct) cell.c += 1;
    st.actDone = (st.actDone || 0) + 1;
    st.used = [...used].slice(-200);
    st.roundIds = (st.roundIds || []).concat(entry.ids || (entry.item ? [entry.item.id] : []));
    if (entry.widened) st.widened = (st.widened || 0) + 1;
    await hourSeenAdd(entry.ids || (entry.item ? [entry.item.id] : []));
    st.slot += 1;
    await hourSave(st);
    if (st.slot >= block.types.length) return hourEndBlock(root, st);
    hourRender(root, st);
  });
}

async function hourEndBlock(root, st) {
  hourStopTimers();
  const isLast = st.block + 1 >= st.blocks.length;
  st.block += 1;
  st.slot = 0;
  if (isLast) { st.done = true; await hourSave(st); return hourSummary(root, st); }
  await hourSave(st);
  /* ten second break, then the next block starts by itself */
  let left = 10;
  root.innerHTML = "";
  const label = el("div", { class: "pill" }, left + "s");
  root.append(el("div", { class: "card stack center" },
    el("div", { class: "section-label" }, "Break"),
    el("h1", { style: "font-size:1.2rem" }, "Ten seconds"),
    el("p", { class: "small muted" }, "Next: " + st.blocks[st.block].name + " \u00b7 " + st.blocks[st.block].minutes + " minutes"),
    label,
    el("button", { class: "btn sm ghost", type: "button", onclick: () => { hourStopTimers(); hourRender(root, st); } }, "Skip the break")));
  hourTick = setInterval(() => {
    left -= 1;
    if (label) label.textContent = Math.max(0, left) + "s";
    if (left <= 0) { hourStopTimers(); hourRender(root, st); }
  }, 1000);
}

async function hourSummary(root, st) {
  hourStopTimers();
  const totalMin = st.blocks.reduce((n, b) => n + b.minutes, 0);
  const weak = await hourWeakness();
  const prev = await (async () => { try { const row = await db.get("meta", "hourLast_" + v2Pid()); return (row && row.v) || null; } catch (e) { return null; } })();
  const skills = Object.keys(st.results || {});
  const rows = skills.map((s) => {
    const c = st.results[s];
    const acc = c.t ? Math.round((c.c / c.t) * 100) : 0;
    const before = prev && prev.results && prev.results[s];
    const beforeAcc = before && before.t ? Math.round((before.c / before.t) * 100) : null;
    return { skill: s, acc, n: c.t, delta: beforeAcc == null ? null : acc - beforeAcc };
  });
  const blocksDone = st.blocks.length;
  const tomorrow = weak.weak.filter((w) => !w.ok).slice(0, 2).map((w) => w.name.toLowerCase());
  const dueWordsN = ((await dueWords(50)) || []).length;
  root.innerHTML = "";
  root.append(el("div", { class: "card stack center" },
    el("div", { class: "section-label" }, "Today's hour"),
    el("h1", {}, blocksDone + " blocks \u00b7 " + totalMin + " minutes"),
    el("p", { class: "muted" }, nOf(st.actDone, "activity") + " at " + st.level + " \u00b7 started " + new Date(st.startedTs).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })),
    el("div", { class: "row wrap", style: "gap:6px;justify-content:center" },
      ...rows.map((r) => el("span", { class: "chip" }, r.skill + " " + r.acc + "%" + (r.delta != null ? " (" + (r.delta >= 0 ? "+" : "") + r.delta + ")" : ""))))));

  const detail = el("div", { class: "card stack" }, sectionTitle("Accuracy by skill"));
  for (const r of rows) {
    detail.append(el("div", { class: "row-between small" },
      el("span", {}, r.skill + (r.delta == null ? "" : r.delta >= 0 ? " \u2191" : " \u2193")),
      el("span", { class: "muted" }, r.acc + "% \u00b7 " + nOf(r.n, "answer"))));
    detail.append(progressBar(r.acc, 100));
  }
  detail.append(el("div", { class: "tiny faint" }, prev ? "Compared with your last hour." : "This is your first hour, so there is nothing to compare yet."));
  root.append(detail);

  const plan = el("div", { class: "card stack" },
    sectionTitle("Tomorrow"),
    el("div", { class: "small muted" }, (tomorrow.length ? "Start with " + tomorrow.join(" and ") + ". " : "") +
      dueWordsN + " words are due for review" + (weak.readiness.ready ? ", and every skill clears the gate: the promotion test is open." : ", and readiness is " + weak.readiness.pct + "%.")),
    el("div", { class: "row wrap", style: "gap:8px" },
      el("button", { class: "btn primary", type: "button", onclick: async () => { await hourClear(); location.hash = "/hour"; } }, "Another hour"),
      el("a", { class: "btn ghost", href: "#/path" }, "Where I am in the path"),
      el("a", { class: "btn ghost", href: "#/home" }, "Home")));
  root.append(plan);

  const ids = st.roundIds || [];
  const rounds = await hourRoundAdd({ ts: now(), plan: st.plan, minutes: totalMin, blocks: blocksDone,
    actDone: st.actDone, ids: ids.length, widened: st.widened || 0, results: st.results });
  try { await db.put("meta", { k: "hourLast_" + v2Pid(), v: { results: st.results, ts: now(), plan: st.plan }, ts: now() }); } catch (e) {}
  root.append(el("div", { class: "card stack" },
    sectionTitle("Rounds today", el("span", { class: "pill" }, rounds.length + " round" + (rounds.length === 1 ? "" : "s"))),
    el("div", { class: "tiny muted" }, "Every round pulls activities that have not been shown today" + (st.widened ? ", and " + st.widened + " came from a neighbouring level because this one was dry" : "") + "."),
    ...rounds.map((r, i) => el("div", { class: "row-between tiny" },
      el("span", {}, "Round " + (i + 1) + " \u00b7 " + r.blocks + " blocks"),
      el("span", { class: "muted" }, nOf(r.actDone, "activity") + " \u00b7 " + r.ids + " new \u00b7 " + r.minutes + " min")))));
  await hourClear();
}

/* The rounds card used by the daily/weekly report. */
async function v2RoundsCard() {
  const rounds = await hourRounds();
  const card = el("div", { class: "card stack" },
    sectionTitle("Today's hour", el("span", { class: "pill" }, rounds.length + " round" + (rounds.length === 1 ? "" : "s"))));
  if (!rounds.length) {
    card.append(el("div", { class: "small muted" }, "No hour yet today. One button on the home screen starts it."));
    return card;
  }
  let total = 0;
  for (let i = 0; i < rounds.length; i++) {
    const r = rounds[i];
    total += r.actDone || 0;
    const skills = Object.entries(r.results || {}).map(([k, v]) => k + " " + (v.t ? Math.round((v.c / v.t) * 100) : 0) + "%");
    card.append(el("div", { class: "stack-sm" },
      el("div", { class: "row-between small" },
        el("span", {}, "Round " + (i + 1) + " \u00b7 " + r.minutes + " min"),
        el("span", { class: "muted" }, nOf(r.actDone || 0, "activity") + " \u00b7 " + (r.ids || 0) + " new")),
      el("div", { class: "tiny faint" }, skills.join(" \u00b7 ") + (r.widened ? " \u00b7 widened to a neighbouring level" : ""))));
  }
  card.append(el("div", { class: "tiny faint" }, nOf(total, "activity") + " in the hour today, none repeated."));
  return card;
}

/* The strip shown on other screens: where he is in the path, and today's hour. */
async function v2WhereStrip() {
  const lv = await currentLevel();
  await v2GateInit();
  const r = v2Readiness(lv);
  const st = await hourLoad();
  const today = await v2Today();
  const bits = [
    "Level " + lv + " \u00b7 " + r.pct + "% to the next",
    today.activities + " activities today",
    st && !st.done ? "hour in progress \u00b7 block " + (st.block + 1) + "/" + st.blocks.length : "hour not started"
  ];
  return el("div", { class: "row wrap", style: "gap:6px" }, ...bits.map((b) => el("span", { class: "chip" }, b)));
}

try { window.__v2 = window.__v2 || {}; Object.assign(window.__v2, {
  v2Hour, v2HourCard, hourLoad, hourClear, HOUR_PLANS, v2WhereStrip, hourSummary,
  v2RoundsCard, hourRounds, hourSeen, hourRoundAdd, hourSeenAdd, hourPick
}); } catch (e) { console.warn("v2 hour hook", e && e.message); }
