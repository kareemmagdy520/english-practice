"""Check every generated question against its own source material.

For each type the correct answer has to be provable from what the learner is
given: the sentence has to be in the passage, the missing word has to be the
one the audio says, the tokens have to rebuild the sentence.
"""
import json, os, re
import lib

def norm(s):
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9' ]", " ", (s or "").lower())).strip()

def check_reading(it):
    text = norm(it["text"])
    bad = []
    for q in it.get("questions", []):
        opts = q.get("options", [])
        if len(opts) != 4 or not (0 <= q.get("answer", -1) < 4):
            bad.append("shape")
            continue
        if q["q"].startswith("Which sentence is in the text"):
            if norm(opts[q["answer"]]) not in text:
                bad.append("correct-not-in-text")
            for k, o in enumerate(opts):
                if k != q["answer"] and norm(o) in text:
                    bad.append("distractor-in-text")
        elif q["q"].startswith("Which sentence is NOT in the text"):
            if norm(opts[q["answer"]]) in text:
                bad.append("not-in-text-is-in-text")
            for k, o in enumerate(opts):
                if k != q["answer"] and norm(o) not in text:
                    bad.append("true-sentence-missing")
        elif q["q"].startswith("Complete the sentence"):
            m = re.search(r"“(.+)”", q["q"])
            if not m:
                bad.append("no-sentence")
                continue
            filled = m.group(1).replace("_____", opts[q["answer"]])
            if norm(filled) not in text:
                bad.append("cloze-not-in-text")
    return bad

def check_listening(it):
    body = norm(" ".join(l["text"] for l in it["lines"]))
    bad = []
    for q in it.get("questions", []):
        m = re.search(r"“(.+)”", q.get("q", ""))
        if m:
            filled = m.group(1).replace("_____", q["options"][q["answer"]])
            if norm(filled) not in body:
                bad.append("cloze-not-in-audio")
        elif q.get("q", "").startswith("Which line is NOT"):
            if norm(q["options"][q["answer"]]) in body:
                bad.append("not-in-audio-is-in-audio")
            for k, o in enumerate(q["options"]):
                if k != q["answer"] and norm(o) not in body:
                    bad.append("line-missing")
    return bad

def check_lcloze(it):
    audio = norm(it.get("audio", ""))
    ans = norm(it["options"][it["answer"]])
    words = [w for w in audio.split() if w]
    if ans not in words:
        return ["answer-not-in-audio"]
    return []

def check_cloze(it):
    n = it["text"].count("_____")
    if n == 0:
        return ["no-gap"]
    if n != len(it.get("blanks", [])):
        return ["gap-count"]
    for b in it["blanks"]:
        if b["options"][b["answerIndex"]] != b["answer"]:
            return ["blank-answer-mismatch"]
    return []

def check_order(it):
    return [] if norm(" ".join(it["tokens"])) == norm(it["answer"]) else ["tokens-mismatch"]

def check_vgap(it):
    return [] if "_____" in it["text"] else ["no-gap"]

def check_grammar(it):
    if it.get("choice"):
        return [] if len(it.get("options", [])) == 4 else ["options"]
    if "___" not in it["q"] and "_____" not in it["q"]:
        return ["no-gap"]
    if len(set(o.lower() for o in it["options"])) != 4:
        return ["options"]
    return []

def check_errorfix(it):
    return [] if norm(it["wrong"]) != norm(it["right"]) else ["same"]

def check_roleplay_long(it):
    bad = []
    for turn in it.get("turns", []):
        if len(turn.get("options", [])) != 4 or not (0 <= turn.get("answer", -1) < 4):
            bad.append("turn-shape")
        if turn.get("options", [""])[turn.get("answer", 0)] != turn.get("model"):
            bad.append("model-not-the-answer")
    return bad

def check_conversation(it):
    bad = []
    if len(it.get("turns", [])) < 30:
        bad.append("too-short")
    for turn in it.get("turns", []):
        if not turn.get("model") or not turn.get("chunk"):
            bad.append("turn-empty")
    return bad

CHECKS = {"conversation": check_conversation, "roleplay_long": check_roleplay_long, "reading": check_reading, "listening": check_listening, "lcloze": check_lcloze,
          "cloze": check_cloze, "order": check_order, "vgap": check_vgap,
          "grammar": check_grammar, "errorfix": check_errorfix}

def distractor_audit(index, root):
    tot = same = 0
    per_type = {}
    for t, meta in index["types"].items():
        for row in meta["chunks"]:
            for it in json.load(open(os.path.join(root, row["path"])))["items"]:
                for q in it.get("questions", []) or []:
                    srcs = q.get("d_src")
                    if not srcs:
                        continue
                    for s in srcs:
                        if s in ("correct", "fake", "in-text"):
                            continue
                        tot += 1
                        per_type.setdefault(t, [0, 0])
                        per_type[t][1] += 1
                        if s in ("mutated", "same-bucket"):
                            same += 1
                            per_type[t][0] += 1
    return tot, same, per_type

def main():
    root = os.path.join(lib.ROOT, "content")
    index = json.load(open(os.path.join(root, "index.json")))
    out = {}
    examples = {}
    for t, meta in index["types"].items():
        fn = CHECKS.get(t)
        if not fn:
            continue
        tot = bad = 0
        for row in meta["chunks"]:
            doc = json.load(open(os.path.join(root, row["path"])))
            for it in doc["items"]:
                tot += 1
                problems = fn(it)
                if problems:
                    bad += 1
                    examples.setdefault(t + ":" + problems[0], it.get("id"))
        out[t] = {"items": tot, "failed": bad, "ok_pct": round(100 * (tot - bad) / max(1, tot), 2)}
        print("%-10s %6d items %6d failed %6.2f%% ok" % (t, tot, bad, out[t]["ok_pct"]), flush=True)
    tot, same, per_type = distractor_audit(index, root)
    print("distractors: %d checked, %d same-topic (%.2f%%)" % (tot, same, 100 * same / max(1, tot)))
    for t, (s, n) in per_type.items():
        print("   %-10s %5.1f%% same-topic (%d)" % (t, 100 * s / max(1, n), n))
    print(json.dumps({"by_type": out, "examples": examples,
                      "distractors": {"checked": tot, "same_topic": same}}, indent=1))

if __name__ == "__main__":
    main()
