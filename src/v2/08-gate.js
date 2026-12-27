/* The gate, version 2: a level opens on measured performance, never on how big
   the library is. Two ways through: the practice gate (per-skill volume plus
   recent accuracy) or a promotion test taken at any time. Both are computed
   from real attempts in the attempts store. */

var PROMO = {
  perSkill: 6,        /* items per skill in the promotion test */
  fromLevel: 2,       /* of those 6, how many come from the level he is leaving */
  skills: ["reading", "listening", "grammar", "vocabulary"],
  typeFor: { reading: "reading", listening: "listening", grammar: "grammar", vocabulary: "vgap" },
  pass: 0.8,          /* 80% of the whole test */
  skillPass: 0.5,     /* and at least half right in every skill: no skipping a skill */
  minItems: 20,
  lockAttempts: 20,   /* after a fail: 20 new activities ... */
  lockHours: 12       /* ... or 12 hours before the next try */
};

var PASSED = {};        /* level left -> {ts, score, total, target} */
var GATE_STATE = null;  /* cached, computed from attempts */
var GATE_INITED = false;

function v2Pid() { return (state && state.profile && state.profile.id) || "p"; }

async function v2GateInit(force) {
  if (GATE_INITED && !force) return GATE_STATE;
  const pid = v2Pid();
  let rows = [];
  try {
    rows = await db.byIndex("attempts", "byProfileTs", IDBKeyRange.bound([pid, 0], [pid, Date.now() + 1e12])) || [];
  } catch (e) { rows = []; }
  try {
    const passRow = await db.get("meta", "levelPass_" + pid);
    PASSED = (passRow && passRow.v) || {};
  } catch (e) { PASSED = {}; }

  const levels = {};
  for (const lv of PATH_LEVELS) {
    const cells = {};
    for (const s of SKILLS) cells[s.id] = { done: 0, total: 0, correct: 0, recent: [], recentAcc: null, ids: new Set() };
    levels[lv] = { cells, attempts: 0 };
  }
  for (const a of rows) {
    const lv = a.level && levels[a.level] ? a.level : null;
    if (!lv) continue;
    const skill = TYPE_SKILL[a.itemType] || a.skill;
    const cell = levels[lv].cells[skill];
    if (!cell) continue;
    levels[lv].attempts += 1;
    cell.total += 1;
    if (a.correct) cell.correct += 1;
    if (a.itemId && !cell.ids.has(a.itemId)) { cell.ids.add(a.itemId); cell.done += 1; }
    if (!a.noAccuracy) cell.recent.push({ ts: a.ts, correct: a.correct ? 1 : 0 });
  }
  const totalAttempts = rows.length || 0;
  for (const lv of PATH_LEVELS) {
    const above = PATH_LEVELS.slice(PATH_LEVELS.indexOf(lv));
    const aboveCount = above.reduce((n, l) => n + levels[l].attempts, 0);
    for (const s of SKILLS) {
      const c = levels[lv].cells[s.id];
      c.recent.sort((x, y) => y.ts - x.ts);
      const win = c.recent.slice(0, 24);
      c.recentAcc = win.length ? win.reduce((n, x) => n + x.correct, 0) / win.length : null;
      c.recentN = win.length;
      c.acc = c.total ? c.correct / c.total : null;
    }
    levels[lv].levelMix = totalAttempts ? aboveCount / totalAttempts : 0;
  }
  GATE_STATE = { levels, rows, totalAttempts, pid };
  GATE_INITED = true;
  return GATE_STATE;
}

/* A cell passes when there is enough distinct practice AND the recent
   accuracy on that skill clears the bar. Lifetime accuracy alone can hide a
   skill that has gone stale, so recent work decides. */
function v2CellOk(cell, gate) {
  if (!cell) return false;
  const acc = cell.recentAcc == null ? 0 : cell.recentAcc;
  return cell.done >= gate.need && cell.recentN >= 6 && acc >= gate.acc;
}

function v2GateState(level) {
  const lv = GATE_STATE && GATE_STATE.levels[level];
  return lv || null;
}

