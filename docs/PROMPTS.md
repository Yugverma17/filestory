# My prompts, word for word

The eleven prompts behind this project, in order. The only edit is two folder paths taken out of the last
one. [AI_STEERING.md](../AI_STEERING.md) says what the AI got wrong along the way.

## 1. Understand the data

````text
I am working on a take-home assignment for FileSure (filesure.in).
The task is to build a website that takes a company's MCA filing records in JSON format and converts them into a clear company story that a business owner, CA or lawyer can understand in about one minute.
I want to build something really good, not just a basic dashboard with some charts. The final product should look like a professional financial intelligence platform that could actually be launched on FileSure.
Before we start building anything, I want you to properly understand the dataset.
Act as an experienced data engineer and financial data analyst.
First, open and inspect the complete filings.json file. Don't just look at a few records or make assumptions from the first few entries.
I want you to investigate the following:
1. Understand the dataset

* What information does the JSON contain?
* What are all the different filing types?
* What information is available in each filing type?
* What is the company's overall history based on these records?
* What is the earliest and latest event available?

2. Find data-quality problems
Look carefully for:

* Duplicate filings.
* Missing values.
* Missing financial years.
* Incorrect or inconsistent dates.
* Different financial units such as rupees, lakhs and crores.
* Financial records that have been revised.
* Conflicting information between filings.
* Unusual financial values.
* Events that appear in an incorrect chronological order.

Don't just list these problems. Explain why each one matters.
3. Analyse the financial information
I particularly want to understand how the company's financial performance has changed over the years.
Calculate:

* Annual revenue.
* Annual profit.
* Profit margin.
* Year-over-year revenue growth.
* Year-over-year profit change.

Convert all financial values into a common INR unit before comparing them.
Show the original values and units alongside the normalized values.
If a financial year is missing, don't treat it as zero and don't invent any figures.
4. Investigate revised filings
If a financial statement has been revised:

* Identify the original filing.
* Identify the revised filing.
* Explain which figures should be used for the latest financial view.
* Preserve both records in the filing history.

Don't delete historical information.
5. Identify interesting company events
Look for:

* Company incorporation.
* Director appointments and resignations.
* Changes in company structure.
* Loans and borrowings.
* Loan repayments.
* Important financial filings.
* Any other events that help explain the company's journey.

Arrange these events chronologically.
6. Create an anomaly report
For every problem you find, provide:

* Issue name.
* Related filing ID.
* Original data.
* What appears unusual or incorrect.
* Why it matters.
* How you recommend handling it.

Classify issues as Critical, High, Medium or Informational.
Also tell me whether each record should be retained, flagged, excluded or treated as a revised version.
7. Suggest the correct data structure
After understanding everything, suggest a clean and normalized data structure that we can use later in the frontend.
The original JSON must remain untouched.
We should have a separate processing layer that handles normalization, validation, calculations and anomaly detection.
IMPORTANT INSTRUCTIONS:

* Do not assume unusual financial values are typing mistakes.
* Do not silently change original records.
* Never confuse missing data with zero.
* Never call something fraud just because it looks unusual.
* Never make up financial figures.
* Keep every important conclusion traceable to its original filing ID.
* Explain your calculations so I can independently verify them.

At the end, give me:

1. A complete dataset overview.
2. A table of all identified anomalies.
3. A year-wise financial summary.
4. A chronological summary of important company events.
5. Your recommended data-cleaning and normalization strategy.
6. The biggest risks of building a dashboard directly from this raw JSON without proper processing.

Do not write any frontend code yet.
First complete the analysis and wait for my review. I want to understand the data properly before deciding how we should build the product.
````

## 2. Audit your own analysis

````text
Now critically review your own previous analysis.
Act as an independent financial data auditor trying to find mistakes in your conclusions.
Specifically:

1. Recalculate every revenue and profit value independently.
2. Verify all unit conversions into INR.
3. Check whether duplicate detection could accidentally remove legitimate filings.
4. Check whether the revised financial filing is correctly treated as the latest version.
5. Verify that original financial figures remain accessible.
6. Verify year-over-year growth calculations.
7. Check whether growth is being calculated across missing financial years.
8. Check profit margins, including negative profits.
9. Investigate the unusually large revenue movement in the available records without assuming either figure is wrong.
10. Review the loan chronology and explain what can and cannot be concluded from the dates.

