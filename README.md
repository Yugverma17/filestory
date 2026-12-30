# FileStory

**The story behind every filing.** A web page that turns one company's MCA filing records (a JSON file)
into a story a business owner, CA or lawyer can follow in about a minute.

**Live page:** https://yugverma17.github.io/filestory/

> **Everything here is fictional.** The company, its directors, its lender and all the financial data are
> made up for this exercise. Nothing on the page is about a real business.

![The first screen: the story, the main warning and the company header](docs/screenshots/first-screen.png)

**In 30 seconds**

- The first screen gives the story, the biggest warning in the data, and the latest figures.
- Every sentence and figure links to the filing it came from, down to the original text.
- When the file is unclear, the page says so. It doesn't fill gaps, fix figures or guess causes.
- The text is written by rules from the filings, not by an AI model.
- The code was written with AI. [AI_STEERING.md](AI_STEERING.md) shows how I directed it, what it got
  wrong and how that was caught. The prompts are in [docs/PROMPTS.md](docs/PROMPTS.md), and what the AI
  answered is in [docs/EVIDENCE.md](docs/EVIDENCE.md).

<p>
  <img src="docs/screenshots/phone.png" alt="The first screen on a phone" width="230" />
  <img src="docs/screenshots/inspect-source.png" alt="Two copies of one filing, side by side, with the difference marked" width="590" />
</p>

## What this file gets wrong, and what the page does

| In the file | On the page |
|---|---|
| FY2023-24 revenue is about 72 times lower than the year before and 126 times lower than the year after | Shown as filed, flagged, and kept out of the headlines and growth. A note says ₹8.91 crore would fit between those years, and that nothing in the file proves it |
| No accounts for FY2020-21 | A visible gap. Never zero, and no growth across it |
| Two versions of FY2021-22 | The revised one is used. Both are kept and can be compared |
| One filing appears twice, with its date written two ways | Counted once, with both copies kept |
| A loan's repayment was filed before its registration | Status "Unclear", not repaid or outstanding |
| Rupees, lakhs and crores are mixed | Converted to rupees, with the filed figure one tap away |

## Installation

Needs Node 22.12 or newer.

```
npm install
npm run dev
```

Then open the address it prints, which ends in `/filestory/`.

| Command | What it does |
|---|---|
| `npm run build` | Checks the types and builds the site into `dist/` |
| `npm run preview` | Serves that build on your computer |
| `npm run lint` | Checks the code with oxlint |
| `npm test` | Logic and page tests, about 15 seconds |
| `npm run e2e` | The page in Chromium, Firefox and WebKit, about 7 minutes. Run `npx playwright install` once first |

## Architecture

React, TypeScript and Vite, with Recharts for the wide charts. There is no server and no database.

`src/data/filings.json` is never edited. It goes through plain functions in `src/processing/` and comes
out as one object that the page reads. The components choose, sort and format what that object gives
them. They don't work out any financial figures.

| Folder | What is in it |
|---|---|
| `src/processing/` | Everything that is worked out, one file per step |
| `src/format/` | Rupees, lakhs, crores, dates and years as text |
| `src/copy.ts` | The fixed wording |
| `src/components/`, `src/charts/` | The page |
| `src/dev/`, `tests/fixtures/` | Test files, left out of the real build |

The wording and formatting are used by the processing code too, because the story and the notes are
written there. That is a compromise: the logic isn't fully free of display text.

## Data processing

| Step | File |
|---|---|
| Keep the original text of each record | `rawText.ts` |
| Parse the JSON and check the fields | `validate.ts` |
| Read dates, units and form names | `normalize.ts` |
| Find repeated filings and revised accounts | `resolve.ts` |
| Work out margin, growth and missing years | `metrics.ts` |
| Find things worth checking | `anomalies.ts` |
| Build the timeline, people and charges | `events.ts` |
| Write the story | `story.ts` |
| Record each step, for the audit trail | `trace.ts` |

- **Amounts** become whole rupees. The filed number and its unit are kept. An unknown unit isn't converted.
- **Dates** are read in several styles. One like 05/06/2019 could be two days, so it goes to review.
- **Duplicates** need the same ID and the same content. The same ID with different content goes to review.
- **Revisions** need a note that says so. Two versions with no such note are a conflict, and neither is used.
- **A missing number** is never zero. It carries the reason it is missing.
- **Growth** is only worked out between two consecutive years that both have accounts.

**The story** uses fixed templates in three layers: up to five points at the top, a paragraph for each
year, and the timeline. Each sentence is tagged Fact, Calculation (tap for the formula) or Note on
missing data, and names its filings.

