# End-to-end test: 10,000 stuck candidates

**29 of 29 checks passed.**

- File: `datasets/stuck-10k/ten-thousand-stuck.csv`, 11,950 rows: **10,000 stuck**, 600 on track, 400 finished, 250 that cannot be checked (no date, unreadable date, unknown status), 700 duplicate rows. 8 hiring managers plus candidates with no manager. Three date formats. Shuffled.
- The expected numbers were counted while the file was made, from the limits in the definition, not by the tool. The generator also checks that the tool agrees before it writes the file.
- Browser: Playwright 1.66.0 driving Brave-Browser (headless), page size 1440 x 900. Machine: AMD Ryzen 7 5700X3D 8-Core Processor, 32 GB RAM.
- The clock is fixed at 16 Dec 2026 so the "old export" warning is the same every run.

## Checks

| | Check | Detail |
|:-:|---|---|
| PASS | the 11,950-row file opens and a list appears | 0.45 s |
| PASS | an old export gets the warning with a one-click fix | The newest date in this file is 30 Nov 2026, which is 16 days before the day being counted to (16 Dec 2026). I |
| PASS | the fix sets the date to 30 Nov 2026 |  |
| PASS | the manager badges add up to exactly 10,000 stuck | 10,000 stuck across 9 lists |
| PASS | every manager's count matches the answer counted while making the file | Jordan 1752, Casey 1615, Morgan 1398, Avery 1244, Riley 962, Sam 802, Priya 644, Lee 389, Unassigned 1194 |
| PASS | "every row accounted for": 10,000 stuck + 600 on track + 400 finished + 250 could not check + 700 merged duplicates = 11,950 | ✓ All 11950 rows accounted for / 10000 stuck / 600 on track / 400 finished (rejected, hired...) / 250 could not be checked / 700 duplicate rows merged /  / 1195 |
| PASS | Jordan Reyes: 1,752 stuck rows are drawn | 1,752 rows |
| PASS | every row really is over its limit (days > limit, "over by" = days - limit) | smallest overshoot 1 |
| PASS | sorted most overdue first, all the way down | first 35 over, last 1 over |
| PASS | rows are tinted: amber up to 3 over, red beyond | 159 amber, 1593 red |
| PASS | every row shows an email address |  |
| PASS | all 9 lists draw exactly their number of stuck rows | slowest switch 238 ms |
| PASS | marking Plumber Urgent flags more of Jordan's candidates | 1,752 -> 1,777 |
| PASS | setting it back to Standard restores exactly 1,752 |  |
| PASS | the 10,000 total is unchanged after switching back |  |
| PASS | Jordan has 1,796 rows, so "Open in email" and "Copy for email" are switched off | disabled: Open in email, Copy for email |
| PASS | only the CSV download is offered (no HTML download, no address box) | Open in email / Copy for email / Download CSV / Mark as sent |
| PASS | the page says why, in plain words | 1,796 candidates is too many to read in an email (the limit is 10). Download the CSV instead: open it in a spreadsheet, or attach it to your own email. |
| PASS | even a forced click on the switched-off buttons does nothing: no mail link, no next-steps box |  |
| PASS | "Mark as sent" (for a CSV sent another way) moves the progress to 1 of 8 | Emails sent: 1 of 8 |
| PASS | Jordan's CSV has an Email column right after the candidate, and one line per stuck candidate | 1,752 stuck lines + 44 could-not-check lines |
| PASS | in the CSV every stuck line is over its limit |  |
| PASS | no CSV cell can run as a spreadsheet formula |  |
| PASS | the all-managers CSV has exactly 10,000 stuck lines | 10,000 stuck + 250 could not check |
| PASS | the all-managers CSV has no candidate listed twice for the same job |  |
| PASS | the all-managers CSV per-manager counts match the answer |  |
| PASS | after a reload the long list is still CSV only |  |
| PASS | nothing about the 3,000 candidates checked was saved in the browser (only the manager address and urgency) | stored: 79 characters |
| PASS | the browser logged no errors or warnings |  |

## How fast it was

| Step | Time |
|---|---:|
| Drop the 11,950-row file -> first list on screen | 449 ms |
| Change the date and recount 11,950 rows | 274 ms |
| Read all 1,752 rows of the biggest list from the page | 58 ms |
| Switch to another manager (slowest of 9) | 238 ms |
| Switch to another manager (median of 9) | 166 ms |
| Mark one job Urgent and recount 11,950 rows | 246 ms |
| Load the file again after a page reload | 344 ms |

## Pictures

### The start screen, before any file is chosen.

![01-start-screen.png](01-start-screen.png)

### Counted to today (16 Dec 2026) the file looks older than it is: the page warns and offers a one-click fix.

![02-old-export-warning.png](02-old-export-warning.png)

### After the fix: 8 hiring managers plus Unassigned, 10,000 stuck in total. Jordan Reyes is selected, most overdue first.

![03-report-10000-stuck.png](03-report-10000-stuck.png)

### The books balance: every one of the 11,950 rows ended up in exactly one place.

![04-every-row-accounted-for.png](04-every-row-accounted-for.png)

### Jordan Reyes, top of the list: the most overdue candidates first, amber and red rows, email in its own column.

![05-biggest-list-top.png](05-biggest-list-top.png)

### Halfway down the same list of 1,752 candidates.

![06-biggest-list-middle.png](06-biggest-list-middle.png)

### The bottom of the page: the "Could not check" section. 44 of Jordan's candidates have no date, an unreadable date or an unknown status, each with the reason in plain words.

![07-biggest-list-bottom.png](07-biggest-list-bottom.png)

### The smallest list: Lee Chen, 389 stuck.

![08-smallest-manager.png](08-smallest-manager.png)

### Unassigned: the electricians nobody owns, 1,194 stuck. The page says someone must decide who follows them up.

![09-unassigned-list.png](09-unassigned-list.png)

### Plumber set to Urgent: shorter limits, so more of Jordan Reyes's candidates are stuck.

![10-plumber-urgent.png](10-plumber-urgent.png)

### A list this long (1,796 rows) is not for email: Open in email and Copy for email are greyed out, the reason is shown, and Download CSV is the main button.

![11-long-list-csv-only.png](11-long-list-csv-only.png)

### Progress through the Monday job: 1 of 8 managers done, with a tick next to Jordan Reyes.

![12-progress-1-of-8.png](12-progress-1-of-8.png)
