STUCK CANDIDATES  -  version __VERSION__
=========================================

What this is
------------
Every Monday you drop in the applicant export from Discovered (a CSV file).
You get each hiring manager's list of candidates who are waiting too long:
how many days, why, and what to do next, ready to email.

Your file never leaves your computer. The page has no internet connection and
sends nothing. It does not send emails either: it opens a draft, you read it,
and you press Send yourself.


What is in this download
------------------------
  stuck-candidates.html   the whole tool, in one file (about __SIZE__ KB)
  README.txt              this page


How to run it (about 2 minutes, nothing to install)
---------------------------------------------------
1. If you downloaded a .zip file, right-click it and choose "Extract All"
   (Mac: double-click it). Do not run the tool from inside the zip.
2. Double-click  stuck-candidates.html
   It opens in your normal web browser (Chrome, Edge, Firefox or Safari).
3. Press "Try it with the made-up sample file" to see how it works,
   or drop in your own CSV export.

You need no account, no internet, and no software.

If Windows or your browser shows a warning because the file came from the
internet: it is a plain web page. Right-click the file, choose Properties,
tick "Unblock" if you see it, press OK, then open it again.


Each Monday
-----------
1. Export the applicants from Discovered as a CSV file.
2. Drop the file onto the page (or press "Choose the CSV file").
3. Check "Count days up to" (top right). It starts as today. If the export is
   older, press the blue button that offers to count to the newest date in
   the file.
4. Pick a hiring manager on the left. Their stuck candidates appear, most
   overdue first. Amber = up to 3 days over the limit. Red = more than 3.
5. Type the manager's email address once. The page remembers it on this
   computer, so next Monday it is already filled in.
6. Press "Open in email". Your email program opens with the address and
   subject filled in, and the list is copied. Click in the email body, press
   Ctrl+V (Cmd+V on a Mac), read it, press Send, then press "I've sent it".

A list of more than 10 candidates is too long for an email. For those, the
email buttons are switched off and "Download CSV" is the main button: open
the CSV in a spreadsheet, or attach it to your own email.


What the CSV needs
------------------
Required columns: Candidate Name, Job Title, Hiring Manager, Status,
Status Date. Optional: Email, Assessment Score. Other headings that mean the
same thing are understood, and the column order does not matter.
Dates are read as month/day/year (US), for example 11/25/2026.
Only CSV files are accepted (not Excel .xlsx).


What is saved on your computer
------------------------------
Only two things, in this browser: your Urgent/Standard/Relaxed choices per
job, and the manager email addresses you typed. Candidate data is never
saved. Closing the page forgets the file.


How to know it is the genuine file
----------------------------------
The release page lists a SHA-256 fingerprint for stuck-candidates.html (also
in the file SHA256.txt). To check on Windows, open PowerShell in the folder
and run:
    Get-FileHash stuck-candidates.html
The result must match.


More
----
Full documentation, test results and screenshots: the project page on GitHub
(README.md and the evidence folder).
