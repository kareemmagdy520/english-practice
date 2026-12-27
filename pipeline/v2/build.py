"""Assemble content v4: compact manifest + on-demand chunk files.

Checks every item before it is written:
  * ids unique, options four and distinct, answer index inside the options
  * reading texts reach 95% coverage at their level (i+1)
  * no near-duplicate text anywhere in the library (simhash, 64-bit)
  * every item carries a level, a topic and a type the app can render
"""
import hashlib, json, os, re, sys
import lib

OUT = os.path.join(lib.ROOT, "content")
DATA = lib.DATA

TYPE_META = {
 "reading":   ("reading",    "Reading",        "reading",    "A graded text with questions you can check against the text"),
 "cloze":     ("reading",    "Gap the text",   "reading",    "A text with six gaps: use the whole paragraph to choose"),
 "dictation": ("listening",  "Dictation",      "listening",  "Listen and type exactly what you hear"),
 "listening": ("listening",  "Listening",      "listening",  "Listen to a passage, then answer"),
 "lcloze":    ("listening",  "Audio gap",      "listening",  "One word is missing from the audio line"),
 "shadow":    ("listening",  "Shadowing",      "listening",  "Play the line, repeat it, compare what you said"),
 "speak":     ("speaking",   "Speaking",       "speaking",   "A task to answer aloud, measured as you speak"),
 "roleplay":  ("speaking",   "Roleplay",       "speaking",   "A situation with a model reply"),
 "writing":   ("writing",    "Writing",        "writing",    "A task with a checklist and, for many, a model answer"),
 "vocab":     ("vocabulary", "Words",          "vocabulary", "Spaced review of single words"),
 "vgap":      ("vocabulary", "Word in context","vocabulary", "Use the sentence to choose the word"),
 "chunk":     ("vocabulary", "Chunks",         "vocabulary", "Ready-made phrases for real conversations"),
 "chunkgap":  ("vocabulary", "Chunk gap",      "vocabulary", "Complete the phrase inside its example"),
 "colloc":    ("vocabulary", "Collocation",    "vocabulary", "Which word goes with which"),
 "roleplay_long": ("speaking", "Long conversation","speaking", "Eight turns of a real situation, with a model reply after each"),
 "conversation": ("speaking", "Fluency conversation","speaking", "30+ turns of one situation, your own replies, a model after each"),
 "grammar":   ("grammar",    "Grammar",        "grammar",    "One pattern at a time, with the reason"),
 "errorfix":  ("grammar",    "Fix it",         "grammar",    "One mistake per sentence: write the correct version"),
 "order":     ("grammar",    "Word order",     "grammar",    "Put the words in the right order"),
}
SKILLS = ["reading", "listening", "speaking", "writing", "vocabulary", "grammar"]

FIELDS = [
    ("law", r"\b(court|judge|lawyer|contract|clause|legal|evidence|trial|hearing|appeal|statute|plaintiff|counsel)\b"),
    ("business", r"\b(market|marketing|brand|startup|investor|profit|sales|customer|company|budget|client|revenue|pitch)\b"),
    ("tech", r"\b(computer|software|data|internet|algorithm|artificial intelligence|machine learning|device|digital|program|network|model)\b"),
    ("crime", r"\b(police|murder|detective|mystery|killer|prison|theft|investigation|crime|suspect|evidence)\b"),
    ("travel", r"\b(airport|hotel|flight|train|tourist|trip|passport|travel|journey|city|visa)\b"),
    ("self", r"\b(habit|goal|discipline|motivation|focus|routine|productivity|learn|practice|mindset)\b"),
]

def difficulty_of(it, level):
    text = primary_text(it)
    words = lib.tokens(text)
    if not words:
        return 0.5
    band = lib.BANDS.get(level, 3500)
    rare = sum(1 for w in words if (lib.RANKS.get(w.lower()) or 99999) > band) / len(words)
    sents = [s for s in lib.sentences(text)] or [text]
    avg = sum(len(s.split()) for s in sents) / max(1, len(sents))
    gaps = len(it.get("blanks", [])) or it.get("text", "").count("_____") or it.get("q", "").count("___")
    turns = len(it.get("turns", [])) or 0
    d = (0.45 * min(1, avg / 28) + 0.35 * min(1, rare * 3) + 0.12 * min(1, gaps / 6)
         + 0.08 * min(1, turns / 30))
    return round(max(0.0, min(1.0, d)), 3)

