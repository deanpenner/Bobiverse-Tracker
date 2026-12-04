#!/usr/bin/env python3
"""Checks the Bob Map data files.

Run it from the project folder:   python tools/validate.py
GitHub runs it on every pull request. It fails (exit code 1) on errors and
prints warnings for things worth a second look. Standard library only.

The golden rule it enforces: nothing may be revealed before the chapter
that reveals it. A Bob, trip or note can only point at star systems and
Bobs the reader has already met by that chapter.
"""
import csv, math, os, re, sys

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data")
GH = os.environ.get("GITHUB_ACTIONS") == "true"
errors, warnings = [], []

REQUIRED = {
    "books.csv": ["book", "title"],
    "chapters.csv": ["book", "chapter", "date"],
    "systems.csv": ["name", "first_book", "first_chapter", "ra_hours", "dec_degrees", "distance_ly"],
    "bobs.csv": ["name", "first_book", "first_chapter"],
    "trips.csv": ["bob", "to", "arrive_year", "reveal_book", "reveal_chapter"],
    "events.csv": ["book", "chapter", "who", "text"],
    "milestones.csv": ["book", "chapter", "year", "place", "text"],
    "facts.csv": ["book", "chapter", "text"],
    "background_stars.csv": ["ra_hours", "dec_degrees", "distance_ly"],
    "regions.csv": ["name", "first_book", "first_chapter", "ra_hours", "dec_degrees", "distance_ly"],
}

def report(kind, f, line, msg):
    (errors if kind == "error" else warnings).append((f, line, msg))

def load(name):
    path = os.path.join(ROOT, name)
    if not os.path.exists(path):
        report("error", name, 1, "file is missing"); return []
    with open(path, newline="", encoding="utf-8-sig") as fh:
        rd = csv.DictReader(fh)
        head = [h.strip() for h in (rd.fieldnames or [])]
        for col in REQUIRED[name]:
            if col not in head:
                report("error", name, 1, f"missing column '{col}'")
        rows = []
        for i, r in enumerate(rd, start=2):
            r = {(k or "").strip(): (v or "").strip() for k, v in r.items()}
            if not any(r.values()):
                continue
            r["_line"] = i
            rows.append(r)
        return rows

D = {n: load(n) for n in REQUIRED}

# ---- books & chapters: reading order ----
books = {}
for r in D["books.csv"]:
    if not r.get("book", "").isdigit():
        report("error", "books.csv", r["_line"], "book must be a number"); continue
    books[int(r["book"])] = r
    if r.get("confidence") and r["confidence"].lower() not in ("high", "medium", "low"):
        report("error", "books.csv", r["_line"], "confidence must be high, medium or low")
    if r.get("verified") and r["verified"].lower() not in ("yes", "no"):
        report("error", "books.csv", r["_line"], "verified must be yes or no")

order = {}      # (book, chapter label) -> (book, index)
years = {}      # (book, index) -> year
for r in D["chapters.csv"]:
    b = r.get("book", "")
    if not b.isdigit() or int(b) not in books:
        report("error", "chapters.csv", r["_line"], f"book '{b}' is not in books.csv"); continue
    b = int(b); key = (b, r["chapter"])
    if not re.fullmatch(r"\d+(\.\d+)?", r["chapter"]):
        report("error", "chapters.csv", r["_line"], "chapter must look like 17, or 2.5 for Part 2 chapter 5")
    if key in order:
        report("error", "chapters.csv", r["_line"], f"chapter {r['chapter']} of book {b} is listed twice"); continue
    idx = sum(1 for k in order if k[0] == b) + 1
    order[key] = (b, idx)
    if r["date"] and not re.fullmatch(r"\d{4}(-(0?[1-9]|1[0-2]))?", r["date"]):
        report("error", "chapters.csv", r["_line"], "date must be YYYY or YYYY-MM, like 2165-04")
    elif r["date"]:
        y, _, m = r["date"].partition("-")
        years[(b, idx)] = int(y) + ((int(m) if m else 6.5) - 0.5) / 12

def ref(f, r, bcol="book", ccol="chapter", required=True):
    b, c = r.get(bcol, ""), r.get(ccol, "")
    if not b and not c:
        if required: report("error", f, r["_line"], f"needs {bcol} and {ccol}")
        return None
    if not b.isdigit() or (int(b), c) not in order:
        report("error", f, r["_line"], f"book {b} chapter {c} is not in chapters.csv"); return None
    return order[(int(b), c)]

