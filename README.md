# Stuck Candidates

Every Monday, drop in the applicant export from Discovered. You get each hiring manager's list of candidates who are **waiting too long**, how many days, why, and **what to do next**, ready to email.

It replaces the two hours of spreadsheet work: finding who finished the assessment but was never called, who was invited to interview but never booked, and who has sat in one status for too long.

Your file never leaves your computer. The page has no internet connection and sends nothing. It does not send emails either: you read each one and press Send yourself.

---

## Run it (under 10 minutes, nothing to install)

**Option A: download the finished file (easiest).**

1. Open the project's **Releases** page: <https://github.com/aravindraju98/stuck-candidates/releases>. From the repository's front page it is the **Releases** link in the right-hand column. (The repository is private, so you must be signed in to GitHub with an account that has been given access.)
2. Open the newest release (**v1.0.0**) and, under **Assets**, download **`stuck-candidates-v1.0.0.zip`** (or just **`stuck-candidates.html`**).
3. Extract the zip (right-click, **Extract All**), then **double-click `stuck-candidates.html`**. It opens in your normal web browser (Chrome, Edge, Firefox or Safari).
4. Press **Try it with the made-up sample file** to see how it works, or drop in your own CSV export.

The download has its own plain-text guide, [`build/release-readme.txt`](build/release-readme.txt), which is the `README.txt` inside the zip. `SHA256.txt` on the release page lets you check the file is untouched.

**Option B: from a copy of this repository.** Open **`dist/stuck-candidates.html`** by double-clicking it. Same page; carry on from step 4.

**Option C: build it yourself** (needs Node.js 18 or newer, only for this): `npm run build` rewrites `dist/stuck-candidates.html`; `npm run release` also makes the `release/` folder (the HTML file, `README.txt`, `SHA256.txt` and the zip).

No account, no internet and no software is needed to *use* the page.

### Publishing a release (for the maintainer)

```
npm run release
gh release create v1.0.0 release/stuck-candidates-v1.0.0.zip release/stuck-candidates.html release/README.txt release/SHA256.txt --title "Stuck Candidates v1.0.0" --notes "Single-file tool. Download the zip, extract it, double-click stuck-candidates.html. See README.txt."
```

Or on GitHub: **Releases**, **Draft a new release**, create the tag `v1.0.0`, drag the four files from `release/` in, **Publish release**.

## How to use it each Monday

1. Export the applicants from Discovered as a **CSV** file.
2. Drop the file onto the page, or press **Choose the CSV file**. You can also drop a new file anywhere on the page at any time.
3. Look at **Count days up to** (top right). It starts as today. If you are working from an older export, a blue message appears with a button, **Count to (the newest date in the file) instead**. Press it so the days are right.
4. Pick a hiring manager on the left (or use the up and down arrow keys). You see only their stuck candidates, most overdue first. Each stuck candidate's whole row is tinted: **amber** when they are up to 3 days over the limit, **red** when they are more than 3 days over. A small legend above the table says so. The same colours appear in the email you paste and in the downloaded HTML.
5. Type their email address in the **To** box once. The page remembers it on this computer, so next Monday it is already filled in.
6. Press **Open in email**. Your email program opens with the address and subject filled in, and the full list is copied for you. A green box then tells you what to do: click in the email body, press **Ctrl+V** (Cmd+V on a Mac) to paste, read it, and press Send. Then press **I've sent it**.
   - **A long list is not emailed.** If a manager's list has **more than 10 candidates** (stuck plus could-not-check), it is too long to read in an email. **Open in email** and **Copy for email** are switched off, the page says why, and **Download CSV** becomes the main button. Open the CSV in a spreadsheet, or attach it to your own email, then press **Mark as sent**.
   - If your email does not open (some webmail setups), press **Copy for email** and paste into a new email yourself.
   - **Download HTML** or **Download CSV** save the list as a file instead.
   - **Mark as sent** (top right of the list) is for when you sent it another way. You can undo it.
   - **All managers in one CSV** (left side) gives everyone's list in one spreadsheet.

### What the left side shows

- **Emails sent: 1 of 2**: your place in the Monday job. Managers you have marked as sent show a green tick.
- **Hiring managers**: how many are stuck for each. A manager with nothing stuck is still listed ("nothing stuck"), so you know they were not missed. **Unassigned** is for candidates whose row has no hiring manager. Somebody needs to decide who follows those up.
- **Job urgency** (folded away, since it rarely changes): Urgent, Standard or Relaxed for each job. Standard is the default. Urgent jobs get flagged sooner. Your choice is remembered.
- **All N rows accounted for**: open it to see that every row of your file ended up somewhere. If it ever says the counts do not add up, do not rely on the lists and tell us.
- **Save settings to a file / Load settings**: save your addresses and urgency choices to a small file, and load them again. Use this if you get a new copy of the tool, or if your browser forgets things.

