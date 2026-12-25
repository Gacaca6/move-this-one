/** Reads Purdue University's final exam data (UniTime, no names) and builds starting timetables for it. */
import { readFileSync } from 'node:fs'
import type { Slot } from '../src/core/engine.ts'

export const random = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
interface Exam { slots: Map<number, number>; rooms: number[]; alt: boolean; most: number; least: number; students: number[] }
export interface Term { name: string; slots: Slot[]; exams: Exam[]; students: number[][]; rooms: { seats: number; alt: number; shut: Set<number> }[] }

export function read(file: string, name: string): Term {
  const x = readFileSync(file, 'utf8'), part = (tag: string) => x.slice(x.indexOf(`<${tag}>`), x.indexOf(`</${tag}>`))
  const attr = (s: string, k: string) => s.match(new RegExp(` ${k}="([^"]*)"`))?.[1]
  const names: string[] = [], minutes = (t: string) => { const [, h, m, p] = t.match(/(\d+):(\d+)([ap])/)!; return (Number(h) % 12 + (p === 'p' ? 12 : 0)) * 60 + Number(m) }
  const slots = [...part('periods').matchAll(/<period [^>]*>/g)].map(([p]) => { const d = attr(p, 'day')!, [s, e] = attr(p, 'time')!.split(' - '); if (!names.includes(d)) names.push(d); return { day: names.indexOf(d), start: minutes(s), end: minutes(e) } })
  const roomAt = new Map<string, number>(), rooms: Term['rooms'] = []
  for (const [, head, , body] of part('rooms').matchAll(/<room ([^>]*?)(\/>|>([\s\S]*?)<\/room>)/g)) {
    roomAt.set(attr(' ' + head, 'id')!, rooms.length)
    rooms.push({ seats: Number(attr(' ' + head, 'size')), alt: Number(attr(' ' + head, 'alt')), shut: new Set([...(body ?? '').matchAll(/<period [^>]*>/g)].filter(([p]) => attr(p, 'available') === 'false').map(([p]) => Number(attr(p, 'id')) - 1)) })
  }
  const at = new Map<string, number>(), exams: Exam[] = []
  for (const [, head, body] of part('exams').matchAll(/<exam ([^>]*)>([\s\S]*?)<\/exam>/g)) {
    at.set(attr(' ' + head, 'id')!, exams.length)
    exams.push({ slots: new Map([...body.matchAll(/<period [^>]*>/g)].map(([p]) => [Number(attr(p, 'id')) - 1, Number(attr(p, 'penalty') ?? 0)])), rooms: [...body.matchAll(/<room id="(\d+)"/g)].map((m) => roomAt.get(m[1])!), alt: attr(' ' + head, 'alt') === 'true', most: Number(attr(' ' + head, 'maxRooms') ?? 4), least: Number(attr(' ' + head, 'size') ?? 0), students: [] })
  }
  const students = [...part('students').matchAll(/<student [^>]*>([\s\S]*?)<\/student>/g)].map(([, b]) => [...new Set([...b.matchAll(/<exam id="(\d+)"/g)].map((m) => at.get(m[1])!))])
  students.forEach((s, i) => { for (const e of s) exams[e].students.push(i) })
  return { name, slots, exams, students, rooms }
}

/** The smallest free room that fits, or the fewest big ones together. */
function roomFor(t: Term, e: Exam, p: number, taken: Set<number>): number[] | null {
  if (!e.most) return []
  const need = Math.max(e.students.length, e.least), free = e.rooms.filter((k) => !taken.has(k) && !t.rooms[k].shut.has(p)).map((k) => [e.alt ? t.rooms[k].alt : t.rooms[k].seats, k])
  let one: number[] | null = null
  for (const f of free) if (f[0] >= need && (!one || f[0] < one[0])) one = f
  if (one) return [one[1]]
  let sum = 0; const out: number[] = []
  for (const [seats, k] of free.sort((a, b) => b[0] - a[0]).slice(0, e.most)) { sum += seats; out.push(k); if (sum >= need) return out }
  return null
}

