/** Reads what people really have: rows copied from Excel or Google Sheets, or a CSV file. */
import type { Slot } from './engine.ts'

export interface ExamRow { name: string; key: string; slot: number }
export interface Week { slots: Slot[]; labels: string[]; exams: ExamRow[] }
/** One line of who sits what: a student (count 1) or a whole class that takes the same exams */
export interface Taker { name: string; count: number; exams: number[] }
export class Problem extends Error { readonly line?: number; constructor(message: string, line?: number) { super(line ? `Line ${line}: ${message}` : message); this.line = line } }

export const keyOf = (s: string) => s.normalize('NFKC').toLowerCase().replace(/[\s_\-–]+/g, '')

/** Splits text into cells. Copes with tabs, commas, semicolons, quotes and Windows line ends. */
export function cells(text: string): { line: number; row: string[] }[] {
  text = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
  const head = text.split('\n').find((l) => l.trim()) ?? '', mark = head.includes('\t') ? '\t' : (head.match(/;/g)?.length ?? 0) > (head.match(/,/g)?.length ?? 0) ? ';' : ','
  const out: { line: number; row: string[] }[] = []
  let row: string[] = [], cell = '', quoted = false, line = 1, from = 1
  const endRow = () => { row.push(cell.trim()); if (row.some(Boolean)) out.push({ line: from, row }); row = []; cell = ''; from = line }
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (quoted) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++ } else quoted = false } else { cell += c; if (c === '\n') line++ } }
    else if (c === '"' && !cell.trim()) { quoted = true; cell = '' }
    else if (c === mark) { row.push(cell.trim()); cell = '' }
    else if (c === '\n') { line++; endRow() }
    else cell += c
  }
  endRow()
  return out
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'], DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']
const utc = (y: number, m: number, d: number) => { const t = Date.UTC(y, m - 1, d), x = new Date(t); return x.getUTCMonth() === m - 1 && x.getUTCDate() === d ? t / 864e5 : NaN }

/** Minutes after midnight, or NaN. 9:00, 09.00, 9am, 14h30, 1400, 2:30 PM, or the start of "9:00 - 11:00" */
export function readTime(s: string): number {
  const m = s.trim().toLowerCase().match(/^(\d{1,2})(?:\s*[:.h]\s*(\d{2})|(\d{2}))?(?::\d{2})?\s*(?:h|hrs)?\s*(a\.?m?\.?|p\.?m?\.?|noon)?(?:\s*(?:-|–|to)\s*.*)?$/)
  if (!m) return NaN
  let h = Number(m[1]); const min = Number(m[2] ?? m[3] ?? 0)
  if (m[4]) { if (h < 1 || h > 12) return NaN; h = (h % 12) + (m[4][0] === 'a' ? 0 : 12) }
  return h < 24 && min < 60 ? h * 60 + min : NaN
}

/** Which way round are dates like 03/04? Looks at the whole column: a first number above 12 settles it. */
function dayFirst(dates: string[]): boolean | null {
  let day = false, month = false
  for (const d of dates) { const m = d.match(/^\D*(\d{1,2})[/.\-](\d{1,2})(?:[/.\-]\d{2,4})?\s*$/); if (m) { if (Number(m[1]) > 12) day = true; if (Number(m[2]) > 12) month = true } }
  return day === month ? null : day
}
/** Days since 1970 for a real date; "Monday" and "Day 3" become small numbers that keep their order. */
export function readDay(s: string, first: boolean): number {
  const t = s.trim().toLowerCase(); let m
  if ((m = t.match(/(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/))) return utc(+m[1], +m[2], +m[3])
  if ((m = t.match(/(\d{1,2})(?:st|nd|rd|th)?[\s\-/.]*([a-zé]{3,})\.?,?[\s\-/.]*(\d{4}|\d{2})?/)) && MONTHS.includes(m[2].slice(0, 3))) return utc(m[3] ? +m[3] % 100 + 2000 : 2000, MONTHS.indexOf(m[2].slice(0, 3)) + 1, +m[1])
  if ((m = t.match(/([a-z]{3,})\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(\d{4}))?\s*$/)) && MONTHS.includes(m[1].slice(0, 3))) return utc(m[3] ? +m[3] : 2000, MONTHS.indexOf(m[1].slice(0, 3)) + 1, +m[2])
  if ((m = t.match(/(\d{1,2})[/.\-](\d{1,2})(?:[/.\-](\d{2,4}))?\s*$/))) return utc(m[3] ? +m[3] % 100 + 2000 : 2000, first ? +m[2] : +m[1], first ? +m[1] : +m[2])
  if ((m = t.match(/^(?:day\s*)?(\d{1,2})$/))) return +m[1]
  const week = Number(t.match(/week\s*(\d+)/)?.[1] ?? 1), d = DAYS.findIndex((x) => new RegExp(`\\b${x}`).test(t))
  return d < 0 ? NaN : (week - 1) * 7 + d
}

const has = (h: string, ...words: string[]) => words.some((w) => h.toLowerCase().includes(w))
const find = (head: string[], taken: number[], ...words: string[]) => { for (const w of words) { const i = head.findIndex((h, at) => !taken.includes(at) && has(h, w)); if (i >= 0) return i } return -1 }