At the top of the page, **"things to know about this file"** lists anything odd the tool found: rows with no date, a column it did not use, duplicates it merged, and so on. Open it each week. Nothing is hidden.

---

## What the CSV needs: the input columns

The tool finds each column by its **heading**, so the order of the columns does not matter. Capitals, spaces and punctuation in the heading are ignored (`status date`, `Status_Date` and `STATUS DATE` are the same). Columns it does not recognise are ignored and listed on the page.

| Column | Needed? | Example | Other headings it accepts |
|---|---|---|---|
| **Candidate Name** | Required | `Noah Baker` | Name, Candidate, Full Name, Applicant, Applicant Name |
| **Job Title** | Required | `Plumber` | Job, Position, Role, Job Name, Position Title |
| **Hiring Manager** | Required | `Jordan Reyes` | Manager, HM, Hiring Manager Name |
| **Status** | Required | `Assessment Completed` | Stage, Current Status, Application Status, Candidate Status |
| **Status Date** | Required | `2026-11-20` | Status Changed Date, Status Updated, Date of Status, Last Updated, Status Changed |
| Email | Optional | `noah.baker@example.com` | Email Address, Candidate Email, Applicant Email |
| Assessment Score | Optional | `78` | Score, Assessment Result |

- **Email** is optional, but it is the best way to tell people apart. Without it, the name is used.
- **Assessment Score** is read but not used to decide who is stuck.
- If a required column is missing, the tool stops and names it, along with the headings it did find.
- **Status values** it understands: New candidate, Send Assessment, Assessment Completed, Interview Requested, Interview Scheduled, Offer Sent, Rejected, Hired, Withdrawn (capitals and extra spaces do not matter). Any other value is shown under "Could not check".
- **Date formats** it reads: `2026-11-20`, `20 Nov 2026`, `Nov 20, 2026`, `20-Nov-2026`, `11/20/2026`, `2026/11/20`, a date with a time (`2026-11-20 14:05`), and Excel's day numbers. Dates with numbers and slashes are always read as **month/day/year (US)**, so `11/12/2026` is 12 November. Day/month dates such as `25/11/2026` and dotted dates such as `12.11.2026` are not guessed at: they are shown under "Could not check".

The sample export the tool was built against has exactly these columns, in this order:

```
Candidate Name,Email,Job Title,Hiring Manager,Status,Status Date,Assessment Score
```

## What counts as "stuck"

A candidate is stuck when they have been in the same status for **more than** the allowed days, and the next step is up to someone at your company.

| Status | Urgent | **Standard** | Relaxed | What it means | Suggested next action |
|---|---|---|---|---|---|
| Assessment Completed | 1 | **2** | 4 | Finished the assessment, nobody has followed up | Review the score and call the candidate |
| Interview Requested | 2 | **3** | 5 | Invited to interview but never booked | Send a reminder or call to book a time |
| Interview Scheduled | 3 | **7** | 10 | No outcome recorded after the interview was booked | Record the result, or reschedule |
| Send Assessment | 3 | **7** | 10 | Assessment still pending | Send it, or nudge the candidate to finish |
| New candidate | 3 | **7** | 10 | Application not reviewed | Review it, then move it forward or reject |
| Offer Sent | 3 | **7** | 10 | No answer to the offer | Follow up on the offer |
| Rejected, Hired, Withdrawn | | never | | Finished | none |

- Numbers are calendar days, counted from the Status Date up to the "Count days up to" date.
- Each status has one rule, so each candidate appears once with one reason.
- Each job has an urgency, Standard unless you change it: a job that must be filled fast gets shorter limits.
- "Standard" follows the customer's own words ("more than a week" is 7 days). The shorter limits for the two cases they named, and the Urgent and Relaxed columns, are my starting guesses. They are meant to be confirmed with the customer.

## Assumptions I made

I could not ask the customer before building, so these are the choices I made where the request or the sample file did not say. Each one is easy to change. If one is wrong for your company, tell me and I will change it.

**About the export**