/* Readiness for leaving `level`: measured, with the parts shown separately. */
function v2Readiness(level) {
  const gate = gateFor(level);
  const st = v2GateState(level);
  const cells = (st && st.cells) || {};
  let cov = 0, accSum = 0, accN = 0, variety = 0;
  const rows = [];
  const missing = [];
  for (const s of SKILLS) {
    const c = cells[s.id] || { done: 0, total: 0, recentAcc: null, recentN: 0 };
    const ok = v2CellOk(c, gate);
    const accPct = c.recentAcc == null ? 0 : Math.round(c.recentAcc * 100);
    cov += Math.min(1, c.done / gate.need);
    if (c.recentN >= 6) { accSum += Math.min(1, (c.recentAcc || 0) / gate.acc); accN += 1; }
    if (c.done >= 3) variety += 1;
    rows.push({ skill: s.id, name: s.name, done: c.done, need: gate.need, acc: accPct, recentN: c.recentN, ok });
    if (!ok) {
      if (!c.done) missing.push(s.name + ": not started");
      else if (c.done < gate.need) missing.push(s.name + ": " + c.done + "/" + gate.need + " activities" + (c.recentN >= 6 ? " \u00b7 " + accPct + "%" : ""));
      else if (c.recentN < 6) missing.push(s.name + ": needs 6 fresh answers at this level");
      else missing.push(s.name + ": accuracy " + accPct + "%, needs " + Math.round(gate.acc * 100) + "%");
    }
  }
  cov = cov / SKILLS.length;
  const accPart = accN ? accSum / accN : 0;
  variety = variety / SKILLS.length;
  const mix = (st && st.levelMix) || 0;
  const pct = Math.round(100 * (0.45 * cov + 0.35 * accPart + 0.1 * variety + 0.1 * mix));
  return { level, pct: Math.max(0, Math.min(100, pct)),
    parts: { coverage: Math.round(cov * 100), accuracy: Math.round(accPart * 100), variety: Math.round(variety * 100), levelMix: Math.round(mix * 100) },
    rows, missing, ready: missing.length === 0, gate };
}

/* levelOpen, with the promotion-test route added on top of the practice gate. */
var __v2LevelOpenBase = levelOpen;
levelOpen = function (level, progress) {
  const i = PATH_LEVELS.indexOf(level);
  if (i <= 0) return true;
  const below = PATH_LEVELS[i - 1];
  if (PASSED[below]) return true;
  if (GATE_STATE) {
    const st = GATE_STATE.levels[below];
    if (!st) return false;
    const g = gateFor(below);
    for (const s of SKILLS) if (!v2CellOk(st.cells[s.id], g)) return false;
    return true;
  }
  return __v2LevelOpenBase(level, progress);
};

/* ---- promotion lock after a failed test ---- */
async function v2PromoLock(target) {
  try {
    const row = await db.get("meta", "promoLock_" + v2Pid());
    const v = row && row.v;
    if (!v || v.target !== target) return null;
    const since = (GATE_STATE && GATE_STATE.rows || []).filter((a) => a.ts > v.ts).length;
    const hours = (now() - v.ts) / 3600000;
    if (since >= PROMO.lockAttempts || hours >= PROMO.lockHours) return null;
    return { since, need: PROMO.lockAttempts, hours: Math.max(0, Math.round(PROMO.lockHours - hours)), ts: v.ts };
  } catch (e) { return null; }
}

/* ---- what changed since before: measured on real attempts ---- */
async function v2PromoSummary(level) {
  const rows = (GATE_STATE && GATE_STATE.rows) || [];
  const mid = now() - 14 * DAY;
  const out = { improved: [], weak: [], level };
  for (const s of SKILLS) {
    const mine = rows.filter((a) => (TYPE_SKILL[a.itemType] || a.skill) === s.id && a.level === level && !a.noAccuracy);
    const early = mine.filter((a) => a.ts < mid);
    const late = mine.filter((a) => a.ts >= mid);
    if (!late.length) continue;
    const lateAcc = late.filter((a) => a.correct).length / late.length;
    const earlyAcc = early.length ? early.filter((a) => a.correct).length / early.length : null;
    const delta = earlyAcc == null ? null : Math.round((lateAcc - earlyAcc) * 100);
    const rec = { skill: s.id, name: s.name, acc: Math.round(lateAcc * 100), n: late.length, delta };
    const gate = gateFor(level);
    if (lateAcc < gate.acc) out.weak.push(rec);
    else if (delta == null || delta >= 0) out.improved.push(rec);
  }
  return out;
}

