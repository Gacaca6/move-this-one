/**
 * Finds the smallest change to a published exam timetable that spares the most students an overloaded day.
 * No page code here: the same file runs in the browser, in the tests and in the study on real exam data.
 *
 * Two kinds of change:
 *   move  one exam goes to another time. Only times where none of its students already sit an exam are considered.
 *   swap  everything held at two times trades places. Exams that shared a time still share it, so no new clash is possible,
 *         even for students missing from the list.
 */
export interface Slot { day: number; start: number; end: number } // day number, minutes after midnight
export interface Rule { span: 'day' | '24h'; limit: number } // overloaded = this many exams inside one span
export interface Taker { count: number; exams: readonly number[] } // a student, or a class that sits the same exams
export interface Effect { before: number; after: number; helped: number; hurt: number }
export interface Move extends Effect { kind: 'move'; exam: number; from: number; to: number }
export interface Swap extends Effect { kind: 'swap'; a: number; b: number }
export type Change = Move | Swap

const DAY = 1440
export const startOf = (s: Slot) => s.day * DAY + s.start

export class Timetable {
  readonly slots: readonly Slot[]
  readonly takers: Taker[]
  readonly students: number
  /** groupOf[i] = where the i-th taker given to the constructor ended up in takers (-1: sits nothing) */
  readonly groupOf: number[] = []
  /** slotOf[exam] = the time it is held now */
  readonly slotOf: number[]
  private readonly days: Int32Array
  private readonly starts: Int32Array
  private readonly by: number[][] // exam -> takers
  private readonly sat = new Int32Array(64)

  constructor(slots: readonly Slot[], slotOf: readonly number[], takers: Iterable<Taker>) {
    this.slots = slots; this.slotOf = [...slotOf]
    this.days = Int32Array.from(slots, (s) => s.day); this.starts = Int32Array.from(slots, startOf)
    // Students with exactly the same exams are counted together
    const seen = new Map<string, number>(); this.takers = []
    let students = 0
    for (const t of takers) {
      const exams = [...new Set(t.exams)].sort((a, b) => a - b), key = exams.join(), at = seen.get(key)
      if (!exams.length || t.count < 1) { this.groupOf.push(-1); continue }
      if (exams.length > 60) throw new Error('one student has more than 60 exams')
      students += t.count; this.groupOf.push(at ?? this.takers.length)
      if (at === undefined) { seen.set(key, this.takers.length); this.takers.push({ count: t.count, exams }) } else this.takers[at] = { count: this.takers[at].count + t.count, exams }
    }
    this.students = students
    this.by = slotOf.map(() => [])
    this.takers.forEach((t, i) => { for (const e of t.exams) this.by[e].push(i) })
  }

  /** The heart of it: with these times taken, does any span hold too many? A clash counts as one time, not two. */
  private full(n: number, rule: Rule): boolean {
    const { sat, days, starts } = this, L = rule.limit
    if (n < L) return false
    for (let i = 0; i < n; i++) {
      let c = 0
      if (rule.span === 'day') { const d = days[sat[i]]; for (let j = 0; j < n; j++) if (days[sat[j]] === d) c++ }
      else { const s = starts[sat[i]]; for (let j = 0; j < n; j++) { const x = starts[sat[j]] - s; if (x >= 0 && x < DAY) c++ } }
      if (c >= L) return true
    }
    return false
  }
  /** Lists the different times one taker sits, after an optional change. Returns how many. */
  private times(t: Taker, exam = -1, to = -1, a = -1, b = -1): number {
    let n = 0
    next: for (const e of t.exams) {
      let s = e === exam ? to : this.slotOf[e]
      if (s === a) s = b; else if (s === b && a >= 0) s = a
      for (let i = 0; i < n; i++) if (this.sat[i] === s) continue next
      this.sat[n++] = s
    }
    return n
  }

