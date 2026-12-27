"""Shared text tools for the v4 content line: frequency bands, cleaning,
level assignment by coverage (i+1), sentence splitting, near-duplicate control."""
import bz2, hashlib, json, math, os, re

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
DATA = os.path.join(HERE, "data")
SRC = "/workspace/src-content"
FREQ = "/workspace/data/freq.txt"

BANDS = {"A2": 1500, "B1": 3500, "B2": 6500, "C1": 10000}
LEVELS = ["A2", "B1", "B2", "C1"]
COVER_MIN = 0.95

STOP = set("""a an the and or but if of to in on at for from by with about into over after before
between during without within across through under above below is am are was were be been being
do does did done have has had having will would shall should can could may might must not no nor
so than that this these those there here it its it's i you he she we they me him her us them my
your his their our mine yours theirs ours what which who whom whose when where why how all any both
each few more most other some such only own same too very just as also then once again""".split())

IRREG = {
 "go":"went","see":"saw","take":"took","write":"wrote","speak":"spoke","make":"made","give":"gave",
 "come":"came","know":"knew","think":"thought","buy":"bought","send":"sent","find":"found","get":"got",
 "say":"said","tell":"told","bring":"brought","begin":"began","drink":"drank","eat":"ate","feel":"felt",
 "leave":"left","meet":"met","pay":"paid","read":"read","run":"ran","sit":"sat","sleep":"slept",
 "teach":"taught","understand":"understood","wear":"wore","win":"won","lose":"lost","choose":"chose",
 "drive":"drove","fall":"fell","forget":"forgot","hear":"heard","keep":"kept","put":"put","sell":"sold",
 "show":"showed","stand":"stood","swim":"swam","break":"broke","catch":"caught","cost":"cost","cut":"cut",
}
PAST_OF = {v: k for k, v in IRREG.items()}

def load_freq():
    ranks = {}
    with open(FREQ, encoding="utf-8", errors="ignore") as fh:
        for i, line in enumerate(fh):
            w = line.strip().lower()
            if w and w not in ranks:
                ranks[w] = i + 1
    return ranks

RANKS = load_freq()

def lemma(w):
    w = w.lower()
    if w in RANKS:
        return w
    for suf, cut in (("ies", 3), ("ves", 3), ("ing", 3), ("ied", 3), ("ed", 2), ("es", 2), ("s", 1), ("ly", 2), ("er", 2), ("est", 3)):
        if w.endswith(suf) and len(w) - cut >= 2:
            base = w[: len(w) - cut]
            cands = [base, base + "e", base + "y"]
            if suf in ("ing", "ed", "er", "est") and len(base) > 2 and base[-1] == base[-2]:
                cands.append(base[:-1])
            for c in cands:
                if c in RANKS:
                    return c
    return w

TOKEN = re.compile(r"[A-Za-z][A-Za-z'\-]*")

def tokens(text):
    return TOKEN.findall(text)

def known(w, level):
    """A token counts as known at `level` when it is inside that level's band,
    or is a short function word, number, or capitalised proper noun."""
    band = BANDS[level]
    if len(w) <= 2:
        return True
    r = RANKS.get(w.lower()) or RANKS.get(lemma(w))
    if r is not None and r <= band:
        return True
    return False

def coverage(text, level):
    toks = tokens(text)
    if not toks:
        return 0.0
    hit = 0
    for t in toks:
        if t[0].isupper() and RANKS.get(t.lower()) is None:
            hit += 1  # proper noun: understood as a name
        elif known(t, level):
            hit += 1
    return hit / len(toks)

def level_for(text, min_level="A2"):
    """Lowest level at which the text reaches COVER_MIN coverage (i+1)."""
    for lv in LEVELS:
        if LEVELS.index(lv) < LEVELS.index(min_level):
            continue
        if coverage(text, lv) >= COVER_MIN:
            return lv
    return None  # too hard even for C1 -> not used as a passage

ART = re.compile(r"(?:thumb|frame|right|left|\d{2,4}px|[a-z]{2,4})\|", re.I)
def clean_wiki(text):
    t = text or ""
    t = re.sub(r"\[\[([^\]|]*\|)?([^\]]*)\]\]", r"\2", t)
    t = re.sub(r"\{\{[^}]*\}\}", " ", t)
    t = re.sub(r"<[^>]{1,40}>", " ", t)
    # drop leading media/caption fragments such as "thumb|300px|A blind man ..."
    t = re.sub(r"\bthumb\|[^.]{0,160}?\.", " ", t, flags=re.I)
    t = re.sub(r"\b(?:right|left|\d{2,4}px)\|[^.]{0,120}?\.", " ", t, flags=re.I)
    t = re.sub(r"\(listen\)|\(help·info\)", " ", t, flags=re.I)
    t = re.sub(r"\s+([,.;:!?])", r"\1", t)
    t = re.sub(r"[ \t]{2,}", " ", t)
    t = re.sub(r"\n{3,}", "\n\n", t)
    return t.strip()

SENT_SPLIT = re.compile(r"(?<=[.!?])\s+(?=[A-Z\"'])")
def sentences(text):
    out = []
    for para in re.split(r"\n{2,}", text):
        for s in SENT_SPLIT.split(para.replace("\n", " ")):
            s = s.strip()
            if 4 <= len(s.split()) <= 40:
                out.append(s)
    return out

