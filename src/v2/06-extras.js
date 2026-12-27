/* Weekly report, weekly mini-exam, audio mode, offline download, work mode,
   detailed writing feedback and the monthly before/after recording. */

function v2WeekStart() {
  const d = new Date();
  const day = d.getDay(); // 0 = Sunday
  d.setDate(d.getDate() - ((day + 1) % 7)); // Monday
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

async function v2WeekRows(offsetWeeks = 0) {
  const start = v2WeekStart() - offsetWeeks * 7 * DAY;
  const end = start + 7 * DAY;
  const rows = (await attemptsSince(start)) || [];
  return rows.filter((r) => r.ts < end);
}

function v2SkillTable(rows) {
  const out = {};
  for (const s of SKILLS) out[s.id] = { total: 0, correct: 0, minutes: 0 };
  for (const r of rows) {
    const cell = out[r.skill];
    if (!cell) continue;
    cell.total += 1;
    if (r.correct) cell.correct += 1;
    cell.minutes += (r.ms || 0) / 60000;
  }
  return out;
}

/* ---------- weekly report ---------- */
async function v2Report(root) {
  const rows = await v2WeekRows(0);
  const last = await v2WeekRows(1);
  const table = v2SkillTable(rows);
  const lastTable = v2SkillTable(last);
  const misses = await missTags(10);
  const minutes = Math.round(rows.reduce((n, r) => n + (r.ms || 0) / 60000, 0));
  const correct = rows.filter((r) => r.correct).length;
  const acc = rows.length ? Math.round((correct / rows.length) * 100) : 0;
  const weakest = SKILLS.map((s) => ({ s, c: table[s.id] })).filter((x) => x.c.total >= 3)
    .sort((a, b) => (a.c.correct / a.c.total) - (b.c.correct / b.c.total))[0];
  const top = misses[0];
  root.innerHTML = "";
  try { root.append(await v2RoundsCard()); } catch (e) { console.warn("rounds", e && e.message); }
  root.append(el("div", { class: "card stack" },
    el("div", { class: "section-label" }, "This week"),
    el("h1", { style: "font-size:1.3rem" }, minutes + " minutes \u00b7 " + acc + "% correct"),
    el("div", { class: "row wrap", style: "gap:6px" },
      el("span", { class: "chip" }, rows.length + " answers"),
      el("span", { class: "chip" }, "last week: " + Math.round(last.reduce((n, r) => n + (r.ms || 0) / 60000, 0)) + " min"))));
  const per = el("div", { class: "card stack" }, sectionTitle("Accuracy by skill"));
  for (const s of SKILLS) {
    const c = table[s.id];
    const p = c.total ? Math.round((c.correct / c.total) * 100) : 0;
    per.append(el("div", { class: "stack-sm" },
      el("div", { class: "row-between small" },
        el("span", {}, s.name),
        el("span", { class: "muted" }, c.total ? p + "% \u00b7 " + c.total + " answers" : "nothing this week")),
      progressBar(p, 100)));
  }
  root.append(per);
  root.append(el("div", { class: "card stack" },
    sectionTitle("What keeps going wrong"),
    misses.length ? el("div", { class: "stack-sm" }, ...misses.map((m) => el("div", { class: "row-between small" },
      el("span", {}, m.tag), el("span", { class: "muted" }, m.count + " misses"))))
      : el("div", { class: "small muted" }, "No repeated mistakes recorded yet.")));
  root.append(el("div", { class: "card stack", style: "border-color:var(--accent)" },
    el("div", { class: "section-label" }, "One thing for next week"),
    el("div", { class: "small" },
      weakest ? "Spend the first five minutes of every session on " + weakest.s.name.toLowerCase() + "; it is your weakest skill this week at " + Math.round((weakest.c.correct / weakest.c.total) * 100) + "%."
        : top ? "Drill \u201c" + top.tag + "\u201d before anything new: it came back " + top.count + " times."
        : "Keep the daily session; there is not enough data yet for a specific recommendation.")));
}

/* ---------- weekly mini exam ---------- */
async function v2Exam(root) {
  const lv = await currentLevel();
  const types = ["grammar", "vgap", "reading", "lcloze", "dictation", "order", "cloze", "listening"];
  const items = [];
  for (let i = 0; i < 20; i++) {
    const t = types[i % types.length];
    const it = await cx2.pick(t, lv, { exclude: items.map((x) => x.item && x.item.id) });
    if (it) items.push({ type: t, item: t === "reading" ? Object.assign({}, it, { questions: (it.questions || []).slice(0, 1) }) : it });
  }
  root.innerHTML = "";
  root.append(el("div", { class: "card stack" }, el("div", { class: "section-label" }, "Weekly exam"), el("div", { class: "small muted" }, "Picking " + items.length + " questions at " + lv + "\u2026")));
  const store = (await db.get("meta", "exams")) || { k: "exams", v: [] };
  const last = store.v.length ? store.v[store.v.length - 1] : null;
  let i = 0, correct = 0, total = 0;
  root.innerHTML = "";
  const view = el("div", { class: "stack" });
  root.append(el("div", { class: "row-between small muted" },
    el("span", {}, "Weekly exam \u00b7 " + lv),
    el("span", {}, last ? "last: " + last.score + "/" + last.total : "first one")), view);
  const step = async () => {
    if (i >= items.length) return finish();
    const entry = items[i];
    view.innerHTML = "";
    view.append(el("div", { class: "tiny faint" }, (i + 1) + " / " + items.length + " \u00b7 " + (V2_LABEL[entry.type] || entry.type)));
    const holder = el("div", { class: "stack" });
    view.append(holder);
    await v2Run(holder, entry, (res) => {
      total += (res && res.total) || 0;
      correct += (res && res.correct) || 0;
      i += 1;
      step();
    });
  };
  async function finish() {
    store.v.push({ ts: now(), level: lv, score: correct, total: total });
    store.v = store.v.slice(-24);
    await db.put("meta", store);
    view.innerHTML = "";
    const diff = last ? correct - last.score : null;
    view.append(el("div", { class: "card stack center" },
      el("div", { class: "section-label" }, "Exam result"),
      el("h1", {}, correct + " / " + total),
      el("p", { class: "muted" }, diff == null ? "This is your baseline; the next one is compared with it."
        : diff > 0 ? "Up " + diff + " from last week." : diff === 0 ? "Same as last week." : "Down " + Math.abs(diff) + " from last week."),
      el("div", { class: "row", style: "gap:8px;justify-content:center" },
        el("a", { class: "btn primary", href: "#/home" }, "Home"),
        el("a", { class: "btn ghost", href: "#/report" }, "Weekly report"))));
  }
  step();
}

/* ---------- audio mode: hands free ---------- */
var v2AudioTimer = null;
async function v2AudioMode(root) {
  const lv = await currentLevel();
  const queue = [];
  for (let i = 0; i < 8; i++) {
    const t = ["dictation", "shadow", "lcloze", "listening"][i % 4];
    const it = await cx2.pick(t, lv, { exclude: queue.map((q) => q.item.id) });
    if (it) queue.push({ type: t, item: it });
  }
  let idx = 0, playing = false;
  root.innerHTML = "";
  const status = el("div", { class: "small muted" }, "Ready. Put the phone in your pocket.");
  const nowBox = el("div", { class: "card flat tight stack-sm" }, "Nothing playing.");
  const btn = el("button", { class: "btn primary", type: "button" }, "Play hands free");
  const nextBtn = el("button", { class: "btn sm", type: "button" }, "Next");
  const stopBtn = el("button", { class: "btn sm ghost", type: "button" }, "Stop");
  const playOne = (entry, then) => {
    const it = entry.item;
    nowBox.innerHTML = "";
    nowBox.append(el("div", { class: "section-label" }, (V2_LABEL[entry.type] || entry.type) + " \u00b7 " + it.level));
    const speakThen = (texts, k = 0) => {
      if (k >= texts.length) { then && then(); return; }
      if (texts[k].who) nowBox.append(el("div", { class: "tiny faint" }, texts[k].who));
      speak(texts[k].text, { rate: 0.95, onEnd: () => setTimeout(() => speakThen(texts, k + 1), 700) });
    };
    if (entry.type === "listening") speakThen((it.lines || []).slice(0, 6));
    else if (entry.type === "lcloze") { speakThen([{ text: it.audio || it.text }]); }
    else if (entry.type === "dictation" || entry.type === "shadow") { speakThen([{ text: it.text }, { text: it.text }]); }
    else speakThen([{ text: it.text || "" }]);
  };
  const advance = () => {
    if (!playing) return;
    if (idx >= queue.length) { playing = false; status.textContent = "Finished."; btn.textContent = "Play hands free"; return; }
    const entry = queue[idx];
    status.textContent = (idx + 1) + " of " + queue.length;
    if ("mediaSession" in navigator) {
      try {
        navigator.mediaSession.metadata = new window.MediaMetadata({
          title: (V2_LABEL[entry.type] || entry.type) + " \u00b7 " + entry.item.level,
          artist: "English practice", album: "Hands free"
        });
        navigator.mediaSession.setActionHandler("nexttrack", () => { idx += 1; advance(); });
        navigator.mediaSession.setActionHandler("previoustrack", () => { idx = Math.max(0, idx - 1); advance(); });
      } catch (e) {}
    }
    playOne(entry, () => { idx += 1; if (playing) setTimeout(advance, 1200); });
  };
  btn.addEventListener("click", () => {
    if (playing) { playing = false; stop(); btn.textContent = "Play hands free"; return; }
    playing = true; btn.textContent = "Pause"; idx = 0; advance();
  });
  nextBtn.addEventListener("click", () => { stop(); idx += 1; if (playing) advance(); });
  stopBtn.addEventListener("click", () => { playing = false; stop(); btn.textContent = "Play hands free"; status.textContent = "Stopped."; });
  root.append(el("div", { class: "card stack" },
    el("div", { class: "section-label" }, "Hands free"),
    el("h1", { style: "font-size:1.25rem" }, "Listen while you move"),
    el("div", { class: "small muted" }, "Eight items at your level play one after another with the voice built into your browser. The lock screen shows what is playing; the next button on your headphones moves on."),
    el("div", { class: "row wrap", style: "gap:8px" }, btn, nextBtn, stopBtn), status),
    nowBox,
    el("div", { class: "card stack" }, sectionTitle("Queue"),
      el("div", { class: "stack-sm" }, ...queue.map((q, k) => el("div", { class: "row-between small" },
        el("span", {}, (k + 1) + ". " + (V2_LABEL[q.type] || q.type)), el("span", { class: "muted" }, q.item.level))))));
}

/* ---------- offline: download the whole library ---------- */
async function v2Offline(root) {
  const index = await cx2.index();
  const total = Object.values(index.types).reduce((n, t) => n + t.chunks.length, 0);
  const bar = el("div", { class: "card flat tight" }, progressBar(0, total));
  const label = el("div", { class: "small muted" }, "0 of " + total + " files");
  const btn = el("button", { class: "btn primary", type: "button" }, "Download everything");
  btn.addEventListener("click", async () => {
    btn.disabled = true;
    let done = 0;
    for (const [t, meta] of Object.entries(index.types)) {
      for (const row of meta.chunks) {
        try { await cx2Chunk(row.path); } catch (e) {}
        done += 1;
        if (done % 5 === 0 || done === total) {
          bar.innerHTML = "";
          bar.append(progressBar(done, total));
          label.textContent = done + " of " + total + " files";
        }
      }
    }
    btn.textContent = "Downloaded";
    toast("The library works offline now");
  });
  root.append(el("div", { class: "card stack" },
    el("div", { class: "section-label" }, "Offline"),
    el("h1", { style: "font-size:1.25rem" }, "Keep the library on the phone"),
    el("div", { class: "small muted" }, "The app already works offline for everything you opened once. This fetches the rest once, so a session works with no connection at all."),
    btn, label, bar));
  const perm = el("div", { class: "card stack" },
    sectionTitle("Daily reminder"),
    el("div", { class: "small muted" }, "A local notification at your practice time while the app is open. Phones do not allow a web app to wake itself without a push server, so this is the honest version."),
    el("button", { class: "btn sm", type: "button", onclick: async () => {
      if (!("Notification" in window)) { toast("This browser has no notifications"); return; }
      const p = await Notification.requestPermission();
      if (p === "granted") {
        await db.put("meta", { k: "notify", v: { enabled: true, hour: 20 }, ts: now() });
        new Notification("Reminder set", { body: "I will nudge you at 20:00 while the app is open." });
        toast("Reminder set");
      } else toast("Notifications refused");
    } }, "Allow notifications"));
  root.append(perm);
}

/* ---------- work mode ---------- */
async function v2WorkMode(root) {
  const lv = await currentLevel();
  const index = await cx2.index();
  const wanted = ["work", "law", "business"];
  const pool = [];
  for (const [t, meta] of Object.entries(index.types)) {
    const rows = (meta.chunks || []).filter((c) => wanted.includes(c.field) && c.level === lv);
    if (rows.length) pool.push({ t, rows });
  }
  root.innerHTML = "";
  root.append(el("div", { class: "card stack" },
    el("div", { class: "section-label" }, "Work mode"),
    el("h1", { style: "font-size:1.25rem" }, "English for the office and the court"),
    el("div", { class: "small muted" }, "Meetings, calls, emails, clients, legal wording. Built only from work, law and business content at " + lv + "."),
    el("button", { class: "btn primary", type: "button", onclick: async () => {
      const queue = [];
      let guard = 0;
      while (queue.length < 10 && guard < 60) {
        guard += 1;
        const pick = pool[Math.floor(Math.random() * pool.length)];
        if (!pick) break;
        const row = pick.rows[Math.floor(Math.random() * pick.rows.length)];
        const doc = await cx2Chunk(row.path);
        const items = (doc.items || []).filter((it) => !queue.some((q) => q.item.id === it.id));
        if (!items.length) continue;
        const item = items[Math.floor(Math.random() * items.length)];
        if (queue.some((q) => q.type === pick.t && queue[queue.length - 1] && queue[queue.length - 1].type === pick.t)) continue;
        queue.push({ type: pick.t, item, level: item.level });
      }
      if (!queue.length) { toast("No work content at this level yet"); return; }
      v2Queue = queue; v2QueueIndex = 0;
      location.hash = "/run";
    } }, "Start a work session")));
  const list = el("div", { class: "stack-sm" });
  for (const p of pool) {
    list.append(el("div", { class: "row-between small" }, el("span", {}, V2_LABEL[p.t] || p.t), el("span", { class: "muted" }, p.rows.length + " files")));
  }
  root.append(el("div", { class: "card stack" }, sectionTitle("What it draws from"), list));
}

/* ---------- monthly before / after ---------- */
var V2_CHECK_PROMPT = "Talk for one minute about your work: what you do, who you deal with, and one problem you solved this month. Do not read anything.";
async function v2VoiceCheck(root) {
  const store = (await db.get("meta", "voiceChecks")) || { k: "voiceChecks", v: [] };
  const last = store.v.length ? store.v[store.v.length - 1] : null;
  root.innerHTML = "";
  let rec = null, started = 0;
  const out = el("div", { class: "stack-sm" });
  const btn = el("button", { class: "btn primary", type: "button" }, "Record one minute");
  btn.addEventListener("click", () => {
    if (!sttAvailable()) { toast("Speech recognition is not available here"); return; }
    if (rec) { finish(); return; }
    rec = new Recognizer({ lang: "en-US" });
    rec.start();
    started = now();
    btn.textContent = "Stop and save";
    setTimeout(() => { if (rec) finish(); }, 62000);
  });
  async function finish() {
    const ms = now() - started;
    const text = rec && rec.text ? rec.text() : "";
    if (rec) { rec.stop(); rec = null; }
    btn.textContent = "Record again";
    const m = speakingMetrics(text, ms);
    const entry = { ts: now(), month: new Date().toISOString().slice(0, 7), transcript: text,
                    words: m.words, wpm: m.wpm, seconds: Math.round(ms / 1000), arabic: m.arabicWords.length };
    store.v.push(entry);
    store.v = store.v.slice(-24);
    await db.put("meta", store);
    out.innerHTML = "";
    out.append(el("div", { class: "small" }, "Saved: " + entry.words + " words in " + entry.seconds + " seconds, " + entry.wpm + " wpm, " + entry.arabic + " Arabic words."));
    if (last) out.append(el("div", { class: "small muted" }, "Last time (" + last.month + "): " + last.words + " words, " + last.wpm + " wpm."));
  }
  root.append(el("div", { class: "card stack" },
    el("div", { class: "section-label" }, "Before and after"),
    el("h1", { style: "font-size:1.2rem" }, "The same question every month"),
    el("div", { class: "quote" }, V2_CHECK_PROMPT),
    btn, out,
    el("div", { class: "stack-sm" }, ...store.v.slice().reverse().map((v) => el("div", { class: "row-between small" },
      el("span", {}, v.month), el("span", { class: "muted" }, v.words + " words \u00b7 " + v.wpm + " wpm"))))));
}

/* ---------- detailed writing feedback ---------- */
function v2WritingFeedback(text, item) {
  const a = analyze(text);
  const reasons = {
    "Write I with a capital letter.": "English writes the pronoun I in capitals, always.",
    "Apostrophe missing in a contraction.": "A missing apostrophe changes the word: dont \u2192 don't.",
    "Write a lot as two words.": "a lot is two words; alot is not a word.",
    "more better: use better.": "One comparative only: better, not more better.",
    "discuss about: use discuss.": "discuss takes no preposition: discuss the plan.",
    "depends of: use depends on.": "The verb is depend on.",
    "These nouns have no plural form.": "information, advice and equipment are uncountable.",
    "Third person singular needs -s: he goes.": "With he, she, it the verb takes -s in the present.",
    "I am agree: use I agree.": "agree is a verb, not an adjective.",
    "go home takes no to.": "go home, go there, go abroad: no to.",
    "A word is repeated twice.": "A repeated word is usually a typing slip.",
    "No space before a comma or a full stop.": "Punctuation sticks to the word before it.",
    "Double space: keep one.": "One space between words.",
    "This is short for the task. Add one more idea.": "The task asks for a little more."
  };
  const rows = a.issues.map((is) => {
    const reason = reasons[is.message] || "";
    let fixed = "";
    if (is.message.startsWith("A sentence starts with a small letter")) {
      fixed = is.message.replace("A sentence starts with a small letter: ", "");
      fixed = fixed.charAt(0).toUpperCase() + fixed.slice(1);
    }
    return { message: is.message, reason, fixed };
  });
  const focus = rows.length ? rows[0].message : "Nothing systematic; read it once aloud before you send it.";
  return { words: a.words, sentences: a.sentences, rows, focus };
}