Create a data-quality report with severity levels:

* Critical
* High
* Medium
* Informational

For every issue, provide the evidence and recommended treatment.
If your previous analysis was incorrect, explicitly acknowledge and correct it.
Do not write frontend code yet.
I want a defensible data-processing approach, not an optimistic interpretation of the company's financial performance.
````

## 3. Design direction

````text
Now act as a senior product designer at a premium Indian financial technology company.

Use the data analysis we completed (Pass 2, the independent audit) as the source of truth. The design must reflect the actual data and its problems, not an ideal dataset.

Design the experience for a product called:
FILESTORY
The story behind every filing.

This is a company intelligence page for Indian businesses, built for FileSure.

Target users:
* Chartered Accountants
* Lawyers
* Investors
* Business owners
* Financial analysts

The main objective is to help someone understand the company's history, financial trajectory and important filing events in about 60 seconds, while never showing a conclusion the data doesn't support.

VISUAL DIRECTION
Take inspiration from Stripe, Linear, Mercury and high-quality editorial data journalism (like the FT or The Economist).
Use:
* Warm off-white or very light neutral background.
* Deep navy or charcoal text.
* A sophisticated green for positive financial indicators.
* Restrained red or amber for warnings.
* Elegant typography, with tabular numbers for all financial figures.
* Generous whitespace, thin dividers and subtle shadows.
* Carefully aligned numerical data.
The interface should feel trustworthy, analytical and premium, not like a generic admin dashboard.

PAGE STRUCTURE
1. Company identity header.
2. Executive company summary.
3. Financial highlights.
4. Revenue and profit visualization.
5. Company timeline.
6. Director and ownership-related events.
7. Registered charges (secured borrowings) and their satisfaction.
8. Data-quality and anomaly report.
9. Complete filing register.
10. Data methodology and limitations.

THE DESIGN MUST HANDLE THESE REAL DATA SITUATIONS
Show me exactly how each one looks:
* FY2023-24 (S1239): the filed revenue is about 99% lower than the years either side. Show the filed value as filed, clearly flagged, and keep it out of headline numbers. Don't hide it, and don't silently "correct" it.
* FY2020-21: no accounts in the file. Charts must show a visible gap. Never draw a line across it and never show it as zero.
* FY2021-22: two versions (S1166 original, S1171 revised). Show the revised figures, and let users see the original and what changed.
* S1081 appears twice. Count it once, but keep both in the filing register.
* The charge (loan) conflict: the satisfaction S1190 is dated before the registration S1102. Show its status as "Unclear", not "Repaid" or "Outstanding".
* Mixed units (rupees, lakhs, crores): always show normalized INR, with the original value and unit one tap away.
* Dates are filing dates, not event dates. The wording should say "Filed on".
* Margins to one decimal place.
* No single "growth rate" headline, because it changes between 31.8% and 42.0% depending on the start year.
* The company and its figures are fictional, so show a clear but tasteful disclaimer.

Use this as the executive summary, or improve it without making it more optimistic:
"Filed revenue rose from ₹96.4 lakh in FY2017-18 to ₹6.38 crore in FY2022-23, with a loss in FY2019-20 and no FY2020-21 accounts in this file. The latest accounts show ₹11.25 crore revenue and ₹1.02 crore profit. The FY2023-24 filing shows only ₹8.91 lakh, which is unexplained and should be checked against the original document."

IMPORTANT DESIGN REQUIREMENTS
* The first screen must communicate the most important information, including the biggest data warning.
* Don't overwhelm users with every filing at once. Use progressive disclosure.
* Every chart needs clear labels, units, the financial year format (FY2022-23) and a one-line explanation.
* Use tooltips for complex metrics (margin, YoY growth, two-year change).
* Anomalies must look different from normal events, without looking alarming or suggesting fraud.
* Every number and every sentence in the story must link to its original filing ID.
* Use Indian number formatting (₹11,24,60,000 and ₹11.25 Cr) consistently.
* Design the mobile and desktop layouts together.
* Use MCA form names where they help (AOC-4, MGT-7, PAS-3, DIR-12, CHG-1, CHG-4), but keep plain-English labels first.
* Never use the words fraud, default, non-compliant, debt-free or collapse.

