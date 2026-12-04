# The data files

Everything on the map and family tree comes from the CSV files in this folder. Each one opens in Excel, Google Sheets, or GitHub's own editor. When a change is merged, the website updates by itself.

## The golden rule: no spoilers

Every row says **which chapter reveals it** (`book` + `chapter`). The site only shows a row once the reader has reached that chapter.

So when you add something, use the **first chapter where a reader would learn it**. If you're unsure, choose a later chapter, never an earlier one. An automatic check rejects rows that point to a Bob or star system the reader hasn't met yet.

**Chapter numbers** are written as printed in the book: `17`. In books split into parts (Heaven's River), write `part.chapter`: Part 2, Chapter 5 is `2.5`.

## Files at a glance

| File | What a row is | Must fill in | Optional |
|---|---|---|---|
| `bobs.csv` | A named Bob (or another replicant) | `name`, `first_book`, `first_chapter` | `parent`, `generation`, `home_system`, `home_since`, `type`, `parent_note`, `confidence` |
| `systems.csv` | A star system on the map | `name`, `first_book`, `first_chapter`, `ra_hours`, `dec_degrees`, `distance_ly` | `approximate`, `color` |
| `trips.csv` | A Bob travelling between systems | `bob`, `to`, `arrive_year`, `reveal_book`, `reveal_chapter` | `from`, `depart_year`, `departure_reveal_book`, `departure_reveal_chapter` |
| `events.csv` | One short note about a Bob or a system | `book`, `chapter`, `who`, `text` | `location`, `status` |
| `chapters.csv` | One chapter, in reading order | `book`, `chapter`, `date` | `pov`, `place` |
| `books.csv` | One book | `book`, `title` | `confidence`, `verified` |
| `facts.csv` | A big-picture fact (shown under the counters' **i**) | `book`, `chapter`, `text` | |
| `milestones.csv` | A tick on the timeline | `book`, `chapter`, `year`, `place`, `text` | |
| `background_stars.csv` | An unlabeled real star, for scale | all three columns | |
| `regions.csv` | A far-away area for the Galaxy view (the button appears once one is revealed) | `name`, `first_book`, `first_chapter`, `ra_hours`, `dec_degrees`, `distance_ly` | `view_radius_ly` |

The basics are just **Bobs, systems and trips**. Notes in `events.csv` are extra detail, and short ones are best.

## Column notes

- **name / who / bob / parent / from / to / home_system**: names must match exactly, including symbols like `Omicron² Eridani`.
- **date** (chapters): the in-story date, `YYYY-MM` (like `2165-04`) or just `YYYY`. Dates drive the timeline, because chapters jump around in time.
- **depart_year / arrive_year / home_since**: decimal years, like `2165.3` (about April 2165).
  - Leave `depart_year` blank and the site estimates the departure from the distance, at about 1 light-year per year.
  - Leave `from` blank and the Bob simply appears at `to` (for moves the books never describe).
  - Leave `to` blank, and fill in `departure_reveal_*`, for a Bob who left without saying where.
- **departure_reveal_book / _chapter**: use this when the reader learns a Bob left before learning where he went.
- **status** (events): `lost`, `missing`, or `active` (back again). It changes how the Bob is drawn from that chapter on.
- **type** (bobs): `bob`, the default, or `replicant` for non-Bob replicants.
- **generation**: leave it blank if `parent` is filled in; it's worked out automatically.
- **verified** (books): `yes` shows the book by default; `no` keeps it behind the "Show unverified books" button until its data has been checked against the book.
- **confidence**: write `low` when you're unsure, and the site marks the entry "unconfirmed". In `books.csv`, use `high`, `medium` or `low` for the whole book.
- **ra_hours / dec_degrees / distance_ly**: real catalogue position (right ascension in hours, declination in degrees). For fictional places, leave them out: they can't go on a to-scale map.

## Examples

Add a new Bob who first shows up in Book 2, Chapter 30, cloned by Mario, living at Gliese 54:

```
Bashful,2,30,Mario,,Gliese 54,2180.4,bob,,
```

Add his trip, revealed in the same chapter:

```
Bashful,Gliese 54,Gliese 877,2180.6,2187.6,2,30,,
```

Mark him lost:

```
2,30,Bashful,Gliese 877,lost,Destroyed by the Others.
```

## Checking your changes

Every pull request is checked automatically. If something's wrong, the check points to the file and line. To run it yourself:

```
python tools/validate.py
```

Not comfortable editing files? [Open an issue](https://github.com/deanpenner/Bobiverse-Tracker/issues/new/choose) describing the fix, with book and chapter, and someone can add it.
