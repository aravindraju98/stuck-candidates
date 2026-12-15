# Stuck Candidates

Every Monday, drop in the applicant export from Discovered. You get each hiring manager's list of candidates who are **waiting too long**, how many days, why, and **what to do next**, ready to email.

It replaces the two hours of spreadsheet work: finding who finished the assessment but was never called, who was invited to interview but never booked, and who has sat in one status for too long.

Your file never leaves your computer. The page has no internet connection and sends nothing. It does not send emails either: you read each one and press Send yourself.

---

## Run it (under 10 minutes, nothing to install)

1. Open **`dist/stuck-candidates.html`** by double-clicking it. It opens in your normal web browser (Chrome, Edge, Firefox or Safari).
2. Press **Try it with the made-up sample file** to see how it works, or drop in your own CSV export.

That is all. No account, no internet, no software. If `dist/stuck-candidates.html` is missing, see "For developers" below to rebuild it (one command).

## How to use it each Monday

1. Export the applicants from Discovered as a **CSV** file.
2. Drop the file onto the page, or press **Choose the CSV file**. You can also drop a new file anywhere on the page at any time.
3. Look at **Count days up to** (top right). It starts as today. If you are working from an older export, a blue message appears with a button, **Count to (the newest date in the file) instead**. Press it so the days are right.
4. Pick a hiring manager on the left (or use the up and down arrow keys). You see only their stuck candidates, most overdue first. Days a little over the limit are amber, days well over are red.
5. Type their email address in the **To** box once. The page remembers it on this computer, so next Monday it is already filled in.
6. Press **Open in email**. Your email program opens with the address and subject filled in, and the full list is copied for you. A green box then tells you what to do: click in the email body, press **Ctrl+V** (Cmd+V on a Mac) to paste, read it, and press Send. Then press **I've sent it**.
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

## What the tool does with messy files

It never silently drops a row. Anything it cannot judge is shown, with the reason.

| In your file | What happens |
|---|---|
| No hiring manager | Listed under **Unassigned** |
| No status date, or a date it cannot read | Shown under **Could not check** for that manager, with the original text |
| A status it has not seen before | Shown under **Could not check**, with the status |
| Dates written differently (`2026-11-10`, `12 Nov 2026`, `11/18/2026`) | All read. If a date like `11/12/2026` could be read two ways, it uses the other dates in the file to decide, and tells you |
| The same person and job twice | Merged into one. If the two rows disagree, the latest is kept and you get a "check this" note |
| The same person applying for two jobs | Each application is checked on its own, with "Also applied for" on the row |
| Columns in a different order, different capitals, or an extra column | Columns are found by their heading. Extra columns are ignored and listed |
| A required column is missing | Stops and names the column |
| An empty file, or a file with only headings | Stops with a plain message |
| An Excel file instead of a CSV | Stops and explains how to save it as CSV |
| Semicolon or tab separated files, odd accents, blank lines | Read correctly, and blank lines are counted |
| A very large file (10,000+ rows) | 10,000 rows: about a tenth of a second to work out, a third of a second to appear on screen. 100,000 rows: about 1.2 seconds, 2.6 seconds on screen |

Required columns: Candidate Name, Job Title, Hiring Manager, Status, Status Date. Optional: Email, Assessment Score.

## Why a web page, and why drafts

- **One HTML file** because it works on any computer with a browser, needs no installation, and keeps the candidate data on the machine.
- **Email drafts, not sent emails**, because a wrong send to the wrong manager cannot be undone. The tool opens the draft and you press Send. The same list can also be saved as an HTML page or a CSV.

---

## How the work was checked

Everything below can be run again; the saved results are in `evidence/`.

| What | How | Result |
|---|---|---|
| Rules and messy files | `npm test`: 74 checks. 45 test CSV files, each with an answer worked out by hand (boundaries, date formats, duplicates, blanks, odd encodings, hostile text, refused files) | all pass (`evidence/test-output.txt`) |
| Every row accounted for | Every test file must satisfy: rows in = stuck + on track + finished + could not check + merged duplicates | all pass |
| The real page | `npm run test:ui` clicks through the page in a real browser (19 steps) | all pass (`evidence/ui-check-output.txt`, screenshots in `evidence/ui/`) |
| Speed | `npm run benchmark` and `npm run benchmark:browser`, 1,000 to 250,000 rows | `evidence/benchmark.md`, `evidence/benchmark-browser.md` |
| The command line on messy input | `evidence/cli-runs.txt` | |

## For developers

You only need **Node.js 18 or newer**, and only to test or rebuild. The page itself needs nothing.

```
npm test                      # writes the 45 test CSV files, then runs 74 checks (about 2 seconds)
npm run build                 # rebuilds dist/stuck-candidates.html
npm run demo                  # made-up demo export through the command line; writes to out/demo/
npm run test:ui               # clicks through the real page (needs Chrome, Edge or Brave installed)
npm run benchmark             # speed and memory of the engine, 1,000 to 250,000 rows
npm run benchmark:browser     # the same, in the real page
node cli/stuck.js any.csv --as-of 2026-11-30 --urgency urgency.txt --out folder
```

How it is organised:

- `src/core/`: the engine. One small file per step: read the file, find the columns, read the dates, apply the rules, tidy duplicates, produce the lists. `rules.js` is the only place that says what "stuck" means.
- `src/ui/`: the screen.
- `build/`: `build.js` joins everything into the single `dist/stuck-candidates.html`. `demo-data.js` is the made-up demo applicants.
- `cli/stuck.js`: the same engine from the command line (`--as-of`, `--urgency <file with Job Title,Urgency>`, `--out folder`).
- `tests/`: the checks. `tests/cases.js` lists the 45 test CSV files with the hand-worked answer for each. The CSV files themselves are generated when you run `npm test`, so they are not stored in the repository.
- `evidence/`: saved test output, screenshots and benchmark results.

If you have the exercise's own sample export, put it at `tests/fixtures/sample.csv` and two more checks run (they are skipped otherwise).

## Not in version 1

Per-manager limits; editing the limits themselves; sending the emails from the tool; remembering last week's list; Excel (`.xlsx`) files. See [NOTE.md](NOTE.md) for what I would build next and what carries over to other customers.
