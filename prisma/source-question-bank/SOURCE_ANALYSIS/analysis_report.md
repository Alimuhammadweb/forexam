# Source analysis report

## Inventory
- Files in ZIP: **74** (74 files + 5 folders). Text successfully extracted from **74/74**; no corrupted or unreadable file was found.
- Formats: PPTX (incl. 2 AI decks whose extension was a long Office MIME type, treated as PPTX), 1 legacy PPT (converted with LibreOffice), DOCX, PDF.
- By subject: {'Introduction to Programming (Python)': 41, 'Artificial Intelligence': 12, 'History': 10, 'Business Communication Skills': 11}.
- Misfiled: `Week7_Midterm_Seminar_UZ…docx`, `Week8_Learning_Seminar_UZ…docx`, `Week9_Data_Seminar_UZ…docx` sit in the *dasturlash* (Python) folder but are **AI course** worksheets – classified as AI.

## Coverage gaps in the lecture set
- History: there is no lecture file for **topic 8** (numbering jumps 7 → 9).
- Business Communication: lectures **10 and 11** are absent (numbering jumps 9 → 12).
- AI: **Week 7** (midterm week) and weeks **10+** are absent; the folder contains a 300-question PDF bank that was used only as an originality cross-check.

## Important limits of this analysis (read before relying on coverage)
1. Text was extracted from all files, but **66 of 638 slides have no text layer** (images/diagrams only; mostly in the History decks). They were **not OCR'd or visually inspected**, so facts that appear only inside slide images are not covered.
2. Within the time available, the extracted text was read in depth for History (all decks), and partially for the other subjects (first part of each Business/AI deck; sampled passages of Python documents). Questions are therefore drawn from the parts actually read; later parts of long documents are under-represented.
3. Lecture statements that look inconsistent were **not turned into questions** and are listed below.

## Discrepancies found in the lectures
- History T3: "Turkiston Muxtoriyati 72 kun" does not match the dates in the same slide (28 Nov 1917 – 19 Feb 1918 ≈ 83 days).
- History T4: Fergana events are dated 23 May and also 24 May (Quvasoy) on neighbouring slides; the 24 May start (Quvasoy) is used.
- History T4: infant mortality "1-2 per 1000 in USA and Japan" is implausibly low for the 1980s; not used.
- History T4/T5: the 20 June 1990 document is called "Mustaqillik deklaratsiyasi" in the lecture; in the literature it is usually the declaration of state sovereignty (flagged in the affected question).
- History T3: Tashkent's capture is dated 15 June 1865; independent sources give 15 June (assault) and 17 June / 29 June (surrender, old/new style). No exact day is asked.
- History T6: UzDaewooAvto construction "Feb 1993 – 19 Jul 1996 = 32 months" (actual span ≈ 41 months); not used.
- Business 5: de Bono's method is dated 1971 and also "early 1980s" in the same deck; no date asked.
- Business 6: SMART "A = Actionable" (usually Achievable); the letter is not asked.
- Business 3: "60–70 % of communication is non-verbal" is a popular, disputed claim; not asked.
- Python "Midterm savollar" №3 uses `{{1,3},{3,4},{5,6}}`, which raises `TypeError` (used as a question about exactly that).
- AI Week 8: "5 quality problems" slide lists six items; not asked.

## Topic counts (topic groups identified)
| Subject | Topics |
|---|---|
| History | 38 |
| Business Communication Skills | 26 |
| Artificial Intelligence | 24 |
| Introduction to Programming (Python) | 13 |
