import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Timetable, type Rule, type Slot, type Taker } from '../src/core/engine.ts'

const DAY3: Rule = { span: 'day', limit: 3 }, H24: Rule = { span: '24h', limit: 3 }, DAY2: Rule = { span: 'day', limit: 2 }
const week = (days: number, hours: number[]): Slot[] => Array.from({ length: days }, (_, day) => hours.map((h) => ({ day, start: h * 60, end: h * 60 + 120 }))).flat()
const random = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
const one = (...exams: number[]): Taker => ({ count: 1, exams })
/** The slow, obvious way, written separately from the engine: list each student's start times and look at them. */
function plain(takers: Taker[], slots: Slot[], at: number[], rule: Rule) {
  let n = 0
  for (const t of takers) {
    const mine = [...new Set(t.exams.map((e) => at[e]))].map((s) => slots[s])
    const x = mine.map((m) => m.day * 1440 + m.start).sort((a, b) => a - b)
    if (rule.span === 'day' ? mine.some((m) => mine.filter((o) => o.day === m.day).length >= rule.limit) : x.some((v, i) => x[i + rule.limit - 1] - v < 1440)) n += t.count
  }
  return n
}
const clash = (takers: Taker[], at: number[]) => takers.reduce((n, t) => n + (new Set(t.exams.map((e) => at[e])).size < new Set(t.exams).size ? t.count : 0), 0)
function made(seed: number) {
  const r = random(seed), slots = week(2 + Math.floor(r() * 3), [9, 13, 17]), exams = 14, slotOf = Array.from({ length: exams }, () => Math.floor(r() * slots.length))
  return { slots, slotOf, takers: Array.from({ length: 45 }, () => ({ count: 1 + Math.floor(r() * 5), exams: Array.from({ length: 2 + Math.floor(r() * 4) }, () => Math.floor(r() * exams)) })) }
}

test('three exams on one day is overloaded, two is not', () => assert.equal(new Timetable(week(2, [9, 13, 17]), [0, 1, 2, 3], [one(0, 1, 2), one(0, 1, 3), one(0, 3)]).count(DAY3), 1))
test('24 hours counts across midnight, and exactly 24 hours apart does not count', () => {
  const t = (...e: number[]) => new Timetable(week(2, [9, 13, 17]), [0, 1, 2, 3], [one(...e)]).count(H24)
  assert.equal(t(1, 2, 3), 1); assert.equal(t(0, 1, 3), 0)
})
test('a clash is reported and does not make a day look fuller', () => {
  const t = new Timetable(week(1, [9, 13, 17]), [0, 0, 1], [{ count: 7, exams: [0, 1, 2] }])
  assert.equal(t.clashes(), 7); assert.equal(t.count(DAY3), 0)
})
test('the best move and the best swap match a slow search of every one, on 60 random timetables', () => {
  for (let seed = 1; seed <= 60; seed++) for (const rule of [DAY3, H24, DAY2]) {
    const { slots, slotOf, takers } = made(seed), t = new Timetable(slots, slotOf, takers), before = plain(takers, slots, slotOf, rule)
    assert.equal(t.count(rule), before); assert.equal(t.clashes(), clash(takers, slotOf))
    let low = Infinity
    for (let a = 0; a < slots.length; a++) for (let b = a + 1; b < slots.length; b++) low = Math.min(low, plain(takers, slots, slotOf.map((s) => (s === a ? b : s === b ? a : s)), rule))
    assert.equal(t.swaps(rule)[0].after, low)
    let best = before
    slotOf.forEach((from, e) => slots.forEach((_, to) => {
      if (to === from || takers.some((k) => k.exams.includes(e) && k.exams.some((x) => x !== e && slotOf[x] === to))) return
      const n = plain(takers, slots, slotOf.map((s, i) => (i === e ? to : s)), rule); best = Math.min(best, n)
    }))
    assert.equal(t.moves(rule)[0]?.after ?? before, best, `seed ${seed}`)
  }
})
test('every listed change does exactly what it says, never adds a clash, and undo puts it back', () => {
  for (let seed = 1; seed <= 25; seed++) {
    const { slots, slotOf, takers } = made(seed), t = new Timetable(slots, slotOf, takers), was = clash(takers, slotOf)
    for (const c of [...t.moves(DAY3, undefined, 5), ...t.swaps(DAY3).slice(0, 5)]) {
      t.apply(c)
      assert.equal(plain(takers, slots, t.slotOf, DAY3), c.after); assert.equal(c.before - c.helped + c.hurt, c.after)
      assert.ok(clash(takers, t.slotOf) <= was)
      t.undo(c); assert.deepEqual(t.slotOf, slotOf)
    }
  }
})
test('what may not move stays', () => {
  const { slots, slotOf, takers } = made(4), t = new Timetable(slots, slotOf, takers), free = t.moves(DAY3)[0]
  assert.ok(free); assert.notEqual(t.moves(DAY3, (e) => e !== free.exam)[0]?.exam, free.exam)
  assert.ok(t.swaps(DAY3, (a, b) => a !== 0 && b !== 0).every((s) => s.a !== 0 && s.b !== 0))
})
test('nothing to fix, nothing to change, nobody listed', () => {
  assert.deepEqual(new Timetable(week(3, [9]), [0, 1, 2], [one(0, 1, 2)]).moves(DAY3), [])
  assert.equal(new Timetable([], [], []).count(DAY3), 0); assert.deepEqual(new Timetable([], [], []).swaps(DAY3), [])
})
