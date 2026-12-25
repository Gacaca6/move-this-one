/** The state of one session: what may not move, the steps so far, and the text people take away. No page code. */
import { Timetable, type Change, type Move, type Rule, type Slot, type Swap } from './engine.ts'
import type { Taker, Week } from './table.ts'

export interface Step { change: Change; yours: boolean }
const real = (day: number) => day > 400 // days since 1970, not "Monday" or "Day 3"
const pad = (n: number) => String(n).padStart(2, '0')
export const clock = (m: number) => `${pad(Math.floor(m / 60) % 24)}:${pad(m % 60)}`
export function dayName(day: number, label: string, long = false): string {
  if (!real(day)) return label
  const d = new Date(day * 864e5), noYear = d.getUTCFullYear() === 2000
  return new Intl.DateTimeFormat('en-GB', { ...(noYear ? {} : { weekday: long ? 'long' : 'short' }), day: 'numeric', month: long ? 'long' : 'short', timeZone: 'UTC' }).format(d).replace(',', '')
}
export const number = (n: number) => n.toLocaleString('en-GB')
export const people = (n: number) => (n === 0 ? 'no students' : n === 1 ? '1 student' : `${number(n)} students`)
export const exams = (n: number) => (n === 1 ? '1 exam' : `${number(n)} exams`)
const WORDS = ['', 'one', 'two', 'three', 'four', 'five']
export const ruleText = (r: Rule) => `${WORDS[r.limit] ?? r.limit} exams in ${r.span === 'day' ? 'one day' : '24 hours'}`

export class Plan {
  readonly week: Week; readonly takers: Taker[]; readonly table: Timetable
  rule: Rule
  /** false: the list is only some of the students, so moving a single exam could cause a clash nobody can see */
  everyone: boolean
  readonly pinned = new Set<number>() // exams that may not move
  readonly refused = new Set<string>() // "exam>slot" a person said no to
  readonly shut = new Set<number>() // times where nothing new may be put
  steps: Step[] = []
  at = 0 // how many steps the table shows now

  constructor(week: Week, takers: Taker[], rule: Rule, everyone: boolean) { this.week = week; this.takers = takers; this.rule = rule; this.everyone = everyone; this.table = new Timetable(week.slots, week.exams.map((e) => e.slot), takers) }

  slotName(s: number, long = false): string { const x = this.week.slots[s] as Slot; return `${dayName(x.day, this.week.labels[s], long)}, ${clock(x.start)}` }
  mayMove(exam: number, to: number): boolean { return !this.pinned.has(exam) && !this.steps.some((s) => s.yours && s.change.kind === 'move' && s.change.exam === exam) && !this.shut.has(to) && !this.refused.has(`${exam}>${to}`) }
  private maySwap(a: number, b: number): boolean { return !this.shut.has(a) && !this.shut.has(b) && !this.refused.has(`s${a}>${b}`) && !this.table.slotOf.some((s, e) => (s === a || s === b) && this.pinned.has(e)) }

  /** Shows the week after the first n steps */
  show(n: number): void {
    while (this.at > n) this.table.undo(this.steps[--this.at].change)
    while (this.at < n && this.at < this.steps.length) this.table.apply(this.steps[this.at++].change)
  }
  next(): Change | undefined {
    const c: Move | Swap | undefined = this.everyone ? this.table.moves(this.rule, (e, p) => this.mayMove(e, p))[0] : this.table.swaps(this.rule, (a, b) => this.maySwap(a, b))[0]
    return c && c.after < c.before ? c : undefined
  }
  /** Keeps the first `keep` steps and fills up with the best next change each time, until `most` or nothing helps. */
  suggest(keep: number, most: number): void {
    this.show(Math.min(keep, this.steps.length)); this.steps.length = this.at
    while (this.steps.length < most) { const c = this.next(); if (!c) break; this.steps.push({ change: c, yours: false }); this.show(this.steps.length) }
  }
  /** Puts in a move someone chose by hand after the steps now shown. */
  own(exam: number, to: number): boolean {
    const m = this.table.tryMove(exam, to, this.rule); if (!m) return false
    m.before = this.table.count(this.rule); m.after = m.before - m.helped + m.hurt
    this.steps.length = this.at; this.steps.push({ change: m, yours: true }); this.show(this.steps.length); return true
  }
  /** After the rule changes, the same steps are counted again. */
  recount(rule: Rule): void {
    const n = this.at; this.rule = rule; this.show(0)
    for (const s of this.steps) {
      const c = s.change, over = this.over(), before = this.table.count(rule); this.table.apply(c); this.at++
      const then = this.over(); c.before = before; c.after = this.table.count(rule); c.helped = c.hurt = 0
      this.table.takers.forEach((t, i) => { if (over[i] && !then[i]) c.helped += t.count; else if (!over[i] && then[i]) c.hurt += t.count })
    }
    this.show(n)
  }
  over(): boolean[] { return this.table.takers.map((_, i) => this.table.isOverloaded(i, this.rule)) }
  /** Classes (or students) spared and newly overloaded, between two points in the plan */
  changed(from: number, to: number): { spared: Taker[]; worse: Taker[] } {
    const n = this.at; this.show(from); const a = this.over(); this.show(to); const b = this.over(); this.show(n)
    const g = this.table.groupOf, pick = (f: (i: number) => boolean) => this.takers.filter((_, i) => g[i] >= 0 && f(g[i])).sort((x, y) => y.count - x.count)
    return { spared: pick((i) => a[i] && !b[i]), worse: pick((i) => !a[i] && b[i]) }
  }

