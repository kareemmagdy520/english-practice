/* Fluency conversation: 30+ turns, his own reply (voice or typed), a short model
   after each turn, and fluency numbers compared with the last run. */

function v2Fluency(text, ms, pauses) {
  const words = (text || "").match(/[A-Za-z']+/g) || [];
  const minutes = Math.max(ms / 60000, 1 / 60);
  return {
    words: words.length,
    seconds: Math.round(ms / 1000),
    wpm: Math.round(words.length / minutes),
    pauses: pauses || 0,
    arabic: (text || "").match(/[\u0600-\u06FF]+/g) || []
  };
}

async function v2Conversation(root, item, done) {
  const store = (await db.get("meta", "conversations")) || { k: "conversations", v: {} };
  const previous = store.v[item.id] || null;
  let turn = 0;
  const totals = { words: 0, seconds: 0, pauses: 0, chunkHits: 0, replies: 0 };
  root.innerHTML = "";
  const head = el("div", { class: "card stack" },
    el("div", { class: "row wrap", style: "gap:6px" },
      el("span", { class: "pill pill-accent" }, item.level),
      el("span", { class: "chip" }, item.topic),
      el("span", { class: "chip" }, item.turns.length + " turns")),
    el("h2", { style: "font-size:1.2rem" }, item.title),
    el("div", { class: "small muted" }, item.situation),
    previous ? el("div", { class: "tiny faint" }, "Last time: " + previous.wpm + " wpm, " + previous.pauses + " pauses, chunks used " + Math.round(previous.chunkRate * 100) + "%") : el("div", { class: "tiny faint" }, "First run: this becomes your baseline."));
  const holder = el("div", { class: "stack" });
  root.append(head, holder);

  const finish = async () => {
    const minutes = Math.max(1, Math.round(totals.seconds / 60));
    const wpm = totals.seconds ? Math.round(totals.words / (totals.seconds / 60)) : 0;
    const chunkRate = totals.replies ? totals.chunkHits / totals.replies : 0;
    store.v[item.id] = { ts: now(), wpm, pauses: totals.pauses, chunkRate, words: totals.words };
    await db.put("meta", store);
    holder.innerHTML = "";
    holder.append(el("div", { class: "card stack center" },
      el("div", { class: "section-label" }, "Conversation finished"),
      el("h1", {}, wpm + " wpm"),
      el("p", { class: "muted" }, totals.words + " words in " + Math.round(totals.seconds) + " seconds \u00b7 " + totals.pauses + " pauses \u00b7 chunks used in " + Math.round(totals.chunkRate * 100) + "% of replies"),
      previous ? el("p", { class: "small " + (wpm >= previous.wpm ? "good" : "warn") },
        wpm >= previous.wpm ? "Faster than last time (" + previous.wpm + " wpm)." : "Slower than last time (" + previous.wpm + " wpm).") : null,
      el("button", { class: "btn primary", type: "button", onclick: () => done({ correct: totals.chunkHits, total: totals.replies || 1, minutes, skill: "speaking", itemId: item.id, itemType: "conversation", level: item.level, topic: item.topic, tags: ["conversation", "fluency"] }) }, "Save and continue")));
  };

  const step = () => {
    if (turn >= item.turns.length) return finish();
    const t = item.turns[turn];
    holder.innerHTML = "";
    const box = el("div", { class: "card stack" });
    box.append(el("div", { class: "tiny faint" }, "Turn " + (turn + 1) + " of " + item.turns.length + " \u00b7 " + (t.level || item.level)));
    box.append(el("div", { class: "quote" }, "\u201c" + t.say + "\u201d"));
    box.append(el("div", { class: "row", style: "gap:6px" },
      el("button", { class: "btn sm ghost", type: "button", onclick: () => speak(t.say) }, "Hear it")));
    box.append(el("div", { class: "card flat tight stack-sm" },
      el("div", { class: "section-label" }, "Use this chunk"),
      el("div", { class: "small" }, t.chunk),
      el("button", { class: "btn sm ghost", type: "button", onclick: () => speak(t.chunk) }, "Hear the chunk")));
    const input = el("textarea", { class: "field", rows: "2", placeholder: "Type your reply, or record it" });
    const status = el("div", { class: "small muted" }, "");
    const out = el("div", { class: "stack-sm" });
    let rec = null, started = 0, lastFinal = 0, pauses = 0, heard = "";
    const recBtn = el("button", { class: "btn sm", type: "button" }, "Speak");
    const stopRec = () => {
      const ms = now() - started;
      heard = rec && rec.text ? rec.text() : "";
      if (rec) { rec.stop(); rec = null; }
      recBtn.textContent = "Speak again";
      status.textContent = heard ? "I heard: " + heard : "I did not catch words; type it or try again.";
      if (heard && !input.value) input.value = heard;
      return ms;
    };
    recBtn.addEventListener("click", () => {
      if (rec) { stopRec(); return; }
      if (!sttAvailable()) { toast("Speech recognition is not available here"); return; }
      try {
        rec = new Recognizer({ lang: "en-US", onFinal: () => { const t2 = now(); if (lastFinal && t2 - lastFinal > 2000) pauses += 1; lastFinal = t2; } });
        rec.start();
        started = now(); lastFinal = started;
        recBtn.textContent = "Stop";
        status.textContent = "Listening\u2026";
      } catch (e) { toast("Microphone not available"); }
    });
    const send = el("button", { class: "btn primary sm", type: "button" }, "Send reply");
    send.addEventListener("click", () => {
      const text = input.value.trim() || heard;
      const ms = started ? now() - started : Math.max(4000, text.split(/\s+/).length * 600);
      if (!text) { toast("Say or type something first"); return; }
      const f = v2Fluency(text, ms, pauses);
      const usedChunk = v2Norm(text).includes(v2Norm(t.chunk).slice(0, Math.min(12, v2Norm(t.chunk).length)));
      totals.words += f.words; totals.seconds += f.seconds; totals.pauses += f.pauses;
      totals.replies += 1; if (usedChunk) totals.chunkHits += 1;
      out.innerHTML = "";
      out.append(el("div", { class: "card flat tight stack-sm" },
        el("div", { class: "section-label" }, "Model reply (shorter and faster)"),
        el("div", { class: "small" }, t.model),
        el("button", { class: "btn sm ghost", type: "button", onclick: () => speak(t.model) }, "Hear the model"),
        el("div", { class: "row wrap", style: "gap:6px" },
          el("span", { class: "chip" }, f.words + " words"),
          el("span", { class: "chip" }, f.wpm + " wpm"),
          el("span", { class: "chip" }, f.pauses + " pauses"),
          el("span", { class: "chip" }, usedChunk ? "chunk used" : "chunk not used"),
          f.arabic.length ? el("span", { class: "chip warn" }, f.arabic.length + " Arabic words") : null),
        el("button", { class: "btn primary sm", type: "button", onclick: () => { turn += 1; step(); } }, "Next turn")));
    });
    box.append(input, el("div", { class: "row wrap", style: "gap:6px" }, recBtn, send), status, out);
    holder.append(box);
  };
  step();
}


/* free talk: any topic, no interruption, gentle notes at the end */
async function v2FreeTalk(root) {
  const store = (await db.get("meta", "freeTalk")) || { k: "freeTalk", v: [] };
  let rec = null, started = 0, lastFinal = 0, pauses = 0;
  root.innerHTML = "";
  const out = el("div", { class: "stack" });
  const btn = el("button", { class: "btn primary", type: "button" }, "Start talking");
  const status = el("div", { class: "small muted" }, "Any topic you like. I will not interrupt; the notes come at the end.");
  btn.addEventListener("click", () => {
    if (rec) { finish(); return; }
    if (!sttAvailable()) { toast("Speech recognition is not available here"); return; }
    rec = new Recognizer({ lang: "en-US", onFinal: () => { const t = now(); if (lastFinal && t - lastFinal > 2000) pauses += 1; lastFinal = t; } });
    rec.start();
    started = now(); lastFinal = started;
    btn.textContent = "Stop and get notes";
    status.textContent = "Listening. Take your time.";
    setTimeout(() => { if (rec) finish(); }, 180000);
  });
  async function finish() {
    const ms = now() - started;
    const text = rec && rec.text ? rec.text() : "";
    if (rec) { rec.stop(); rec = null; }
    btn.textContent = "Talk again";
    const f = v2Fluency(text, ms, pauses);
    const sentences = text.split(/[.!?]+/).map((s) => s.trim()).filter((s) => s.split(/\s+/).length >= 4);
    const best = sentences.slice().sort((a, b) => b.split(/\s+/).length - a.split(/\s+/).length)[0] || "";
    const tidy = best.replace(/\bi\b/g, "I").replace(/\s+/g, " ").trim();
    const fixed = tidy ? tidy.charAt(0).toUpperCase() + tidy.slice(1) + (/[.!?]$/.test(tidy) ? "" : ".") : "";
    store.v.push({ ts: now(), words: f.words, wpm: f.wpm, pauses: f.pauses, best: fixed });
    store.v = store.v.slice(-30);
    await db.put("meta", store);
    const prev = store.v.length > 1 ? store.v[store.v.length - 2] : null;
    out.innerHTML = "";
    out.append(el("div", { class: "card stack" },
      el("div", { class: "section-label" }, "Notes, after the fact"),
      el("div", { class: "row wrap", style: "gap:6px" },
        el("span", { class: "chip" }, f.words + " words"),
        el("span", { class: "chip" }, f.wpm + " wpm"),
        el("span", { class: "chip" }, f.pauses + " long pauses"),
        f.arabic.length ? el("span", { class: "chip warn" }, f.arabic.length + " Arabic words") : null),
      prev ? el("div", { class: "small muted" }, "Last time: " + prev.words + " words, " + prev.wpm + " wpm.") : null,
      fixed ? el("div", { class: "card flat tight stack-sm" },
        el("div", { class: "section-label" }, "Your best sentence, tidied"),
        el("div", { class: "small" }, fixed),
        el("button", { class: "btn sm ghost", type: "button", onclick: () => speak(fixed) }, "Hear it")) : null,
      el("div", { class: "small muted" }, "Nothing was corrected while you spoke. That is the point: fluency first, accuracy after."),
      el("button", { class: "btn primary sm", type: "button", onclick: () => v2FreeTalk(root) }, "Talk again")));
  }
  root.append(el("div", { class: "card stack" },
    el("div", { class: "section-label" }, "Free talk"),
    el("h1", { style: "font-size:1.25rem" }, "Say anything"),
    el("div", { class: "small muted" }, "Pick any topic: your week, a film, a case, a plan. Speak for as long as you like."),
    btn, status), out);
}
