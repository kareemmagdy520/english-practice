"""The remaining activity types: chunks, collocations, grammar, error-fix,
vocabulary in context, listening dialogues, speaking, roleplay, writing."""
import json, os, random, re
import lib
import bank_chunks, bank_more, bank_roleplay, bank_conversations
from gen_sent import Pool, topic_of

FUNC = {
 "prep": ["in","on","at","for","with","of","to","from","about","by","after","before","during","under","over","between"],
 "art": ["a","an","the"],
}

def chunks():
    out = []
    for chunk, ar, meaning, example in bank_chunks.CHUNKS:
        level = "A2" if len(chunk.split()) <= 5 else "B1"
        if len(chunk.split()) >= 7:
            level = "B2"
        topic = "Work" if any(w in chunk.lower() for w in ("meeting","client","deadline","report","call","email","court","file","point","decision")) else "Daily life"
        out.append({"id": "ch_%04d" % len(out), "type": "chunk", "skill": "vocabulary",
                    "level": level, "topic": topic, "chunk": chunk, "ar": ar,
                    "meaning": meaning, "example": example,
                    "say": "Say it in a sentence about your own work or day.",
                    "minutes": 2})
        words = [w for w in lib.content_words(chunk) if w.isalpha() and len(w) > 3]
        if words and example:
            target = max(words, key=len)
            masked = re.sub(r"\b" + re.escape(target) + r"\b", "_____", example, count=1)
            if "_____" in masked:
                out.append({"id": "chg_%04d" % len(out), "type": "chunkgap", "skill": "vocabulary",
                            "level": level, "topic": topic, "chunk": chunk, "ar": ar,
                            "text": masked, "answer": target, "example": example, "minutes": 2})
    return out

def collocations():
    out = []
    for i, (q, correct, distractors, why) in enumerate(bank_more.COLLOC):
        opts = [correct] + list(distractors[:3])
        rng = random.Random(1000 + i)
        rng.shuffle(opts)
        out.append({"id": "cl_%04d" % i, "type": "colloc", "skill": "vocabulary",
                    "level": "B1" if i < 60 else "B2", "topic": "Work" if i % 3 else "Daily life",
                    "q": q, "options": opts, "answer": opts.index(correct),
                    "explain": why, "tags": ["collocation"], "minutes": 1})
    return out

def grammar_from_bank():
    out = []
    for i, (level, topic, tags, q, correct, distractors, explain) in enumerate(bank_more.GRAMMAR):
        opts = [correct] + list(distractors[:3])
        rng = random.Random(2000 + i)
        rng.shuffle(opts)
        out.append({"id": "gr_%04d" % i, "type": "grammar", "skill": "grammar",
                    "level": level, "topic": topic, "tags": tags, "q": q,
                    "choice": "___" not in q and "_____" not in q,
                    "options": opts, "answer": opts.index(correct),
                    "explain": explain, "minutes": 1})
    return out

def grammar_from_existing():
    out = []
    base = os.path.join(lib.SRC, "grammar")
    for f in sorted(os.listdir(base)):
        if not f.endswith(".json"):
            continue
        for it in json.load(open(os.path.join(base, f)))["items"]:
            if len(it.get("options", [])) != 4 or "___" not in it.get("q", ""):
                continue
            out.append({"id": "gx_%04d" % len(out), "type": "grammar", "skill": "grammar",
                        "level": it.get("level", "B1"), "topic": it.get("topic", "grammar"),
                        "tags": it.get("tags", []), "q": it["q"], "options": it["options"],
                        "answer": it["answer"], "explain": it.get("explain", ""), "minutes": 1})
    return out

def grammar_from_sentences(pool, n=760, seed=5):
    rng = random.Random(seed)
    out = []
    per = n // len(lib.LEVELS)
    for lv in lib.LEVELS:
        taken = pool.take(lv, per * 3)
        got = 0
        for lvs, s in taken:
            if got >= per:
                break
            words = s.rstrip(".!?").split()
            cands = [(k, w) for k, w in enumerate(words) if w.lower().strip(",;:") in FUNC["prep"]]
            if not cands:
                cands = [(k, w) for k, w in enumerate(words) if w.lower() in FUNC["art"]]
            if not cands:
                continue
            k, w = rng.choice(cands)
            clean = w.lower().strip(",;:")
            kind = "prep" if clean in FUNC["prep"] else "art"
            opts = [w] + [x for x in FUNC[kind] if x != clean][:3]
            if len(set(o.lower() for o in opts)) < 4:
                continue
            rng.shuffle(opts)
            masked = " ".join(words[:k] + ["_____"] + words[k + 1:])
            if masked.count("_____") != 1:
                continue
            out.append({"id": "gf_%04d" % len(out), "type": "grammar", "skill": "grammar",
                        "level": lvs, "topic": "prepositions" if kind == "prep" else "articles",
                        "tags": [kind], "q": masked, "options": opts,
                        "answer": opts.index(w), "explain": "The sentence is real English; only one word fits.",
                        "minutes": 1})
            got += 1
    return out

