import { h } from './dom.ts'
/** What the study in /study found: 27 timetables, 3 for each of 9 terms at Purdue University. Typical = the middle one. */
const R = { move: { spared: 272, worse: 10, seats: 892 }, swap: { spared: 171, worse: 288, seats: 8546 } }
const bar = (n: number, most: number, kind: string) => h('div', { class: `bar ${kind}` }, h('span', { style: `--w:${n / most}` }), h('b', {}, n.toLocaleString('en-GB')))
export function evidence(): HTMLElement {
  const row = (label: string, a: number, b: number) => h('tr', {}, h('th', { scope: 'row' }, label), h('td', {}, bar(a, Math.max(a, b), 'a')), h('td', {}, bar(b, Math.max(a, b), 'b')))
  return h('section', { class: 'evidence' },
    h('h2', {}, 'Tested on nine terms of real exam enrolments'),
    h('p', {}, 'Purdue University published who sat which exam in nine terms, without names: over 30,000 students each time. Their final timetables were not included, so we built 27 ordinary ones and looked for the best small change.'),
    h('table', {}, h('thead', {}, h('tr', {}, h('td', {}), h('th', { scope: 'col' }, 'Move ten exams'), h('th', { scope: 'col' }, 'Swap two whole times'))), h('tbody', {}, row('Drop in students with three in one day', R.move.spared, R.swap.spared), row('Students who newly get three', R.move.worse, R.swap.worse), row('Exam seats that change time', R.move.seats, R.swap.seats))),
    h('p', { class: 'small' }, 'All numbers are the middle result of the 27. Ten moves cut the overloaded students by 14% (7% to 25%). On timetables that were already carefully spread, they cut only 3%, so a good timetable gains little. '),
    h('p', { class: 'small' }, h('a', { href: 'https://www.unitime.org/exam_datasets.php' }, 'Purdue data at UniTime'), ' · ', h('a', { href: 'https://github.com/Gacaca6/move-this-one' }, 'Code and full results')))
}