def show(p):
    return f"book {p[0]}, chapter #{p[1]}"

# ---- systems ----
systems = {}
for r in D["systems.csv"]:
    n = r["name"]
    if n in systems:
        report("error", "systems.csv", r["_line"], f"'{n}' is listed twice"); continue
    at = ref("systems.csv", r, "first_book", "first_chapter")
    try:
        ra, de, d = float(r["ra_hours"]), float(r["dec_degrees"]), float(r["distance_ly"])
        if not (0 <= ra < 24): report("error", "systems.csv", r["_line"], "ra_hours must be 0–24")
        if not (-90 <= de <= 90): report("error", "systems.csv", r["_line"], "dec_degrees must be -90 to 90")
        if d < 0: report("error", "systems.csv", r["_line"], "distance_ly can't be negative")
        xyz = (d*math.cos(math.radians(de))*math.cos(ra/12*math.pi), d*math.cos(math.radians(de))*math.sin(ra/12*math.pi), d*math.sin(math.radians(de)))
    except ValueError:
        report("error", "systems.csv", r["_line"], "ra_hours, dec_degrees and distance_ly must be numbers"); xyz = None
    systems[n] = {"at": at, "xyz": xyz}

# ---- bobs ----
bobs = {}
for r in D["bobs.csv"]:
    n = r["name"]
    if n in bobs:
        report("error", "bobs.csv", r["_line"], f"'{n}' is listed twice"); continue
    if n in systems:
        report("error", "bobs.csv", r["_line"], f"'{n}' is also a star system name; names must be unique")
    bobs[n] = {"at": ref("bobs.csv", r, "first_book", "first_chapter"), "row": r}
for n, b in bobs.items():
    r = b["row"]
    if r.get("parent") and r["parent"] not in bobs:
        report("error", "bobs.csv", r["_line"], f"parent '{r['parent']}' is not in bobs.csv")
    if r.get("generation") and not r["generation"].isdigit():
        report("error", "bobs.csv", r["_line"], "generation must be a whole number (or leave it blank)")
    if r.get("type") and r["type"].lower() not in ("bob", "replicant"):
        report("error", "bobs.csv", r["_line"], "type must be bob or replicant")
    hs = r.get("home_system")
    if hs:
        if hs not in systems:
            report("error", "bobs.csv", r["_line"], f"home_system '{hs}' is not in systems.csv")
        elif b["at"] and systems[hs]["at"] and systems[hs]["at"] > b["at"]:
            report("error", "bobs.csv", r["_line"], f"SPOILER: {n} appears at {show(b['at'])} but home '{hs}' isn't revealed until {show(systems[hs]['at'])}")
    if r.get("home_since"):
        try: float(r["home_since"])
        except ValueError: report("error", "bobs.csv", r["_line"], "home_since must be a year like 2165.5")

# ---- events ----
for r in D["events.csv"]:
    at = ref("events.csv", r)
    who = r["who"]
    first = (bobs.get(who) or systems.get(who) or {}).get("at")
    if who not in bobs and who not in systems:
        report("error", "events.csv", r["_line"], f"'{who}' is not a Bob or star system"); continue
    if at and first and at < first:
        report("error", "events.csv", r["_line"], f"SPOILER: note for {who} at {show(at)} comes before {who} first appears ({show(first)})")
    st = r.get("status", "").lower()
    if st and st not in ("lost", "missing", "active"):
        report("error", "events.csv", r["_line"], "status must be lost, missing, active or blank")
    loc = r.get("location", "")
    for s, sv in systems.items():
        if loc and at and sv["at"] and (loc == s or loc.startswith(s + " ") or loc.endswith(" " + s)) and sv["at"] > at:
            report("error", "events.csv", r["_line"], f"SPOILER: location '{loc}' names {s}, which isn't revealed until {show(sv['at'])}")
    if len(r["text"]) > 220:
        report("warning", "events.csv", r["_line"], "text is long; aim for one short sentence")