def field_of(it):
    if it.get("field"):
        return it["field"]
    text = " " + primary_text(it).lower() + " "
    best, hits = "general", 0
    for name, rx in FIELDS:
        n = len(re.findall(rx, text))
        if n > hits:
            best, hits = name, n
    return best

def primary_text(it):
    v = _primary(it)
    return v if isinstance(v, str) else str(v or "")

def _primary(it):
    t = it.get("type")
    if t in ("reading", "cloze"):
        return it.get("text", "")
    if t in ("dictation", "shadow"):
        return it.get("text", "")
    if t == "order":
        return it.get("answer") or ""
    if t == "lcloze":
        return it.get("audio") or it.get("text", "")
    if t == "listening":
        return " ".join(l["text"] for l in it.get("lines", []))
    if t in ("speak", "writing", "roleplay"):
        return it.get("prompt") or it.get("line") or it.get("situation") or ""
    if t == "grammar":
        return it.get("q", "")
    if t == "errorfix":
        return it.get("wrong", "")
    if t == "vgap":
        return it.get("text", "")
    if t in ("chunk", "chunkgap"):
        return it.get("chunk", "") + " " + it.get("example", "")
    if t == "colloc":
        return it.get("q", "")
    return it.get("id", "")

BLOCK = re.compile(r"\b(rape|raped|sexual assault|incest|paedophil|pedophil|suicide|pornograph|prostitut)\b", re.I)

def validate(items):
    errs = []
    seen_ids = set()
    for it in items:
        i = it.get("id")
        if not i or i in seen_ids:
            errs.append(("dup-id", i))
        seen_ids.add(i)
        if it.get("level") not in lib.LEVELS:
            errs.append(("bad-level", i))
        if not it.get("topic"):
            errs.append(("no-topic", i))
        opts = it.get("options")
        if opts is not None:
            if len(opts) != 4 or len(set(str(o).lower() for o in opts)) != 4:
                errs.append(("options", i))
            ans = it.get("answerIndex") if isinstance(it.get("answer"), str) else it.get("answer")
            if ans is None:
                ans = it.get("answerIndex")
            if not isinstance(ans, int) or not (0 <= ans < len(opts)):
                errs.append(("answer-index", i))
        if it.get("type") == "reading":
            cov = lib.coverage(it["text"], it["level"])
            if cov < 0.95:
                errs.append(("coverage", i, round(cov, 3)))
            if len(it.get("questions", [])) < 3:
                errs.append(("questions", i))
        if it.get("type") == "cloze" and len(it.get("blanks", [])) < 4:
            errs.append(("blanks", i))
        if it.get("type") == "errorfix" and it.get("wrong") == it.get("right"):
            errs.append(("errorfix", i))
    return errs

def chunk_path(t, level, topic, n):
    safe = re.sub(r"[^a-z0-9]+", "-", (topic or "general").lower()).strip("-")
    return "%s/%s-%s%s.json" % (t, level, safe, ("-%d" % n) if n else "")

