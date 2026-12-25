/** node tools/sample.ts : makes the invented university used by "Try a sample". No real people, courses or timetable. */
import { writeFileSync } from 'node:fs'
import { Timetable } from '../src/core/engine.ts'
import { readTakers, readWeek } from '../src/core/table.ts'
const random = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
const r = random(11), pick = <T,>(a: T[]) => a[Math.floor(r() * a.length)]
// Programme, code, size of year 1, and the subjects it borrows modules from
const P: [string, string, number, string[]][] = [['Biology', 'BIO', 150, ['CHE', 'PSY']], ['Chemistry', 'CHE', 90, ['BIO', 'MAT']], ['Computing', 'COM', 210, ['MAT', 'BUS']], ['Economics', 'ECO', 170, ['MAT', 'BUS']], ['Engineering', 'ENG', 190, ['MAT', 'COM']], ['History', 'HIS', 80, ['LAW', 'SOC']], ['Law', 'LAW', 160, ['HIS', 'BUS']], ['Mathematics', 'MAT', 70, ['COM', 'ECO']], ['Nursing', 'NUR', 180, ['BIO', 'PSY']], ['Psychology', 'PSY', 140, ['BIO', 'SOC']], ['Business', 'BUS', 230, ['ECO', 'LAW']], ['Sociology', 'SOC', 95, ['PSY', 'HIS']]]
const classes: { name: string; n: number; exams: string[] }[] = []
for (const [name, code, size, near] of P) for (const year of [1, 2, 3]) {
  const own = [1, 2, 3].map((k) => `${code} ${year}0${k}`), all = Math.round(size * [1, 0.86, 0.78][year - 1])
  // Each year splits into small groups that share the core and choose the rest, so many different mixes exist, as in real life.
  const groups = Math.max(3, Math.round(all / 18))
  for (let i = 0; i < groups; i++) {
    const open = [...near, pick(P)[1]].flatMap((c) => [1, 2, 3].map((k) => `${c} ${Math.max(1, year - (r() < 0.25 ? 1 : 0))}0${k}`)), exams = [...own]
    if (r() < 0.45) exams.pop()
    const want = 4 + (r() < 0.55 ? 1 : 0) + (r() < 0.1 ? 1 : 0)
    while (exams.length < want) { const e = pick(open); if (!exams.includes(e)) exams.push(e) }
    classes.push({ name: `${name} year ${year}, group ${i + 1}`, n: Math.max(4, Math.round((all / groups) * (0.6 + r() * 0.8))), exams })
  }
}
const size = new Map<string, number>(); for (const c of classes) for (const e of c.exams) size.set(e, (size.get(e) ?? 0) + c.n)
const exams = [...size.keys()].sort((a, b) => size.get(b)! - size.get(a)!)
const days = ['Mon 10 May 2027', 'Tue 11 May 2027', 'Wed 12 May 2027', 'Thu 13 May 2027', 'Fri 14 May 2027', 'Mon 17 May 2027', 'Tue 18 May 2027', 'Wed 19 May 2027'], times = ['09:00', '13:00', '17:00']
const all: { score: number; week: string }[] = []; let best: { score: number; week: string }
const list = 'Class,Students,Exams\n' + classes.map((c) => `"${c.name}",${c.n},${c.exams.join('; ')}`).join('\n') + '\n'
for (let seed = 1; seed <= 40; seed++) {
  const q = random(seed), at = new Map<string, number>(), n = days.length * times.length
  const ok = exams.every((e) => { const free = Array.from({ length: n }, (_, i) => i).filter((p) => !classes.some((c) => c.exams.includes(e) && c.exams.some((x) => at.get(x) === p))); const clash = (p: number) => classes.reduce((k, c) => k + (c.exams.includes(e) && c.exams.some((x) => at.get(x) === p) ? c.n : 0), 0), all = Array.from({ length: n }, (_, i) => i).sort((x, y) => clash(x) - clash(y)); at.set(e, free.length ? free[Math.floor(q() * free.length)] : all[0]); return true })
  if (!ok) continue
  const week = 'Exam,Date,Start,End\n' + [...exams].sort((a, b) => at.get(a)! - at.get(b)! || a.localeCompare(b)).map((e) => { const p = at.get(e)!, h = Number(times[p % 3].slice(0, 2)); return `${e},${days[Math.floor(p / 3)]},${times[p % 3]},${h + 2}:00` }).join('\n') + '\n'
  const w = readWeek(week), t = new Timetable(w.slots, w.exams.map((e) => e.slot), readTakers(list, w).takers), rule = { span: 'day', limit: 3 } as const, start = t.count(rule), left = [start]
  for (let k = 0; k < 5; k++) { const m = t.moves(rule)[0]; if (!m) break; t.apply(m); left.push(m.after) }
  console.log(seed, w.slots.length, 'times', w.exams.length, 'exams', t.students, 'students', 'clashes', t.clashes(), left.join(' > '))
  // An ordinary one, not the most flattering: the middle one of the 40 is kept.
  const score = start; all.push({ score, week })
}
all.sort((a, b) => a.score - b.score); best = all[Math.floor(all.length / 2)]
console.log('kept: middle result,', best.score, 'overloaded')
writeFileSync(new URL('../src/sample.ts', import.meta.url), `/** Made by tools/sample.ts. An invented university: no real people, courses or timetable. */\nexport const WEEK = ${JSON.stringify(best.week)}\nexport const CLASSES = ${JSON.stringify(list)}\n`)
