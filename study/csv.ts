/** node study/csv.ts <term> : writes a Purdue term as the two lists people paste into the page, to test it at full size. */
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { build, read } from './purdue.ts'
const term = process.argv[2] ?? 'fal12', dir = fileURLToPath(new URL('data/', import.meta.url)), t = read(`${dir}pu-exam-${term}.xml`, term), s = build(t, 'ordinary', 1), two = (n: number) => String(n).padStart(2, '0')
writeFileSync(`${dir}week.csv`, 'Exam,Date,Start\n' + t.exams.map((_, i) => { const x = t.slots[s.slotOf[i]]; return `E${i + 1},${10 + x.day} December 2012,${two(Math.floor(x.start / 60))}:${two(x.start % 60)}` }).join('\n'))
writeFileSync(`${dir}takers.csv`, 'Student,Exam\n' + t.students.flatMap((e, i) => e.map((x) => `${i + 1},E${x + 1}`)).join('\n'))