DELIVERABLES
Before implementation, give me:
1. A detailed page layout, with an ASCII wireframe of the first screen on desktop and on mobile.
2. A component hierarchy, plus the data fields from the processed JSON that each component needs.
3. A typography and colour system: font choices, type scale, colour tokens with hex values, and how the anomaly and status colours are used.
4. Chart selection and reasoning: why each chart type, and how it shows the gap, the flagged year and the revision.
5. Interaction design: tooltips, expand and collapse, filing ID links, and the original vs revised view.
6. The mobile layout, and how tables and charts adapt.
7. Empty and error states, for example a company with no accounts, only one year of data, or all years flagged.
8. Microcopy: the exact wording for each anomaly card, the charge status and the methodology section.

Do not start coding yet. I want to approve the design direction first.
````

## 4. Architecture plan

````text
Now act as a senior frontend architect.

The design direction (Prompt 3 response) and the data analysis (Pass 2) are approved. Use them as the source of truth for components, field names, wording and data rules.

Plan a production-quality static web app I can build in about 3 hours.
Stack: React, TypeScript, Vite, plain responsive CSS, and Recharts (or a lighter option if you can justify it). Use Vitest for tests.

filings.json must stay unchanged. Build a separate processing layer that:
1. Loads and validates the raw JSON.
2. Normalizes dates (including "29/10/2019"; ambiguous dates go to review).
3. Converts rupees, lakhs and crores to whole INR, keeping the original text and unit.
4. Finds duplicates (same ID and identical content only) and never deletes them.
5. Resolves revised accounts (S1171 over S1166), keeping both.
6. Detects missing years and never calculates growth across a gap.
7. Calculates revenue, profit, margin (1 decimal), YoY growth and profit change in rupees.
8. Generates anomalies. Flag a year only when it differs 10x or more from BOTH neighbouring years, so S1239 is flagged but S1266 is not. Never hard-code filing IDs.
9. Produces one clean output for the UI, with every value linked to its filing ID.

Keep these separate: raw data, normalization, validation, business logic, anomaly detection, chart data, formatting (Indian format: ₹11,24,60,000 and ₹11.25 Cr) and UI components.

Give me:
1. The folder structure.
2. TypeScript interfaces for every data structure.
3. The data flow from the raw JSON to the rendered page.
4. How each edge case is handled: invalid JSON, missing fields, unknown filing types, empty arrays, long histories, invalid dates, negative values, unknown units, and two versions with neither marked revised.
5. How the charts show the gap (no line, no zero), the flagged bar and the revision marker in Recharts.
6. A test plan that uses the Pass 2 year-wise table as golden values.
7. A 3-hour build order, with what to cut first if time runs short.

Keep it simple and testable, with no unnecessary abstraction. Do not build the full app yet.
````

## 5. Build it

````text
Now build the complete FileStory app.

Follow the approved design (Prompt 3 response) and architecture (Prompt 4 response) exactly: same component tree, field names, wording, colours and build order. It should feel like a premium product on filesure.in, not a generic dashboard.

Before coding:
* Install Node.js LTS if it's missing, and set up Vite + React + TypeScript.
* Copy filings.json into src/data unchanged, and check its SHA-256 before and after.

Build in this order:
1. The processing layer and tests first. Don't start the UI until all golden tests pass.
2. First screen: disclaimer, header, story, main warning, highlights.
3. Revenue and profit charts plus the year table. Test the FY2020-21 gap slot first.
4. Timeline, directors and ownership, charges, data notes, filing register, methodology.
5. The filing drawer and the original vs revised view.