def errorfix(grammar_items, n=1000):
    out = []
    for it in grammar_items:
        if "___" not in it["q"]:
            continue
        right = it["q"].replace("___", it["options"][it["answer"]])
        wrongs = [o for k, o in enumerate(it["options"]) if k != it["answer"] and o not in ("-", "")]
        if not wrongs:
            continue
        wrong = it["q"].replace("___", wrongs[0])
        if wrong == right:
            continue
        out.append({"id": "ef_%04d" % len(out), "type": "errorfix", "skill": "grammar",
                    "level": it["level"], "topic": it.get("topic", "grammar"),
                    "wrong": wrong, "right": right, "explain": it.get("explain", ""),
                    "tags": it.get("tags", []), "minutes": 1})
        if len(out) >= n:
            break
    return out

def vgap(words, n=1800, seed=9):
    rng = random.Random(seed)
    out = []
    pool = [w["word"] for w in words]
    for w in words:
        if len(out) >= n:
            break
        ex = (w.get("example") or "").strip()
        word = w["word"]
        if not ex or word.lower() not in ex.lower():
            continue
        if not (4 <= len(ex.split()) <= 22):
            continue
        masked = re.sub(r"\b" + re.escape(word) + r"\b", "_____", ex, count=1, flags=re.I)
        if "_____" not in masked:
            continue
        others = [x for x in rng.sample(pool, 40) if x.lower() != word.lower()][:3]
        opts = [word] + others
        rng.shuffle(opts)
        out.append({"id": "vg_%04d" % len(out), "type": "vgap", "skill": "vocabulary",
                    "level": w.get("level", "B1"), "topic": "meaning",
                    "text": masked, "answer": word, "options": opts,
                    "answerIndex": opts.index(word),
                    "ar": w.get("ar", ""), "def": w.get("def", ""), "minutes": 1})
    return out

def listening(rng, n=2500):
    base = os.path.join(lib.SRC, "listening")
    src = []
    for f in sorted(os.listdir(base)):
        if f.endswith(".json"):
            src += json.load(open(os.path.join(base, f)))["scripts"]
    out = []
    ded = lib.Dedupe()
    for s in src:
        if len(out) >= n:
            break
        lines = []
        for l in s.get("lines", []):
            t = lib.clean_wiki(l.get("text", ""))
            t = re.sub(r"\s+", " ", t).strip()
            if 4 <= len(t.split()) <= 30 and re.search(r"[.!?]$", t) and not lib.BAD_TOKENS.search(t):
                lines.append({"who": l.get("who") or "Speaker", "text": t})
        if len(lines) < 4:
            continue
        body = " ".join(l["text"] for l in lines)
        if not ded.add(body):
            continue
        lv = lib.level_for(body) or "C1"
        qs = []
        cand = [l for l in lines if len(l["text"].split()) >= 6]
        if cand:
            line = rng.choice(cand)
            cw = [w for w in lib.content_words(line["text"]) if w.isalpha() and len(w) >= 4]
            if cw:
                ans = rng.choice(cw)
                others = [w for w in lib.content_words(body) if w.lower() != ans.lower()]
                rng.shuffle(others)
                opts = [ans] + others[:3]
                if len(set(o.lower() for o in opts)) == 4:
                    rng.shuffle(opts)
                    masked = re.sub(r"\b" + re.escape(ans) + r"\b", "_____", line["text"], count=1)
                    qs.append({"type": "mcq", "q": "Listen again. Complete the line: “" + masked + "”",
                               "options": opts, "answer": opts.index(ans),
                               "explain": "The line says: “" + line["text"] + "”"})
        if len(lines) >= 5:
            in_lines = [l["text"] for l in lines if len(l["text"].split()) >= 5]
            if len(in_lines) >= 3:
                other = None
                base_line = rng.choice(in_lines)
                names = [w for w in re.findall(r"\b[A-Z][a-z]{2,}\b", body) if w not in ("The", "This", "That", "There", "They", "Then")]
                muts = lib.mutate_sentence(base_line, body, rng, names[:8])
                if muts:
                    other = muts[0]
                for _ in range(0 if other else 6):
                    cand = src[rng.randrange(len(src))]
                    for l in cand.get("lines", []):
                        t = re.sub(r"\s+", " ", (l.get("text") or "")).strip()
                        if 5 <= len(t.split()) <= 25 and t not in body:
                            other = t
                            break
                    if other:
                        break
                if other:
                    three = rng.sample(in_lines, 3)
                    opts = three + [other]
                    rng.shuffle(opts)
                    qs.append({"type": "mcq", "q": "Which line is NOT in this conversation?",
                               "options": opts, "answer": opts.index(other),
                               "explain": "The other three lines are spoken in the conversation."})
        if qs:
            title = re.sub(r"\s*—\s*part\s*\d+$", "", s.get("title") or "").strip() or topic_of(body)
            out.append({"id": "l_%04d" % len(out), "type": "listening", "skill": "listening",
                        "level": lv, "topic": topic_of(body), "title": title,
                        "minutes": max(2, round(len(lines) / 3)), "lines": lines,
                        "questions": qs, "source": s.get("source")})
    return out

