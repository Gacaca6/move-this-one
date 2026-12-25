import { h, $, say } from './dom.ts'
import { Plan } from './core/plan.ts'
import { Problem, readTakers, readWeek } from './core/table.ts'
import type { Rule } from './core/engine.ts'
import { CLASSES, WEEK } from './sample.ts'
import { showWork } from './work.ts'
import { evidence } from './evidence.ts'

const main = $('#main'), other = $<HTMLButtonElement>('#other')
const draft = { week: '', takers: '', everyone: true }
const RULE: Rule = { span: 'day', limit: 3 }

/** Draws the sheet of the opening page: a row of students, each with the exams of one day. */
function sheet(): HTMLElement {
  const rows = [[0, 2, 4], [1], [0, 3], [2], [0, 2, 3], [4], [1, 3], [0, 1, 4], [3], [2, 4]]
  return h('div', { class: 'sheet', 'aria-hidden': 'true' }, rows.map((r, i) => h('div', { class: r.length > 2 ? 'line full' : 'line' }, h('b', {}, String(i + 1).padStart(2, '0')), [0, 1, 2, 3, 4].map((k) => h('i', { class: r.includes(k) ? (r.length > 2 && k === r[1] ? 'on moves' : 'on') : '', style: `--n:${i}` }, 'ABCDE'[k])))))
}

function start() {
  other.hidden = true
  main.replaceChildren(
    h('section', { class: 'open' },
      h('div', { class: 'pitch' },
        h('h1', {}, 'Three exams in one day. Which one should move?'),
        h('p', { class: 'lead' }, 'Paste an exam timetable and who sits what. You get the few exams to move so the fewest students are overloaded, without giving anyone two exams at once.'),
        h('div', { class: 'row' }, h('button', { class: 'main', onclick: sample }, 'Try a sample university'), h('button', { onclick: () => form() }, 'Use my timetable')),
        h('p', { class: 'small' }, 'For student unions and exam offices. Everything stays on this device.')),
      sheet()),
    evidence())
  scrollTo(0, 0)
}

function sample() { const w = readWeek(WEEK); work(new Plan(w, readTakers(CLASSES, w).takers, { ...RULE }, true), 'An invented university, made for this demo.', new Map()) }

function work(plan: Plan, note: string, unknown: Map<string, number>) {
  other.hidden = false; plan.suggest(0, 5); showWork(main, plan, note, unknown); scrollTo(0, 0); main.focus({ preventScroll: true })
}

function form(message?: { where: 'week' | 'takers'; text: string }) {
  other.hidden = true
  const box = (id: 'week' | 'takers', label: string, help: string, example: string) => {
    const area = h('textarea', { id, value: draft[id], rows: 9, spellcheck: false, placeholder: example, 'aria-describedby': `${id}-help ${id}-wrong`, oninput: () => { draft[id] = area.value; wrong.textContent = '' } })
    const wrong = h('p', { class: 'wrong', id: `${id}-wrong`, role: 'alert' }, message?.where === id ? message.text : '')
    if (message?.where === id) area.setAttribute('aria-invalid', 'true')
    const file = h('input', { type: 'file', id: `${id}-file`, accept: '.csv,.tsv,.txt,text/csv,text/plain', class: 'hush', onchange: async () => {
      const f = file.files?.[0]; if (!f) return
      if (/\.(xlsx?|ods|pdf|docx?)$/i.test(f.name)) { wrong.textContent = `${f.name} can't be read here. Open it, select the cells, copy them and paste them above.`; return }
      if (f.size > 40e6) { wrong.textContent = 'That file is over 40 MB. An exam list should be far smaller.'; return }
      draft[id] = area.value = await f.text(); wrong.textContent = ''; say(`${f.name} loaded`); file.value = ''
    } })
    return h('div', { class: 'box' }, h('label', { for: id, htmlFor: id, class: 'title' }, label), h('p', { id: `${id}-help`, class: 'small' }, help), area, wrong,
      h('div', { class: 'row' }, h('label', { class: 'button', htmlFor: `${id}-file` }, 'Choose a CSV file'), file, h('button', { class: 'plain', onclick: () => { draft[id] = area.value = id === 'week' ? WEEK : CLASSES; wrong.textContent = '' } }, 'Fill in the sample')))
  }
  const cover = (value: boolean, text: string, more: string) => h('label', { class: 'pick' }, h('input', { type: 'radio', name: 'cover', checked: draft.everyone === value, onchange: () => { draft.everyone = value } }), h('span', {}, h('b', {}, text), ' ', more))
  main.replaceChildren(h('section', { class: 'form' },
    h('h1', {}, 'Your timetable'),
    h('p', { class: 'lead' }, 'Copy the cells from Excel or Google Sheets and paste them here, with their heading row. Nothing is uploaded or kept.'),
    h('div', { class: 'boxes' },
      box('week', '1. When each exam is', 'Columns: Exam, Date, Start. End is optional.', 'Exam\tDate\tStart\nBIO 101\t14 May 2027\t09:00\nLAW 202\t14 May 2027\t13:00'),
      box('takers', '2. Who sits what', 'One line per class (Class, Students, Exams) or one line per student and exam (Student, Exam). Use numbers, not names.', 'Class\tStudents\tExams\nBiology year 1\t120\tBIO 101; CHE 101\nLaw year 2\t85\tLAW 202; HIS 201')),
    h('fieldset', {}, h('legend', { class: 'title' }, '3. Is every student in that list?'),
      cover(true, 'Yes, everyone.', 'You get single exams to move.'), cover(false, 'No, only some.', 'You get two times to swap instead, because moving one exam could give a student who is not listed two exams at once.')),
    h('div', { class: 'row' }, h('button', { class: 'main', onclick: () => go() }, 'Find the exams to move'), h('button', { class: 'plain', onclick: start }, 'Back'))))
  const bad = message && $(`#${message.where}`); if (bad) { bad.focus(); bad.scrollIntoView({ block: 'center' }) } else scrollTo(0, 0)
}

function go() {
  let where: 'week' | 'takers' = 'week'
  try {
    const w = readWeek(draft.week); where = 'takers'
    const t = readTakers(draft.takers, w), n = t.takers.reduce((k, x) => k + x.count, 0)
    if (w.slots.length < 2) throw new Problem('All the exams are at the same time, so there is nowhere to move one.')
    work(new Plan(w, t.takers, { ...RULE }, draft.everyone), [w.unsureDates && 'Dates like 03/05 were read as day first, so 3 May. If that is wrong, write the month as a word.', !draft.everyone && n < 3000 && 'A short list can point to the wrong swap. In our test on real exam data, lists of 1,000 random students picked one that made things worse 11 times in 100. Get the full list if you can.'].filter(Boolean).join(' '), t.unknown)
  } catch (e) {
    if (!(e instanceof Problem)) throw e
    form({ where, text: e.message })
  }
}

other.onclick = () => form(); $('#home').onclick = (e) => { e.preventDefault(); start() }
start()