  stepText(c: Change, long = false): string {
    return c.kind === 'move' ? `Move ${this.week.exams[c.exam].name} from ${this.slotName(c.from, long)} to ${this.slotName(c.to, long)}` : `Swap everything on ${this.slotName(c.a, long)} with everything on ${this.slotName(c.b, long)}`
  }
  /** The note for the exam office, for the steps shown now */
  letter(): string {
    const n = this.at, done = this.steps.slice(0, n), first = done[0]?.change.before ?? this.table.count(this.rule), last = done.at(-1)?.change.after ?? first, { worse } = this.changed(0, n), bad = worse.reduce((k, t) => k + t.count, 0), some = this.everyone ? '' : ' on our list', moved = done.filter((d) => d.change.kind === 'move')
    if (!n) return ''
    const lines = [`Subject: A small change to the exam timetable`, '', `Dear exam office,`, '', `In the timetable as published, ${number(first)} of the ${people(this.table.students)}${some} have ${ruleText(this.rule)}.`, '', `${n === 1 ? 'This one change brings' : `These ${n} changes bring`} that down to ${number(last)}:`, '', ...done.map((d, i) => `${i + 1}. ${this.stepText(d.change, true)}${d.change.kind === 'move' ? ` (${people(this.table.size(d.change.exam))})` : ''}`), '']
    lines.push(bad ? `${number(bad)} ${bad === 1 ? 'student who is' : 'students who are'} fine now would have ${ruleText(this.rule)} after this. ${number(first - last + bad)} would no longer have them.` : 'Nobody who is fine now would have an overloaded day after this.')
    lines.push(this.everyone ? 'No student would get two exams at the same time because of it.' : 'Exams held together now stay together, so no student would get two exams at the same time because of it.', '')
    lines.push(moved.length ? `Before deciding, please check that a room and invigilators are free at the new ${moved.length === 1 ? 'time' : 'times'}, and any extra time arrangements.` : 'Before deciding, please check that every room and invigilator is free at the other time, and any extra time arrangements.', '', 'Thank you.')
    if (!this.everyone) lines.splice(-2, 0, `These numbers come from a list of ${people(this.table.students)}, not from every student.`, '')
    return lines.join('\n')
  }
  /** The timetable as shown now, ready for Excel */
  csv(): string {
    const cell = (s: string) => (/^[=+\-@\t]/.test(s) ? `"'${s.replaceAll('"', '""')}"` : /[",\n;]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s)
    const rows = this.week.exams.map((e, i) => ({ e, s: this.table.slotOf[i], was: e.slot })).sort((a, b) => a.s - b.s || a.e.name.localeCompare(b.e.name))
    return '\uFEFF' + ['Exam,Date,Start,End,Changed', ...rows.map(({ e, s, was }) => [cell(e.name), cell(this.week.labels[s]), clock(this.week.slots[s].start), clock(this.week.slots[s].start + this.week.slots[was].end - this.week.slots[was].start), s === was ? '' : `was ${cell(this.slotName(was)).replaceAll('"', '').replace(',', '')}`].join(','))].join('\r\n') + '\r\n'
  }
}