def roleplay_from_listening(listening_items, rng, n=1400):
    out = []
    for item in listening_items:
        if len(out) >= n:
            break
        lines = item["lines"]
        for i in range(len(lines) - 1):
            opening = lines[i]
            reply = lines[i + 1]
            if not opening["text"].strip().endswith("?"):
                continue
            if len(reply["text"].split()) < 3:
                continue
            opts = [reply["text"]]
            for other in rng.sample(listening_items, 12):
                cand = other["lines"][rng.randrange(len(other["lines"]))]["text"]
                if abs(len(cand.split()) - len(reply["text"].split())) <= 4 and cand not in opts:
                    opts.append(cand)
                if len(opts) == 4:
                    break
            if len(opts) < 4:
                continue
            rng.shuffle(opts)
            out.append({"id": "rp_%04d" % len(out), "type": "roleplay", "skill": "speaking",
                        "level": item["level"], "topic": item["topic"],
                        "title": "Reply in a conversation",
                        "situation": "You are in this conversation. " + opening["who"] + " asks you something.",
                        "line": opening["text"], "options": opts, "answer": opts.index(reply["text"]),
                        "model": reply["text"], "seconds": 30,
                        "explain": "The natural reply in the conversation is the model answer."})
            break
    return out

def roleplay_authored():
    out = []
    for i, (title, situation, line, options, answer, model, level, topic) in enumerate(bank_more.ROLEPLAY):
        out.append({"id": "rpa_%03d" % i, "type": "roleplay", "skill": "speaking",
                    "level": level, "topic": topic, "title": title, "situation": situation,
                    "line": line, "options": options, "answer": answer, "model": model,
                    "seconds": 45, "explain": "Compare your reply with the model, then say it once more."})
    return out

