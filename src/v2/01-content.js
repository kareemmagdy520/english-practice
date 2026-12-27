/* Content v4: compact manifest + one chunk file fetched on demand.
   Nothing here loads the whole library: the manifest holds counts and the
   path of every chunk, and a chunk holds at most 110 activities. */
var CX2_BASE = "./content/";
var cx2Idx = null;
var cx2Cache = new Map();

async function cx2Index() {
  if (cx2Idx) return cx2Idx;
  const path = CX2_BASE + "index.json";
  try {
    const fresh = await v2Fetch(path);
    cx2Idx = fresh;
    v2CachePut(path, fresh, fresh.version);
    return fresh;
  } catch (e) {
    const hit = await v2CacheGet(path);
    if (hit && hit.json) { cx2Idx = hit.json; return hit.json; }
    throw e;
  }
}

async function cx2Chunk(rel) {
  if (cx2Cache.has(rel)) return cx2Cache.get(rel);
  const index = await cx2Index();
  const path = CX2_BASE + rel;
  const hit = await v2CacheGet(path);
  if (hit && hit.version === index.version) { cx2Cache.set(rel, hit.json); return hit.json; }
  try {
    const fresh = await v2Fetch(path);
    cx2Cache.set(rel, fresh);
    v2CachePut(path, fresh, index.version);
    return fresh;
  } catch (e) {
    if (hit && hit.json) { cx2Cache.set(rel, hit.json); return hit.json; }
    throw e;
  }
}

var cx2 = {
  async index() { return cx2Index(); },
  async types() { return (await cx2Index()).types || {}; },
  async type(id) { return (await cx2Index()).types[id] || null; },
  async totals() { return (await cx2Index()).totals; },
  async stories() {
    const index = await cx2Index();
    if (index.stories && index.stories.length) return index.stories;
    try { return (await cx2Chunk("stories.json")).stories || []; } catch (e) { return []; }
  },
  /* Every chunk of a type at (or near) a level, as manifest rows. */
  async chunks(type, level, { topics = null } = {}) {
    const t = await cx2.type(type);
    if (!t) return [];
    let rows = (t.chunks || []).filter((c) => c.level === level);
    if (!rows.length) {
      const want = [level].concat(lvIdx(level) > 0 ? [lvAt(lvIdx(level) - 1)] : []);
      rows = (t.chunks || []).filter((c) => want.includes(c.level));
    }
    if (!rows.length) rows = t.chunks || [];
    if (topics && topics.length) {
      const hit = rows.filter((c) => topics.includes(c.topic));
      if (hit.length) rows = hit;
    }
    return rows;
  },
  /* One activity of a type at a level, from a random chunk of that level. */
  async pick(type, level, { exclude = [], topics = null } = {}) {
    const rows = await cx2.chunks(type, level, { topics });
    if (!rows.length) return null;
    const order = shuffle(rows.slice());
    for (const row of order) {
      const doc = await cx2Chunk(row.path);
      const items = (doc.items || []).filter((it) => !exclude.includes(it.id));
      if (!items.length) continue;
      const near = items.filter((it) => it.level === level);
      const pool = (near.length ? near : items).slice().sort((a, b) => (a.d || 0.5) - (b.d || 0.5));
      const cut = Math.max(1, Math.ceil(pool.length / 2));
      return pool[Math.floor(Math.random() * cut)];
    }
    return null;
  },
  async get(type, id) {
    const t = await cx2.type(type);
    if (!t) return null;
    for (const row of t.chunks || []) {
      if (row.ids && row.ids.indexOf(id) === -1) continue;
      const doc = await cx2Chunk(row.path);
      const hit = (doc.items || []).find((it) => it.id === id);
      if (hit) return hit;
    }
    return null;
  },
  async chunkOf(type, id) {
    const t = await cx2.type(type);
    if (!t) return null;
    for (const row of t.chunks || []) if (row.ids && row.ids.indexOf(id) !== -1) return row;
    return null;
  },
  async vocab(level) {
    const index = await cx2Index();
    const want = cxNear(level).filter((lv) => (index.vocab.levels || {})[lv]);
    const docs = await Promise.all(want.map((lv) => cx2Chunk("vocab/" + lv + ".json")));
    return docs.reduce((all, d) => all.concat(d.words || []), []);
  },
  async dict() {
    if (cx2Dict) return cx2Dict;
    const doc = await cx2Chunk("vocab/dict.json");
    cx2Dict = new Map((doc.words || []).map((w) => [w.word.toLowerCase(), w]));
    return cx2Dict;
  }
};
var cx2Dict = null;
