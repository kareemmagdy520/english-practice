"""Reading library rebuilt: complete sentences only, level set by coverage (i+1),
questions that can be checked against the text itself, story arcs kept in order."""
import json, os, random, re
import lib
from gen_sent import topic_of

def lvAt(lv):
    i = lib.LEVELS.index(lv) if lv in lib.LEVELS else 1
    return lib.LEVELS[max(0, i - 1)]

def lvBelow(lv):
    i = lib.LEVELS.index(lv) if lv in lib.LEVELS else 1
    return lib.LEVELS[min(len(lib.LEVELS) - 1, i + 1)]

TOPICS = ["Daily life", "Work", "Law", "Money", "Travel", "Health", "Food", "Technology",
          "Science", "Education", "Culture", "Sport", "Relationships", "Places", "Transport",
          "History", "Nature", "Business"]

def tidy_title(t):
    t = re.sub(r"\s*·\s*\d+$", "", t or "")
    m = re.match(r"^(.*?)\s+—\s+part\s+(\d+)$", t)
    if m:
        return m.group(1).strip(), int(m.group(2))
    return t.strip(), None

def good_sentence(s):
    s = s.strip()
    if s.count('"') > 1 or s.count("\u201c") or s.count("\u201d"):
        return None
    if s.count('"') >= 1:
        return None
    if not (4 <= len(s.split()) <= 32):
        return None
    if not re.match(r"^[A-Z\"'(]", s):
        return None
    if not re.search(r"[.!?]$", s):
        return None
    if lib.BAD_TOKENS.search(s):
        return None
    if sum(1 for w in s.split() if w[0].isupper()) > 6:
        return None
    return s

def build_passages(rng):
    src = []
    base = os.path.join(lib.SRC, "reading")
    for f in sorted(os.listdir(base)):
        if f.endswith(".json"):
            src += json.load(open(os.path.join(base, f)))["passages"]
    out = []
    for p in src:
        text = lib.clean_wiki(p.get("text", ""))
        sents = [x for x in (good_sentence(s) for s in lib.sentences(text)) if x]
        if len(sents) < 3:
            continue
        keep, total = [], 0
        for s in sents:
            if total + len(s.split()) > 240:
                break
            keep.append(s)
            total += len(s.split())
        body = " ".join(keep)
        if body.count('"') > 1 or body.count("\u201c") > 1:
            continue
        lv = lib.level_for(body) if total >= 90 else None
        if not lv:
            # a shorter, simpler window: still whole sentences, still in order
            body, lv, total = "", None, 0
            for win in (6, 5, 4, 3):
                for i in range(0, max(0, len(sents) - win) + 1):
                    cand = " ".join(sents[i:i + win])
                    w = len(cand.split())
                    if w < 45 or w > 160 or cand.count('"') > 1:
                        continue
                    cl = lib.level_for(cand)
                    if cl and (lv is None or lib.LEVELS.index(cl) < lib.LEVELS.index(lv)):
                        body, lv, total = cand, cl, w
                        break
                if lv:
                    break
        if not lv or total < 45:
            continue
        title, part = tidy_title(p.get("title"))
        topic = p.get("topic") or "General"
        low = body.lower()
        years = len(re.findall(r"\b(1[5-9]\d\d|20[0-2]\d)\b", low))
        life = set(re.findall(r"\b(born|died|grew up|became|father|mother|family|parents|wife|husband|son|daughter|school|college|university)\b", low))
        title = (p.get("title") or "").strip()
        name_like = bool(re.match(r"^[A-Z][a-z]+(?: [A-Z][a-z]+){1,2}$", title))
        is_bio = (years >= 2 and re.search(r"\b(born|died|was an? |became)\b", low)) or (name_like and len(life) >= 2)
        if is_bio:
            topic = "People"
        elif topic == "General":
            topic = topic_of(body, "Daily life")
        if topic not in TOPICS:
            topic = "Daily life"
        out.append({
            "src_id": p.get("id"), "level": lv, "topic": topic,
            "title": title, "part": part, "text": body,
            "words": total, "coverage": round(lib.coverage(body, lv), 4),
            "source": p.get("source"),
        })
    ded = lib.Dedupe()
    uniq = [x for x in out if ded.add(x["text"])]
    rng.shuffle(uniq)
    return uniq

def glossary_for(text, level, bank, limit=6):
    band = lib.BANDS[level]
    seen, out = set(), []
    for w in lib.tokens(text):
        lw = w.lower()
        if lw in seen or len(lw) < 5:
            continue
        r = lib.RANKS.get(lw)
        if r is None or r <= band:
            continue
        seen.add(lw)
        entry = bank.get(lw) or {}
        ctx = next((s for s in lib.sentences(text) if lw in s.lower()), "")
        out.append({"w": w, "ar": entry.get("ar", ""), "pos": entry.get("pos", ""),
                    "ctx": ctx[:180]})
        if len(out) >= limit:
            break
    return out