def speaking(pool, rng, n=1700):
    out = []
    for title, prompt, ar, level, topic, mode, seconds, hints, model in bank_more.SPEAKING:
        out.append({"id": "sp_%03d" % len(out), "type": "speak", "skill": "speaking",
                    "level": level, "topic": topic, "title": title, "prompt": prompt, "ar": ar,
                    "mode": mode, "seconds": seconds, "hints": hints, "model": model, "minutes": 2})
    for lv in lib.LEVELS:
        need = max(0, (n - len(out)) // max(1, len(lib.LEVELS) - lib.LEVELS.index(lv)))
        got = 0
        for lvs, s in pool.take(lv, need * 12):
            if got >= need:
                break
            if not s.endswith("?") or len(s.split()) > 14:
                continue
            first = s.split()[0].lower().strip(",;:")
            if first not in ("what","where","when","who","whom","whose","why","how","do","does","did","are","is","was","were","can","could","will","would","have","has","had","should","may","shall"):
                continue
            if '"' in s or "\u201c" in s:
                continue
            out.append({"id": "sp_%04d" % len(out), "type": "speak", "skill": "speaking",
                        "level": lvs, "topic": topic_of(s), "title": "Answer the question",
                        "prompt": s, "ar": "", "mode": "answer", "seconds": 45,
                        "hints": ["Answer in three sentences", "Give one reason", "Finish with a question to me"],
                        "model": "", "minutes": 2})
            got += 1
    return out

def writing_from_passages(read_items, rng, n=1400):
    kinds = [
        ("summary", "Summarise this text in {w} words. Keep only the main points.", "لخص النص في {w} كلمة، أهم النقاط بس.", 70, 110),
        ("email", "Write an email to a colleague about this text: what it says and why it matters for your work. {w} words.", "اكتب إيميل لزميل عن النص: بيقول إيه وليه مهم لشغلكم.", 80, 120),
        ("opinion", "Write a short opinion on the main idea in this text. Agree or disagree, with two reasons. {w} words.", "اكتب رأيك في الفكرة الأساسية في النص، موافق أو مش موافق بسببين.", 110, 160),
        ("note", "Write a one-paragraph note for a client explaining this text in plain words. {w} words.", "اكتب فقرة لعميل تشرح فيها النص بكلام بسيط.", 70, 110),
    ]
    out = []
    for it in read_items:
        if len(out) >= n:
            break
        kind, prompt, ar, lo, hi = kinds[len(out) % len(kinds)]
        out.append({"id": "wr_%04d" % len(out), "type": "writing", "skill": "writing",
                    "level": it["level"], "topic": it["topic"], "kind": kind,
                    "title": kind.capitalize() + ": " + it["title"][:48],
                    "prompt": prompt.format(w=lo) + " Text: “" + it["title"] + "”.",
                    "ar": ar, "minWords": lo, "maxWords": hi, "text": it["text"],
                    "checklist": ["Answer every part of the task", "Use your own words, not the text's",
                                  "One idea per paragraph", "Check articles and past tenses"],
                    "model": "", "minutes": 8, "source": it.get("source")})
    return out

def writing_authored():
    out = []
    for i, (title, prompt, ar, level, topic, kind, lo, hi, checklist, model) in enumerate(bank_more.WRITING):
        out.append({"id": "wra_%03d" % i, "type": "writing", "skill": "writing",
                    "level": level, "topic": topic, "kind": kind, "title": title,
                    "prompt": prompt, "ar": ar, "minWords": lo, "maxWords": hi,
                    "checklist": checklist, "model": model, "minutes": 10})
    return out

def roleplay_long():
    out = []
    for i, (title, situation, topic, level, turns) in enumerate(bank_roleplay.ROLEPLAY_LONG):
        rows = []
        for say, wrongs, model in turns:
            opts = [model] + list(wrongs[:3])
            rng = random.Random(7000 + i * 17 + len(rows))
            rng.shuffle(opts)
            rows.append({"say": say, "options": opts, "answer": opts.index(model),
                         "model": model})
        out.append({"id": "rl_%03d" % i, "type": "roleplay_long", "skill": "speaking",
                    "level": level, "topic": topic, "title": title, "situation": situation,
                    "turns": rows, "minutes": max(4, len(rows)), "field": "work" if topic == "Work" else None})
    return out

def conversations():
    out = []
    for i, (title, situation, topic, level, turns) in enumerate(bank_conversations.CONVERSATIONS):
        rows = []
        for k, (say, chunk, model) in enumerate(turns):
            step = k / max(1, len(turns) - 1)
            rows.append({"say": say, "chunk": chunk, "model": model,
                         "level": level if step < 0.5 else ("B2" if level == "B1" else "C1"),
                         "d": round(0.15 + 0.8 * step, 2)})
        out.append({"id": "cv_%02d" % i, "type": "conversation", "skill": "speaking",
                    "level": level, "topic": topic, "title": title, "situation": situation,
                    "turns": rows, "minutes": max(10, len(rows) // 2), "field": "work"})
    return out

def run():
    rng = random.Random(21)
    pool = Pool()
    ch = chunks()
    co = collocations()
    gb = grammar_from_bank()
    gx = grammar_from_existing()
    gs = grammar_from_sentences(pool, 2200)
    gram = gb + gx + gs
    ef = errorfix(gram, 2400)
    words = []
    vdir = os.path.join(lib.SRC, "vocab")
    for f in sorted(os.listdir(vdir)):
        if f.endswith(".json") and f != "dict.json":
            words += json.load(open(os.path.join(vdir, f)))["words"]
    vg = vgap(words, 4200)
    ls = listening(rng, 8000)
    rp = roleplay_authored() + roleplay_from_listening(ls, rng, 6000)
    sp = speaking(pool, rng, 12000)
    read_items = json.load(open(os.path.join(lib.DATA, "read_items.json")))["reading"]
    wr = writing_authored() + writing_from_passages(read_items, rng, 3600)
    items = {"chunk": ch, "colloc": co, "grammar": gram, "errorfix": ef,
             "roleplay_long": roleplay_long(), "conversation": conversations(),
             "vgap": vg, "listening": ls, "roleplay": rp, "speak": sp, "writing": wr}
    for k, v in items.items():
        print(k, len(v), {lv: sum(1 for x in v if x.get("level") == lv) for lv in lib.LEVELS}, flush=True)
    lib.write_json(os.path.join(lib.DATA, "rest_items.json"), items)
    print("saved")

if __name__ == "__main__":
    run()