Rules:
* Everything shown must come from the processing layer. No hard-coded figures, filing IDs or story text.
* Company type: derive it only from the name ("Private Limited"); show nothing that isn't in the file.
* Reporting period: the financial-year range and the filed date range from the data.
* Highlights: no growth figure that uses a flagged year. Use the approved coverage tile instead.
* Charts: a visible gap for missing years, losses below zero, no line across gaps, and labels with units.
* Filing register: search, filters by form and status, sorting by date, and expandable rows.
* Every filing ID opens its original record.
* Use semantic HTML, keyboard access and reduced motion, with subtle hover states and transitions.
* Make it responsive at 390px, 768px and 1440px.
* If time runs short, cut features in the approved cut order, never the "never cut" list.

When done:
1. Run all tests and the production build.
2. Run the app and check it at 390px and 1440px.
3. Tell me in a short table what works, what's incomplete, and any bug you found but didn't fix.
````

## 6. The story

````text
Now improve the storytelling layer. The app shows the data correctly, but I want it to explain what the data means, like an intelligent company profile, not a collection of charts.

Act as an experienced financial journalist working with a data analyst.

Extend the existing rule-based story.ts. Don't use an LLM or any external API. Label it on the page as: "Summary generated by rules from the filings, not AI."

The story must answer:
1. When was the company incorporated, and with what capital and directors?
2. What was its initial financial position? (Only what the file shows. Say clearly that there's no balance sheet or cash data.)
3. How did revenue and profit change year by year?
4. When did it first report a profit?
5. What changed among the directors?
6. What do the charge filings show, and what can't they show?
7. What is the latest reported position?
8. What are the main data-quality concerns?

Three layers:
* LAYER 1, the 30-second summary: 3–5 short observations on the first screen. This replaces the current story block.
* LAYER 2, the financial story: one short paragraph per financial year, covering improvements, declines, the revision, the FY2020-21 gap and the flagged FY2023-24.
* LAYER 3, important events: corporate events in date order, grouping related ones (for example the director exit and joining on the same day).

Rules for every sentence:
* Link it to its filing IDs. A sentence with no source isn't allowed.
* Tag each one as Fact, Calculation (show the formula in a tooltip) or Note on missing data.
* Don't explain causes the file doesn't show, e.g. "the loan caused the loss" or "the share issue brought in new shareholders".
* Use "filed on" for dates, and "in this file" for missing records.
* Keep the flagged year out of headline comparisons, and never calculate growth across a gap.
* Never use fraud, default, non-compliant, debt-free or collapse.
* Build all wording from templates and processed data. No hard-coded figures, IDs or company-specific text.

Tests to add:
* Every sentence has at least one filing ID, and each ID exists in the register.
* The renamed-ID copy of the file produces the same story with the new IDs.
* No banned words, and no growth figure that uses a flagged year in Layer 1.
* All existing 68 tests still pass, and the filings.json checksum is unchanged.

Also fix the known bug: the page behind the open drawer still scrolls.

When done, run the tests and build, check at 390px and 1440px, paste the full generated story text so I can review it, and update the README.
````

## 7. The data trust layer

````text
Now build the standout feature: THE DATA TRUST LAYER.

The goal is to make FileStory more trustworthy than a normal financial dashboard. Upgrade the existing Data notes section, issue cards and filing drawer. Don't build a second, separate system.

1. TRUST CARDS (one per detected issue)
Each card shows, in plain language:
* What the filing contains (the original values and unit).
* What we detected.
* Why it deserves attention.
* What we did (counted once, used the revised version, left a gap, shown as filed, and so on).
* What remains uncertain.
* What a reviewer should check. Be specific, e.g. "Check the original FY2023-24 accounts PDF, and the prior-year column in the FY2024-25 accounts."
Keep the approved severity names (Check first, Important, Worth knowing, Note). Group the 14 notes so the 3–4 most important come first and the smaller ones collapse.

2. INSPECT SOURCE
Upgrade the filing drawer with an "Inspect source" view that shows the record exactly as it appears in filings.json: filing ID, form, filed date, financial year, original values, original unit and notes.
* Show the raw text from the file, not a version rebuilt from parsed numbers, so "29/10/2019" and values like "4.10" appear exactly as filed.
* For S1081, show both copies side by side and highlight the one difference.
* Add a "Copy record" button.

3. AUDIT TRAIL
For any filing or year, show its journey: Original record → Validation → Normalization → Anomaly detection → Final presentation.
* Each step shows its real input and output, e.g. "6.38 crores → ₹6,38,00,000" or "S1166 → superseded by S1171".
* The processing layer must record this trace as it runs. Don't write it separately in the UI.
* Keep it simple: a clear step-by-step view that a first-time user understands, with details on tap.

LANGUAGE RULES
* Use: "Data inconsistency detected", "Unusual financial movement", "Missing financial information", "Chronology requires verification".
* Never use: fraud, financial distress, non-compliant, misleading accounts, risky, default, debt-free or collapse.
* A data issue says nothing about the company's risk. State this once, clearly, in the section intro.

Also fix from the last round:
* Layer 1, point 1 spans the FY2020-21 gap. Add "with no FY2020-21 accounts in this file" to that sentence.

Design: it should be visually impressive but calm, using the approved colours (amber for "check this", grey for unclear, never red for data issues), with smooth expand and collapse animations. Make it work at 390px and 1440px.

Tests:
* Every issue has all 6 fields filled from processed data.
* Every audit-trail step comes from the processing trace, and the renamed-ID file gives the same trails with the new IDs.
* Inspect source matches the raw file text exactly for every record.
* No banned words anywhere in the generated text or copy.
* All 80 existing tests still pass, and the filings.json checksum is unchanged.

When done, run the tests and build, check at 390px and 1440px, and show me screenshots of the S1239 trust card, Inspect source for S1081, and the audit trail for FY2021-22.
````

## 8. Try to break it

````text
Now act as a senior QA engineer. Try to break the app. Don't just confirm it works with filings.json.

1. TEST FIXTURES
Create small JSON fixtures in tests/fixtures/, one per case:
1. Empty JSON object
2. Empty filings array
3. Missing company name
4. Missing filing IDs
5. Duplicate filing records
6. Invalid dates (e.g. "31/02/2019")
7. Different date formats, including ambiguous ones (e.g. "05/06/2019")
8. Unknown filing types
9. Unknown financial units
10. Missing revenue
11. Missing profit
12. Zero revenue
13. Negative profit, and negative revenue
14. Extremely large values (beyond Number.MAX_SAFE_INTEGER after conversion)
15. Very long histories (500 and 5,000 filings, and 30+ financial years)
16. Multiple revisions of one year: three versions, two unmarked versions, and a revised copy filed before the original
17. Missing financial years, including two in a row and the latest year missing
18. Invalid JSON

Also add:
* Numbers stored as text ("96.4")
* Same ID with different content
* Different financial-year formats ("2021-22", "FY22")
* Dates in the future
* A company name and notes containing HTML or script tags (they must show as plain text)
* A fuzz test: randomly change and remove fields in filings.json 500 times, and check the processing never crashes and never outputs NaN or Infinity. fast-check as a dev dependency is fine.

2. CHECK FOR EVERY FIXTURE
* No crash. The page always shows content or a clear error state.
* No missing value shown as 0.
* No NaN, Infinity, "undefined" or "null" visible anywhere.
* No chart bar or line across a missing year.
* No duplicate timeline events.
* Calculations correct. Check them by hand for at least 5 fixtures.
* No broken layout at 390px. Add a dev-only ?fixture=name URL so each fixture can be viewed in the browser.

3. LARGE DATASETS
The filing register must stay fast and usable with 5,000 filings: pagination or "load more", search and filters under 200ms, and the chart scrolling sideways past 12 years. Measure the speed and report it.

4. FIX OPEN ISSUES FROM LAST ROUND
* Opening a link ending in #data-notes in a new tab doesn't scroll to that section.
* The test timeout was raised from 5s to 20s. Find what's slow and fix it, so the timeout can go back to 5–10s without weakening any test.
* Test "Copy record" with a real clipboard in the browser.
* If possible, run the main page tests in Firefox and WebKit using Playwright.

RULES
* Fix every genuine bug you find, and add a test that fails before the fix and passes after it.
* Never claim a test passed without running it. Paste the actual test output.
* All 101 existing tests must still pass, and the filings.json checksum must be unchanged.
* Don't weaken any existing assertion to make a test pass.

When done, give me:
1. A table with case, expected result, actual result, pass/fail and the fix made.
2. The real test run summary (counts and time).
3. Screenshots at 390px of the empty, error and 5,000-filing states.
4. Any bug you found but couldn't fix, and why.
5. Delete the screenshots folder from the project, or move it outside it, before final submission.
````

## 9. Visual review

````text
Now act as a senior product designer doing a final visual review before public launch.

The logic is done and tested (205 unit tests, 166 browser tests). Don't change any financial logic, wording rules or processing unless you find a genuine bug, and if you do, tell me first and add a failing test.

Review the whole app at 390px, 768px and 1440px, on the real data AND the fixtures (?fixture=empty, missing-years, 5000-filings, and the error case). Check:
* Typography, spacing, alignment, card hierarchy and visual hierarchy.
* Colour consistency: navy for revenue, green only for profit, red only for loss, amber for "check this", grey for unclear. Never red for data issues.
* Chart readability: labels, units, the gap slot and the flagged bar.
* Information density, especially the first screen and the 14 data notes.
* Numbers: tabular figures, right-aligned in tables, one consistent Indian style (₹11,24,60,000 in tables; ₹11.25 Cr in tiles and charts; "crore" and "lakh" in full in the story), and a true minus sign (−) everywhere.
* Empty, error and loading states. Add a quiet chart skeleton while Recharts loads on a slow connection.
* Micro-interactions: hover, focus, drawer and expand animations, all subtle and respecting reduced motion.

Specific improvements:
1. A memorable company header: strong typography and a monogram from the company's initials, but no invented logo or details. Keep the fictional-data label visible.
2. A financial story that's understood in 10 seconds.
3. A timeline with an editorial, storytelling feel.
4. Positive and negative movements that are easy to tell apart, never by colour alone (icon + word + colour).
5. Anomaly cards that show severity calmly, not alarmingly.
6. Filing details that are easy to inspect.
7. A mobile experience designed for thumbs, not a shrunk desktop: sticky section nav, bottom-sheet drawer, 44px targets.
8. Fix the "32 of 32 years" line wrap at 390px.

Accessibility:
* Run axe (@axe-core/playwright is fine as a dev dependency) on the main page and 3 fixtures, and fix every serious issue.
* Check that keyboard focus is clearly visible everywhere.
* Test with prefers-reduced-motion emulated in Playwright.

Use restrained animation only. No 3D, gradients, illustrations or decoration that makes a financial product look less trustworthy.

Process:
1. Take screenshots first and list the 5 weakest visual areas, with the reason for each.
2. Fix those 5, plus anything small and safe.
3. Take after screenshots of the same views.

When done:
* Run all unit and browser tests and paste the real summary. Everything must still pass, and the filings.json checksum must be unchanged.
* Give me a table: area, problem, fix, before and after screenshot names.
* Save screenshots outside the project folder.
* List anything you'd still improve with more time.
````

## 10. Find reasons to reject it

````text
Now act as a skeptical FileSure hiring evaluator. Your job is to find reasons to reject this project.

To keep it honest, run the review in a fresh subagent that hasn't seen how the app was built. It should only see the repo, the README, the running app and the docs.

Score it against the exact criteria:
1. AI steering: 35
2. System architecture: 20
3. Functionality: 20
4. Presentation: 15
5. Design: 10

Check:
* DATA: Are normalized values, revisions, duplicates, anomalies, comparisons and missing periods all correct and traceable to filing IDs? Recalculate at least 5 figures independently.
* ARCHITECTURE: Is processing separate from the UI, are calculations reusable, and are types and error handling sound? Is anything over-engineered for a take-home?
* FUNCTIONALITY: Click every button, filter, sort, link, drawer and fixture. Are the charts built from real data? Do the empty, error and loading states work?
* PRESENTATION: Can a first-time visitor understand the company in 60 seconds? Is the summary useful, is the timeline coherent, are the anomalies clear? Does the README explain the decisions quickly? Is the phone page too long (about 9,900px), and does "Year by year" repeat the table?
* DESIGN: Does it feel like a real financial product, on mobile too? Are type, colour and spacing consistent? Do the table cells wrap at 768px?
* AI STEERING: Is there clear evidence of how the AI was directed, challenged and corrected? If not, that is the biggest weakness.

Give me:
1. A score out of 100, and per category. No inflated scores.
2. The 10 biggest weaknesses, each with specific evidence (file, line, screenshot or steps).
3. The highest-impact changes, ranked by points gained per hour of work.

Then fix the top issues one by one. Include these if they aren't already fixed:
* Create AI_STEERING.md: my prompts in order, what the AI got wrong at each stage, how I caught it, and what changed. Use only real events from this project's history; don't invent any. Keep it to about 2 pages.
* Colour rule: green and red only for profit and loss amounts. Show changes with an arrow and a word in normal ink.
* Shorten the phone page: merge "Year by year" and the year table on mobile.
* Fix the table wrapping at 768px.
* README: a 30-second overview at the top, a live link placeholder, screenshots, how to run it, key decisions and known limits. Check that every first-person claim in it is true.
* Prepare it for deployment (Vercel or GitHub Pages) and set up Git with clear commits. Stop before anything that needs my login, and tell me the exact steps.

Rules:
* Don't remove functionality to make the code look simpler.
* Don't change financial logic unless it's a real bug, with a failing test first.
* All tests must still pass (208 unit, 277 browser), and the filings.json checksum must be unchanged.

When done, re-score the project honestly, and show the before and after scores and what changed.
````

## 11. Get it ready to publish

````text
Prepare FileStory for public deployment and submission to FileSure.

First inspect the whole project, then:

1. PRE-DEPLOY CHECKS
* Dependencies: remove unused ones, and keep dev-only tools (Playwright, fast-check, axe) in devDependencies.
* No hard-coded localhost or dev URLs, and no console errors or warnings in the production build.
* No missing assets or broken navigation. Check every section link, #data-notes, the drawer links and the bottom nav.
* Set the correct Vite base path for GitHub Pages (/filestory/), and check that all links and assets work under it.
* The ?fixture= loader and the fixture data must not be in the production build.
* Ship the original filings.json unchanged as a downloadable file (e.g. /data/filings.json), with the same SHA-256 as the original.
* Security and privacy: scan every file AND the full Git history for API keys, tokens, emails, phone numbers, Windows usernames and local paths [my own paths removed]. List what you find, then wait for me before removing or rewriting anything.

2. TWO LAST CONTENT FIXES (generated from data, not hard-coded)
* Replace Layer 1 point 5 with a sentence on the non-accounts filings: the share allotment, the director change and the charge with unclear status.
* Add the FY2019-20 loss and the FY2020-21 gap to the timeline's key moments.
Add a test for each.

3. README (update the existing one, don't start over)
* A 30-second overview at the top, with the live link and 2–3 screenshots (compressed, in docs/screenshots).
* A clear notice that the company and all financial data are fictional.
* Sections: installation, architecture, data processing, anomaly methodology, testing, deployment, known limitations.
* Links to AI_STEERING.md, docs/PROMPTS.md and docs/EVIDENCE.md.
* Every claim must match the actual code and test results.

4. DEPLOY
* GitHub Pages using GitHub Actions. Explain briefly if Vercel or Netlify would be clearly better.
* Stop before any step that needs my login or creates a public repo. Give me the exact commands, and wait.

5. AFTER I DEPLOY, VERIFY THE LIVE SITE
* Open the public URL and check it at 390px and 1440px.
* Run the browser smoke tests against the live URL: no console errors, all assets load, every section and drawer works, and the downloadable filings.json matches the checksum.
* Run a quick Lighthouse check (performance and accessibility) and fix anything serious.
* Don't say deployment is done until the live URL has actually been opened and checked.

6. FINAL
* Run all unit and browser tests, plus the production build, and paste the real results.
* Have a fresh subagent re-score the live site against the FileSure criteria (AI steering 35, architecture 20, functionality 20, presentation 15, design 10), with no inflated scores.
* Give me a final submission checklist: the live link, repo link, what to send, and anything left for me to do.
````
