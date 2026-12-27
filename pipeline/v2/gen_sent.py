"""Sentence-level activities: dictation, word order, shadowing, audio cloze.
Each pool sentence is consumed once, so no two activities repeat a sentence."""
import json, os, random, re
import lib

TOPIC_RULES = [
    ("People", r"\b(was born|died|born in|his wife|her husband|he became|she became|biography|married)\b"),
    ("Law", r"\b(law|court|judge|lawyer|contract|legal|police|crime|prison|trial|rights|guilty)\b"),
    ("Work", r"\b(work|job|office|manager|company|meeting|boss|employ|staff|career|project|deadline)\b"),
    ("Money", r"\b(money|bank|pay|price|cost|buy|sell|loan|tax|account|cheap|expensive|salary)\b"),
    ("Travel", r"\b(travel|train|airport|plane|flight|hotel|ticket|station|trip|abroad|passport)\b"),
    ("Health", r"\b(doctor|hospital|health|sick|pain|medicine|sleep|tired|ill|exercise|diet)\b"),
    ("Food", r"\b(food|eat|cook|restaurant|meal|bread|coffee|tea|dinner|lunch|breakfast|kitchen)\b"),
    ("Technology", r"\b(computer|phone|internet|software|data|screen|online|app|email|digital)\b"),
    ("Science", r"\b(science|research|study|theory|energy|climate|species|cell|space|experiment)\b"),
    ("Education", r"\b(school|student|teacher|learn|lesson|exam|university|class|book|study)\b"),
    ("Culture", r"\b(film|music|book|story|art|paint|theatre|song|writer|museum)\b"),
    ("Sport", r"\b(team|game|play|match|win|lose|coach|player|ball|race|train)\b"),
    ("Relationships", r"\b(friend|family|mother|father|sister|brother|love|marry|wife|husband|child)\b"),
    ("Places", r"\b(city|town|street|village|country|river|mountain|building|garden|park|bridge|cathedral|station|square|harbour|harbor|coast|island|castle|museum)\b"),
    ("Transport", r"\b(car|bus|road|drive|bike|traffic|engine|park|wheel)\b"),
]

def topic_of(text, default="Daily life"):
    """Topic from the text itself: distinct keyword types, not raw hits, and a
    biography gets People even when it mentions a wife or a wedding."""
    low = text.lower()
    years = len(re.findall(r"\b(1[5-9]\d\d|20[0-2]\d)\b", low))
    if years >= 2 and re.search(r"\b(born|died|was an? |became)\b", low):
        return "People"
    best, score = default, 0
    for name, rx in TOPIC_RULES:
        found = set(re.findall(rx, low))
        n = len(found)
        if n > score:
            best, score = name, n
    return best if score >= 2 else default

class Pool:
    def __init__(self, path=None):
        self.data = json.load(open(path or os.path.join(lib.DATA, "pool.json")))
        self.cursor = {lv: 0 for lv in lib.LEVELS}
        self.order = list(lib.LEVELS)

    def take(self, level, n):
        """Take n sentences at `level`, falling back to the nearest level with stock."""
        out = []
        i = self.order.index(level)
        for lv in [level] + [self.order[j] for j in range(len(self.order)) if j != i]:
            while len(out) < n and self.cursor[lv] < len(self.data[lv]):
                out.append((lv, self.data[lv][self.cursor[lv]]))
                self.cursor[lv] += 1
            if len(out) >= n:
                break
        return out

def blanks_for(sentence, k=1, rng=None):
    rng = rng or random
    cands = [w for w in lib.content_words(sentence) if w.isalpha() and len(w) >= 4]
    if len(cands) < k:
        return []
    picks = rng.sample(cands, k)
    return picks

