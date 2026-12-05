# Bob Map

A spoiler-free companion to Dennis E. Taylor's **Bobiverse** books: a to-scale 3D star map and a Bob family tree that only show what you have read so far.

**Live page:** https://deanpenner.github.io/Bobiverse-Tracker/

- Pick the last chapter you finished, and everything after it stays hidden.
- Scrub or play the timeline to watch Bobs travel between real nearby stars.
- Tap any star or Bob for what you know about it so far.

## How spoiler protection works

Every piece of data is tagged with the book and chapter that reveals it. The books jump around in time, so the timeline only runs up to the latest in-story date in a chapter you've read, and it hides anything from chapters you haven't reached, even if it happens earlier in story time.

## Help improve it

The data lives in plain CSV files in [`data/`](data/). Anyone can suggest fixes or additions:

1. Edit a file in [`data/`](data/) (GitHub's web editor works fine) and open a pull request, **or**
2. [Open an issue](https://github.com/deanpenner/Bobiverse-Tracker/issues/new/choose) describing the change.

[`data/README.md`](data/README.md) explains every column. Each pull request is checked automatically for typos and spoilers, and once it's merged the site updates by itself.

## Preview it on your computer

The page loads its data files, so it needs a small local web server (opening `index.html` directly won't work). From this folder:

```
python -m http.server 8000
```

Then open http://localhost:8000. In VS Code, the **Live Server** extension also works.

## How sure is the data?

| Books | Main sources | Confidence |
|---|---|---|
| 1 | Chapter summaries | High |
| 2–4 | Bobiverse fan wiki chapter tables and fan timelines | Medium |
| 5 | Two fan chapter indexes that agree with each other | Low |
| 6 | One AI-assembled fan index, unverified | Low |

Books 4–6 are hidden behind a **Show unverified books** button until someone checks their data against the books; flip `verified` to `yes` in `data/books.csv` when that's done. The site also shows a "fan-sourced" or "rough data" badge for books below High. Travel dates the books don't give are estimated at about one light-year per year.

## Credits and sources

Facts were gathered from these sources and restated in short paraphrase:

- **Book 1 chapters:** [SuperSummary chapter summaries](https://www.supersummary.com/we-are-legion-we-are-bob/part-2-chapters-14-25-summary) and the [Open Library table of contents](https://openlibrary.org/books/OL26770283M)
- **Books 2–4:** the [Bobiverse Wiki](https://bobiverse.fandom.com/) (book chapter tables, Timeline, Bob pages), [wearebob.fandom.com](https://wearebob.fandom.com/wiki/Bobiverse_Wiki), a fan timeline on [Pastebin](https://pastebin.com/qwfY3PMU), and SuperSummary plot summaries
- **Who cloned whom:** [thunfischtoast/bobiverse-map](https://github.com/thunfischtoast/bobiverse-map), [sbtn/treeofbob](https://github.com/sbtn/treeofbob), [eneko/Bobiverse](https://github.com/eneko/Bobiverse)
- **Books 5–6:** the "Bobiverse Timeline Enhanced" spreadsheet shared on r/bobiverse, [prompt-janitor/tree-of-bob](https://github.com/prompt-janitor/tree-of-bob), [ashestoaltar/bobiverse-companion](https://github.com/ashestoaltar/bobiverse-companion), with [Bookey](https://www.bookey.app/book/not-till-we-are-lost) chapter summaries for cross-checking
- **Star positions:** real catalogue coordinates; the galaxy view is a schematic Milky Way
- **3D rendering:** [three.js](https://threejs.org/)

This is an unofficial fan project, not affiliated with Dennis E. Taylor or his publishers. Please support the author by buying the books.

## License

[MIT](LICENSE): free to use, copy and modify, as long as the copyright notice stays.