BAD_TOKENS = re.compile(r"[|\[\]{}<>_=*#@/\\^~`]|\d{3,}|https?:|www\.|\.com", re.I)
def clean_sentence(s):
    s = re.sub(r"\s+", " ", s).strip()
    if not s or BAD_TOKENS.search(s):
        return None
    if not re.match(r"^[A-Z\"'(]", s):
        return None
    if not re.search(r"[.!?]$", s):
        s += "."
    words = s.split()
    if not (5 <= len(words) <= 16):
        return None
    if sum(1 for w in words if w[0].isupper()) > 4:
        return None
    if s.count(",") > 2:
        return None
    return s

def shingles(text, k=5):
    w = [x.lower() for x in TOKEN.findall(text)]
    if len(w) < k:
        return {" ".join(w)} if w else set()
    return {" ".join(w[i:i + k]) for i in range(len(w) - k + 1)}

def simhash(sh):
    v = [0] * 64
    for s in sh:
        h = int(hashlib.md5(s.encode()).hexdigest()[:16], 16)
        for i in range(64):
            v[i] += 1 if (h >> i) & 1 else -1
    out = 0
    for i in range(64):
        if v[i] > 0:
            out |= 1 << i
    return out

class Dedupe:
    """Near-duplicate guard: simhash prefix buckets + exact normalised text set."""
    def __init__(self, dist=3):
        self.dist = dist
        self.buckets = {}
        self.exact = set()

    def add(self, text):
        if not isinstance(text, str):
            text = str(text or "")
        norm = re.sub(r"[^a-z0-9 ]", "", text.lower())
        norm = re.sub(r"\s+", " ", norm).strip()
        if not norm:
            return False
        if norm in self.exact:
            return False
        h = simhash(shingles(norm))
        for shift in (0, 16, 32):
            key = (shift, (h >> shift) & 0xFFFF)
            for other in self.buckets.get(key, ()):
                if bin(other ^ h).count("1") <= self.dist:
                    return False
        self.exact.add(norm)
        for shift in (0, 16, 32):
            self.buckets.setdefault((shift, (h >> shift) & 0xFFFF), []).append(h)
        return True

SWAPS = [("north", "south"), ("south", "north"), ("east", "west"), ("west", "east"),
         ("left", "right"), ("right", "left"), ("northern", "southern"), ("southern", "northern"),
         ("morning", "evening"), ("evening", "morning"), ("Monday", "Thursday"), ("Tuesday", "Friday"),
         ("before", "after"), ("after", "before"), ("more than", "fewer than"), ("largest", "smallest"),
         ("oldest", "newest"), ("first", "second"), ("begin", "end"), ("increase", "decrease"),
         ("opened", "closed"), ("won", "lost"), ("bought", "sold"), ("above", "below"),
         ("million", "thousand"), ("thousand", "hundred"), ("main", "only"), ("most", "some"),
         ("always", "never"), ("often", "rarely"), ("same", "different"), ("new", "old"),
         ("long", "short"), ("high", "low"), ("early", "late"), ("inside", "outside"),
         ("near", "far from"), ("during", "outside"), ("because of", "in spite of"),
         ("allowed", "forbidden"), ("possible", "impossible"), ("include", "exclude")]

def mutate_sentence(s, text, rng, names=None):
    """A sentence that looks like the passage but is not in it: swap a year, a
    number, a direction, a time word or a name. Same shape, same topic."""
    out = []
    for m in re.finditer(r"\b(1[3-9]\d\d|20[0-2]\d)\b", s):
        y = int(m.group(1))
        for delta in (-37, -13, 11, 26, 44, 58):
            ny = y + delta
            if 1300 < ny < 2026:
                out.append(s[:m.start()] + str(ny) + s[m.end():])
    for m in re.finditer(r"\b(\d{1,3})\b", s):
        n = int(m.group(1))
        if 0 < n < 900:
            for add in (2, 3, 5, 7, 11):
                out.append(s[:m.start()] + str(n + add) + s[m.end():])
    for a, b in SWAPS:
        if re.search(r"\b" + a + r"\b", s, re.I):
            out.append(re.sub(r"\b" + a + r"\b", b, s, count=1, flags=re.I))
    # proper nouns are not swapped: the result reads like a typo, not a wrong fact
    norm_text = norm_key(text)
    keep = []
    for cand in out:
        if cand.strip() == s.strip():
            continue
        if norm_key(cand) in norm_text:
            continue
        words = [w.lower() for w in TOKEN.findall(cand)]
        if any(words[i] == words[i + 1] for i in range(len(words) - 1)):
            continue
        if len(set(words)) < len(words) * 0.6:
            continue
        keep.append(cand)
    rng.shuffle(keep)
    return keep

def norm_key(text):
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9 ]", "", text.lower())).strip()

def content_words(sent):
    out = []
    for w in TOKEN.findall(sent):
        lw = w.lower()
        if len(lw) < 4 or lw in STOP:
            continue
        out.append(w)
    return out

def load_json(path, default=None):
    try:
        with open(path, encoding="utf-8") as fh:
            return json.load(fh)
    except FileNotFoundError:
        return default

def write_json(path, obj, indent=None):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as fh:
        json.dump(obj, fh, ensure_ascii=False, separators=(",", ":") if indent is None else None,
                  indent=indent, sort_keys=False)
