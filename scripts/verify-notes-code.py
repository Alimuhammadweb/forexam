#!/usr/bin/env python3
"""
QA for the study notes (no database needed).

  python3 scripts/verify-notes-code.py            # check: run everything, compare with prisma/notes-data/flag-review.json
  python3 scripts/verify-notes-code.py --write    # regenerate prisma/notes-data/flag-review.json

1. Executes every Python example of the archive (chapter by chapter, snippets share one temp dir) and compares stdout
   with the stated output. Nothing is changed in the notes; a mismatch is only reported.
2. Re-checks the code/output claims made in the verification list by executing small independent snippets.
   A claim that passes -> status CORRECTED (the notes already show the verified value, the source document differs).
   A claim that fails -> downgraded to UNRESOLVED automatically.
3. Every other item keeps a manually assigned status: UNRESOLVED (needs instructor/textbook), MISSING (absent from the
   supplied materials) or INFO (remark, no action). Statuses are never inferred from wording at import time.
"""
import json, os, subprocess, sys, tempfile, datetime, collections
from collections import defaultdict
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "prisma/notes-data/UniPrep_Study_Notes.json")
OUT = os.path.join(ROOT, "prisma/notes-data/flag-review.json")
data = json.load(open(SRC, encoding="utf-8"))
norm = lambda s: "\n".join(l.rstrip() for l in (s or "").strip().replace("\r\n", "\n").split("\n"))

# ---------- 1. execute all concept examples ----------
def run_examples():
    total = ok = 0; bad = []
    for s in data["subjects"]:
        for t in s["topics"]:
            cs = [i for st in t["subtopics"] for i in st["items"] if i["type"] == "concept"]
            if not cs: continue
            with tempfile.TemporaryDirectory() as td:
                for it in cs:
                    total += 1; p = os.path.join(td, "x.py"); open(p, "w", encoding="utf-8").write(it["code"])
                    try:
                        r = subprocess.run([sys.executable, "-I", p], capture_output=True, text=True, timeout=10, stdin=subprocess.DEVNULL, cwd=td)
                        if r.returncode == 0 and norm(r.stdout) == norm(it["output"]): ok += 1
                        else: bad.append(it["id"])
                    except subprocess.TimeoutExpired: bad.append(it["id"])
    return total, ok, bad

# ---------- 2. claim checks (list number -> (resolution text, check function)) ----------
items = {i["id"]: i for s in data["subjects"] for t in s["topics"] for st in t["subtopics"] for i in st["items"]}
def raises(code, exc):
    try: exec(code, {}); return False
    except exc: return True
    except Exception: return False

def c81():
    f = lambda t: sum(1 for ch in t.lower() if ch in "aeiou")
    return [f("Hello World"), f("Python is Fun!"), f("AI and Machine Learning")] == [3, 3, 9] and norm(items["prog-02-024"]["output"]).split("\n")[:3] == ["3", "3", "9"]
def c82():
    import re; w = re.findall(r"[a-z]+", "Python is great! Python is fun. Python, Python, Python!!!".lower()); c = collections.Counter(w)
    return c == {"python": 5, "is": 2, "great": 1, "fun": 1} and "learning" not in c
def c92(): return [c for c in "Hello!" if c.lower() not in "aeiou"] == ["H", "l", "l", "!"]
def c95(): return raises("for x in range(3):\n    a.append(x)", NameError)
def c96():
    bug = lambda x: "Two" if x % 2 == 0 else "Three" if x % 3 else "not 2, not 3"
    ok = lambda x: "Two" if x % 2 == 0 else "Three" if x % 3 == 0 else "not 2, not 3"
    return bug(1) == "Three" and ok(1) == "not 2, not 3" and bug(3) == "not 2, not 3" and ok(3) == "Three"
def c97(): return raises("number = lambda y: y * 2\nprint(number(x))", NameError) and (lambda y: y * 2)(5) == 10
def c100():
    d = {30: "Tom", 18: "Anisha", 20: "Jim"}; f = {"apple": 3, "banana": 1}
    return list(dict(sorted(d.items())).keys()) == [18, 20, 30] and sorted(f.items(), reverse=True)[0] == ("banana", 1)
def c120():
    return datetime.datetime.fromtimestamp(1712012345, datetime.timezone.utc).strftime("%Y-%m-%d %H:%M:%S") == "2024-04-01 22:59:05"
def c121():
    from collections import defaultdict as dd; d = dd(int); d["a"] += 1; d["b"] += 2
    return repr(d) == "defaultdict(<class 'int'>, {'a': 1, 'b': 2})" and "{'a': 1, 'b': 2}" in items["prog-10-002"]["output"]
def c129(): return "'va'" in items["prog-11-006"]["output"] and sorted(set("Men javani va pythonni o'rganaman".split()) - set("Men pythonni yaxshi ko'raman".split())) == ["javani", "o'rganaman", "va"]
def c130():
    g = {}
    for w in ["olma", "apelsin", "banan", "gilos", "rezavor"]: g.setdefault(w[-1], []).append(w)
    return g == {"a": ["olma"], "n": ["apelsin", "banan"], "s": ["gilos"], "r": ["rezavor"]} and "'n': ['apelsin', 'banan']" in items["prog-11-005"]["output"]
