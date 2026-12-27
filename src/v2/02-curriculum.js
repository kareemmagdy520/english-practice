/* The curriculum: four levels, gates between them, spaced review of words and
   chunks, and a planner that mixes types without repeating a type twice in a row. */
var PATH_LEVELS = ["A2", "B1", "B2", "C1"];
var LEVEL_LABEL = { A2: "Elementary", B1: "Intermediate", B2: "Upper intermediate", C1: "Advanced" };
/* What has to be done at a level before the next one opens: per skill. */
var GATE = {
  A2: { need: 12, acc: 0.75 },
  B1: { need: 16, acc: 0.78 },
  B2: { need: 20, acc: 0.8 },
  C1: { need: 24, acc: 0.82 }
};
var TYPE_SKILL = {
  reading: "reading", cloze: "reading",
  listening: "listening", dictation: "listening", lcloze: "listening", shadow: "listening",
  speak: "speaking", roleplay: "speaking",
  writing: "writing",
  vocab: "vocabulary", vgap: "vocabulary", chunk: "vocabulary", chunkgap: "vocabulary", colloc: "vocabulary",
  grammar: "grammar", errorfix: "grammar", order: "grammar"
};
var SKILL_TYPES = {
  reading: ["reading", "cloze"],
  listening: ["dictation", "shadow", "lcloze", "listening"],
  speaking: ["speak", "roleplay"],
  writing: ["writing"],
  vocabulary: ["vgap", "chunk", "chunkgap", "colloc", "vocab"],
  grammar: ["grammar", "errorfix", "order"]
};

function pathLevelOf(item) {
  const lv = item && item.level;
  return PATH_LEVELS.indexOf(lv) >= 0 ? lv : "B1";
}

async function pathState() {
  const rows = await db.byIndex("attempts", "byProfileTs", [state.profile.id, 0]).catch(() => []) || [];
  return rows;
}

/* Counts of distinct activities done per level+skill, and accuracy, from real attempts. */
async function levelProgress() {
  const all = await db.byIndex("attempts", "byProfileTs", IDBKeyRange.bound([state.profile.id, 0], [state.profile.id, Date.now() + 1e12])).catch(() => []);
  const out = {};
  for (const lv of PATH_LEVELS) out[lv] = {};
  for (const s of SKILLS) for (const lv of PATH_LEVELS) out[lv][s.id] = { done: 0, total: 0, correct: 0, ids: new Set() };
  for (const a of all || []) {
    const lv = a.level && out[a.level] ? a.level : null;
    if (!lv) continue;
    const cell = out[lv][a.skill] || out[lv][TYPE_SKILL[a.itemType] || a.skill];
    if (!cell) continue;
    cell.total += 1;
    if (a.correct) cell.correct += 1;
    if (a.itemId && !cell.ids.has(a.itemId)) { cell.ids.add(a.itemId); cell.done += 1; }
  }
  return out;
}

function gateFor(level) { return GATE[level] || GATE.B2; }

/* A level is open when every skill at the level below has enough distinct
   activities and enough accuracy. A2 is always open. */
function levelOpen(level, progress) {
  const i = PATH_LEVELS.indexOf(level);
  if (i <= 0) return true;
  const below = PATH_LEVELS[i - 1];
  const g = gateFor(below);
  const cells = progress[below] || {};
  for (const s of SKILLS) {
    const c = cells[s.id];
    if (!c) return false;
    const acc = c.total ? c.correct / c.total : 0;
    if (c.done < g.need || acc < g.acc) return false;
  }
  return true;
}

function openLevels(progress) {
  const open = [];
  for (const lv of PATH_LEVELS) if (levelOpen(lv, progress)) open.push(lv);
  return open.length ? open : ["A2"];
}

async function currentLevel() {
  await v2GateInit();
  const prog = await levelProgress();
  const open = openLevels(prog);
  const st = await db.get("meta", "pathLevel");
  const saved = st && st.v;
  if (saved && open.includes(saved)) return saved;
  return open[open.length - 1];
}

async function setCurrentLevel(lv) {
  await db.put("meta", { k: "pathLevel", v: lv, ts: now() });
}