export interface Start { slotOf: number[]; roomsOf: number[][]; extraClashes: number; noRoom: number }
/**
 * ordinary: biggest exams first, each into a random free slot with no clash and a big enough room.
 * careful: the same order, but each exam takes the slot that overloads the fewest students.
 * Neither is Purdue's own timetable, which is not in the data.
 */
export function build(t: Term, kind: 'ordinary' | 'careful', seed: number): Start {
  const r = random(seed), used = t.slots.map(() => new Set<number>()), slotOf = t.exams.map(() => -1), roomsOf: number[][] = t.exams.map(() => []), sat = t.students.map(() => [] as number[])
  let extraClashes = 0, noRoom = 0
  // Exams with hardly any choice of room and time go first, then the biggest: the usual order in an exam office.
  const tight = (e: Exam) => (e.most ? e.slots.size * e.rooms.length <= 60 : e.slots.size === 1) ? 0 : 1
  const order = t.exams.map((_, i) => i).sort((a, b) => tight(t.exams[a]) - tight(t.exams[b]) || (tight(t.exams[a]) ? 0 : t.exams[a].slots.size * t.exams[a].rooms.length - t.exams[b].slots.size * t.exams[b].rooms.length) || t.exams[b].students.length - t.exams[a].students.length)
  for (const i of order) {
    const e = t.exams[i], ps = [...e.slots.keys()].map((p) => ({ p, k: r() })).sort((a, b) => a.k - b.k)
    let best: { p: number; rooms: number[]; clash: number; load: number } | null = null
    for (const { p } of ps) {
      const rooms = roomFor(t, e, p, used[p]); if (!rooms) continue
      let clash = 0, load = 0
      for (const s of e.students) { let same = 0; for (const q of sat[s]) { if (q === p) clash++; else if (t.slots[q].day === t.slots[p].day) same++ } if (same >= 2) load++ }
      if (kind === 'careful') load += (e.slots.get(p)! > 0 ? 0.5 : 0)
      if (!best || clash < best.clash || (clash === best.clash && kind === 'careful' && load < best.load)) best = { p, rooms, clash, load }
      if (kind === 'ordinary' && !clash) break
    }
    if (!best) { best = { p: ps[0].p, rooms: [], clash: 0, load: 0 }; noRoom++ }
    slotOf[i] = best.p; roomsOf[i] = best.rooms; for (const k of best.rooms) used[best.p].add(k); for (const s of e.students) sat[s].push(best.p); extraClashes += best.clash
  }
  return { slotOf, roomsOf, extraClashes, noRoom }
}

/**
 * What it takes to hold each sitting at each time: how many of its exams need another room, because theirs is shut then.
 * -1 means it can't be done: an exam may not be held then, or no free room is big enough.
 */
export function limits(t: Term, s: Start): number[][] {
  const inside = t.slots.map((_, p) => t.exams.map((_, i) => i).filter((i) => s.slotOf[i] === p).sort((a, b) => t.exams[b].students.length - t.exams[a].students.length))
  return inside.map((exams) => t.slots.map((_, p) => {
    if (exams.some((i) => !t.exams[i].slots.has(p))) return -1
    const shut = (i: number) => s.roomsOf[i].some((k) => t.rooms[k].shut.has(p)), taken = new Set(exams.filter((i) => !shut(i)).flatMap((i) => s.roomsOf[i]))
    let moved = 0
    for (const i of exams) if (shut(i)) { const r = roomFor(t, t.exams[i], p, taken); if (!r) return -1; r.forEach((k) => taken.add(k)); moved++ }
    return moved
  }))
}
/** A room for one exam at a new time, given the rooms already taken then. null when there is none. */
export const moveRoom = (t: Term, exam: number, p: number, taken: Set<number>) => roomFor(t, t.exams[exam], p, taken)
