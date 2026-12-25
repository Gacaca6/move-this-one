/** node study/survey.ts <term> : if only some students are listed, how good is the swap that list points to? */
import { mkdirSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { Timetable, type Rule } from '../src/core/engine.ts'
import { build, limits, random, read } from './purdue.ts'
const term = process.argv[2], rule: Rule = { span: 'day', limit: 3 }, t = read(fileURLToPath(new URL(`data/pu-exam-${term}.xml`, import.meta.url)), term), out = [], r = random(5), DRAWS = 20
for (const seed of [1, 2, 3]) {
  const s = build(t, 'ordinary', seed), may = limits(t, s), ok = (a: number, b: number) => may[a][b] >= 0 && may[b][a] >= 0
  const real = new Map(new Timetable(t.slots, s.slotOf, t.students.map((exams) => ({ count: 1, exams }))).swaps(rule, ok).map((x) => [`${x.a},${x.b}`, x.before - x.after])), best = Math.max(...real.values())
  for (const size of [300, 1000, 3000]) {
    const gains = Array.from({ length: DRAWS }, () => { const x = new Timetable(t.slots, s.slotOf, Array.from({ length: size }, () => ({ count: 1, exams: t.students[Math.floor(r() * t.students.length)] }))).swaps(rule, ok)[0]; return real.get(`${x.a},${x.b}`)! })
    out.push({ term, seed, size, best, gains })
  }
}
mkdirSync(new URL('results/', import.meta.url), { recursive: true }); writeFileSync(new URL(`results/survey-${term}.json`, import.meta.url), JSON.stringify(out))