def names_in(text):
    """Capitalised words that look like people or places inside the text."""
    seen = []
    for w in re.findall(r"\b[A-Z][a-z]{2,}\b", text):
        if w not in seen and w not in ("The", "This", "That", "There", "They", "Then", "When", "What"):
            seen.append(w)
    return seen[:8]

def sentence_distractors(correct, text, same_bucket, rng, need=3):
    """Distractors that keep the topic and the shape: a changed year, number,
    direction or time word inside a sentence of the same text. Only if that is
    not enough, a sentence from the same topic bucket that shares its words."""
    out, src = [], []
    body = lib.norm_key(text)
    for c in lib.mutate_sentence(correct, text, rng):
        if len(out) >= need:
            break
        k = lib.norm_key(c)
        if k in body or any(k == lib.norm_key(o) for o in out):
            continue
        out.append(c)
        src.append("mutated")
    if len(out) < need:
        for s in lib.sentences(text):
            if len(out) >= need:
                break
            if lib.norm_key(s) == lib.norm_key(correct):
                continue
            if abs(len(s.split()) - len(correct.split())) > 8:
                continue
            for c in lib.mutate_sentence(s, text, rng)[:2]:
                k = lib.norm_key(c)
                if k in body or k == lib.norm_key(correct) or any(k == lib.norm_key(o) for o in out):
                    continue
                out.append(c)
                src.append("mutated")
                if len(out) >= need:
                    break
    if False:
        mine = set(w.lower() for w in lib.content_words(text))
        for s in same_bucket:
            if len(out) >= need:
                break
            k = lib.norm_key(s)
            if k in body or k == lib.norm_key(correct) or any(k == lib.norm_key(o) for o in out):
                continue
            if abs(len(s.split()) - len(correct.split())) > max(4, len(correct.split()) // 3):
                continue
            if len(mine & set(w.lower() for w in lib.content_words(s))) < 2:
                continue
            out.append(s)
            src.append("same-bucket")
    return out[:need], src[:need]

def questions_for(passage, same_bucket, bank, rng):
    text = passage["text"]
    sents = [s for s in lib.sentences(text) if len(s.split()) >= 6]
    if len(sents) < 3:
        return []
    qs = []
    in_text = rng.sample(sents, min(4, len(sents)))

    # 1. a sentence that is in the text, against three changed sentences of this same text
    correct = in_text[0]
    dis, src = sentence_distractors(correct, text, same_bucket, rng)
    if len(dis) >= 3:
        opts = [correct] + dis
        rng.shuffle(opts)
        qs.append({"type": "mcq", "q": "Which sentence is in the text?",
                   "options": opts, "answer": opts.index(correct),
                   "d_src": ["correct" if o == correct else src[dis.index(o)] for o in opts],
                   "explain": "That sentence appears in the text. The others are changed versions of sentences in the same text."})

    # 2. a sentence that is not in the text, against three that are
    three = in_text[1:4]
    if len(three) == 3:
        fake, fsrc = sentence_distractors(three[0], text, same_bucket, rng, need=1)
        if fake:
            opts2 = three + [fake[0]]
            rng.shuffle(opts2)
            qs.append({"type": "mcq", "q": "Which sentence is NOT in the text?",
                       "options": opts2, "answer": opts2.index(fake[0]),
                       "d_src": ["fake" if o == fake[0] else "in-text" for o in opts2],
                       "explain": "The other three are copied from the text; this one was changed."})

    # 3-4. complete the sentence from the text
    for s in in_text[4:] + sents[:4]:
        cands = [w for w in lib.content_words(s) if w.isalpha() and len(w) >= 4]
        if not cands:
            continue
        ans = rng.choice(cands)
        others = [w for w in lib.content_words(text) if w.lower() != ans.lower()
                  and abs(len(w) - len(ans)) <= 3]
        if len(others) < 3:
            continue
        rng.shuffle(others)
        opts3 = [ans] + others[:3]
        if len(set(o.lower() for o in opts3)) < 4:
            continue
        rng.shuffle(opts3)
        masked = re.sub(r"\b" + re.escape(ans) + r"\b", "_____", s, count=1)
        if "_____" not in masked:
            continue
        qs.append({"type": "mcq", "q": "Complete the sentence from the text: “" + masked + "”",
                   "options": opts3, "answer": opts3.index(ans),
                   "explain": "The text says: “" + s + "”"})
        if len(qs) >= 4:
            break
    return qs[:4] if len(qs) >= 3 else []

def build(seed=11):
    rng = random.Random(seed)
    bank = {}
    vdir = os.path.join(lib.SRC, "vocab")
    for f in os.listdir(vdir):
        if f.endswith(".json") and f != "dict.json":
            for w in json.load(open(os.path.join(vdir, f)))["words"]:
                bank.setdefault(w["word"].lower(), w)
    passages = build_passages(rng)
    print("clean passages", len(passages),
          {lv: sum(1 for p in passages if p["level"] == lv) for lv in lib.LEVELS}, flush=True)
    books = {}
    for p in passages:
        if p["part"]:
            books.setdefault(p["title"], []).append(p)
    stories = {}
    for title, parts in books.items():
        if len(parts) < 3:
            continue
        parts.sort(key=lambda x: x["part"])
        sid = "st_" + re.sub(r"[^a-z0-9]+", "_", title.lower())[:28].strip("_")
        for i, p in enumerate(parts, 1):
            p["story"] = {"id": sid, "title": title, "part": i, "parts": len(parts)}
        stories[sid] = {"id": sid, "title": title, "parts": len(parts),
                        "level": parts[0]["level"], "source": parts[0].get("source")}
    by_level = {lv: [p for p in passages if p["level"] == lv] for lv in lib.LEVELS}
    quota_read = {"A2": 1400, "B1": 3600, "B2": 3400, "C1": 2200}
    quota_cloze = {"A2": 1300, "B1": 2900, "B2": 2600, "C1": 1400}
    pool_by_topic = {}
    for p in passages:
        pool_by_topic.setdefault((p["topic"], p["level"]), []).extend(
            [s for s in lib.sentences(p["text"]) if 6 <= len(s.split()) <= 22])
    foreign_pool = []
    for lv in lib.LEVELS:
        for p in by_level[lv][:500]:
            foreign_pool += [s for s in lib.sentences(p["text"]) if 6 <= len(s.split()) <= 22]
    reading, cloze = [], []
    for lv in lib.LEVELS:
        rows = by_level[lv]
        nr, nc = quota_read[lv], quota_cloze[lv]
        reading += rows[:nr]
        cloze += rows[nr:nr + nc]
    print("allocated reading", len(reading), "cloze", len(cloze), flush=True)
    out_read = []
    for p in reading:
        local = []
        for lv in (p["level"], lvAt(p["level"]), lvBelow(p["level"])):
            if lv:
                local += pool_by_topic.get((p["topic"], lv), [])
        qs = questions_for(p, local or foreign_pool, bank, rng)
        if len(qs) < 3:
            continue
        out_read.append({
            "id": "r_%05d" % len(out_read),
            "type": "reading", "skill": "reading",
            "level": p["level"], "topic": p["topic"], "title": p["title"],
            "minutes": max(2, round(p["words"] / 110)),
            "text": p["text"], "words": p["words"], "coverage": p["coverage"],
            "glossary": glossary_for(p["text"], p["level"], bank),
            "questions": qs, "source": p["source"], "story": p.get("story"),
        })
    out_cloze = []
    for p in cloze:
        sents = lib.sentences(p["text"])
        cands = [w for w in lib.content_words(p["text"]) if w.isalpha() and len(w) >= 4]
        if len(cands) < 6:
            continue
        step = max(1, len(sents) // 6)
        picks = []
        for s in sents[::step][:6]:
            cw = [w for w in lib.content_words(s) if w.isalpha() and len(w) >= 4]
            if cw:
                picks.append((s, rng.choice(cw)))
        if len(picks) < 4:
            continue
        blanks, text = [], p["text"]
        for s, w in picks:
            others = [x for x in cands if x.lower() != w.lower() and abs(len(x) - len(w)) <= 3]
            if len(others) < 3:
                continue
            rng.shuffle(others)
            opts = [w] + others[:3]
            if len(set(o.lower() for o in opts)) < 4:
                continue
            rng.shuffle(opts)
            blanks.append({"answer": w, "options": opts, "answerIndex": opts.index(w)})
            text = text.replace(s, re.sub(r"\b" + re.escape(w) + r"\b", "_____", s, count=1), 1)
        if len(blanks) < 4 or text.count("_____") != len(blanks):
            continue
        out_cloze.append({
            "id": "cz_%05d" % len(out_cloze),
            "type": "cloze", "skill": "reading",
            "level": p["level"], "topic": p["topic"], "title": p["title"],
            "minutes": 3, "text": text, "blanks": blanks,
            "coverage": p["coverage"], "source": p["source"],
        })
    print("built reading", len(out_read), "cloze", len(out_cloze),
          {lv: sum(1 for x in out_read if x["level"] == lv) for lv in lib.LEVELS},
          {lv: sum(1 for x in out_cloze if x["level"] == lv) for lv in lib.LEVELS}, flush=True)
    return {"reading": out_read, "cloze": out_cloze, "stories": stories}

if __name__ == "__main__":
    res = build()
    lib.write_json(os.path.join(lib.DATA, "read_items.json"), res)
    print("saved", len(res["stories"]), "stories")