# ---- trips ----
last_arrival = {}
for r in sorted(D["trips.csv"], key=lambda r: float(r.get("arrive_year") or r.get("depart_year") or 0)):
    f = "trips.csv"; bob = r["bob"]
    if bob not in bobs:
        report("error", f, r["_line"], f"'{bob}' is not in bobs.csv"); continue
    dest = ref(f, r, "reveal_book", "reveal_chapter", required=bool(r.get("to")))
    dep = ref(f, r, "departure_reveal_book", "departure_reveal_chapter", required=False)
    for col in ("from", "to"):
        if r.get(col) and r[col] not in systems:
            report("error", f, r["_line"], f"{col} '{r[col]}' is not in systems.csv")
    if not r.get("to") and not dep:
        report("error", f, r["_line"], "a trip with no destination needs departure_reveal_book/chapter")
    if r.get("to") and r["to"] in systems and dest and systems[r["to"]]["at"] and systems[r["to"]]["at"] > dest:
        report("error", f, r["_line"], f"SPOILER: trip revealed at {show(dest)} goes to {r['to']}, which isn't revealed until {show(systems[r['to']]['at'])}")
    early = dep or dest
    if r.get("from") and r["from"] in systems and early and systems[r["from"]]["at"] and systems[r["from"]]["at"] > early:
        report("error", f, r["_line"], f"SPOILER: trip starts at {r['from']}, which isn't revealed until {show(systems[r['from']]['at'])}")
    if dep and dest and dep > dest:
        report("error", f, r["_line"], "departure_reveal should come before (or at) reveal")
    try:
        t0 = float(r["depart_year"]) if r.get("depart_year") else None
        t1 = float(r["arrive_year"]) if r.get("arrive_year") else None
    except ValueError:
        report("error", f, r["_line"], "depart_year and arrive_year must be numbers like 2165.3"); continue
    if r.get("to") and t1 is None:
        report("error", f, r["_line"], "a trip with a destination needs arrive_year")
    if t0 is not None and t1 is not None and t1 <= t0:
        report("error", f, r["_line"], "arrive_year must be after depart_year")
    a, c = systems.get(r.get("from"), {}).get("xyz"), systems.get(r.get("to"), {}).get("xyz")
    if a and c and t1 is not None:
        dist = math.dist(a, c)
        if t0 is None: t0 = t1 - (dist + 0.5)
        if dist / max(t1 - t0, 0.01) > 1.2:
            report("warning", f, r["_line"], f"{bob} {r['from']}→{r['to']} is {dist:.1f} ly in {t1-t0:.1f} yr (faster than light?)")

# ---- milestones, facts: their text must not name a Bob or system the reader hasn't met ----
def names_too_early(f, r, at, text):
    # replicants are skipped: they are usually people the reader met (as humans or aliens) before their replicant entry
    named = [(n, v) for n, v in bobs.items() if v["row"].get("type", "bob").lower() != "replicant"] + list(systems.items())
    for n, v in named:
        if v["at"] and at and v["at"] > at and re.search(r"(?<![\w-])" + re.escape(n) + r"(?![\w-])", text):
            report("error", f, r["_line"], f"SPOILER: text names {n}, who/which isn't revealed until {show(v['at'])}")
for r in D["milestones.csv"]:
    at = ref("milestones.csv", r); names_too_early("milestones.csv", r, at, r["place"] + " " + r["text"])
for r in D["facts.csv"]:
    at = ref("facts.csv", r); names_too_early("facts.csv", r, at, r["text"])
for r in D["events.csv"]:
    at = order.get((int(r["book"]), r["chapter"])) if r.get("book", "").isdigit() else None
    names_too_early("events.csv", r, at, r["text"])
for r in D["background_stars.csv"]:
    try: float(r["ra_hours"]); float(r["dec_degrees"]); float(r["distance_ly"])
    except ValueError: report("error", "background_stars.csv", r["_line"], "values must be numbers")

# ---- galaxy regions ----
for r in D["regions.csv"]:
    ref("regions.csv", r, "first_book", "first_chapter")
    try:
        float(r["ra_hours"]); float(r["dec_degrees"]); float(r["distance_ly"])
        if r.get("view_radius_ly"): float(r["view_radius_ly"])
    except ValueError:
        report("error", "regions.csv", r["_line"], "position values must be numbers")

# ---- output ----
for kind, items in (("error", errors), ("warning", warnings)):
    for f, line, msg in items:
        if GH: print(f"::{kind} file=data/{f},line={line}::{msg}")
        else: print(f"{kind.upper():7} data/{f}:{line}  {msg}")
counts = {k: len(v) for k, v in D.items()}
print(f"\nChecked {sum(counts.values())} rows: {len(errors)} error(s), {len(warnings)} warning(s).")
sys.exit(1 if errors else 0)
