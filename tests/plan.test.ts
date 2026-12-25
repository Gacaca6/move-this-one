import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Plan } from '../src/core/plan.ts'
import { readTakers, readWeek } from '../src/core/table.ts'
import { CLASSES, WEEK } from '../src/sample.ts'

const make = (everyone = true) => { const w = readWeek(WEEK); return new Plan(w, readTakers(CLASSES, w).takers, { span: 'day', limit: 3 }, everyone) }

test('the sample goes from 130 overloaded students to none in five moves', () => {
  const p = make(); assert.equal(p.table.count(p.rule), 130)
  p.suggest(0, 5); assert.deepEqual(p.steps.map((s) => s.change.after), [80, 56, 35, 17, 0]); assert.equal(p.table.clashes(), 0)
})
test('going back and forth never loses the timetable', () => {
  const p = make(), start = [...p.table.slotOf]; p.suggest(0, 4); const end = [...p.table.slotOf]
  for (const n of [0, 3, 1, 4, 2, 0]) p.show(n)
  assert.deepEqual(p.table.slotOf, start); p.show(4); assert.deepEqual(p.table.slotOf, end)
})
test('a pinned exam, a refused time and a closed time are respected', () => {
  const p = make(); p.suggest(0, 1); const c = p.steps[0].change; assert.equal(c.kind, 'move'); if (c.kind !== 'move') return
  p.refused.add(`${c.exam}>${c.to}`); p.suggest(0, 5); assert.ok(p.steps.every((s) => s.change.kind === 'move' && !(s.change.exam === c.exam && s.change.to === c.to)))
  p.pinned.add(c.exam); p.shut.add(5); p.suggest(0, 5); assert.ok(p.steps.every((s) => s.change.kind === 'move' && s.change.exam !== c.exam && s.change.to !== 5))
})
test('with only some students, it swaps whole times and never moves one exam', () => {
  const p = make(false); p.suggest(0, 3); assert.ok(p.steps.length > 0 && p.steps.every((s) => s.change.kind === 'swap')); assert.match(p.letter(), /on our list/); assert.match(p.letter(), /not from every student/)
})
test('changing the rule counts the same steps again', () => {
  const p = make(); p.suggest(0, 4); p.recount({ span: '24h', limit: 3 }); assert.equal(p.at, 4)
  p.steps.forEach((s, i) => { p.show(i); assert.equal(p.table.count(p.rule), s.change.before); p.show(i + 1); assert.equal(p.table.count(p.rule), s.change.after); assert.equal(s.change.before - s.change.helped + s.change.hurt, s.change.after) })
})
test('your own move is refused if it makes a clash and counted if not', () => {
  const p = make(), e = p.week.exams.findIndex((_, i) => p.table.size(i) > 150), busy = new Set(p.takers.filter((t) => t.exams.includes(e)).flatMap((t) => t.exams.filter((x) => x !== e).map((x) => p.table.slotOf[x])))
  assert.equal(p.own(e, [...busy][0]), false); assert.equal(p.steps.length, 0)
  const free = p.week.slots.findIndex((_, s) => !busy.has(s) && s !== p.table.slotOf[e]); if (free >= 0) { assert.equal(p.own(e, free), true); assert.equal(p.steps[0].change.after, p.table.count(p.rule)) }
})
test('the letter and the file say what was done', () => {
  const p = make(); assert.equal(p.letter(), ''); p.suggest(0, 5); const l = p.letter()
  assert.match(l, /130 of the 4,596 students have three exams in one day/); assert.match(l, /down to 0:/); assert.equal(l.match(/^\d\. Move/gm)?.length, 5)
  const again = readWeek(p.csv()); assert.equal(again.exams.length, p.week.exams.length); for (const e of again.exams) assert.equal(e.slot, p.table.slotOf[p.week.exams.findIndex((x) => x.key === e.key)])
})
test('a name that looks like a formula cannot run in Excel', () => {
  const w = readWeek('Exam,Date,Start\n=HYPERLINK(1),1 May 2027,9:00\nB,2 May 2027,9:00'), p = new Plan(w, readTakers('Student,Exam\n1,B', w).takers, { span: 'day', limit: 3 }, true)
  assert.match(p.csv(), /"'=HYPERLINK/)
})