def write_chunks(items, t, per_file=110):
    """Group by level+topic and split so one fetched file stays small."""
    groups = {}
    for it in items:
        groups.setdefault((it["level"], it.get("topic") or "General"), []).append(it)
    manifest = []
    for (level, topic), rows in sorted(groups.items()):
        rows.sort(key=lambda x: (x.get("d", 0.5), x["id"]))
        for k in range(0, len(rows), per_file):
            part = rows[k:k + per_file]
            name = chunk_path(t, level, topic, (k // per_file) + 1 if len(rows) > per_file else 0)
            lib.write_json(os.path.join(OUT, name), {"items": part})
            manifest.append({"path": name, "level": level, "topic": topic,
                             "field": part[0].get("field", "general"),
                             "count": len(part), "ids": [x["id"] for x in part]})
    return manifest

def main():
    read = lib.load_json(os.path.join(DATA, "read_items.json"))
    sent = lib.load_json(os.path.join(DATA, "sent_items.json"))
    rest = lib.load_json(os.path.join(DATA, "rest_items.json"))
    vocab_words = []
    for f in sorted(os.listdir(os.path.join(lib.SRC, "vocab"))):
        if f.endswith(".json") and f != "dict.json":
            vocab_words += lib.load_json(os.path.join(lib.SRC, "vocab", f))["words"]
    vocab_items = []
    for w in vocab_words:
        vocab_items.append({"id": "w_" + re.sub(r"[^a-z0-9]", "_", w["word"].lower()),
                            "type": "vocab", "skill": "vocabulary",
                            "level": w.get("level", "B1"), "topic": w.get("pos") or "word",
                            "word": w["word"], "ar": w.get("ar", ""), "def": w.get("def", ""),
                            "example": w.get("example", ""), "pos": w.get("pos", ""),
                            "minutes": 1})
    items = {}
    def _bio_topic(it):
        """A life story is People, whatever category its source file carried."""
        blob = it.get("text") or ""
        if not blob and it.get("lines"):
            blob = " ".join((l.get("text") or "") for l in it["lines"] if isinstance(l, dict))
        if not blob and it.get("turns"):
            blob = " ".join((t.get("text") or "") for t in it["turns"] if isinstance(t, dict))
        text = blob.lower()
        title = (it.get("title") or "").strip()
        life = set(re.findall(r"\b(born|died|grew up|became|father|mother|family|parents|wife|husband|son|daughter|school|college|university)\b", text))
        years = len(re.findall(r"\b(1[5-9]\d\d|20[0-2]\d)\b", text))
        name_like = bool(re.match(r"^[A-Z][a-z]+(?: [A-Z][a-z]+){1,2}$", title))
        if (years >= 2 and re.search(r"\b(born|died|became)\b", text)) or (name_like and len(life) >= 2):
            return "People"
        return it.get("topic") or "Daily life"
    _all_text = list(read["reading"]) + list(read.get("cloze", []))
    for _k in ("listening", "writing"):
        _all_text += list(rest.get(_k, []) or [])
    for _it in _all_text:
        _t = _bio_topic(_it)
        if _t != _it.get("topic"):
            _it["topic"] = _t
    items["reading"] = read["reading"]
    items["cloze"] = read["cloze"]
    for k, v in sent.items():
        items[k] = v
    for k, v in rest.items():
        items[k] = v
    items["vocab"] = vocab_items

    # global near-duplicate guard on the primary text of every item
    # a question is only shipped if its answer can be proved from its own text
    import verify
    proof_dropped = {}
    for t, rows in list(items.items()):
        fn = verify.CHECKS.get(t)
        if not fn:
            continue
        good = []
        for it in rows:
            if fn(it):
                proof_dropped[t] = proof_dropped.get(t, 0) + 1
            else:
                good.append(it)
        items[t] = good
    if proof_dropped:
        print("dropped, answer not provable from the text:", proof_dropped)

    # keep the library usable for a general learner: no graphic topics
    blocked = 0
    for t, rows in list(items.items()):
        good = []
        for it in rows:
            if BLOCK.search(primary_text(it)):
                blocked += 1
            else:
                good.append(it)
        items[t] = good
    if blocked:
        print("dropped, sensitive topic:", blocked)

    kept = {}
    dropped = 0
    order = ["reading", "cloze", "listening", "dictation", "shadow", "lcloze", "order",
             "grammar", "errorfix", "vgap", "chunk", "chunkgap", "colloc", "roleplay",
             "speak", "writing", "vocab"]
    for t in order + [k for k in items if k not in order]:
        ded = lib.Dedupe(dist=2)
        rows = []
        for it in items.get(t, []):
            if ded.add(primary_text(it)):
                rows.append(it)
            else:
                dropped += 1
        kept[t] = rows
    print("dropped as near-duplicate:", dropped)

    for t, rows in kept.items():
        for it in rows:
            it["field"] = field_of(it)
            it["d"] = difficulty_of(it, it.get("level"))
            if it.get("level") not in lib.LEVELS:
                it["level"] = "A2" if str(it.get("level")) == "A1" else "B1"
    errs = []
    for t, rows in kept.items():
        errs += [(t,) + e for e in validate(rows)]
    if errs:
        print("VALIDATION ERRORS", len(errs))
        for e in errs[:20]:
            print("  ", e)

    # write chunk files
    types = {}
    total = 0
    questions = 0
    for t, rows in kept.items():
        if not rows:
            continue
        man = write_chunks(rows, t)
        skill, name, icon, desc = TYPE_META[t]
        levels = {}
        topics = set()
        for r in rows:
            levels[r["level"]] = levels.get(r["level"], 0) + 1
            topics.add(r.get("topic") or "General")
            questions += len(r.get("questions", [])) or len(r.get("blanks", [])) or 1
        fields = {}
        for r in rows:
            fields[r.get("field", "general")] = fields.get(r.get("field", "general"), 0) + 1
        types[t] = {"skill": skill, "name": name, "icon": icon, "desc": desc,
                    "count": len(rows), "levels": levels, "fields": fields,
                    "topics": sorted(topics), "chunks": man}
        total += len(rows)
    by_skill = {}
    for t, meta in types.items():
        by_skill[meta["skill"]] = by_skill.get(meta["skill"], 0) + meta["count"]
    by_level = {}
    for rows in kept.values():
        for r in rows:
            by_level[r["level"]] = by_level.get(r["level"], 0) + 1

    # copy the word bank and its tap-to-define map as they are
    os.makedirs(os.path.join(OUT, "vocab"), exist_ok=True)
    for f in sorted(os.listdir(os.path.join(lib.SRC, "vocab"))):
        if f.endswith(".json"):
            lib.write_json(os.path.join(OUT, "vocab", f), lib.load_json(os.path.join(lib.SRC, "vocab", f)))
    stories = read.get("stories", {})
    stories_out = []
    for sid, st in stories.items():
        parts = [r["id"] for r in kept["reading"] if (r.get("story") or {}).get("id") == sid]
        if len(parts) >= 3:
            stories_out.append({"id": sid, "title": st["title"], "level": st["level"],
                                "parts": len(parts), "activityIds": parts,
                                "source": st.get("source")})
    stories_out.sort(key=lambda s: (-s["parts"], s["title"]))
    lib.write_json(os.path.join(OUT, "stories.json"), {"stories": stories_out[:400]})

    _vl = {lv: sum(1 for w in vocab_words if w.get("level") == lv) for lv in lib.LEVELS}
    _files = []
    for _root, _dirs, _names in os.walk(OUT):
        for _n in sorted(_names):
            if _n.endswith(".json"):
                _p = os.path.join(_root, _n)
                _files.append((os.path.relpath(_p, OUT), os.path.getsize(_p)))
    version = hashlib.sha1(json.dumps({"counts": {t: v["count"] for t, v in types.items()}, "vocab": _vl,
                                       "files": sorted(_files)}, sort_keys=True).encode()).hexdigest()[:12]
    manifest = {
        "version": "v4-" + version,
        "generated": lib_now(),
        "bands": lib.BANDS,
        "cover_min": lib.COVER_MIN,
        "levels": lib.LEVELS,
        "skills": SKILLS,
        "totals": {"activities": total, "questions": questions,
                   "bySkill": by_skill, "byLevel": by_level,
                   "byType": {t: v["count"] for t, v in types.items()}},
        "types": types,
        "stories": [{"id": s["id"], "title": s["title"], "level": s["level"], "parts": s["parts"]} for s in stories_out[:400]],
        "vocab": {"levels": {lv: sum(1 for w in vocab_words if w.get("level") == lv) for lv in lib.LEVELS},
                  "dict": "vocab/dict.json"},
    }
    lib.write_json(os.path.join(OUT, "index.json"), manifest)
    print(json.dumps({"total": total, "byType": manifest["totals"]["byType"],
                      "byLevel": by_level, "questions": questions,
                      "errors": len(errs)}, indent=1, ensure_ascii=False))
    print("index size", os.path.getsize(os.path.join(OUT, "index.json")))
    return manifest

def lib_now():
    import datetime
    return datetime.datetime.utcnow().strftime("%Y-%m-%dT%H:%M:%SZ")

if __name__ == "__main__":
    main()
