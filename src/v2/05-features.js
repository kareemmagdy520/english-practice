/* Feature layer: the personal dictionary, word-level shadowing score, a real
   placement test, long conversations, topic buckets and the words page. */

/* ---------- personal dictionary ---------- */
function v2Clean(w) { return String(w || "").replace(/[^A-Za-z'\-]/g, ""); }

async function v2SaveWord(raw, sentence, level, extra) {
  const word = v2Clean(raw);
  if (!word || word.length < 2) return null;
  const dict = await cx2.dict().catch(() => new Map());
  const entry = dict.get(word.toLowerCase()) || {};
  const res = await addWord({
    word, pos: entry.pos || "", level: level || null,
    ar: (extra && extra.ar) || entry.ar || "",
    def: (extra && extra.def) || entry.def || "",
    example: sentence || entry.example || "",
    syn: entry.syn || [], col: entry.col || []
  }, "tap");
  return res;
}

function v2WordSpan(raw, sentence, level, extra) {
  const span = el("span", { class: "w", role: "button", tabindex: "0", title: "Tap to save this word" }, raw);
  const open = async () => {
    const word = v2Clean(raw);
    const dict = await cx2.dict().catch(() => new Map());
    const entry = dict.get(word.toLowerCase()) || {};
    const ar = (extra && extra.ar) || entry.ar || "";
    const def = (extra && extra.def) || entry.def || "";
    sheet(el("div", { class: "stack" },
      el("h3", {}, word),
      ar ? el("div", { class: "small" }, el("span", { class: "muted" }, "Arabic: "), ar) : null,
      def ? el("div", { class: "small muted" }, def) : null,
      sentence ? el("div", { class: "small" }, el("span", { class: "muted" }, "In this sentence: "), "\u201c" + sentence + "\u201d") : null,
      el("div", { class: "row", style: "gap:8px" },
        el("button", { class: "btn primary sm", type: "button", onclick: async (e) => {
          const res = await v2SaveWord(raw, sentence, level, { ar, def });
          toast(res && res.isNew ? "Saved to My Words" : "Already in My Words");
          e.target.disabled = true;
          e.target.textContent = "In My Words";
        } }, "Save with this sentence"),
        el("button", { class: "btn sm ghost", type: "button", onclick: () => speak(word) }, "Hear it"))));
  };
  span.addEventListener("click", open);
  span.addEventListener("keydown", (e) => { if (e.key === "Enter") open(); });
  return span;
}

/* wrap the words of a sentence so any of them can be saved with its context */
function v2Wrap(text, sentence, level) {
  const frag = document.createDocumentFragment();
  const parts = String(text || "").split(/(\s+)/);
  for (const p of parts) {
    if (/^\s+$/.test(p) || p.length < 2) { frag.append(document.createTextNode(p)); continue; }
    const clean = v2Clean(p);
    if (clean.length < 4) { frag.append(document.createTextNode(p)); continue; }
    const lead = p.match(/^[^A-Za-z]*/)[0];
    const tail = p.match(/[^A-Za-z]*$/)[0];
    if (lead) frag.append(document.createTextNode(lead));
    frag.append(v2WordSpan(clean, sentence || text, level));
    if (tail) frag.append(document.createTextNode(tail));
  }
  return frag;
}

/* ---------- words page ---------- */
async function v2WordsPage(root) {
  root.innerHTML = "";
  const words = (await allWords()) || [];
  const levels = ["all"].concat(PATH_LEVELS);
  let filterLevel = "all";
  let query = "";
  const list = el("div", { class: "stack-sm" });
  const count = el("div", { class: "tiny faint" });
  const render = () => {
    const rows = words.filter((w) => {
      if (filterLevel !== "all" && w.level !== filterLevel) return false;
      if (!query) return true;
      const hay = (w.word + " " + (w.ar || "") + " " + (w.def || "") + " " + (w.example || "")).toLowerCase();
      return hay.includes(query);
    }).sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0));
    list.innerHTML = "";
    count.textContent = rows.length + " words" + (filterLevel !== "all" ? " at " + filterLevel : "") + (query ? " matching \"" + query + "\"" : "");
    for (const w of rows.slice(0, 200)) {
      list.append(el("div", { class: "card flat tight stack-sm" },
        el("div", { class: "row-between" },
          el("div", { class: "row", style: "gap:8px" },
            el("strong", {}, w.word),
            w.level ? el("span", { class: "pill pill-accent" }, w.level) : null,
            w.ar ? el("span", { class: "small muted" }, w.ar) : null),
          el("span", { class: "tiny faint" }, (w.reps || 0) + " reviews")),
        w.example ? el("div", { class: "small muted" }, "\u201c" + w.example + "\u201d") : null,
        el("div", { class: "row", style: "gap:6px" },
          el("button", { class: "btn sm ghost", type: "button", onclick: () => speak(w.word) }, "Hear"),
          el("button", { class: "btn sm ghost", type: "button", onclick: () => { navigator.clipboard && navigator.clipboard.writeText(w.word); toast("Copied"); } }, "Copy"))));
    }
    if (!rows.length) list.append(el("div", { class: "card flat" }, "Nothing here yet. Tap any word inside an activity to save it with its sentence."));
  };
  const search = el("input", { class: "field", type: "search", placeholder: "Search your words" });
  search.addEventListener("input", () => { query = search.value.trim().toLowerCase(); render(); });
  const chips = el("div", { class: "row wrap", style: "gap:6px" }, ...levels.map((lv) =>
    el("button", { class: "chip", type: "button", onclick: (e) => {
      filterLevel = lv;
      for (const c of chips.children) c.classList.remove("pill-accent");
      e.target.classList.add("pill-accent");
      render();
    } }, lv === "all" ? "all levels" : lv)));
  chips.firstChild && chips.firstChild.classList.add("pill-accent");
  const exportBtn = el("button", { class: "btn sm", type: "button" }, "Export");
  exportBtn.addEventListener("click", () => {
    const payload = {
      exported: new Date().toISOString(),
      words: words.map((w) => ({ word: w.word, level: w.level, arabic: w.ar, meaning: w.def,
                                 sentence: w.example, reviews: w.reps || 0, due: w.due }))
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const a = el("a", { href: URL.createObjectURL(blob), download: "my-words.json" });
    document.body.append(a); a.click(); a.remove();
    toast("Exported " + words.length + " words");
  });
  const due = words.filter((w) => (w.due || 0) <= now());
  root.append(el("div", { class: "card stack" },
    el("div", { class: "section-label" }, "My words"),
    el("h1", { style: "font-size:1.3rem" }, words.length + " words saved"),
    el("div", { class: "small muted" }, due.length + " due for review now. Tap a word anywhere in the app to save it with the sentence you met it in."),
    el("div", { class: "row wrap", style: "gap:8px" },
      due.length ? el("button", { class: "btn primary sm", type: "button", onclick: () => v2ReviewWords(due.slice(0, 12), root) }, "Review " + Math.min(12, due.length) + " due") : null,
      exportBtn)));
  root.append(el("div", { class: "card stack" }, search, chips, count, list));
  render();
}

async function v2ReviewWords(rows, root) {
  let i = 0, correct = 0;
  const holder = el("div", { class: "stack" });
  root.innerHTML = "";
  root.append(holder);
  const step = async () => {
    if (i >= rows.length) {
      holder.innerHTML = "";
      holder.append(el("div", { class: "card stack center" },
        el("div", { class: "section-label" }, "Review done"),
        el("h2", {}, i + " words"),
        el("p", { class: "muted" }, "Every answer changed the next due date."),
        el("a", { class: "btn primary", href: "#/words" }, "Back to My words")));
      return;
    }
    const w = rows[i];
    holder.innerHTML = "";
    let answered = false;
    const out = el("div", { class: "stack-sm" });
    const buttons = el("div", { class: "row wrap", style: "gap:6px" });
    [["Again", 1], ["Hard", 3], ["Good", 4], ["Easy", 5]].forEach(([label, g]) => {
      buttons.append(el("button", { class: "btn sm", type: "button", onclick: async () => {
        if (answered) return;
        answered = true;
        await gradeWord(w.id, g);
        if (g >= 3) correct += 1;
        i += 1;
        step();
      } }, label));
    });
    const reveal = el("button", { class: "btn primary sm", type: "button" }, "Show the meaning");
    reveal.addEventListener("click", () => {
      reveal.hidden = true;
      out.append(el("div", { class: "small" }, el("span", { class: "muted" }, "Arabic: "), w.ar || "\u2014"),
        el("div", { class: "small muted" }, w.def || ""),
        w.example ? el("div", { class: "small" }, "\u201c" + w.example + "\u201d") : null,
        buttons);
    });
    holder.append(el("div", { class: "card stack" },
      el("div", { class: "tiny faint" }, "Word " + (i + 1) + " of " + rows.length),
      el("h2", { style: "font-size:1.5rem" }, w.word),
      reveal, out));
  };
  step();
}

/* ---------- long conversations ---------- */
async function v2RoleplayLong(root, item, done) {
  root.innerHTML = "";
  let turn = 0, correct = 0;
  const holder = el("div", { class: "stack" });
  root.append(el("div", { class: "card stack" },
    el("div", { class: "row wrap", style: "gap:6px" },
      el("span", { class: "pill pill-accent" }, item.level),
      el("span", { class: "chip" }, item.topic),
      el("span", { class: "chip" }, item.turns.length + " turns")),
    el("h2", { style: "font-size:1.2rem" }, item.title),
    el("div", { class: "small muted" }, item.situation)), holder);
  const step = () => {
    if (turn >= item.turns.length) {
      holder.innerHTML = "";
      holder.append(el("div", { class: "card stack center" },
        el("h3", {}, "Conversation finished"),
        el("p", { class: "muted" }, correct + " of " + item.turns.length + " replies matched the model"),
        el("button", { class: "btn primary", type: "button", onclick: () => done({ correct, total: item.turns.length, minutes: item.minutes || 6, skill: "speaking", itemId: item.id, itemType: "roleplay_long", level: item.level, topic: item.topic, tags: ["roleplay", "conversation"] }) }, "Continue")));
      return;
    }
    const t = item.turns[turn];
    holder.innerHTML = "";
    const model = el("div", { class: "card flat tight stack-sm", hidden: true });
    holder.append(el("div", { class: "card stack" },
      el("div", { class: "tiny faint" }, "Turn " + (turn + 1) + " of " + item.turns.length),
      el("div", { class: "quote" }, "\u201c" + t.say + "\u201d"),
      el("div", { class: "row", style: "gap:6px" }, el("button", { class: "btn sm ghost", type: "button", onclick: () => speak(t.say) }, "Hear it")),
      v2McqBlock({ q: "What do you say?", options: t.options, answer: t.answer, explain: null,
        onAnswer: (ok) => {
          if (ok) correct += 1;
          model.hidden = false;
          model.innerHTML = "";
          model.append(el("div", { class: "section-label" }, "Model reply"),
            el("div", { class: "small" }, t.model),
            el("button", { class: "btn sm", type: "button", onclick: () => speak(t.model) }, "Hear the model"),
            el("button", { class: "btn primary sm", type: "button", onclick: () => { turn += 1; step(); } }, "Next turn"));
        } }),
      model));
  };
  step();
}

/* ---------- placement, 30 items ---------- */
async function v2Placement30(root) {
  const plan = [["grammar", 3], ["vgap", 2], ["reading", 2], ["lcloze", 1]];
  const items = [];
  for (const lv of PATH_LEVELS) {
    for (const [t, n] of plan) {
      for (let k = 0; k < n; k++) {
        const it = await cx2.pick(t, lv, { exclude: items.map((x) => x.item && x.item.id) });
        if (!it) continue;
        items.push({ type: t, item: t === "reading" ? Object.assign({}, it, { questions: (it.questions || []).slice(0, 1) }) : it });
      }
    }
  }
  const byLevel = {};
  let i = 0;
  root.innerHTML = "";
  const view = el("div", { class: "stack" });
  root.append(el("div", { class: "row-between small muted" }, el("span", {}, "Placement"), el("span", {}, items.length + " items, four levels")), view);
  const step = async () => {
    if (i >= items.length) return finish();
    const entry = items[i];
    view.innerHTML = "";
    view.append(el("div", { class: "tiny faint" }, (i + 1) + " / " + items.length + " \u00b7 " + entry.item.level + " \u00b7 " + (V2_LABEL[entry.type] || entry.type)));
    const holder = el("div", { class: "stack" });
    view.append(holder);
    await v2Run(holder, entry, (res) => {
      const lv = entry.item.level;
      byLevel[lv] = byLevel[lv] || { c: 0, t: 0 };
      byLevel[lv].t += 1;
      if (res && res.correct) byLevel[lv].c += res.correct;
      i += 1;
      step();
    });
  };
  async function finish() {
    let best = "A2";
    for (const lv of PATH_LEVELS) {
      const r = byLevel[lv];
      if (r && r.t && r.c / r.t >= 0.6) best = lv;
    }
    const levels = {};
    for (const s of SKILLS) levels[s.id] = best;
    try {
      await saveAssessment({ levels, type: "placement30", confidence: byLevel, ts: now() });
      if (applyAssessmentLevels) await applyAssessmentLevels(levels, { type: "placement" });
      await setCurrentLevel(best);
    } catch (e) { console.warn(e); }
    view.innerHTML = "";
    const rows = PATH_LEVELS.map((lv) => {
      const r = byLevel[lv] || { c: 0, t: 0 };
      return el("div", { class: "row-between small" }, el("span", {}, lv), el("span", { class: "muted" }, r.c + "/" + r.t));
    });
    view.append(el("div", { class: "card stack center" },
      el("div", { class: "section-label" }, "Result"),
      el("h1", {}, best),
      el("p", { class: "muted" }, "You start at " + best + ". Everything below stays open for review."),
      el("div", { class: "card flat tight stack-sm" }, ...rows),
      el("div", { class: "row", style: "gap:8px;justify-content:center" },
        el("a", { class: "btn primary", href: "#/home" }, "Go to the hub"),
        el("button", { class: "btn ghost", type: "button", onclick: () => v2Assess(root) }, "Take it again"))));
  }
  step();
}

/* ---------- shadowing: word by word ---------- */
function v2WordMarks(target, said) {
  const sc = v2Score(target, said);
  const wrong = sc.marks.filter((m) => !m.ok);
  const line = el("div", { class: "dict-line" }, ...sc.marks.map((m) => {
    const s = el("span", { class: m.ok ? "ok" : "miss", role: m.ok ? null : "button", tabindex: m.ok ? null : "0", title: m.ok ? "" : "Tap to hear it" }, m.w + " ");
    if (!m.ok) s.addEventListener("click", () => speak(m.w, { rate: 0.85 }));
    return s;
  }));
  const box = el("div", { class: "stack-sm" }, line,
    el("div", { class: "tiny faint" }, Math.round(sc.ratio * 100) + "% of the words came back"));
  if (wrong.length) {
    box.append(el("div", { class: "small muted" }, "Say these again, one by one:"));
    const row = el("div", { class: "row wrap", style: "gap:6px" });
    for (const w of wrong.slice(0, 8)) {
      row.append(el("button", { class: "chip", type: "button", onclick: () => speak(w.w, { rate: 0.8 }) }, "\u25b6 " + w.w));
    }
    box.append(row);
    box.append(el("button", { class: "btn sm", type: "button", onclick: () => {
      let i = 0;
      const next = () => { if (i >= wrong.length) return; speak(wrong[i++].w, { rate: 0.8, onEnd: () => setTimeout(next, 500) }); };
      next();
    } }, "Hear every missed word"));
  }
  return box;
}
