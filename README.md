# FileStory

**The story behind every filing.** A web page that turns one company's MCA filing records (a JSON file)
into a story a business owner, CA or lawyer can follow in about a minute.

**Live page:** _add the link here after deploying_

![The first screen: the story, the main warning and the key figures](docs/images/first-screen.png)

**In 30 seconds**

- The first screen gives the story, the biggest warning in the data, and the latest figures.
- Every sentence and figure links to the filing it came from, down to the original text.
- When the file is unclear, the page says so. It doesn't fill gaps, fix figures or guess causes.
- The text is written by rules from the filings, not by an AI model.
- The code was written with AI. [AI_STEERING.md](AI_STEERING.md) shows how I directed it, what it got
  wrong and how that was caught.

The sample company and all its figures are fictional.

<p>
  <img src="docs/images/phone.png" alt="The first screen on a phone" width="230" />
  <img src="docs/images/inspect-source.png" alt="Two copies of one filing, side by side, with the difference marked" width="590" />
</p>

## Run it

Needs Node 22.12 or newer.

```
npm install
npm run dev
```

| Command | What it does |
|---|---|
| `npm test` | Logic and page tests, about 15 seconds |
| `npm run e2e` | The page in Chromium, Firefox and WebKit, about 5 minutes. Run `npx playwright install` once first |
| `npm run build` | A static site in `dist/` that any host can serve |

## What this file gets wrong, and what the page does

| In the file | On the page |
|---|---|
| FY2023-24 revenue is about 72 times lower than the year before and 126 times lower than the year after | Shown as filed, flagged, and kept out of the headlines and growth. A note says ₹8.91 crore would fit between those years, and that nothing in the file proves it |
| No accounts for FY2020-21 | A visible gap. Never zero, and no growth across it |
| Two versions of FY2021-22 | The revised one is used. Both are kept and can be compared |
| One filing appears twice, with its date written two ways | Counted once, with both copies kept |
| A loan's repayment was filed before its registration | Status "Unclear", not repaid or outstanding |
| Rupees, lakhs and crores are mixed | Converted to rupees, with the filed figure one tap away |

## Key decisions

**Rules I set in the prompts**

- A missing number is never zero. It carries the reason it is missing.
- A year is flagged only when it is ten times away from both of its neighbours.
- There is no single growth rate, because it moves between 31.8% and 42.0% with the starting year.
- A date like 05/06/2019 is not guessed. It goes to review.
- Colours have one job each: navy is revenue, green is profit, red is loss, amber means "check this"
  and grey means unclear. A rise or fall is an arrow and a word, with no colour.
- Tables show full rupees, tiles and charts use Cr and L, and the story spells out crore and lakh.

**Suggested by the AI, and kept**

- A tenfold jump that can't be pinned on one year gets its own "Important" note instead of a flag.
- "FY22" isn't read, because it names one year where a financial year needs two.
- Amounts too large for JavaScript to hold exactly are shown as filed, not converted.
- Phones get simple bars, so they never download the chart library.

## How it works

`src/data/filings.json` is never edited. It goes through plain functions and comes out as one object
that the page reads.

| Step | File in `src/processing/` |
|---|---|
| Keep the original text of each record | `rawText.ts` |
| Parse the JSON and check the fields | `validate.ts` |
| Dates, units and form names | `normalize.ts` |
| Repeated filings and revised accounts | `resolve.ts` |
| Margin, growth and missing years | `metrics.ts` |
| Things worth checking | `anomalies.ts` |
| Timeline, people and charges | `events.ts` |
| The written story | `story.ts` |
| A record of each step, for the audit trail | `trace.ts` |

The components choose, sort and format what this gives them. They don't work out any figures.

**The story** uses fixed templates in three layers: up to five points at the top, a paragraph for each
year, and the timeline. Each sentence is tagged Fact, Calculation (tap for the formula) or Note on
missing data, and names its filings.

**Checking a figure.** Any filing opens in a drawer. *Inspect source* shows the record character for
character, because `JSON.parse` would turn `4.10` into `4.1`. *Audit trail* shows the five steps from the
record to the page. The processing code writes those steps as it runs. The last one says where the
figure is meant to appear, and `trust-ui.test.tsx` checks it against the drawn page.

## Tests

- `golden.test.ts` holds the figures from the audit that was done before any code was written.
- `qa.test.ts` runs a small file for each thing that can go wrong, then damages the real file in 500
  random ways and checks that nothing crashes or shows NaN.
- `review.test.ts` has the bugs an independent review found. Each one failed before its fix.
- `e2e/` checks the layout at 390, 768 and 1440 pixels, runs axe, follows the keyboard focus, and times
  the search with 5,000 filings.

To see a test file on the page, run `npm run dev` and open `/?fixture=missing-years`. Any name in
`tests/fixtures/` works, and so do `5000-filings`, `empty` and `error`. The real build leaves these out.

This is more checking than 19 records need. It is there for the next file, because real filing
histories can be longer and messier than this sample.

## Limits

- It reads the one file it is built with. There is no upload.
- Dates are filing dates, so the event itself may have been earlier.
- The MCA form names (AOC-4 and so on) are a mapping made for this page. The file uses plain names.
- One browser test is skipped: copying in WebKit, because it could overwrite the real clipboard.
- It hasn't been tried on a real phone or with a screen reader.
- Profit is only checked against the same year's revenue. A sudden change in profit alone isn't flagged.
- The page is long: about 8,600 pixels on a phone. The bar at the bottom jumps between sections.
