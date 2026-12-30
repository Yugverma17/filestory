# How I steered the AI

An AI (Claude Code) wrote nearly all of the code, the tests and the first draft of these docs. My part
was the prompts, the rules and the decisions. There were eleven prompts, and they are in
[docs/PROMPTS.md](docs/PROMPTS.md) word for word. What the AI said back, where it matters, is in
[docs/EVIDENCE.md](docs/EVIDENCE.md).

The plan was simple: no code until the data was understood, no page until the numbers were tested,
and after each stage a prompt whose job was to find what was wrong with the one before.

## What went wrong, in order

| # | What I asked for | What the AI got wrong | How it was caught | What changed |
|---|---|---|---|---|
| 1 | Analyse the file. No code yet | Its headline was "a growth story, about 42% a year". That starts from a small early year and leans on the figures next to an unexplained one | Prompt 2 told it to audit itself as an outsider. It listed 9 corrections. Starting one year later gives 31.8% | I banned a single growth rate from the page and wrote the replacement summary into prompt 3 |
| 2 | Audit your own analysis | Its first duplicate rule didn't cover the same ID with different content, or a date like 05/06/2019 | Check 3 of the audit | Those are now a conflict and a manual review, never a guess (`resolve.ts`, `normalize.ts`) |
| 3 | A design, before any code | **This one was mine.** I asked for a "two-year change" tooltip, which means growth across the missing year. My next prompt banned exactly that | The AI left it out while building and told me why | No tooltip. The rule won |
| 4 | An architecture plan | Its chart code found each year by the bar's position. Recharts skips empty years, so every bar after the gap would get the wrong year | I had asked for the gap year to be tested first | Bars carry their own year, and `chart.test.tsx` fails if this comes back |
| 5 | Build it, numbers first | It finished with a known bug: the page scrolled behind the open drawer | It listed the bug when I asked what was incomplete | Fixed in prompt 6, with a test |
| 6 | A story with a source for every sentence | The first sentence compared two years with the missing year between them and didn't say so | It pointed this out in its report. I decided it had to be said | "...with no FY2020-21 accounts in this file" |
| 7 | The data trust layer | Tests began timing out, so it raised the limit from 5 to 20 seconds | I read it in the report and didn't accept it | Prompt 8 asked for the cause: the chart library was loading inside the first test. It now loads before, and the limit is 10 |
| 8 | Try to break it | 36 of 99 new tests failed, and a mistyped year (1021-22) froze the page. Working seven files out by hand also found growth of "-120%" | I asked for fixtures, 500 random changes and hand calculations, with failing tests before fixes | All fixed (`qa.test.ts`, `tests/fixtures/`) |
| 9 | A visual review | I said green is only for profit and red only for loss. It also coloured every rise and fall in profit. And it fixed a chart label bug without telling me first, which I had asked for | It reported both. I rejected the first | Changes are now an arrow and a word in normal ink. `design.spec.ts` checks for stray red |
| 10 | Find reasons to reject it | See below | A fresh AI that had seen none of this | See below |

## The review that found the most

By prompt 10 there were 208 unit tests and 277 browser tests, all passing, and all written by the same AI
that wrote the code. So I asked for a reviewer that knew nothing about how it was built. It scored
the project **54 out of 100**. It confirmed every figure it recalculated, and then found:

- **A 99% fall in the latest year said "Nothing major to check first".** My rule needs a year on both
  sides, and the AI had filed the one-sided case as a minor note. It now reaches the first screen.
- **Two bad years in a row weren't noticed at all.** Now they are.
- **A note reading "Not revised" was treated as a revision,** and replaced the real figures.
- **"Inspect source" listed a note field that wasn't in the record,** in the one place that promises
  nothing is changed.
- **"Lacs", "Cr" and "INR lakhs" weren't read as units.**

Each has a test in `tests/review.test.ts` that failed before the fix. My file has none of these
problems, which is why the tests built around it never showed them.

Fixing the 768px table then caused a new bug: the last column was cut off, and the AI's own layout
test passed. A screenshot showed it. The test skipped anything inside a clipped box, so a better one
was added first, and it failed at four widths.

After the fixes, a second new reviewer gave it **73**. It found five more: a profit ten times larger than
the revenue passed without a note, "First Bank" and "FIRST BANK" were counted as two lenders, a change
too small to see was called a rise, the flagged filing looked normal in the register, and searching for
two words often found nothing. Those are fixed the same way.

Prompt 11 was about publishing. I also changed two things on the page: the last point of the summary
repeated the missing year, so it now covers the shares, directors and charge, and the timeline's key
moments now include the FY2019-20 loss and the FY2020-21 gap.

Two problems only showed once the site was live. On a real connection the text jumped as each font
arrived, which never happened on my own computer. And a third new reviewer, scoring the live page, gave it
**78**. It found that a filing opened again on the last tab used, not the one in its link, and that
searching the register for "11.25 Cr" or "duplicate" found nothing. All three are fixed, with tests. Its
main criticism still stands: the AI, or a second AI, caught more of these mistakes than I did.

## The rules I kept repeating

- **Never guess.** A missing figure isn't zero, and an odd one isn't a typing mistake. FY2023-24 looks
  like lakhs written for crores. The page says that is possible, says nothing proves it, and shows
  the filed figure.
- **Everything points to a filing.** Renaming every ID in the file has to give the same page.
- **The input file never changes.** A test checks its SHA-256.
- **Fail first, then fix, and never weaken a test to make it pass.** One test was reworded twice,
  because I changed the summary sentences it checks.
- **Show me the real output.** Counts, times, and a list of what wasn't tested.

## What this doesn't prove

- The AI also ran the checks. The figures were recalculated outside the app's code four times
  (the audit, the seven fixtures and both reviewers), but that isn't the same as a CA checking them.
- The Git history starts at the end. The commits split the finished work into parts. They are not a
  record of the days it was built.
- Not tested: a real phone, and a screen reader.
