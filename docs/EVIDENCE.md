# What the AI actually said

Excerpts from the chat behind [AI_STEERING.md](../AI_STEERING.md). The words and test output are copied
as they were, with cuts marked "...". The numbers match the prompts in [PROMPTS.md](PROMPTS.md).

## 1 and 2. The first headline, and the audit of it

The AI's first answer:

> **In short:** this is a growth story. Revenue goes from ₹96.4 lakh in FY2017-18 to ₹1,124.6 lakh in
> FY2024-25, about 42% a year, with one loss-making year in between.

After I asked it to audit itself as an outsider:

> **Verdict:** the arithmetic holds. ... My interpretation was weaker: I found **9 things to correct**, and
> the most serious is that my headline was too optimistic.

| # | What I said | What's correct |
|---|---|---|
| 1 | "This is a growth story… about 42% a year" | The 42.0% is correct arithmetic, but it starts from a small early year. Starting one year later gives **31.8%**. It also relies on S1266, whose value is part of the unexplained swing. It should not be the headline. |
| 2 | "One loss-making year in between" | **One known** loss-making year in that period. FY2020-21 is missing, so there could be another. ... |
| 8 | Margins to two decimals | Too precise. S1204 is rounded to ₹1 lakh, so its 8.46% could be anywhere from 8.38% to 8.55%. Show one decimal. |

(Three of the nine rows. "I" is the AI here.)

## 4 and 5. The chart bug in its own plan

The plan:

```
shape={(bar) => <RevenueBar {...bar} point={points[bar.index]} />} />
```

The report after building it:

> **My plan had a chart mistake, now fixed.** Recharts skips empty years when numbering bars, so every bar
> after FY2020-21 got the wrong year's label. A test now covers this, and I confirmed it fails if the mistake
> comes back.

> **I left out the "two-year change" tooltip** from the approved design. It would have shown growth across the
> FY2020-21 gap, which your rules don't allow.

## 7 and 8. The test limit I didn't accept

The AI, in a list of changes:

> I raised the time limit per test from 5 to 20 seconds, because page tests were timing out while the computer
> was busy.

My next prompt:

> The test timeout was raised from 5s to 20s. Find what's slow and fix it, so the timeout can go back to 5–10s
> without weakening any test.

The answer:

> **Slow tests:** the chart library was loading inside the first test (1.5 s). It now loads beforehand and the
> timeout is 10 s

## 8. The new tests before any fix

```
 × tests/qa.test.ts > impossible dates are never corrected 4ms
 × tests/qa.test.ts > negative profit and negative revenue 3ms
 × tests/qa.test.ts > one mistyped year does not add centuries of gaps 8736ms
 ...
      Tests  26 failed | 33 passed (59)

 × tests/qa-page.test.tsx > two filings that share an id are both shown when it is opened 58ms
 × tests/qa-page.test.tsx > searching for "null" does not find every filing 66ms
 ...
      Tests  10 failed | 28 passed | 2 skipped (40)
```

Working the files out by hand then found this one:

```
 × negative profit and negative revenue 23ms
AssertionError: expected { ok: true, value: -120, …(2) } to match object { ok: false, …(1) }
```

## 10. Two reviews by an AI that hadn't seen the project

The first gave 54 out of 100, the second 73. The tests for the second one's bugs, before the fixes:

```
 × a profit larger than the revenue is noticed 7ms
 × a lender typed in capitals or with extra spaces is the same lender 6ms
 × a loan is never said to have no repayment when one in the file might be its own 2ms
 × a change too small to see is not told as a rise or a fall 3ms
 × the register knows which filing is flagged 3ms
 × filings can be found by several words, by the figures on the page and by the flag 167ms
      Tests  6 failed | 21 passed (27)
```

and after them:

```
      Tests  223 passed (223)
```