/* ---- the card on the hub and the path ---- */
function v2GateCard(lv, ready) {
  const r = ready || v2Readiness(lv);
  const i = PATH_LEVELS.indexOf(lv);
  const next = PATH_LEVELS[i + 1] || null;
  const gate = r.gate;
  const card = el("div", { class: "card stack" },
    sectionTitle("Level check \u00b7 " + lv + (next ? " \u2192 " + next : ""),
      el("span", { class: "pill" + (r.ready ? " pill-accent" : "") }, r.pct + "%")),
    el("div", { class: "row", style: "gap:12px;align-items:center" },
      v2Ring(r.pct, 100, r.pct + "%", "ready"),
      el("div", { class: "stack-sm", style: "flex:1" },
        el("div", { class: "tiny muted" }, r.ready
          ? "Every skill clears the bar. " + (next ? next + " is open." : "You are at the top level.")
          : (r.missing.length ? "Missing: " + r.missing.slice(0, 2).join(" \u00b7 ") : "Keep going.")),
        el("div", { class: "tiny faint" }, "Coverage " + r.parts.coverage + "% \u00b7 accuracy " + r.parts.accuracy + "% \u00b7 variety " + r.parts.variety + "% \u00b7 level mix " + r.parts.levelMix + "%"))));
  const grid = el("div", { class: "stack-sm" });
  for (const row of r.rows) {
    grid.append(el("div", { class: "row-between tiny" },
      el("span", {}, (row.ok ? "\u2713 " : "") + row.name),
      el("span", { class: "muted" }, row.done + "/" + row.need + (row.recentN >= 6 ? " \u00b7 " + row.acc + "%" : " \u00b7 no fresh answers"))));
    grid.append(progressBar(Math.min(row.done, row.need), row.need));
  }
  card.append(grid);
  if (!next) {
    card.append(el("div", { class: "tiny faint" }, "C1 is the top level. The gate still measures your accuracy so the review queue keeps up."));
  } else {
    card.append(el("div", { class: "row wrap", style: "gap:8px" },
      el("a", { class: "btn sm primary", href: "#/upgrade" }, "Promotion test \u00b7 " + next),
      el("button", { class: "btn sm ghost", type: "button", onclick: () => v2DrillWeak(r) }, "Drill the weak skill")));
    card.append(el("div", { class: "tiny faint" }, "The library's size is not a requirement. " + next + " opens the moment every skill here clears " + Math.round(gate.acc * 100) + "% recent accuracy, or right after you pass the promotion test."));
  }
  return card;
}

async function v2DrillWeak(r) {
  const weak = r.rows.filter((x) => !x.ok).sort((a, b) => (a.done / a.need) - (b.done / b.need))[0];
  if (!weak) { v2StartSession(); return; }
  const lv = await currentLevel();
  toast("Session on " + weak.name.toLowerCase());
  const queue = await buildQueue({ level: lv, size: 12, minutes: 20, seed: null });
  const types = SKILL_TYPES[weak.skill] || [];
  const first = queue.filter((e) => types.includes(e.type));
  const rest = queue.filter((e) => !types.includes(e.type));
  const ordered = first.concat(rest);
  if (!ordered.length) { toast("No content for that skill yet"); return; }
  v2Queue = ordered; v2QueueIndex = 0;
  v2SessionStats = { done: 0, correct: 0, minutes: 0 };
  location.hash = "/run";
}

