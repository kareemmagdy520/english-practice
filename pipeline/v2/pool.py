"""Build the sentence pool: real sentences from Tatoeba, graded by coverage,
plus complete sentences lifted from the reading library. One sentence is used
by one activity only, so the library never repeats itself."""
import bz2, json, os
import lib

TATOEBA = "/workspace/data/tat.tsv"
CACHE = os.path.join(lib.DATA, "pool.json")
CAP = 60000

def from_tatoeba():
    out = {"A2": [], "B1": [], "B2": [], "C1": []}
    seen = set()
    with open(TATOEBA, encoding="utf-8", errors="ignore") as fh:
        for line in fh:
            parts = line.rstrip("\n").split("\t")
            if len(parts) < 2:
                continue
            s = lib.clean_sentence(parts[1])
            if not s or not s.isascii():
                continue
            low = s.lower()
            if any(x in low for x in ("tatoeba", "http", "@", "...", "tom ", "mary ")):
                continue
            k = lib.norm_key(s)
            if k in seen:
                continue
            seen.add(k)
            lv = lib.level_for(s)
            if lv and len(out[lv]) < CAP:
                out[lv].append(s)
    return out

def from_passages():
    out = {"A2": [], "B1": [], "B2": [], "C1": []}
    seen = set()
    base = os.path.join(lib.SRC, "reading")
    for f in sorted(os.listdir(base)):
        if not f.endswith(".json"):
            continue
        for p in json.load(open(os.path.join(base, f)))["passages"]:
            text = lib.clean_wiki(p["text"])
            for s in lib.sentences(text):
                s = lib.clean_sentence(s)
                if not s or not s.isascii():
                    continue
                k = lib.norm_key(s)
                if k in seen:
                    continue
                seen.add(k)
                lv = lib.level_for(s)
                if lv:
                    out[lv].append(s)
    return out

def build():
    tat = from_tatoeba()
    pas = from_passages()
    pool = {}
    for lv in lib.LEVELS:
        ded = lib.Dedupe()
        keep = [s for s in (pas.get(lv, []) + tat.get(lv, [])) if ded.add(s)]
        pool[lv] = keep
        print(lv, "passage", len(pas.get(lv, [])), "tatoeba", len(tat.get(lv, [])), "kept", len(keep), flush=True)
    lib.write_json(CACHE, pool)
    print("written", CACHE, flush=True)

if __name__ == "__main__":
    build()