- Each row is one application, and **Status Date is the day the candidate entered their current status**. The export has no history, so "days stuck" can only be today's date (or the date you pick) minus that date.
- **A person is identified by their email address** (capitals ignored). If there is no email, the name is used. The same person and the same job twice is one application. The same person with different jobs is separate applications.
- When two rows for the same application disagree, the one with the **latest date** is right. If the dates tie, the one furthest along the process wins. You are always told when this happens.
- **Dates from Discovered are US format, month/day/year.** This is an assumption, and it is applied the same way to every file: `11/12/2026` is 12 November and `03/04/2026` is 4 March. The tool does not try to work out the format from the file. A date that cannot be month/day/year (for example `25/11/2026`, there is no month 25) is **not reinterpreted**. It is listed under "Could not check" with the original text, so a day/month export is noticed and never silently misread. Dates written with the month as a word (`12 Nov 2026`) and ISO dates (`2026-11-12`) are always unambiguous.
- The **job title is the job**. The export has no job opening ID, so two openings with the same title share one urgency setting.
- Manager names that differ only in capitals or spacing are the same person. Cells that say `N/A`, `none`, `TBD`, `-` or `Unassigned` are treated as blank.
- The statuses are the seven in the sample (New candidate, Send Assessment, Assessment Completed, Interview Requested, Interview Scheduled, Offer Sent, Rejected). **Hired and Withdrawn** are treated as finished. **Any other status is not guessed at**: it goes under "Could not check".
- The export may cover more than one week (the sample covers about three). Every row is checked, none is filtered out by date.

**About "stuck"**

- Days are **calendar days**, so weekends count.
- Every open status can get stuck, and the next step is assumed to be the company's, including "Interview Requested" (the customer's "invited but never booked") and "Offer Sent".
- **"Send Assessment" means the assessment still has to be sent** or is pending. **"Interview Scheduled" for more than 7 days** means the outcome was never recorded, because the export has no interview date.
- Only "more than a week" (7 days) comes from the customer. The **2 and 3 day limits** for the two cases they named, and the Urgent and Relaxed limits, are my guesses.
- Each candidate has **one reason** (their status decides it). The **assessment score is not used**.

**About how it is used**

- The export does not contain **hiring manager email addresses**, so you type each one once and the page remembers it on that computer. The settings belong to that browser: another browser, a private window, or cleared browser data means typing them again (or loading the saved settings file).
- Candidate **email addresses are shown in the lists** that go to hiring managers, because they are internal and the manager needs them to follow up.
- Candidates with **no hiring manager** are for the office manager to hand to the right person. The tool does not guess an owner.
- **A list of more than 10 candidates is not emailed.** Counting the stuck candidates and the ones it could not check, anything over 10 rows is too long to scroll through in an email, so the page offers the CSV download only. Ten is my choice; it is one number in the code (`EMAIL_MAX_ROWS`).
- **The tool never sends anything.** The office manager reads each email and presses Send.
- A normal export is hundreds of rows. The engine has been tested up to 250,000 rows and the page up to 100,000.
- Used on a desktop or laptop with a current browser. It is not designed for phones.

## What the tool does with messy files

It never silently drops a row. Anything it cannot judge is shown, with the reason.

| In your file | What happens |
|---|---|
| No hiring manager | Listed under **Unassigned** |
| No status date, or a date it cannot read | Shown under **Could not check** for that manager, with the original text |
| A status it has not seen before | Shown under **Could not check**, with the status |
| Dates written differently (`2026-11-10`, `12 Nov 2026`, `11/18/2026`) | All read. Slash dates are always month/day/year (US). One that cannot be read that way (`25/11/2026`) is shown under "Could not check" with a note that it looks like day/month |
| The same person and job twice | Merged into one. If the two rows disagree, the latest is kept and you get a "check this" note |
| The same person applying for two jobs | Each application is checked on its own, with "Also applied for" on the row |
| Columns in a different order, different capitals, or an extra column | Columns are found by their heading. Extra columns are ignored and listed |
| A required column is missing | Stops and names the column |
| An empty file, or a file with only headings | Stops with a plain message |
| An Excel file instead of a CSV | Stops and explains how to save it as CSV |
| Semicolon or tab separated files, odd accents, blank lines | Read correctly, and blank lines are counted |
| A very large file (10,000+ rows) | 10,000 rows: about a tenth of a second to work out, a third of a second to appear on screen. 100,000 rows: about 1.2 seconds, 2.6 seconds on screen |

The columns it needs are listed in "What the CSV needs" above.

## Why a web page, and why drafts

- **One HTML file** because it works on any computer with a browser, needs no installation, and keeps the candidate data on the machine.
- **Email drafts, not sent emails**, because a wrong send to the wrong manager cannot be undone. The tool opens the draft and you press Send. The same list can also be saved as an HTML page or a CSV.

---

## How the work was checked

Everything below can be run again; the saved results are in `evidence/`.