def options_for(sentence, answer, pool_words, rng):
    others = [w for w in lib.content_words(sentence) if w.lower() != answer.lower()]
    rng.shuffle(others)
    opts = [answer]
    for w in others:
        if w.lower() not in [o.lower() for o in opts] and abs(len(w) - len(answer)) <= 3:
            opts.append(w)
        if len(opts) == 4:
            break
    while len(opts) < 4:
        w = rng.choice(pool_words)
        if w.lower() not in [o.lower() for o in opts]:
            opts.append(w)
    return opts

def gen_dictation(pool, spec, rng, extra_words):
    out = []
    for level, n in spec.items():
        for lv, s in pool.take(level, n):
            out.append({
                "id": f"d_{len(out):06d}",
                "type": "dictation", "skill": "listening",
                "level": lv, "topic": topic_of(s),
                "text": s, "words": len(s.split()),
                "minutes": 1,
            })
    return out

def gen_order(pool, spec, rng, extra_words):
    out = []
    for level, n in spec.items():
        for lv, s in pool.take(level, n):
            words = s.rstrip(".!?").split()
            if not (5 <= len(words) <= 14):
                continue
            out.append({
                "id": f"o_{len(out):06d}",
                "type": "order", "skill": "grammar",
                "level": lv, "topic": topic_of(s),
                "answer": s, "tokens": words,
                "hint": words[0], "minutes": 1,
            })
    return out

def gen_shadow(pool, spec, rng, extra_words):
    out = []
    tips = ["Keep the rhythm, not only the words.", "Link the words: no gap between them.",
            "Copy the stress on the important word.", "Slow down on the long words.",
            "Say it twice: once slow, once at speed."]
    for level, n in spec.items():
        for lv, s in pool.take(level, n):
            out.append({
                "id": f"sh_{len(out):06d}",
                "type": "shadow", "skill": "listening",
                "level": lv, "topic": topic_of(s),
                "text": s, "words": len(s.split()),
                "tip": rng.choice(tips), "minutes": 1,
            })
    return out

def gen_lcloze(pool, spec, rng, extra_words):
    out = []
    for level, n in spec.items():
        for lv, s in pool.take(level, n):
            picks = blanks_for(s, 1, rng)
            if not picks:
                continue
            ans = picks[0]
            opts = options_for(s, ans, extra_words, rng)
            masked = re.sub(r"\b" + re.escape(ans) + r"\b", "_____", s, count=1)
            if "_____" not in masked:
                continue
            ordered = opts[:]
            rng.shuffle(ordered)
            out.append({
                "id": f"lc_{len(out):06d}",
                "type": "lcloze", "skill": "listening",
                "level": lv, "topic": topic_of(s),
                "text": masked, "audio": s,
                "options": ordered, "answer": ordered.index(ans),
                "minutes": 1,
            })
    return out

SPEC = {
    "dictation": {"A2": 7200, "B1": 7800, "B2": 5800, "C1": 4600},
    "order": {"A2": 3400, "B1": 3600, "B2": 2600, "C1": 2000},
    "shadow": {"A2": 4400, "B1": 4700, "B2": 3400, "C1": 2700},
    "lcloze": {"A2": 4400, "B1": 4700, "B2": 3400, "C1": 2700},
}

def run(seed=7):
    rng = random.Random(seed)
    pool = Pool()
    # extra distractor words: frequent words from the pool itself
    extra = []
    for lv in lib.LEVELS:
        extra += [w for s in pool.data[lv][:8000] for w in lib.content_words(s)]
    extra = list(dict.fromkeys(extra))
    items = {
        "dictation": gen_dictation(pool, SPEC["dictation"], rng, extra),
        "order": gen_order(pool, SPEC["order"], rng, extra),
        "shadow": gen_shadow(pool, SPEC["shadow"], rng, extra),
        "lcloze": gen_lcloze(pool, SPEC["lcloze"], rng, extra),
    }
    for k, v in items.items():
        print(k, len(v), {lv: sum(1 for x in v if x["level"] == lv) for lv in lib.LEVELS})
    return items

if __name__ == "__main__":
    items = run()
    lib.write_json(os.path.join(lib.DATA, "sent_items.json"), items)
    print("saved")