  isOverloaded(taker: number, rule: Rule): boolean { return this.full(this.times(this.takers[taker]), rule) }
  private now(rule: Rule): { over: boolean[]; before: number } {
    let before = 0; const over = this.takers.map((t, i) => { const o = this.isOverloaded(i, rule); if (o) before += t.count; return o })
    return { over, before }
  }
  count(rule: Rule): number { return this.now(rule).before }
  /** Students with two exams at the same time */
  clashes(): number { return this.takers.reduce((n, t) => n + (this.times(t) < t.exams.length ? t.count : 0), 0) }
  size(exam: number): number { return this.by[exam].reduce((n, i) => n + this.takers[i].count, 0) }

  /** Every pair of times that may trade places, best first. All are tried, so the first is the best there is. */
  swaps(rule: Rule, allowed: (a: number, b: number) => boolean = () => true): Swap[] {
    const { over, before } = this.now(rule), n = this.slots.length, out: Swap[] = [], at: number[][] = this.slots.map(() => [])
    const has = this.takers.map((t, i) => { const k = this.times(t), s = Array.from(this.sat.subarray(0, k)); if (k >= rule.limit) for (const x of s) at[x].push(i); return s })
    for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) {
      if (!allowed(a, b)) continue
      let helped = 0, hurt = 0
      for (const [mine, other] of [[a, b], [b, a]]) for (const i of at[mine]) {
        if (has[i].includes(other)) continue // someone who sits at both times keeps the same two times
        const t = this.takers[i], then = this.full(this.times(t, -1, -1, a, b), rule)
        if (over[i] && !then) helped += t.count; else if (!over[i] && then) hurt += t.count
      }
      out.push({ kind: 'swap', a, b, before, after: before - helped + hurt, helped, hurt })
    }
    return out.sort((x, y) => x.after - y.after || x.hurt - y.hurt || x.a - y.a || x.b - y.b)
  }

  /** What one move does, or null if it would give a student two exams at once. */
  tryMove(exam: number, to: number, rule: Rule): Move | null {
    const from = this.slotOf[exam]; let helped = 0, hurt = 0
    if (to === from) return null
    for (const i of this.by[exam]) for (const e of this.takers[i].exams) if (e !== exam && this.slotOf[e] === to) return null
    for (const i of this.by[exam]) {
      const t = this.takers[i], was = this.full(this.times(t), rule), then = this.full(this.times(t, exam, to), rule)
      if (was && !then) helped += t.count; else if (!was && then) hurt += t.count
    }
    return { kind: 'move', exam, from, to, before: 0, after: 0, helped, hurt }
  }

  /**
   * The best single moves, best first, one per exam. An exam can't spare more students than are overloaded in it now,
   * so exams are tried in that order and the search stops when no later one can reach the list.
   */
  moves(rule: Rule, allowed: (exam: number, to: number) => boolean = () => true, keep = 1): Move[] {
    const { over, before } = this.now(rule), n = this.slots.length
    const most = this.by.map((ts, exam) => ({ exam, most: ts.reduce((k, i) => k + (over[i] ? this.takers[i].count : 0), 0) })).filter((x) => x.most > 0).sort((x, y) => y.most - x.most || x.exam - y.exam)
    let best: Move[] = []
    const better = (x: Move, y: Move) => x.after - y.after || x.hurt - y.hurt || x.exam - y.exam || x.to - y.to
    for (const { exam, most: can } of most) {
      if (best.length === keep && before - best[keep - 1].after > can) break
      let top: Move | null = null
      const busy = new Uint8Array(n); for (const i of this.by[exam]) for (const e of this.takers[i].exams) busy[this.slotOf[e]] = 1
      for (let to = 0; to < n; to++) {
        if (busy[to] || !allowed(exam, to)) continue
        const m = this.tryMove(exam, to, rule)!; m.before = before; m.after = before - m.helped + m.hurt
        if (m.after < before && (!top || better(m, top) < 0)) top = m
      }
      if (top) { best.push(top); best.sort(better); best = best.slice(0, keep) }
    }
    return best
  }

  apply(c: Change): void {
    if (c.kind === 'move') this.slotOf[c.exam] = c.to
    else this.slotOf.forEach((s, e) => { if (s === c.a) this.slotOf[e] = c.b; else if (s === c.b) this.slotOf[e] = c.a })
  }
  undo(c: Change): void { if (c.kind === 'move') this.slotOf[c.exam] = c.from; else this.apply(c) }
}