/* ---- spaced review of chunks (words already have SM-2 in the words store) ---- */
async function chunkCard(id) {
  return db.get("chunks", id);
}
async function chunkDeck() {
  return (await db.all("chunks")) || [];
}
async function dueChunks(limit = 12) {
  const all = await chunkDeck();
  const t = now();
  return all.filter((c) => (c.due || 0) <= t).sort((a, b) => (a.due || 0) - (b.due || 0)).slice(0, limit);
}
async function addChunkCard(item) {
  const id = "ch_" + item.id;
  const have = await db.get("chunks", id);
  if (have) return have;
  const card = { id, itemId: item.id, chunk: item.chunk, ar: item.ar, meaning: item.meaning,
                 example: item.example, level: item.level, topic: item.topic,
                 ease: 2.5, interval: 0, reps: 0, lapses: 0, due: now(), ts: now() };
  await db.put("chunks", card);
  return card;
}
async function gradeChunk(id, grade) {
  const card = await db.get("chunks", id);
  if (!card) return null;
  const q = Math.max(0, Math.min(5, grade));
  if (q < 3) { card.lapses = (card.lapses || 0) + 1; card.interval = 0; card.ease = Math.max(1.3, card.ease - 0.2); }
  else {
    card.ease = Math.min(3.2, card.ease + (q === 5 ? 0.12 : q === 4 ? 0.02 : -0.08));
    card.interval = card.interval ? Math.round(card.interval * card.ease) : (q >= 4 ? 2 : 1);
  }
  card.reps = (card.reps || 0) + 1;
  card.due = now() + Math.max(1, card.interval) * DAY;
  card.lastGrade = q;
  await db.put("chunks", card);
  return card;
}

/* ---- the mistake deck: what he actually got wrong, by tag and by item ---- */
async function noteMiss(attempt) {
  if (!attempt || attempt.correct) return;
  const tags = (attempt.tags && attempt.tags.length ? attempt.tags : [attempt.skill]).slice(0, 4);
  for (const tag of tags) {
    const id = "e_" + tag;
    const row = (await db.get("errors", id)) || { id, tag, count: 0, ts: now() };
    row.count += 1;
    row.ts = now();
    row.level = attempt.level || row.level;
    row.skill = attempt.skill || row.skill;
    await db.put("errors", row);
  }
}
async function missTags(limit = 6) {
  const all = (await db.all("errors")) || [];
  return all.sort((a, b) => b.count - a.count).slice(0, limit);
}

/* ---- the planner ---- */
async function buildQueue({ level, size = 12, minutes = 20, allowLevels = null, seed = null } = {}) {
  await v2GateInit();
  const open = allowLevels || (await openLevels(await levelProgress()));
  const lv = level || open[open.length - 1];
  const idx = await cx2.index();
  const types = idx.types || {};
  const due = await dueChunks(6);
  const words = (await dueWords(6)) || [];
  const misses = await missTags(4);
  const queue = [];
  const used = new Set();
  const lastTypes = [];
  const push = (entry) => {
    if (!entry) return;
    if (entry.item && used.has(entry.item.id)) return;
    if (entry.item) used.add(entry.item.id);
    queue.push(entry);
    lastTypes.push(entry.type);
  };
  const rotation = ["reading", "dictation", "speak", "grammar", "cloze", "shadow", "writing",
                    "vgap", "listening", "order", "chunk", "roleplay", "lcloze", "errorfix", "vocab", "colloc"];
  let ri = seed == null ? Math.floor(Math.random() * rotation.length) : seed;
  const nextType = (exclude) => {
    for (let k = 0; k < rotation.length; k++) {
      const t = rotation[(ri + k) % rotation.length];
      if (exclude.includes(t)) continue;
      if (lastTypes.length && lastTypes[lastTypes.length - 1] === t) continue;
      if (!types[t] || !types[t].count) continue;
      ri = (ri + k + 1) % rotation.length;
      return t;
    }
    return null;
  };
  /* 1. due chunks and words first: review before new material */
  for (const c of due.slice(0, 3)) {
    push({ kind: "chunkReview", type: "chunk", card: c, level: c.level || lv });
  }
  if (words.length) push({ kind: "wordReview", type: "vocab", words, level: lv });
  /* 2. the level's own work, one type at a time, no type twice in a row */
  while (queue.length < size) {
    const focus = misses.length && queue.length % 4 === 0 ? misses[(queue.length / 4 | 0) % misses.length].tag : null;
    const t = nextType([]);
    if (!t) break;
    if (t === "vocab") {
      const w = await v2WordsUpTo(lv);
      if (w.length) push({ kind: "wordCard", type: "vocab", item: w[Math.floor(Math.random() * w.length)], level: lv });
      continue;
    }
    const item = await cx2.pick(t, lv, { exclude: [...used], topics: focus ? null : null });
    if (!item) continue;
    push({ kind: "activity", type: t, item, level: item.level || lv });
    if (queue.length > size * 3) break;
  }
  queue.sort((a, b) => ((a.item && a.item.d) || 0.5) - ((b.item && b.item.d) || 0.5));
  return queue.slice(0, size);
}

async function nextInPath(level) {
  const queue = await buildQueue({ level, size: 1 });
  return queue[0] || null;
}