| What | How | Result |
|---|---|---|
| Rules and messy files | `npm test`: 86 checks. 45 test CSV files, each with an answer worked out by hand (boundaries, date formats, duplicates, blanks, odd encodings, hostile text, refused files) | all pass (`evidence/test-output.txt`) |
| Every row accounted for | Every test file must satisfy: rows in = stuck + on track + finished + could not check + merged duplicates | all pass |
| The real page | `npm run test:ui` clicks through the page in a real browser (19 steps) | all pass (`evidence/ui-check-output.txt`, screenshots in `evidence/ui/`) |
| 10,000 stuck candidates, end to end | `npm run make-stuck-10k` then `npm run test:e2e`: Playwright opens the real page with a file holding exactly 10,000 stuck candidates, checks every list, count, sort order, colour, download and the "too long for email" rule against the answer counted while making the file | 29 of 29 pass, with 12 pictures (`evidence/e2e-10k/RESULTS.md`) |
| Speed | `npm run benchmark` and `npm run benchmark:browser`, 1,000 to 250,000 rows | `evidence/benchmark.md`, `evidence/benchmark-browser.md` |
| The command line on messy input | `evidence/cli-runs.txt` | |

## Evidence

Everything is saved in [`evidence/`](evidence/) and can be re-run.

| File | What it shows |
|---|---|
| [`evidence/test-output.txt`](evidence/test-output.txt) | the 86 checks and their results |
| [`evidence/ui-check-output.txt`](evidence/ui-check-output.txt) | the real-browser click-through, step by step |
| [`evidence/e2e-10k/RESULTS.md`](evidence/e2e-10k/RESULTS.md) | the 10,000-stuck end-to-end run: every check, with the numbers |
| [`evidence/benchmark.md`](evidence/benchmark.md), [`evidence/benchmark-browser.md`](evidence/benchmark-browser.md) | speed from 1,000 to 250,000 rows |
| [`evidence/cli-runs.txt`](evidence/cli-runs.txt) | the command line on messy input |
| [`evidence/ui/`](evidence/ui/), [`evidence/e2e-10k/`](evidence/e2e-10k/) | screenshots |

A few of the screenshots:

| Start screen | A manager's list (amber and red rows) |
|---|---|
| ![Start screen](evidence/ui/01-start.png) | ![A manager's stuck list](evidence/ui/05-manager-view.png) |

| 10,000 stuck candidates, every row accounted for | A long list: email off, CSV only |
|---|---|
| ![Ledger](evidence/e2e-10k/04-every-row-accounted-for.png) | ![Too long for email](evidence/e2e-10k/11-long-list-csv-only.png) |

## For developers

You only need **Node.js 18 or newer**, and only to test or rebuild. The page itself needs nothing. The only add-on is `playwright-core`, used just by the end-to-end test (`npm install`); it uses a Chrome, Edge or Brave you already have, so no browser is downloaded.

```
npm test                      # writes the 45 test CSV files, then runs 86 checks (about 2 seconds)
npm run build                 # rebuilds dist/stuck-candidates.html
npm run demo                  # made-up demo export through the command line; writes to out/demo/
npm run test:ui               # clicks through the real page (needs Chrome, Edge or Brave installed)
npm run make-datasets         # writes 7 made-up messy exports to datasets/ to try the tool on (see datasets/README.txt)
npm run make-stuck-10k        # a made-up export with exactly 10,000 stuck candidates (datasets/stuck-10k/)
npm run test:e2e              # Playwright end-to-end test on that file, with pictures (needs: npm install)
npm run benchmark             # speed and memory of the engine, 1,000 to 250,000 rows
npm run benchmark:browser     # the same, in the real page
node cli/stuck.js any.csv --as-of 2026-11-30 --urgency urgency.txt --out folder
```

How it is organised:

- `src/core/`: the engine. One small file per step: read the file, find the columns, read the dates, apply the rules, tidy duplicates, produce the lists. `rules.js` is the only place that says what "stuck" means.
- `src/ui/`: the screen.
- `build/`: `build.js` joins everything into the single `dist/stuck-candidates.html`. `demo-data.js` is the made-up demo applicants.
- `cli/stuck.js`: the same engine from the command line (`--as-of`, `--urgency <file with Job Title,Urgency>`, `--out folder`).
- `tests/`: the checks. `tests/make-messy-datasets.js` writes seven larger, realistic messy exports to `datasets/` (Excel-style European file, copy-paste chaos, duplicates, date disasters, 10,000 rows, broken and hostile, and a typical Monday). `tests/cases.js` lists the 45 small test CSV files with the hand-worked answer for each. The CSV files themselves are generated when you run `npm test`, so they are not stored in the repository.
- `evidence/`: saved test output, screenshots and benchmark results.

If you have the exercise's own sample export, put it at `tests/fixtures/sample.csv` and two more checks run (they are skipped otherwise).

## Not in version 1

Per-manager limits; editing the limits themselves; sending the emails from the tool; remembering last week's list; Excel (`.xlsx`) files. See [NOTE.md](NOTE.md) for what I would build next and what carries over to other customers.
