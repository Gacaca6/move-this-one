# Move This One

**Three exams in one day. Which one should move?**

Open it: https://gacaca6.github.io/move-this-one/ and press "Try a sample university".

Many universities let a student ask for help when they have three exams in a day. That helps the students who ask. This tool starts earlier. A student union or an exam office pastes the exam timetable and the list of who sits what, and sees the **few exams to move** so the fewest students are overloaded, without giving anyone two exams at once.

- **Steps you can walk through.** Tap 1, 2, 3 and watch exams change place and overloaded students get rubbed out.
- **Say no.** "Not at that time", "this exam can't move", "keep this time free". It finds the next best answer.
- **Try your own move.** Tap any exam and every other time shows how many students it would spare, hurt or give a clash.
- **Who is worse off** is always shown, not only who gains.
- **A ready letter** for the exam office, and the new timetable as a file.
- **Private.** Everything runs on your device. Nothing is uploaded or stored. The page is one file and works offline.

## Does it work?

We tested it on [real exam enrolments from Purdue University](https://www.unitime.org/exam_datasets.php): nine terms, over 30,000 students each, no names. Purdue's final timetables are not in that data. So we built 27 ordinary starting timetables (three for each term) with real rooms and the times each exam is allowed, and looked for the best small change. (In some of them, up to 5 exams were left without a room.) Typical means the middle result of the 27.

| Typical result | Move ten exams | Swap two whole times |
|---|---|---|
| Drop in students with three exams in a day | 272 | 171 |
| Students who newly get three in a day | 10 | 288 |
| Exam seats that change time | 892 | 8,546 |

- Ten moves cut the overloaded students by 14% (from 7% to 25%).
- **When it doesn't help much:** on 27 timetables built to spread exams well, ten moves cut only 3%.
- **Short lists mislead:** lists of 1,000 random students pointed to a swap that made things worse 11 times in 100. So the page warns about short lists.
- Another program, written separately in Python, counted one full term again from the same files and got the same numbers at every step.

Results are in [`study/results`](study/results). To repeat them (about 5 minutes): `sh study/all.sh`.

## How it works

- `src/core/engine.ts` tries every allowed move of every exam that could matter and keeps the best one, then repeats. An exam can't spare more students than are overloaded in it, so the search can stop early and still be sure that each step is the best single move. Five best steps in a row are not always the best possible set of five.
- If the list has only **some** of the students, moving one exam could cause a clash nobody can see. Then it only swaps two whole times: exams that were together stay together, so no new clash is possible.
- `src/core/table.ts` reads what people paste from Excel, Google Sheets or CSV, and names the line when something is wrong.
- `src/core/plan.ts` keeps the steps, the limits and the letter. The other files in `src` are the page.

It does not know about rooms, invigilators, extra time or religious days. The exam office has to check those.

## Run it

Needs Node 24.

```
npm install
npm run dev      # http://localhost:8140
npm test         # rules, compared with a slow and simple count
npm run build    # one file: dist/index.html
npm run visit    # uses the built page like a person, in Chrome, at three sizes (set CHROME to its path)
```

GitHub also runs the same visit on a virtual Android phone and iPhone (`.github/workflows/phones.yml`).

## Credits

Made by Gacaca Godwin for Cosmo Hacks 2026, College/University division. Claude (Anthropic) wrote most of the code and text, working from Godwin's direction and decisions. The scripts that start Chrome and the virtual phones come from Godwin's earlier project, Corner Case. Built with TypeScript and Vite. Typeface: [Archivo](https://github.com/Omnibus-Type/Archivo), SIL Open Font License. Exam data: Purdue University through [UniTime](https://www.unitime.org), downloaded by the study script and not copied here. The sample university is invented.

MIT licence.