CHECKS = {
 81: ("count_vowels natijalari kod bilan tekshirildi: 3, 3 va 9. Konspektdagi misol shu qiymatlarni beradi; manbadagi 4 va 10 xato.", c81),
 82: ("Matndagi soʻzlar sanaldi: python 5, is 2, great 1, fun 1; “learning” yoʻq. Manbadagi kutilgan natija xato.", c82),
 92: ("“Hello!” dagi unli boʻlmagan belgilar kod bilan sanaldi: ['H', 'l', 'l', '!']. Manbadagi izoh chala.", c92),
 95: ("Kod ishga tushirildi: a = [] yaratilmasa NameError chiqadi. Konspektdagi misol a ni oldindan yaratadi.", c95),
 96: ("Ikkala lambda x = 1 va x = 3 uchun solishtirildi: manbadagi variant xato natija beradi, toʻgʻri variant — “Two”/“Three”/“not 2, not 3”.", c96),
 97: ("Kod ishga tushirildi: x aniqlanmagan holda number(x) NameError beradi; number(5) ishlaydi.", c97),
 100: ("Kod ishga tushirildi: sorted(d.items()) KALIT boʻyicha saralaydi (18, 20, 30); qiymat boʻyicha emas.", c100),
 120: ("1712012345 → 2024-04-01 22:59:05 UTC (kod bilan tekshirildi). Manbadagi 12:39:05 xato.", c120),
 121: ("print(defaultdict(int)) “defaultdict(<class 'int'>, {...})” koʻrinishida chiqadi; konspekt dict(d) ni chop etadi.", c121),
 129: ("Kod bilan tekshirildi: toʻgʻri natija {'javani', 'va', \"o'rganaman\"}. Manbadagi kutilgan natija “va” ni tushirib qoldirgan.", c129),
 130: ("Kod bilan tekshirildi: “banan” oxirgi harfi 'n' boʻyicha guruhlanadi. Manbadagi 'a' kaliti xato.", c130),
}

# ---------- 3. manual statuses for all 130 (U=UNRESOLVED, M=MISSING, I=INFO, C=checked by execution above) ----------
S = {}
def put(st, *nums):
    for n in nums: S[n] = st
put("U", 1,5,6,7,9,10,15,19,21,25,29,32,36,38,40,45,53,54,64,66,67,71,72,85,88,90,98,107,116,126,128)
put("M", 2,3,11,12,13,14,16,17,20,22,26,28,31,33,37,39,41,42,44,46,47,51,52,62,63,65,69,73,75,76,78,79,83,84,94,103,104,117,118,119,123,124)
put("I", 4,8,18,23,24,27,30,34,35,43,48,49,50,55,56,57,58,59,60,61,68,70,74,77,80,86,87,89,91,93,99,101,102,105,106,108,109,110,111,112,113,114,115,122,125,127)
put("C", *CHECKS.keys())
assert sorted(S) == list(range(1, 131)), "every verification item must have exactly one status"
STATUS = {"U": "UNRESOLVED", "M": "MISSING", "I": "INFO", "C": "CORRECTED"}
RES = {
 "UNRESOLVED": "Manbada noaniq yoki ziddiyatli. Konspektda manbadagi shakli saqlangan; oʻqituvchi yoki darslikdan tasdiqlang.",
 "MISSING": "Taqdim etilgan materiallarda bu maʼlumot yoʻq. Hech narsa qoʻshilmagan; qoʻshimcha manba kerak.",
 "INFO": "Maʼlumot uchun; harakat talab qilinmaydi.",
}

def main():
    write = "--write" in sys.argv
    total, ok, bad = run_examples()
    print(f"Python examples executed: {ok}/{total} match their stated output" + (f"  MISMATCH: {bad}" if bad else ""))
    review, downgraded = {}, []
    for n in range(1, 131):
        st = STATUS[S[n]]; entry = {"status": st}
        if S[n] == "C":
            text, fn = CHECKS[n]
            try: passed = bool(fn())
            except Exception: passed = False
            print(f"  claim #{n:<3} {'PASS' if passed else 'FAIL'}")
            if passed: entry["resolution"] = text; entry["verifiedBy"] = "execution"
            else: entry["status"] = "UNRESOLVED"; entry["resolution"] = RES["UNRESOLVED"]; downgraded.append(n)
        else: entry["resolution"] = RES[st]
        review[str(n)] = entry
    cnt = collections.Counter(e["status"] for e in review.values()); print("status counts:", dict(cnt), "| downgraded:", downgraded)
    if bad or downgraded: print("QA FAILED"); sys.exit(1)
    doc = {"_comment": "Generated by scripts/verify-notes-code.py. Key = number in UniPrep_Verification_List.md.", "examples": {"total": total, "matching": ok}, "flags": review}
    if write:
        json.dump(doc, open(OUT, "w", encoding="utf-8"), ensure_ascii=False, indent=1); print("written", OUT)
    else:
        cur = json.load(open(OUT, encoding="utf-8")); print("flag-review.json up to date:", cur["flags"] == review)
        if cur["flags"] != review: sys.exit(1)
main()