export function readWeek(text: string): Week & { unsureDates: boolean } {
  const all = cells(text)
  if (all.length < 2) throw new Problem('The timetable needs a heading row and at least one exam.')
  const head = all[0].row, day = find(head, [], 'date', 'day'), start = find(head, [day], 'start', 'time', 'hour', 'from'), end = find(head, [day, start], 'end', 'finish', 'until', 'to'), exam = find(head, [day, start, end], 'code', 'exam', 'course', 'module', 'subject', 'unit', 'paper', 'name', 'title')
  const missing = [exam < 0 && 'Exam', day < 0 && 'Date', start < 0 && 'Start'].filter(Boolean)
  if (missing.length) throw new Problem(`The timetable's first row must name its columns. Missing: ${missing.join(', ')}.`)
  const rows = all.slice(1), first = dayFirst(rows.map((r) => r.row[day] ?? '')), at = new Map<string, number>(), raw: { name: string; key: string; id: string }[] = [], times = new Map<string, Slot & { label: string }>()
  for (const { line, row } of rows) {
    const name = row[exam] ?? '', d = row[day] ?? '', t = row[start] ?? ''
    if (!name) throw new Problem('the exam has no name.', line)
    const dn = readDay(d, first ?? true), tn = readTime(t)
    if (Number.isNaN(dn)) throw new Problem(d ? `"${d}" is not a date I can read. Try 14 May or 2027-05-14.` : 'the date is missing.', line)
    if (Number.isNaN(tn)) throw new Problem(t ? `"${t}" is not a time I can read. Try 09:00.` : 'the start time is missing.', line)
    const until = t.match(/(?:-|–|\bto\b)\s*(.+)$/)?.[1], e = readTime(end >= 0 ? row[end] ?? '' : until ?? ''), id = `${dn}|${tn}`, key = keyOf(name)
    const was = at.get(key)
    if (was !== undefined) { if (raw[was].id !== id) throw new Problem(`${name} is already in the timetable at another time. Give each sitting its own name.`, line); continue }
    at.set(key, raw.length); raw.push({ name, key, id })
    const s = times.get(id); if (!s) times.set(id, { day: dn, start: tn, end: e > tn ? e : tn + 120, label: d }); else if (e > s.end) s.end = e
  }
  const ids = [...times.keys()].sort((a, b) => times.get(a)!.day - times.get(b)!.day || times.get(a)!.start - times.get(b)!.start)
  const slots = ids.map((i) => { const { day, start, end } = times.get(i)!; return { day, start, end } })
  return { slots, labels: ids.map((i) => times.get(i)!.label), exams: raw.map((r) => ({ name: r.name, key: r.key, slot: ids.indexOf(r.id) })), unsureDates: first === null && rows.some((r) => /^\D*\d{1,2}[/.\-]\d{1,2}([/.\-]\d{2,4})?\s*$/.test(r.row[day] ?? '')) }
}

/** Accepts a class list (Class, Students, Exams) or a student list (Student, Exam), one exam per row or several. */
export function readTakers(text: string, week: Week): { takers: Taker[]; unknown: Map<string, number>; kind: 'classes' | 'students' } {
  const all = cells(text)
  if (all.length < 2) throw new Problem('The list of who sits what needs a heading row and at least one line.')
  const head = all[0].row, size = head.findIndex((h) => /^(no\.?|number|#|count|size|total|how many|headcount)|(number|count|size|total)$|^students$/i.test(h.trim())), who = head.findIndex((h, i) => i !== size && has(h, 'student', 'candidate', 'class', 'group', 'programme', 'program', 'cohort', 'id', 'name', 'reg'))
  const exam = head.findIndex((h, i) => i !== size && i !== who && has(h, 'exam', 'course', 'module', 'subject', 'unit', 'paper', 'code'))
  if (who < 0 || exam < 0) throw new Problem(`This list's first row must name its columns. Missing: ${[who < 0 && 'Class or Student', exam < 0 && 'Exams'].filter(Boolean).join(', ')}.`)
  const at = new Map(week.exams.map((e, i) => [e.key, i])), by = new Map<string, Taker>(), unknown = new Map<string, number>()
  for (const { line, row } of all.slice(1)) {
    const name = row[who]; if (!name) throw new Problem('the student or class has no name.', line)
    const n = size < 0 ? 1 : Number((row[size] ?? '').replace(/[\s,]/g, ''))
    let t = by.get(name)
    if (!t) { if (!Number.isInteger(n) || n < 1 || n > 1e6) throw new Problem(`"${row[size] ?? ''}" is not a number of students.`, line); by.set(name, (t = { name, count: n, exams: [] })) }
    for (const cell of row.slice(exam).filter((_, i) => i + exam !== size)) {
      if (!cell) continue
      const whole = at.get(keyOf(cell)); // an exam name may itself hold a comma
      for (const part of whole !== undefined ? [cell] : cell.split(/[;,|+\n]/)) {
        const k = keyOf(part); if (!k) continue
        const e = at.get(k); if (e === undefined) unknown.set(part.trim(), (unknown.get(part.trim()) ?? 0) + t.count); else if (!t.exams.includes(e)) t.exams.push(e)
      }
    }
  }
  const takers = [...by.values()].filter((t) => t.exams.length)
  if (!takers.length) throw new Problem(`None of the exams in this list are in the timetable. The first one here is "${[...unknown.keys()][0] ?? ''}", and the timetable has "${week.exams[0].name}".`)
  return { takers, unknown, kind: size < 0 ? 'students' : 'classes' }
}