**Checking a figure.** Any filing opens in a drawer. *Inspect source* shows the record character for
character, because `JSON.parse` would turn `4.10` into `4.1`. *Audit trail* shows the five steps from the
record to the page. The processing code writes those steps as it runs. The last one says where the
figure is meant to appear, and `trust-ui.test.tsx` checks it against the drawn page.

The original file can be downloaded from the filing register, at `data/filings.json`. The build copies it
byte for byte.

## Anomaly methodology

- **Flagged year.** Revenue is at least ten times lower, or ten times higher, than both the year before
  and the year after. The year is still shown and counted, but left out of the headlines and growth.
- **Large change.** The same size of jump where no single year can be picked out, such as in the latest
  year. Both years get a note, and neither is flagged.
- **Unit check.** For a flagged year, the page looks at whether the same number in another unit would fall
  between its neighbours. If so it says that is possible. It never changes the figure.
- **Profit larger than revenue** and **revenue below zero** get a note.
- **Everything else worth knowing:** missing accounts and annual returns, revisions, repeats, mixed units,
  dates in the future or out of order, accounts filed much later than usual, and charges that don't add up.

Notes have four levels: Check first, Important, Worth knowing and Note. Ten times is a screening
rule, not an accounting standard, and it misses smaller jumps.

## Key decisions

**Rules I set in the prompts**

- There is no single growth rate, because it moves between 31.8% and 42.0% with the starting year.
- A year is flagged only against both neighbours, never one.
- Colours have one job each: navy is revenue, green is profit, red is loss, amber means "check this"
  and grey means unclear. A rise or fall is an arrow and a word, with no colour.
- Tables show full rupees, tiles and charts use Cr and L, and the story spells out crore and lakh.

**Suggested by the AI, and kept**

- A tenfold jump that can't be pinned on one year gets its own note instead of a flag.
- "FY22" isn't read, because it names one year where a financial year needs two.
- Amounts too large for JavaScript to hold exactly are shown as filed, not converted.
- Phones get simple bars, so they never download the chart library.

## Testing

The last full run passed 229 unit and page tests and 327 browser tests. Five browser tests were skipped:
copying in WebKit, because it could overwrite the real clipboard, and a check for jumps while loading
that only Chromium can measure (two sizes, in the two other browsers).

- `golden.test.ts` holds the figures from the audit that was done before any code was written.
- `qa.test.ts` runs a small file for each thing that can go wrong, then damages the real file in 500
  random ways and checks that nothing crashes or shows NaN.
- `review.test.ts` has the bugs two later reviews found. Each fix began with a failing test.
- `e2e/` checks the layout at 390, 768 and 1440 pixels, runs axe, follows the keyboard focus, and times
  the search with 5,000 filings.
- `e2e/smoke.spec.ts` is a short check that also runs against a live site:
  `SITE_URL=https://yugverma17.github.io/filestory/ npx playwright test`

To see a test file on the page, run `npm run dev` and add `?fixture=missing-years` to the address. Any
name in `tests/fixtures/` works, and so do `5000-filings`, `empty` and `error`.

This is more checking than 19 records need. It is there for the next file, because real filing
histories can be longer and messier than this sample.

## Deployment

Every push to `main` runs `.github/workflows/deploy.yml`. It lints, runs the unit and page tests, builds,
and publishes `dist/` to GitHub Pages. The browser tests are not part of it.

The site is built for the address `/filestory/`. To serve it from somewhere else, change `base` in
`vite.config.ts`. Vercel or Netlify would also work with `base` set to `/`, but a static page with one
file of data gets nothing from them that it needs.

## Known limitations

- It reads the one file it is built with. There is no upload.
- Dates are filing dates, so the event itself may have been earlier.
- The MCA form names (AOC-4 and so on) are a mapping made for this page. The file uses plain names, and
  the page calls "Loan registered" and "Loan repaid" a charge registered and a charge satisfied.
- A year is only flagged when the years on both sides have accounts. Beside a missing year, a tenfold jump
  gets a "Large change" note, but its growth is still shown.
- Profit is only checked against the same year's revenue. A sudden change in profit alone isn't flagged.
- Two spellings of a lender, such as "Bank" and "Bank Ltd", are treated as two lenders. The page says when
  that leaves a charge unclear.
- It hasn't been tried on a real phone or with a screen reader.
- The page is long: about 9,100 pixels on a phone. The bar at the bottom jumps between sections.
