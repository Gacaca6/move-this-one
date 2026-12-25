/** node study/study.ts <term> : how far does a small change go on real exam enrolments? */
import { writeFileSync, mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { Timetable, type Rule } from '../src/core/engine.ts'
import { build, limits, moveRoom, read } from './purdue.ts'

const term = process.argv[2] ?? 'fal12', t0 = Date.now(), t = read(fileURLToPath(new URL(`data/pu-exam-${term}.xml`, import.meta.url)), term), out: object[] = []
const rules: Record<string, Rule> = { day: { span: 'day', limit: 3 }, h24: { span: '24h', limit: 3 } }
for (const kind of ['ordinary', 'careful'] as const) for (const seed of [1, 2, 3]) {
  const s = build(t, kind, seed), may = limits(t, s), table = new Timetable(t.slots, s.slotOf, t.students.map((exams) => ({ count: 1, exams }))), row: Record<string, unknown> = { term, kind, seed, students: table.students, exams: t.exams.length, clashes: table.clashes(), noRoom: s.noRoom }
  for (const [name, rule] of Object.entries(rules)) {
    const w = table.swaps(rule, (a, b) => may[a][b] >= 0 && may[b][a] >= 0)[0], inBoth = s.slotOf.flatMap((x, e) => (x === w.a || x === w.b ? [e] : []))
    // One exam after another, each time the best single move that is left. Rooms are checked and kept up to date.
    const rooms = s.roomsOf.map((r) => [...r]), used = t.slots.map((_, p) => new Set(s.slotOf.flatMap((x, e) => (x === p ? rooms[e] : [])))), left = [table.count(rule)], seats: number[] = [], done = [], helped: number[] = [], hurt: number[] = []
    for (let k = 0; k < 10; k++) {
      const m = table.moves(rule, (e, p) => t.exams[e].slots.has(p) && t.exams[e].slots.get(p)! <= Math.max(1, t.exams[e].slots.get(table.slotOf[e]) ?? 0) && moveRoom(t, e, p, used[p]) !== null)[0]
      if (!m) break
      const r = moveRoom(t, m.exam, m.to, used[m.to])!
      for (const x of rooms[m.exam]) used[m.from].delete(x); for (const x of r) used[m.to].add(x); rooms[m.exam] = r
      table.apply(m); done.push(m); left.push(m.after); seats.push(t.exams[m.exam].students.length); helped.push(m.helped); hurt.push(m.hurt)
    }
    for (const m of done.reverse()) table.undo(m)
    row[name] = { left, seats, helped, hurt, swap: { after: w.after, helped: w.helped, hurt: w.hurt, exams: inBoth.length, seats: inBoth.reduce((n, e) => n + t.exams[e].students.length, 0) } }
  }
  out.push(row)
}
mkdirSync(new URL('results/', import.meta.url), { recursive: true }); writeFileSync(new URL(`results/${term}.json`, import.meta.url), JSON.stringify(out, null, 1))
console.log(term, Math.round((Date.now() - t0) / 1000), 's', JSON.stringify(out[0]).slice(0, 700)); console.log(JSON.stringify(out[3]).slice(0, 700))
