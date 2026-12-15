# What I would build next, and what carries over to other customers

## What I built
A single web page that reads the weekly export, finds the candidates who are waiting too long, and gives each hiring manager their list with the reason, the days, and the next step. Each list can be opened in an email, copied, or saved. Job urgency (Urgent, Standard, Relaxed) changes how soon candidates are flagged. Every row in the file is accounted for, and anything odd is shown to the user.

## What I would build next for this customer
1. **Ask them the open questions.** The limits (2 and 3 days for the two cases they named, and the Urgent and Relaxed columns) are my guesses. So is what "Send Assessment" and "Interview Scheduled" mean, who owns jobs with no hiring manager, and whether the export should cover one week or three. A real answer is worth more than any new feature.
2. **Let them change the limits themselves.** Right now only the job urgency is editable. If their answers differ by manager ("Mike chases fast, Dana does not"), add a small settings table.
3. **Remember last week.** The export has only one date per row, so "stuck for three Mondays in a row" cannot be seen. Keeping a small history on her computer would let the list say "was on last week's list too".
4. **Read Excel files directly**, if they tell us they save as `.xlsx`.
5. **Send the emails from one button**, only after they trust the lists. Drafts come first because a wrong send cannot be undone.
6. **Add an interview date** to the export if Discovered can provide it, so "interview was last week, no result recorded" is exact and not guessed from the status date.

## What carries over to our other 200 customers
- **All the reading and cleaning.** File formats, separators, accents, column matching by heading, mixed dates, duplicates, blank values and the "every row accounted for" count are not specific to this customer. Every export from Discovered will have the same problems.
- **The rules sit in one table** (`rules.js`): status names, limits per urgency, reason text, suggested action. A customer with different statuses or timings is a new table, not new code.
- **The warnings list and the row count** give a consistent way to tell any office manager what was odd in their file.
- **The output.** Per-manager lists, copy for email, HTML and CSV work for any customer who emails hiring managers.
- **Per-customer settings** (job urgency, manager addresses) are saved and loaded as one small file, so setting up a new customer means sending them a settings file.

What does **not** carry over: the three named cases ("assessment done, nobody called" and so on) came from this customer's message. Another customer may care about other things, such as no-shows or offers waiting for approval. Those should be new rules in the table, found by asking each customer the same four questions: what are you chasing, how long is too long, who owns it, and how do you tell them.

The biggest risk to reuse is that I only had one sample file. I would collect real exports from two or three other customers before assuming the status names and date formats are the same everywhere.