/* ---- the promotion test ---- */
async function v2UpgradeTest(root) {
  await v2GateInit(true);
  const lv = await currentLevel();
  const i = PATH_LEVELS.indexOf(lv);
  const target = PATH_LEVELS[i + 1];
  root.innerHTML = "";
  if (!target) {
    root.append(el("div", { class: "card stack center" },
      el("div", { class: "section-label" }, "Promotion"),
      el("h1", {}, "You are at C1"),
      el("p", { class: "muted" }, "C1 is the top level in this app. Keep the review queue going."),
      el("a", { class: "btn primary", href: "#/home" }, "Home")));
    return;
  }
  const lock = await v2PromoLock(target);
  const r = v2Readiness(lv);
  if (lock) {
    root.append(el("div", { class: "card stack" },
      el("div", { class: "section-label" }, "Promotion test \u00b7 " + target),
      el("h1", { style: "font-size:1.2rem" }, "Locked for now"),
      el("p", { class: "small muted" }, "You took this test and did not pass. Do " + PROMO.lockAttempts + " more activities, or wait " + lock.hours + " more hours, then try again. That is what keeps a promotion earned."),
      el("div", { class: "row-between tiny" }, el("span", {}, "activities since the last try"), el("span", { class: "muted" }, lock.since + "/" + lock.need)),
      progressBar(lock.since, lock.need),
      el("a", { class: "btn primary", href: "#/practice" }, "Do the activities")));
    return;
  }
  /* what the test is, before it starts */
  if (!v2UpgradeState.started) {
    root.append(el("div", { class: "card stack" },
      el("div", { class: "section-label" }, "Promotion test"),
      el("h1", { style: "font-size:1.25rem" }, lv + " \u2192 " + target),
      el("p", { class: "small muted" }, PROMO.skills.length * PROMO.perSkill + " questions, six for each of " +
        PROMO.skills.join(", ") + "."),
      el("p", { class: "small muted" }, "Every skill gets " + PROMO.fromLevel + " questions from " + lv + " and " +
        (PROMO.perSkill - PROMO.fromLevel) + " from " + target + ": the test checks the base you have and the level you are moving into."),
      el("p", { class: "small muted" }, "Pass mark " + Math.round(PROMO.pass * 100) + "% overall and at least " +
        Math.round(PROMO.skillPass * 100) + "% in every skill. Pass and " + target + " opens immediately, whatever your activity count is."),
      el("div", { class: "card flat tight stack-sm" },
        el("div", { class: "tiny faint" }, "Right now, from your real work:"),
        el("div", { class: "tiny muted" }, "Readiness " + r.pct + "% \u00b7 " + (r.missing.length ? r.missing.slice(0, 3).join(" \u00b7 ") : "every skill clears the practice gate"))),
      el("button", { class: "btn primary", type: "button", onclick: () => { v2UpgradeState.started = true; v2UpgradeTest(root); } }, "Start the test"),
      el("a", { class: "btn ghost", href: "#/home" }, "Not now")));
    return;
  }
  /* build the test */
  root.innerHTML = "";
  root.append(el("div", { class: "card stack" }, el("div", { class: "section-label" }, "Promotion test"),
    el("div", { class: "small muted" }, "Building " + PROMO.skills.length * PROMO.perSkill + " questions at " + lv + " and " + target + "\u2026")));
  const items = [];
  for (const skill of PROMO.skills) {
    const type = PROMO.typeFor[skill];
    for (let k = 0; k < PROMO.perSkill; k++) {
      const askLevel = k < PROMO.fromLevel ? lv : target;
      const used = items.map((x) => x.item && x.item.id);
      let it = await cx2.pick(type, askLevel, { exclude: used });
      let cameFrom = askLevel;
      if (!it && askLevel !== target) { it = await cx2.pick(type, target, { exclude: used }); cameFrom = target; }
      if (!it && askLevel !== lv) { it = await cx2.pick(type, lv, { exclude: used }); cameFrom = lv; }
      if (!it) continue;
      const one = type === "listening" || type === "reading"
        ? Object.assign({}, it, { questions: (it.questions || []).slice(0, 1) })
        : it;
      items.push({ type, skill, item: one, askLevel: it.level || cameFrom });
    }
  }
  if (items.length < PROMO.minItems) {
    root.append(el("div", { class: "card" }, "Not enough " + target + " content for a fair test yet."));
    return;
  }
  const perSkill = {};
  let idx = 0;
  const view = el("div", { class: "stack" });
  root.append(el("div", { class: "row-between small muted" },
    el("span", {}, "Promotion \u00b7 " + lv + " \u2192 " + target),
    el("span", {}, "pass " + Math.round(PROMO.pass * 100) + "%")), view);
  const step = async () => {
    if (idx >= items.length) return finish();
    const entry = items[idx];
    view.innerHTML = "";
    view.append(el("div", { class: "tiny faint" }, (idx + 1) + " / " + items.length + " \u00b7 " + entry.skill + " \u00b7 " + (entry.askLevel || target)));
    view.append(progressBar(idx, items.length));
    const holder = el("div", { class: "stack" });
    view.append(holder);
    await v2Run(holder, { type: entry.type, item: entry.item, level: target }, (res) => {
      const ps = perSkill[entry.skill] = perSkill[entry.skill] || { c: 0, t: 0, by: {} };
      ps.t += 1;
      const lvl = entry.askLevel || target;
      const slot = ps.by[lvl] = ps.by[lvl] || { c: 0, t: 0 };
      slot.t += 1;
      if (res && res.correct) { ps.c += 1; slot.c += 1; }
      idx += 1;
      step();
    });
  };
  async function finish() {
    const total = items.length;
    const correct = Object.values(perSkill).reduce((n, x) => n + x.c, 0);
    const ratio = total ? correct / total : 0;
    const weakSkills = PROMO.skills.filter((s) => { const p = perSkill[s] || { c: 0, t: 0 }; return !p.t || p.c / p.t < PROMO.skillPass; });
    const pass = total >= PROMO.minItems && ratio >= PROMO.pass && weakSkills.length === 0;
    const summary = await v2PromoSummary(lv);
    try {
      await saveAssessment({ levels: pass ? Object.fromEntries(SKILLS.map((s) => [s.id, target])) : {}, type: "promotion", target, correct, total, perSkill, pass, ts: now() });
    } catch (e) { console.warn(e); }
    if (pass) {
      PASSED[lv] = { ts: now(), score: correct, total, target };
      try { await db.put("meta", { k: "levelPass_" + v2Pid(), v: PASSED, ts: now() }); } catch (e) {}
      try { await db.del("meta", "promoLock_" + v2Pid()); } catch (e) {}
      try { await setCurrentLevel(target); } catch (e) {}
      try { await db.put("meta", { k: "promoSummary_" + v2Pid(), v: { ...summary, target, score: correct, total, ts: now() }, ts: now() }); } catch (e) {}
    } else {
      try { await db.put("meta", { k: "promoLock_" + v2Pid(), v: { target, ts: now(), correct, total }, ts: now() }); } catch (e) {}
    }
    v2UpgradeState.started = false;
    await v2GateInit(true);
    view.innerHTML = "";
    const rows = PROMO.skills.map((s) => {
      const p = perSkill[s] || { c: 0, t: 0 };
      const atFrom = (p.by || {})[lv] || { c: 0, t: 0 };
      const atTarget = (p.by || {})[target] || { c: 0, t: 0 };
      return el("div", { class: "row-between small" },
        el("span", {}, s),
        el("span", { class: "muted" }, p.c + "/" + p.t + " \u00b7 " + lv + " " + atFrom.c + "/" + atFrom.t + " \u00b7 " + target + " " + atTarget.c + "/" + atTarget.t));
    });
    const card = el("div", { class: "card stack" + (pass ? "" : "") },
      el("div", { class: "section-label" }, "Result \u00b7 " + lv + " \u2192 " + target),
      el("h1", {}, pass ? "Passed \u00b7 " + target + " is open" : "Not yet"),
      el("p", { class: "muted" }, correct + " of " + total + " (" + Math.round(ratio * 100) + "%)" + (weakSkills.length ? " \u00b7 under half in " + weakSkills.join(", ") : "")),
      el("div", { class: "card flat tight stack-sm" }, ...rows));
    if (pass) {
      card.append(el("div", { class: "stack-sm" },
        el("div", { class: "section-label" }, "What changed since you started " + lv),
        ...(summary.improved.length
          ? summary.improved.map((x) => el("div", { class: "small" }, "\u2191 " + x.name + ": " + x.acc + "% on the last two weeks" + (x.delta != null ? " (" + (x.delta >= 0 ? "+" : "") + x.delta + " points)" : "") + " \u00b7 " + x.n + " answers"))
          : [el("div", { class: "small muted" }, "The test itself is the evidence for this one: every skill cleared " + Math.round(PROMO.skillPass * 100) + "% at " + target + " level.")]),
        ...(summary.weak.length
          ? [el("div", { class: "section-label" }, "Still weak"),
             ...summary.weak.map((x) => el("div", { class: "small muted" }, "\u2192 " + x.name + ": " + x.acc + "% \u00b7 keep it in the session"))]
          : [el("div", { class: "small muted" }, "Nothing below the bar in the last two weeks.")])));
      card.append(el("div", { class: "row wrap", style: "gap:8px" },
        el("a", { class: "btn primary", href: "#/path" }, "See the path"),
        el("button", { class: "btn ghost", type: "button", onclick: () => v2StartSession() }, "Start " + target)));
    } else {
      card.append(el("p", { class: "small muted" }, "Nothing opened. Do " + PROMO.lockAttempts + " activities, or wait " + PROMO.lockHours + " hours, then try again. The practice gate is still the other way in."));
      card.append(el("div", { class: "row wrap", style: "gap:8px" },
        el("button", { class: "btn primary", type: "button", onclick: () => v2DrillWeak(v2Readiness(lv)) }, "Drill the weak skill"),
        el("a", { class: "btn ghost", href: "#/home" }, "Home")));
    }
    view.append(card);
  }
  step();
}

var v2UpgradeState = { started: false };

try { window.__v2 = window.__v2 || {}; Object.assign(window.__v2, {
  v2GateInit, v2Readiness, v2GateCard, v2UpgradeTest, PROMO, PASSED,
  get gateState() { return GATE_STATE; }, v2CellOk, v2PromoSummary, v2DrillWeak
}); } catch (e) { console.warn("v2 gate hook", e && e.message); }
