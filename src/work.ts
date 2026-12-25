/** The working page: the steps, the week and the students, kept in step with one Plan. */
import type { Change } from './core/engine.ts'
import { clock, dayName, exams, number, people, ruleText, type Plan } from './core/plan.ts'
import { $, h, say, still } from './dom.ts'

const RULES = [['day', 3, '3 in a day'], ['24h', 3, '3 in 24 hours'], ['day', 2, '2 in a day']] as const

export function showWork(root: HTMLElement, plan: Plan, note: string, unknown: Map<string, number>) {
  const { week, table } = plan
  let picked: number | null = null, most = 5, drawn: HTMLElement[] = []
  const chips = new Map<number, HTMLElement>(), cells = new Map<number, HTMLElement>()
  const meter = h('div', { class: 'meter', 'aria-hidden': 'true' })
  const verdict = h('div', { class: 'verdict' }), week$ = h('div', { class: 'week' }), crowd = h('section', { class: 'crowd' }), take = h('section', { class: 'take' }), tool = h('div', { class: 'tool', role: 'region', 'aria-label': 'Chosen exam' })
  const days = [...new Set(week.slots.map((s) => s.day))], times = [...new Set(week.slots.map((s) => s.start))].sort((a, b) => a - b), tidy = times.length <= 6
  const rows = tidy ? times.length : Math.max(...days.map((d) => week.slots.filter((s) => s.day === d).length))
  const long = week.exams.length > 260 // too many exams to print every one in its box

  const undoNote = unknown.size ? `${exams(unknown.size)} in your list ${unknown.size === 1 ? 'is' : 'are'} not in the timetable and ${unknown.size === 1 ? 'was' : 'were'} left out: ${[...unknown.keys()].slice(0, 6).join(', ')}${unknown.size > 6 ? '…' : ''}.` : ''
  const clashes = table.clashes()

  root.replaceChildren(h('div', { class: 'work' }, meter, h('div', { class: 'side' }, verdict), h('div', { class: 'board' }, crowd, tool, week$), take))
  root.style.setProperty('--days', String(days.length)); root.style.setProperty('--times', String(rows))

  /** Runs something that can take a moment on a big university, after the screen says so. */
  function busy(work: () => void, then: string) {
    if (table.takers.length < 6000) { work(); draw(); say(then || headline()); return }
    root.classList.add('busy'); say('Working it out'); setTimeout(() => { work(); root.classList.remove('busy'); draw(); say(then || headline()) }, 40)
  }
  /** Finds the steps after `keep` again, and stays at the step the person was looking at. */
  function again(keep: number, to: number) { const seen = plan.at; plan.suggest(keep, to); plan.show(Math.min(seen, plan.steps.length)) }
  const starting = () => plan.steps[0]?.change.before ?? table.count(plan.rule)
  const ending = () => plan.steps.at(-1)?.change.after ?? starting()
  function headline(): string {
    const n = plan.steps.length, a = starting(), z = ending(), what = ruleText(plan.rule)
    if (!a) return `Nobody has ${what}. This timetable needs no change.`
    if (!n) return `${number(a)} ${a === 1 ? 'student has' : 'students have'} ${what}, and no ${plan.everyone ? 'single move' : 'swap'} would lower that.`
    const act = plan.steps.every((s) => s.change.kind === 'move') ? (n === 1 ? 'Move this one exam' : `Move these ${n} exams`) : n === 1 ? 'Swap these two times' : `Make these ${n} swaps`
    if (!z) return `${act} and nobody has ${what}.`
    return a > z ? `${act} and ${number(a - z)} fewer students have ${what}.` : `${act} and ${z === a ? 'as many' : `${number(z - a)} more`} students have ${what}.`
  }

  function step(c: Change, i: number, yours: boolean): HTMLElement {
    const on = i < plan.at, ex = c.kind === 'move' ? week.exams[c.exam] : null
    return h('li', { class: on ? 'step on' : 'step' },
      h('button', { class: 'dot', 'aria-pressed': String(on), 'aria-label': on ? `Show the week before step ${i + 1}` : `Show the week after step ${i + 1}`, onclick: () => { go(on ? i : i + 1) } }, String(i + 1)),
      h('div', {}, h('p', { class: 'what' }, ex ? h('b', {}, ex.name) : h('b', {}, 'Swap'), yours && h('span', { class: 'tag' }, 'your move')),
        h('p', { class: 'route' }, h('span', {}, plan.slotName(c.kind === 'move' ? c.from : c.a)), h('span', { class: 'hush' }, c.kind === 'move' ? ' to ' : ' with '), h('span', { class: c.kind === 'move' ? 'to' : 'both', 'aria-hidden': 'true' }), h('span', {}, plan.slotName(c.kind === 'move' ? c.to : c.b))),
        h('p', { class: 'small' }, `${number(c.helped)} spared, `, c.hurt ? h('b', {}, `${number(c.hurt)} newly overloaded`) : 'nobody worse off', c.kind === 'move' ? `. ${people(table.size(c.exam))} change time.` : '.'),
        h('p', { class: 'no' }, c.kind === 'move'
          ? [h('button', { class: 'plain', onclick: () => busy(() => { plan.refused.add(`${c.exam}>${c.to}`); again(i, most) }, '') }, 'Not at that time'), h('button', { class: 'plain', onclick: () => busy(() => { plan.pinned.add(c.exam); again(i, most) }, '') }, 'This exam can’t move')]
          : h('button', { class: 'plain', onclick: () => busy(() => { plan.refused.add(`s${c.a}>${c.b}`); again(i, most) }, '') }, 'Not possible'))))
  }

  function drawVerdict() {
    const limits = plan.pinned.size + plan.refused.size + plan.shut.size, more = plan.steps.length >= most && ending() > 0
    verdict.replaceChildren(
      h('h1', {}, headline()),
      h('p', { class: 'small' }, note, note && ' ', `${people(table.students)}, ${exams(week.exams.length)}, ${week.slots.length} exam times.`),
      h('fieldset', { class: 'rules' }, h('legend', {}, 'Count students with this many exams'), RULES.map(([span, limit, text]) => h('label', { class: 'pick' }, h('input', { type: 'radio', name: 'rule', checked: plan.rule.span === span && plan.rule.limit === limit, onchange: () => busy(() => { plan.rule = { span, limit }; again(0, most); picked = null }, '') }), h('span', {}, text)))),
      ...(plan.steps.length ? [h('p', { class: 'hint small' }, 'Tap a number to see the week before or after that step.'), h('ol', { class: 'steps' }, plan.steps.map((s, i) => step(s.change, i, s.yours)))] : []),
      h('div', { class: 'row' }, more && h('button', { onclick: () => busy(() => { most += 5; again(plan.steps.length, most) }, '') }, 'Find more'),
        limits > 0 && h('button', { class: 'plain', onclick: () => busy(() => { plan.pinned.clear(); plan.refused.clear(); plan.shut.clear(); again(0, most) }, 'Limits removed') }, `Remove ${limits === 1 ? 'my limit' : `my ${limits} limits`}`),
        plan.steps.some((s) => s.yours) && h('button', { class: 'plain', onclick: () => busy(() => again(0, most), 'Back to the suggested moves') }, 'Drop my own moves')),
      ...(clashes ? [h('p', { class: 'warn' }, `${people(clashes)} already ${clashes === 1 ? 'sits' : 'sit'} two exams at the same time in this timetable.`)] : []),
      ...(undoNote ? [h('p', { class: 'warn' }, undoNote)] : []))
  }

  function buildWeek() {
    const heads = days.map((d, i) => h('h3', { class: 'day', style: `--d:${i + 1}` }, dayName(d, week.labels[week.slots.findIndex((s) => s.day === d)])))
    const count = new Map<number, number>()
    week.slots.forEach((s, i) => {
      const d = days.indexOf(s.day), t = tidy ? times.indexOf(s.start) : count.get(d) ?? 0; count.set(d, (count.get(d) ?? 0) + 1)
      cells.set(i, h('div', { class: 'cell', style: `--d:${d + 1};--t:${t + 1}`, onclick: (e: Event) => { if (picked !== null && !(e.target as HTMLElement).closest('button')) place(i) } },
        h('button', { class: 'when', 'aria-pressed': 'false', 'aria-label': `Keep new exams out of ${plan.slotName(i)}`, onclick: () => picked !== null ? place(i) : busy(() => { if (!plan.shut.delete(i)) plan.shut.add(i); again(0, most) }, plan.shut.has(i) ? `${plan.slotName(i)} is open again` : `No new exams on ${plan.slotName(i)}`) }, clock(s.start)), h('button', { class: 'put', hidden: true, onclick: () => place(i) }), h('div', { class: 'chips' })))
    })
    week.exams.forEach((e, i) => chips.set(i, h('button', { class: 'chip', onclick: () => { picked = picked === i ? null : i; drawWeek(); drawTool(); if (picked !== null) say(`${e.name} chosen. Each time now shows what would happen.`) } }, e.name)))
    week$.replaceChildren(h('h2', { class: 'hush' }, 'The exam week'), ...heads, ...cells.values())
  }

  function place(slot: number) {
    if (picked === null) return
    const e = picked, name = week.exams[e].name
    if (slot === table.slotOf[e]) { picked = null; drawWeek(); drawTool(); return }
    if (!plan.own(e, slot)) { say(`${name} can't go there: ${people(clashAt(e, slot))} would have two exams at once.`); return }
    again(plan.at, Math.max(most, plan.at)); picked = null; draw(); say(`${name} moved to ${plan.slotName(slot)}. ${headline()}`)
  }
  const clashAt = (e: number, slot: number) => table.takers.reduce((n, t) => n + (t.exams.includes(e) && t.exams.some((x) => x !== e && table.slotOf[x] === slot) ? t.count : 0), 0)

  function drawWeek() {
    const was = new Map([...chips].filter(([, c]) => c.isConnected).map(([i, c]) => [i, c.getBoundingClientRect()]))
    const steps = plan.steps.map((s) => s.change), done = new Set<number>(), wait = new Set<number>()
    steps.forEach((c, i) => { if (c.kind === 'move') (i < plan.at ? done : wait).add(c.exam); else table.slotOf.forEach((s, e) => { if (i < plan.at ? s !== week.exams[e].slot : s === c.a || s === c.b) (i < plan.at ? done : wait).add(e) }) })
    week$.classList.toggle('choosing', picked !== null)
    for (const [slot, cell] of cells) {
      const here = week.exams.map((_, e) => e).filter((e) => table.slotOf[e] === slot).sort((a, b) => Number(done.has(b) || wait.has(b)) - Number(done.has(a) || wait.has(a)) || week.exams[a].name.localeCompare(week.exams[b].name))
      const shown = long ? here.filter((e, i) => done.has(e) || wait.has(e) || e === picked || i < 6) : here
      cell.children[2].replaceChildren(...shown.map((e) => { const c = chips.get(e)!; c.className = `chip${done.has(e) ? ' done' : wait.has(e) ? ' wait' : ''}${plan.pinned.has(e) ? ' pin' : ''}`; c.setAttribute('aria-pressed', String(picked === e)); return c }), ...(shown.length < here.length ? [h('span', { class: 'rest' }, `+${here.length - shown.length}`)] : []))
      const put = cell.children[1] as HTMLButtonElement; put.hidden = picked === null; cell.className = plan.shut.has(slot) ? 'cell shut' : 'cell'
      const when = cell.children[0] as HTMLElement; when.setAttribute('aria-pressed', String(plan.shut.has(slot))); when.setAttribute('aria-label', picked === null ? `Keep new exams out of ${plan.slotName(slot)}` : `Move ${week.exams[picked].name} to ${plan.slotName(slot)}`); when.textContent = clock(week.slots[slot].start) + (plan.shut.has(slot) ? ', closed' : '')
      if (picked !== null) {
        if (slot === table.slotOf[picked]) { put.textContent = 'Now here'; cell.classList.add('home'); continue }
        const m = table.tryMove(picked, slot, plan.rule), d = m ? m.hurt - m.helped : 0
        put.disabled = !m; put.textContent = m ? (d < 0 ? `${number(-d)} fewer` : d > 0 ? `${number(d)} more` : 'No change') : `${number(clashAt(picked, slot))} clash`
        put.setAttribute('aria-label', `${plan.slotName(slot)}: ${m ? `${put.textContent} overloaded` : `${people(clashAt(picked, slot))} would have two exams at once`}`)
        cell.classList.add(m ? (d < 0 ? 'good' : d > 0 ? 'bad' : 'same') : 'no')
      }
    }
    // The exams that changed place slide there, so the eye can follow them
    if (!still()) for (const [i, a] of was) {
      const c = chips.get(i)!; if (!c.isConnected || !(done.has(i) || wait.has(i))) continue
      const b = c.getBoundingClientRect(), x = a.left - b.left, y = a.top - b.top
      if (Math.abs(x) > 20 || Math.abs(y) > 40) c.animate([{ transform: `translate(${x}px,${y}px)`, zIndex: 3 }, { transform: 'none', zIndex: 3 }], { duration: 620, easing: 'cubic-bezier(.16,1,.3,1)' })
    }
  }

  function drawTool() {
    if (picked === null) { tool.replaceChildren(h('p', { class: 'small' }, plan.everyone ? 'Tap an exam to try it at every other time. Tap a time, such as 09:00, to keep new exams out of it.' : 'Your list has only some of the students, so single exams can’t be moved safely.')); return }
    const e = picked, pin = plan.pinned.has(e)
    tool.replaceChildren(h('p', {}, h('b', {}, week.exams[e].name), ` has ${people(table.size(e))}. Tap a time to move it there. Each one shows the change in overloaded students.`),
      h('div', { class: 'row' }, h('button', { class: 'plain', onclick: () => busy(() => { if (pin) plan.pinned.delete(e); else plan.pinned.add(e); picked = null; again(0, most) }, `${week.exams[e].name} ${pin ? 'may move again' : 'stays where it is'}`) }, pin ? 'Let this exam move' : 'This exam can’t move'), h('button', { class: 'plain', onclick: () => { picked = null; drawWeek(); drawTool() } }, 'Cancel')))
  }

  /** One bubble for each overloaded student: pencilled in now, rubbed out when a step spares them. */
  function drawCrowd() {
    const at = plan.at; plan.show(0); const first = plan.over(); plan.show(at); const now = plan.over()
    const list = table.takers.flatMap((t, i) => (first[i] || now[i] ? [{ n: t.count, first: first[i], now: now[i] }] : [])), total = list.reduce((n, x) => n + x.n, 0), each = Math.max(1, Math.ceil(total / 420)), left = table.count(plan.rule)
    const marks: string[] = []; let carry = 0
    for (const x of list) { carry += x.n; const k = x.now ? (x.first ? 'on' : 'on new') : 'gone'; while (carry >= each) { marks.push(k); carry -= each } }
    if (crowd.children.length < 2 || drawn.length !== marks.length) {
      drawn = marks.map((k, i) => h('i', { class: k, style: `--n:${i % 60}` }, 'ABCDE'[i % 5]))
      crowd.replaceChildren(h('h2', {}), h('p', { class: 'small' }), h('div', { class: 'bubbles', 'aria-hidden': 'true' }, drawn))
    } else marks.forEach((k, i) => { drawn[i].className = k })
    crowd.hidden = !total
    const top = Math.max(starting(), left, 1); meter.hidden = !total; meter.replaceChildren(h('b', {}, number(left)), h('span', { class: 'track' }, h('span', { style: `--w:${left / top}` })), h('span', {}, `of ${number(starting())}`))
    crowd.children[0].textContent = left ? `${number(left)} ${left === 1 ? 'student has' : 'students have'} ${ruleText(plan.rule)}` : `Nobody has ${ruleText(plan.rule)}`
    crowd.children[1].textContent = `${each === 1 ? 'Each bubble is one student.' : `Each bubble is about ${each} students.`} ${at ? `Shown after step ${at} of ${plan.steps.length}. It was ${number(starting())}.` : 'Shown for the timetable as published.'}`
  }

  function drawTake() {
    const at = plan.at
    if (!at) { take.replaceChildren(h('h2', {}, 'Take it to the exam office'), h('p', {}, plan.steps.length ? 'Choose at least one step above to get a ready letter and a new timetable file.' : 'There is no change to suggest.')); return }
    const { spared, worse } = plan.changed(0, at), text = h('textarea', { class: 'letter', rows: 16, value: plan.letter(), 'aria-label': 'Letter to the exam office' })
    const names = (list: typeof spared) => list.length ? h('ul', {}, list.slice(0, 8).map((t) => h('li', {}, t.name, h('span', {}, number(t.count)))), list.length > 8 && h('li', {}, `and ${number(list.length - 8)} more`)) : h('p', {}, 'Nobody.')
    const copy = h('button', { class: 'main', onclick: async () => { try { await navigator.clipboard.writeText(text.value) } catch { text.select(); document.execCommand('copy') } copy.textContent = 'Copied'; say('Letter copied'); setTimeout(() => { copy.textContent = 'Copy the letter' }, 2000) } }, 'Copy the letter')
    const save = h('button', { onclick: () => { const a = h('a', { href: URL.createObjectURL(new Blob([plan.csv()], { type: 'text/csv' })), download: 'exam-timetable-changed.csv' }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000) } }, 'Download the new timetable')
    take.replaceChildren(h('h2', {}, 'Take it to the exam office'),
      h('div', { class: 'two' }, h('div', {}, text, h('div', { class: 'row' }, copy, save)),
        h('div', { class: 'who' }, h('h3', {}, 'Who is spared'), names(spared), h('h3', {}, 'Who is worse off'), names(worse), h('p', { class: 'small' }, 'This tool doesn’t know about rooms, invigilators or extra time. The exam office has to check those.'))))
  }

  function draw() { drawVerdict(); drawWeek(); drawTool(); drawCrowd(); drawTake() }
  function go(n: number) { plan.show(n); picked = null; const y = scrollY; draw(); scrollTo(0, y); ($(`.steps li:nth-child(${Math.max(1, Math.min(n, plan.steps.length))}) .dot`) as HTMLElement | null)?.focus({ preventScroll: true }); say(`${number(table.count(plan.rule))} students overloaded after step ${n}`) }

  buildWeek(); plan.show(0); draw(); say(headline())
}
