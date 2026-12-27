/* Renderers for every activity type. One contract: each renderer fills the
   screen, records what happened, and calls done({correct,total,minutes}). */
var V2_LABEL = {
  reading: "Reading", cloze: "Gap the text", dictation: "Dictation", shadow: "Shadowing",
  lcloze: "Audio gap", listening: "Listening", speak: "Speaking", roleplay: "Roleplay",
  writing: "Writing", vocab: "Words", vgap: "Word in context", chunk: "Chunks",
  chunkgap: "Chunk gap", colloc: "Collocation", grammar: "Grammar", errorfix: "Fix it",
  order: "Word order"
};

function v2Norm(s) {
  return String(s || "").toLowerCase().replace(/[\u2018\u2019]/g, "'").replace(/[^a-z0-9' ]/g, " ").replace(/\s+/g, " ").trim();
}
function v2Words(s) { const n = v2Norm(s); return n ? n.split(" ") : []; }
function v2Score(target, typed) {
  const a = v2Words(target), b = v2Words(typed);
  if (!a.length) return { ratio: 0, marks: [] };
  const marks = a.map((w, i) => ({ w, ok: b[i] === w }));
  const hit = marks.filter((m) => m.ok).length;
  return { ratio: hit / a.length, marks };
}
function v2Pills(item, extra) {
  return el("div", { class: "row wrap", style: "gap:6px" },
    el("span", { class: "pill pill-accent" }, item.level || ""),
    item.topic ? el("span", { class: "chip" }, item.topic) : null,
    (V2_LABEL[item.type] || item.type) ? el("span", { class: "chip" }, V2_LABEL[item.type] || item.type) : el("span", { class: "chip" }, "Word"),
    extra || null);
}
function v2Card(...kids) { return el("div", { class: "card stack" }, ...kids); }
function v2Play(text, { rate = 0.92, label = "Play", slow = false } = {}) {
  const b = el("button", { class: "btn primary sm", type: "button" }, (slow ? "Slow \u00b7 " : "") + label);
  b.addEventListener("click", () => { if (typeof speak === "function") speak(text, { rate }); });
  return b;
}
function v2Done(root, { correct, total, minutes = 1, skill, itemId, itemType, level, topic, tags = [], onDone, extra = null }) {
  if (skill && itemId) {
    recordAttempt({ skill, itemId, itemType: itemType || "v2", level, topic, correct: total ? correct / total >= 0.6 : false, tags, ms: minutes * 60000 }).catch(() => {});
  }
  if (skill) recordEvent({ skill, kind: "activity", durationMs: minutes * 60000, items: total, correct, level, topic, tags }).catch(() => {});
  root.innerHTML = "";
  const pct = total ? Math.round((correct / total) * 100) : 0;
  root.append(el("div", { class: "card stack center" },
    el("div", { class: "section-label" }, "Done"),
    el("h2", {}, total ? correct + " / " + total : "Saved"),
    el("p", { class: "muted" }, total ? pct + "% on this one. Saved to your progress." : "Saved to your progress."),
    extra,
    el("button", { class: "btn primary", type: "button", onclick: () => onDone && onDone({ correct, total }) }, "Continue")));
}
function v2McqBlock({ q, options, answer, explain, onAnswer, prefix = null }) {
  let answered = false;
  const wrap = el("div", { class: "stack" });
  const explainBox = el("div", { class: "card flat tight stack-sm", hidden: true });
  const btns = [];
  const list = el("div", { class: "stack-sm" }, ...options.map((o, i) => {
    const b = el("button", { class: "opt", type: "button" }, el("span", { class: "k" }, String.fromCharCode(65 + i)), el("span", { class: "grow" }, o));
    b.addEventListener("click", () => choose(i));
    btns.push(b);
    return b;
  }));
  function choose(i) {
    if (answered) return;
    answered = true;
    const ok = i === answer;
    btns.forEach((b, k) => { b.dataset.state = k === answer ? "correct" : k === i ? "wrong" : "dim"; });
    explainBox.hidden = false;
    explainBox.append(
      el("div", { class: "small " + (ok ? "good" : "bad"), style: "font-weight:650" },
        ok ? "\u2713 Correct" : "\u2715 The answer is \u201c" + options[answer] + "\u201d"),
      explain ? el("div", { class: "small muted" }, explain) : null);
    onAnswer && onAnswer(ok);
  }
  for (const kid of [prefix, q ? el("h3", { style: "font-size:1.1rem;line-height:1.4" }, q) : null, list, explainBox]) {
    if (kid) wrap.append(kid);
  }
  return wrap;
}

/* ---------- reading ---------- */
async function v2Reading(root, item, done) {
  const started = now();
  const dict = await cx2.dict().catch(() => new Map());
  const glossed = new Map((item.glossary || []).map((g) => [g.w.toLowerCase(), g]));
  const body = el("div", { class: "passage" });
  for (const para of String(item.text || "").split(/\n{2,}/)) {
    body.append(el("p", {}, ...para.split(/(\s+)/).map((tok) => {
      if (/^\s+$/.test(tok)) return document.createTextNode(tok);
      const clean = tok.toLowerCase().replace(/[^a-z'\-]/g, "");
      const g = glossed.get(clean) || dict.get(clean);
      if (!g) return document.createTextNode(tok);
      const s = el("span", { class: "w", role: "button", tabindex: "0" }, tok);
      s.addEventListener("click", () => {
        sheet(el("div", { class: "stack" },
          el("h3", {}, tok.replace(/[^A-Za-z'\-]/g, "")),
          g.ar ? el("div", { class: "small" }, el("span", { class: "muted" }, "Arabic: "), g.ar) : null,
          g.ctx ? el("div", { class: "small muted" }, "\u201c" + g.ctx + "\u201d") : (g.def ? el("div", { class: "small muted" }, g.def) : null),
          el("button", { class: "btn primary sm", type: "button", onclick: async () => {
            await addWord({ word: tok.replace(/[^A-Za-z'\-]/g, ""), pos: g.pos || "", level: item.level, ar: g.ar || "", def: g.def || "", example: g.example || "" }, "reading:" + item.id);
            toast("Added to My Words");
          } }, "Add to My Words")));
      });
      return s;
    })));
  }
  root.innerHTML = "";
  root.append(v2Card(v2Pills(item, el("span", { class: "tiny faint" }, "\u2248" + (item.minutes || 2) + " min")),
    el("h2", { style: "font-size:1.25rem" }, item.title || "Reading"), body,
    el("div", { class: "tiny faint" }, "Tap an underlined word for its meaning.")));
  let correct = 0;
  const qs = item.questions || [];
  const holder = el("div", { class: "card stack" });
  root.append(holder);
  for (let i = 0; i < qs.length; i++) {
    const q = qs[i];
    holder.innerHTML = "";
    holder.append(el("div", { class: "tiny faint" }, "Question " + (i + 1) + " of " + qs.length));
    await new Promise((resolve) => {
      holder.append(v2McqBlock({ q: q.q, options: q.options, answer: q.answer, explain: q.explain,
        onAnswer: (good) => { if (good) correct += 1; setTimeout(resolve, 500); } }));
    });
  }
  holder.innerHTML = "";
  await saveResult({ skill: "reading", contentId: item.id, level: item.level, topic: item.topic, answers: [], score: correct, total: qs.length, timeMs: now() - started });
  done({ correct, total: qs.length, minutes: item.minutes || 2, skill: "reading", itemId: item.id, itemType: "reading", level: item.level, topic: item.topic, tags: ["reading"] });
}

/* ---------- cloze ---------- */
async function v2Cloze(root, item, done) {
  root.innerHTML = "";
  let answered = 0, correct = 0;
  const parts = String(item.text || "").split("_____");
  const wrap = el("div", { class: "passage" });
  const slots = [];
  parts.forEach((p, i) => {
    wrap.append(document.createTextNode(p));
    if (i < parts.length - 1) {
      const blank = item.blanks[i] || { options: ["", "", "", ""], answerIndex: 0, answer: "" };
      const holder = el("span", { class: "cloze-slot" });
      const label = el("button", { class: "cloze-btn", type: "button" }, "choose");
      holder.append(label);
      label.addEventListener("click", () => {
        if (holder.dataset.done) return;
        sheet(el("div", { class: "stack" },
          el("div", { class: "section-label" }, "Which word belongs here?"),
          el("div", { class: "stack-sm" }, ...blank.options.map((o, k) => {
            const b = el("button", { class: "opt", type: "button" }, el("span", { class: "grow" }, o));
            b.addEventListener("click", () => {
              const ok = k === blank.answerIndex;
              holder.dataset.done = "1";
              label.textContent = o;
              label.dataset.state = ok ? "correct" : "wrong";
              if (!ok) label.title = "Correct: " + blank.options[blank.answerIndex];
              answered += 1;
              if (ok) correct += 1;
              document.querySelectorAll(".sheet-backdrop").forEach((n) => n.remove());
              recordAttempt({ skill: "reading", itemId: item.id + ":" + i, itemType: "cloze", level: item.level, topic: item.topic, correct: ok, tags: ["cloze"] }).catch(() => {});
              if (answered === item.blanks.length) {
                root.append(el("button", { class: "btn primary", type: "button", onclick: () => done({ correct, total: item.blanks.length, minutes: item.minutes || 3, skill: "reading", itemId: item.id, itemType: "cloze", level: item.level, topic: item.topic, tags: ["cloze"] }) }, "Finish"));
              }
            });
            return b;
          }))));
      });
      slots.push({ holder, blank });
      wrap.append(holder);
    }
  });
  root.append(v2Card(v2Pills(item), el("h2", { style: "font-size:1.2rem" }, item.title || "Complete the text"), wrap,
    el("div", { class: "tiny faint" }, "Use the rest of the paragraph to choose. The whole text is the clue.")));
}

/* ---------- dictation ---------- */
async function v2Dictation(root, item, done) {
  root.innerHTML = "";
  const input = el("textarea", { class: "field", rows: "3", placeholder: "Type exactly what you hear", spellcheck: "false" });
  const feedback = el("div", { class: "stack-sm" });
  let tries = 0;
  const check = el("button", { class: "btn primary", type: "button" }, "Check");
  check.addEventListener("click", () => {
    tries += 1;
    const { ratio, marks } = v2Score(item.text, input.value);
    feedback.innerHTML = "";
    feedback.append(el("div", { class: "small " + (ratio >= 0.9 ? "good" : ratio >= 0.6 ? "warn" : "bad") },
      Math.round(ratio * 100) + "% of the words match"));
    feedback.append(el("div", { class: "dict-line" }, ...marks.map((m) => el("span", { class: m.ok ? "ok" : "miss" }, m.w + " "))));
    if (ratio < 0.9) {
      const line = el("div", { class: "small" }, el("span", { class: "muted" }, "The line: "));
      line.append(v2Wrap(item.text, item.text, item.level));
      feedback.append(line);
      if (tries < 2) feedback.append(el("div", { class: "tiny faint" }, "Play it again and try once more."));
    } else {
      feedback.append(el("button", { class: "btn primary sm", type: "button", onclick: () => done({ correct: 1, total: 1, minutes: 1, skill: "listening", itemId: item.id, itemType: "dictation", level: item.level, topic: item.topic, tags: ["dictation"] }) }, "Continue"));
    }
  });
  root.append(v2Card(v2Pills(item),
    el("div", { class: "row wrap", style: "gap:8px" }, v2Play(item.text), v2Play(item.text, { rate: 0.6, slow: true, label: "Play" })),
    el("div", { class: "small muted" }, "Listen once, then type it. Spelling counts."),
    input, check, feedback));
}

/* ---------- shadowing ---------- */
async function v2Shadow(root, item, done) {
  root.innerHTML = "";
  const heard = el("div", { class: "card flat tight small muted" }, "Nothing recorded yet.");
  const verdict = el("div", { class: "stack-sm" });
  const marks = el("div", { class: "stack-sm" });
  let ratio = 0, rec = null;
  const btn = el("button", { class: "btn primary", type: "button" }, "Record");
  btn.addEventListener("click", async () => {
    if (!sttAvailable()) { toast("Speech recognition is not available in this browser"); verdict.innerHTML = ""; verdict.append(el("div", { class: "small muted" }, "No microphone here. Read the line aloud twice, then continue."), el("button", { class: "btn primary sm", type: "button", onclick: () => done({ correct: 0, total: 0, minutes: 1, skill: "listening", itemId: item.id, itemType: "shadow", level: item.level, topic: item.topic, tags: ["shadowing"] }) }, "Continue")); return; }
    if (rec) { rec.stop(); btn.textContent = "Record"; return; }
    try {
      const r = new Recognizer({ lang: "en-US", onFinal: () => {} });
      r.start();
      rec = r;
      btn.textContent = "Stop";
      setTimeout(() => { if (rec) { rec.stop(); rec = null; btn.textContent = "Record"; } }, Math.max(6000, (item.words || 8) * 900));
    } catch (e) { toast("Microphone not available"); }
  });
  root.append(v2Card(v2Pills(item),
    el("div", { class: "small muted" }, item.tip || "Copy the rhythm, not only the words."),
    el("div", { class: "quote" }, item.text),
    el("div", { class: "row wrap", style: "gap:8px" }, v2Play(item.text), btn),
    heard, marks,
    el("button", { class: "btn sm", type: "button", onclick: () => {
      const said = rec && rec.text ? rec.text() : "";
      const sc = v2Score(item.text, said || " ");
      ratio = sc.ratio;
      marks.innerHTML = "";
      marks.append(v2WordMarks(item.text, said || ""));
      heard.textContent = said ? "I heard: " + said : "I did not catch it. Try again, closer to the microphone.";
      verdict.innerHTML = "";
      verdict.append(el("div", { class: "small " + (ratio >= 0.75 ? "good" : "warn") }, Math.round(ratio * 100) + "% of the line came back"));
      verdict.append(el("div", { class: "tiny faint" }, ratio >= 0.75 ? "Good. Say it once more at full speed." : "Play it again, then say it with the same rhythm."));
      verdict.append(el("button", { class: "btn " + (ratio >= 0.75 ? "primary " : "ghost ") + "sm", type: "button", onclick: () => done({ correct: ratio >= 0.75 ? 1 : 0, total: 1, minutes: 1, skill: "listening", itemId: item.id, itemType: "shadow", level: item.level, topic: item.topic, tags: ["shadowing"] }) }, ratio >= 0.75 ? "Continue" : "Continue without a score"));
    } }, "Check what I said"),
    verdict));
}

/* ---------- audio gap ---------- */
async function v2Lcloze(root, item, done) {
  root.innerHTML = "";
  root.append(v2Card(v2Pills(item), v2Play(item.audio || item.text),
    el("div", { class: "small muted" }, "One word is missing. Listen, then choose it."),
    el("div", { class: "quote" }, item.text)));
  root.append(v2Card(v2McqBlock({ q: "Which word is missing?", options: item.options, answer: item.answer,
    explain: "The line: " + (item.audio || ""),
    onAnswer: (ok) => done({ correct: ok ? 1 : 0, total: 1, minutes: 1, skill: "listening", itemId: item.id, itemType: "lcloze", level: item.level, topic: item.topic, tags: ["listening-cloze"] }) })));
}

/* ---------- listening dialogue ---------- */
async function v2Listening(root, item, done) {
  root.innerHTML = "";
  const lines = item.lines || [];
  let idx = 0, playing = false;
  const status = el("div", { class: "small muted" }, "Ready.");
  const btn = el("button", { class: "btn primary", type: "button" }, "Play conversation");
  btn.addEventListener("click", () => {
    if (playing) { if (typeof stop === "function") stop(); playing = false; btn.textContent = "Play conversation"; return; }
    playing = true; btn.textContent = "Stop"; idx = 0;
    const next = () => {
      if (!playing || idx >= lines.length) { playing = false; btn.textContent = "Play conversation"; status.textContent = "Finished."; return; }
      const l = lines[idx++];
      status.textContent = (l.who || "") + " \u00b7 " + idx + "/" + lines.length;
      speak(l.text, { rate: 0.95, onEnd: () => setTimeout(next, 220) });
    };
    next();
  });
  const transcript = el("details", { class: "card flat tight" },
    el("summary", { class: "small muted" }, "Show the transcript (tap a word to save it)"));
  for (const l of lines) {
    const row = el("div", { class: "ln" }, el("div", { class: "who" }, l.who || ""));
    row.append(v2Wrap(l.text, l.text, item.level));
    transcript.append(row);
  }
  const noVoice = !(window.speechSynthesis && typeof speak === "function");
  if (noVoice) transcript.open = true;
  root.append(v2Card(v2Pills(item, el("span", { class: "tiny faint" }, "\u2248" + (item.minutes || 2) + " min")),
    el("h2", { style: "font-size:1.2rem" }, item.title || "Listening"), btn, status,
    noVoice ? el("div", { class: "small muted" }, "This browser has no speech voice, so the transcript is open. Read it and answer.") : null,
    transcript));
  let correct = 0;
  const qs = item.questions || [];
  for (let i = 0; i < qs.length; i++) {
    const q = qs[i];
    await new Promise((resolve) => {
      const holder = el("div", { class: "card stack" });
      holder.append(el("div", { class: "tiny faint" }, "Question " + (i + 1) + " of " + qs.length));
      holder.append(v2McqBlock({ q: q.q, options: q.options, answer: q.answer, explain: q.explain,
        onAnswer: (ok) => { if (ok) correct += 1; setTimeout(resolve, 700); } }));
      root.append(holder);
      holder.scrollIntoView({ behavior: "smooth", block: "nearest" });
    });
  }
  done({ correct, total: qs.length, minutes: item.minutes || 2, skill: "listening", itemId: item.id, itemType: "listening", level: item.level, topic: item.topic, tags: ["listening"] });
}

/* ---------- speaking ---------- */
async function v2Speak(root, item, done) {
  root.innerHTML = "";
  const box = el("div", { class: "card flat tight stack-sm" });
  const metricsBox = el("div", { class: "grid grid-3 stats" });
  const target = item.seconds || 45;
  let rec = null, startedAt = 0;
  const btn = el("button", { class: "btn primary", type: "button" }, "Start speaking (" + target + "s)");
  const finish = el("button", { class: "btn sm", type: "button", hidden: true }, "Stop and see numbers");
  function stopIt() {
    const ms = now() - startedAt;
    const text = rec && rec.text ? rec.text() : "";
    if (rec) { rec.stop(); rec = null; }
    btn.hidden = false; finish.hidden = true; btn.textContent = "Speak again";
    const m = speakingMetrics(text, ms);
    metricsBox.innerHTML = "";
    metricsBox.append(statTile("Seconds", String(Math.round(ms / 1000)), target + "s target"),
      statTile("Words", String(m.words), m.wpm + " wpm"),
      statTile("Arabic words", String(m.arabicWords.length), m.fillers ? m.fillers + " fillers" : "no fillers"));
    box.innerHTML = "";
    box.append(el("div", { class: "small muted" }, text ? "You said: \u201c" + text + "\u201d" : "I could not hear words. Check the microphone, then try again."));
    if (item.model) box.append(el("div", { class: "stack-sm" }, el("div", { class: "section-label" }, "Model answer"), el("div", { class: "small" }, item.model)));
    box.append(el("button", { class: "btn primary sm", type: "button", onclick: () => done({ correct: m.words >= 15 ? 1 : 0, total: 1, minutes: Math.max(1, Math.round(ms / 60000)), skill: "speaking", itemId: item.id, itemType: "speak", level: item.level, topic: item.topic, tags: ["speaking"] }) }, "Save and continue"));
  }
  btn.addEventListener("click", () => {
    if (!sttAvailable()) { toast("Speech recognition is not available in this browser"); verdict.innerHTML = ""; verdict.append(el("div", { class: "small muted" }, "No microphone here. Read the line aloud twice, then continue."), el("button", { class: "btn primary sm", type: "button", onclick: () => done({ correct: 0, total: 0, minutes: 1, skill: "listening", itemId: item.id, itemType: "shadow", level: item.level, topic: item.topic, tags: ["shadowing"] }) }, "Continue")); return; }
    try {
      rec = new Recognizer({ lang: "en-US", onFinal: () => {} });
      rec.start();
      startedAt = now();
      btn.hidden = true; finish.hidden = false;
      setTimeout(() => { if (rec) stopIt(); }, target * 1000);
    } catch (e) { toast("Microphone not available"); btn.hidden = false; finish.hidden = true; }
  });
  finish.addEventListener("click", stopIt);
  root.append(v2Card(v2Pills(item, el("span", { class: "tiny faint" }, target + " seconds")),
    el("h2", { style: "font-size:1.15rem" }, item.title || "Speak"),
    el("div", { class: "quote" }, item.prompt),
    item.ar ? el("div", { class: "small muted", dir: "rtl" }, item.ar) : null,
    item.hints && item.hints.length ? el("div", { class: "tiny faint" }, item.hints.join(" \u00b7 ")) : null,
    el("div", { class: "row wrap", style: "gap:8px" }, btn, finish,
      el("button", { class: "btn sm ghost", type: "button", onclick: () => done({ correct: 0, total: 0, minutes: 1, skill: "speaking", itemId: item.id, itemType: "speak", level: item.level, topic: item.topic, tags: ["speaking"] }) }, "Skip for now"))));
  root.append(el("div", { class: "stack" }, metricsBox, box));
}

/* ---------- roleplay ---------- */
async function v2Roleplay(root, item, done) {
  root.innerHTML = "";
  root.append(v2Card(v2Pills(item), el("h2", { style: "font-size:1.15rem" }, item.title || "Roleplay"),
    el("div", { class: "small muted" }, item.situation || ""),
    el("div", { class: "quote" }, "\u201c" + (item.line || "") + "\u201d"),
    v2Play(item.line || "")));
  root.append(v2Card(v2McqBlock({ q: "What do you say?", options: item.options, answer: item.answer, explain: item.explain,
    onAnswer: (ok) => {
      const model = el("div", { class: "card flat tight stack-sm" },
        el("div", { class: "section-label" }, "Model reply"),
        el("div", { class: "small" }, item.model || ""),
        v2Play(item.model || ""),
        el("button", { class: "btn primary sm", type: "button", onclick: () => done({ correct: ok ? 1 : 0, total: 1, minutes: 1, skill: "speaking", itemId: item.id, itemType: "roleplay", level: item.level, topic: item.topic, tags: ["roleplay"] }) }, "Continue"));
      root.append(model);
      model.scrollIntoView({ behavior: "smooth", block: "nearest" });
    } })));
}

/* ---------- writing ---------- */
async function v2Writing(root, item, done) {
  root.innerHTML = "";
  const ta = el("textarea", { class: "field", rows: "7", placeholder: "Write here. " + (item.minWords || 60) + "-" + (item.maxWords || 120) + " words." });
  const count = el("div", { class: "tiny faint" }, "0 words");
  const out = el("div", { class: "stack-sm" });
  const checks = (item.checklist || []).map((c) => {
    const box = el("input", { type: "checkbox" });
    return { c, box, row: el("label", { class: "row small", style: "gap:8px;align-items:flex-start" }, box, el("span", { class: "grow" }, c)) };
  });
  ta.addEventListener("input", () => {
    const n = ta.value.trim() ? ta.value.trim().split(/\s+/).length : 0;
    count.textContent = n + " words" + (item.minWords && n < item.minWords ? " \u00b7 " + (item.minWords - n) + " to go" : "");
  });
  const check = el("button", { class: "btn primary", type: "button" }, "Check my writing");
  check.addEventListener("click", () => {
    const text = ta.value.trim();
    const n = text ? text.split(/\s+/).length : 0;
    const a = analyze(text, {});
    out.innerHTML = "";
    out.append(el("div", { class: "row wrap", style: "gap:6px" },
      el("span", { class: "chip" }, n + " words"),
      el("span", { class: "chip" }, (a.issues || []).length + " points to fix"),
      item.minWords && n < item.minWords ? el("span", { class: "chip warn" }, "a little short") : null));
    const fb = v2WritingFeedback(text, item);
    if (fb.rows.length) {
      out.append(el("div", { class: "stack-sm" }, ...fb.rows.slice(0, 8).map((r) => el("div", { class: "card flat tight stack-sm" },
        el("div", { class: "small bad" }, "\u2022 " + r.message),
        r.reason ? el("div", { class: "tiny muted" }, "Why: " + r.reason) : null,
        r.fixed ? el("div", { class: "tiny good" }, "Fix: " + r.fixed) : null))));
      out.append(el("div", { class: "card flat tight" }, el("div", { class: "section-label" }, "Focus on one thing"), el("div", { class: "small" }, fb.focus)));
    } else {
      out.append(el("div", { class: "small good" }, "No rule-based issue found. Read it once aloud before you finish."));
    }
    if (item.model) {
      out.append(el("div", { class: "card flat tight stack-sm" },
        el("div", { class: "section-label" }, "Model answer"),
        el("div", { class: "small", style: "white-space:pre-wrap" }, item.model)));
    }
    out.append(el("button", { class: "btn primary sm", type: "button", onclick: () => done({
      correct: n >= (item.minWords || 40) && (a.issues || []).length <= 3 ? 1 : 0, total: 1,
      minutes: item.minutes || 8, skill: "writing", itemId: item.id, itemType: "writing",
      level: item.level, topic: item.topic, tags: ["writing"] }) }, "Save and continue"));
  });
  root.append(v2Card(v2Pills(item, item.kind ? el("span", { class: "chip" }, item.kind) : null),
    el("h2", { style: "font-size:1.15rem" }, item.title || "Writing"),
    el("div", { class: "small" }, item.prompt),
    item.ar ? el("div", { class: "small muted", dir: "rtl" }, item.ar) : null,
    item.text ? el("details", { class: "card flat tight" }, el("summary", { class: "small muted" }, "Show the text to write about"), el("div", { class: "small", style: "margin-top:8px" }, item.text)) : null,
    ta, count,
    el("div", { class: "stack-sm" }, el("div", { class: "section-label" }, "Before you finish"), ...checks.map((c) => c.row)),
    check, out));
}

/* ---------- vocabulary ---------- */
async function v2Vocab(root, item, done) {
  root.innerHTML = "";
  const word = item.word || item;
  const meaning = el("div", { class: "stack-sm", style: "display:none" },
    el("div", { class: "small" }, el("span", { class: "muted" }, "Arabic: "), item.ar || "\u2014"),
    el("div", { class: "small" }, el("span", { class: "muted" }, "Meaning: "), item.def || "\u2014"),
    item.example ? el("div", { class: "small muted" }, "\u201c" + item.example + "\u201d") : null,
    v2Play(word));
  const grade = el("div", { class: "row wrap", style: "gap:6px;display:none" });
  [["Again", 1], ["Hard", 3], ["Good", 4], ["Easy", 5]].forEach(([label, g]) => {
    grade.append(el("button", { class: "btn sm", type: "button", onclick: async () => {
      const known = (await allWords()).find((w) => w.word.toLowerCase() === word.toLowerCase());
      if (known) await gradeWord(known.id, g);
      else await addWord({ word, pos: item.pos || "", level: item.level, ar: item.ar || "", def: item.def || "", example: item.example || "" }, "v2");
      done({ correct: g >= 3 ? 1 : 0, total: 1, minutes: 1, skill: "vocabulary", itemId: item.id || word, itemType: "vocab", level: item.level, topic: item.topic, tags: ["vocab"] });
    } }, label));
  });
  const reveal = el("button", { class: "btn primary", type: "button" }, "Show the meaning");
  reveal.addEventListener("click", () => { meaning.style.display = ""; grade.style.display = ""; reveal.style.display = "none"; });
  root.append(v2Card(v2Pills(item), el("div", { class: "center stack" },
    el("div", { class: "section-label" }, "Word"),
    el("h1", { style: "font-size:2rem" }, word),
    item.pos ? el("div", { class: "tiny faint" }, item.pos) : null),
    reveal, meaning, grade));
}

/* ---------- word in context ---------- */
async function v2Vgap(root, item, done) {
  root.innerHTML = "";
  root.append(v2Card(v2Pills(item), el("div", { class: "quote" }, item.text)));
  root.append(v2Card(v2McqBlock({ q: "Which word fits?", options: item.options, answer: item.answerIndex != null ? item.answerIndex : item.options.indexOf(item.answer),
    explain: item.ar ? item.answer + " \u2014 " + item.ar : item.def,
    onAnswer: (ok) => done({ correct: ok ? 1 : 0, total: 1, minutes: 1, skill: "vocabulary", itemId: item.id, itemType: "vgap", level: item.level, topic: item.topic, tags: ["vocab-context"] }) })));
}

/* ---------- chunk ---------- */
async function v2Chunk(root, item, done) {
  root.innerHTML = "";
  const box = el("div", { class: "stack-sm" });
  const grade = el("div", { class: "row wrap", style: "gap:6px;display:none" });
  [["Again", 1], ["Hard", 3], ["Good", 4], ["Easy", 5]].forEach(([label, g]) => {
    grade.append(el("button", { class: "btn sm", type: "button", onclick: async () => {
      await addChunkCard(item);
      const card = await db.get("chunks", "ch_" + item.id);
      if (card) await gradeChunk(card.id, g);
      done({ correct: g >= 3 ? 1 : 0, total: 1, minutes: 2, skill: "vocabulary", itemId: item.id, itemType: "chunk", level: item.level, topic: item.topic, tags: ["chunk"] });
    } }, label));
  });
  const reveal = el("button", { class: "btn primary", type: "button" }, "Show the meaning and use it");
  reveal.addEventListener("click", () => {
    box.hidden = false; grade.hidden = false; reveal.hidden = true;
    box.append(el("div", { class: "small" }, el("span", { class: "muted" }, "Arabic: "), item.ar || "\u2014"),
      el("div", { class: "small" }, el("span", { class: "muted" }, "Use: "), item.meaning || ""),
      el("div", { class: "quote" }, v2Wrap(item.example || "", item.example || "", item.level)),
      v2Play(item.chunk),
      el("div", { class: "tiny faint" }, item.say || "Say it in a sentence about your own work or day."));
  });
  root.append(v2Card(v2Pills(item), el("div", { class: "center stack" },
    el("div", { class: "section-label" }, "Chunk"),
    el("h2", { style: "font-size:1.4rem" }, item.chunk)), reveal, box, grade));
}

/* ---------- chunk gap ---------- */
async function v2ChunkGap(root, item, done) {
  root.innerHTML = "";
  const input = el("input", { class: "field", type: "text", placeholder: "Type the missing word", autocapitalize: "none", spellcheck: "false" });
  const out = el("div", { class: "stack-sm" });
  const check = el("button", { class: "btn primary", type: "button" }, "Check");
  check.addEventListener("click", () => {
    const ok = v2Norm(input.value) === v2Norm(item.answer);
    out.innerHTML = "";
    out.append(el("div", { class: "small " + (ok ? "good" : "bad") }, ok ? "\u2713 " + item.answer : "The word is \u201c" + item.answer + "\u201d"));
    out.append(el("div", { class: "small muted" }, item.example || ""));
    out.append(el("button", { class: "btn primary sm", type: "button", onclick: () => done({ correct: ok ? 1 : 0, total: 1, minutes: 1, skill: "vocabulary", itemId: item.id, itemType: "chunkgap", level: item.level, topic: item.topic, tags: ["chunk"] }) }, "Continue"));
  });
  root.append(v2Card(v2Pills(item), el("div", { class: "small muted" }, item.chunk + (item.ar ? " \u00b7 " + item.ar : "")),
    el("div", { class: "quote" }, item.text), input, check, out));
}

/* ---------- collocation / grammar ---------- */
async function v2McqOnly(root, item, done, { q, skill, tags }) {
  root.innerHTML = "";
  root.append(v2Card(v2Pills(item), v2McqBlock({ q, options: item.options, answer: item.answer, explain: item.explain,
    onAnswer: (ok) => done({ correct: ok ? 1 : 0, total: 1, minutes: 1, skill, itemId: item.id, itemType: item.type, level: item.level, topic: item.topic, tags }) })));
}

/* ---------- error fix ---------- */
async function v2ErrorFix(root, item, done) {
  root.innerHTML = "";
  const input = el("textarea", { class: "field", rows: "2", spellcheck: "false", placeholder: "Write the sentence correctly" });
  const out = el("div", { class: "stack-sm" });
  const check = el("button", { class: "btn primary", type: "button" }, "Check");
  check.addEventListener("click", () => {
    const sc = v2Score(item.right, input.value);
    const ok = sc.ratio >= 0.85;
    out.innerHTML = "";
    out.append(el("div", { class: "small " + (ok ? "good" : "bad") }, ok ? "\u2713 Fixed" : "The correct sentence: " + item.right));
    if (item.explain) out.append(el("div", { class: "small muted" }, item.explain));
    out.append(el("button", { class: "btn primary sm", type: "button", onclick: () => done({ correct: ok ? 1 : 0, total: 1, minutes: 1, skill: "grammar", itemId: item.id, itemType: "errorfix", level: item.level, topic: item.topic, tags: item.tags || ["error-fix"] }) }, "Continue"));
  });
  root.append(v2Card(v2Pills(item), el("div", { class: "small muted" }, "One mistake. Write the sentence correctly."),
    el("div", { class: "quote" }, item.wrong), input, check, out));
}

/* ---------- word order ---------- */
async function v2Order(root, item, done) {
  root.innerHTML = "";
  const tokens = (item.tokens || []).slice();
  const bank = el("div", { class: "row wrap", style: "gap:6px" });
  const line = el("div", { class: "quote", style: "min-height:3rem" }, "");
  const picked = [];
  const shuffled = shuffle(tokens.slice());
  shuffled.forEach((t) => {
    const b = el("button", { class: "btn sm", type: "button" }, t);
    b.addEventListener("click", () => {
      if (b.dataset.used) return;
      b.dataset.used = "1";
      b.classList.add("dim");
      picked.push({ t, b });
      line.textContent = picked.map((p) => p.t).join(" ");
    });
    bank.append(b);
  });
  const undo = el("button", { class: "btn sm ghost", type: "button" }, "Undo");
  undo.addEventListener("click", () => {
    const last = picked.pop();
    if (last) { delete last.b.dataset.used; last.b.classList.remove("dim"); }
    line.textContent = picked.map((p) => p.t).join(" ");
  });
  const check = el("button", { class: "btn primary", type: "button" }, "Check");
  const out = el("div", { class: "stack-sm" });
  check.addEventListener("click", () => {
    const sc = v2Score(item.answer, line.textContent);
    const ok = sc.ratio >= 0.95;
    out.innerHTML = "";
    out.append(el("div", { class: "small " + (ok ? "good" : "bad") }, ok ? "\u2713 Correct order" : "The sentence: " + item.answer));
    out.append(el("button", { class: "btn primary sm", type: "button", onclick: () => done({ correct: ok ? 1 : 0, total: 1, minutes: 1, skill: "grammar", itemId: item.id, itemType: "order", level: item.level, topic: item.topic, tags: ["word-order"] }) }, "Continue"));
  });
  root.append(v2Card(v2Pills(item), el("div", { class: "small muted" }, "Put the words in the right order. First word: " + (item.hint || "\u2014")),
    line, bank, el("div", { class: "row", style: "gap:6px" }, undo, check), out));
}

/* ---------- dispatch ---------- */
async function v2Run(root, entry, onDone) {
  const item = entry.item || entry.card || {};
  const type = entry.type || item.type;
  const done = (res) => v2Done(root, Object.assign({ onDone }, res));
  switch (type) {
    case "reading": return v2Reading(root, item, done);
    case "cloze": return v2Cloze(root, item, done);
    case "dictation": return v2Dictation(root, item, done);
    case "shadow": return v2Shadow(root, item, done);
    case "lcloze": return v2Lcloze(root, item, done);
    case "listening": return v2Listening(root, item, done);
    case "speak": return v2Speak(root, item, done);
    case "roleplay": return v2Roleplay(root, item, done);
    case "roleplay_long": return v2RoleplayLong(root, item, done);
    case "conversation": return v2Conversation(root, item, done);
    case "writing": return v2Writing(root, item, done);
    case "vocab": return v2Vocab(root, item, done);
    case "vgap": return v2Vgap(root, item, done);
    case "chunk": return v2Chunk(root, item, done);
    case "chunkgap": return v2ChunkGap(root, item, done);
    case "colloc": return v2McqOnly(root, item, done, { q: item.q, skill: "vocabulary", tags: ["collocation"] });
    case "grammar": return v2McqOnly(root, item, done, { q: item.q, skill: "grammar", tags: item.tags || ["grammar"] });
    case "errorfix": return v2ErrorFix(root, item, done);
    case "order": return v2Order(root, item, done);
    default:
      root.append(el("div", { class: "card" }, el("h3", {}, "Unknown activity type"), el("p", { class: "muted" }, String(type))));
  }
}
