import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cells, readDay, readTakers, readTime, readWeek } from '../src/core/table.ts'

const WEEK = 'Exam,Date,Start,End\nMATH 101,14 May 2027,09:00,11:00\nBIO-2,14 May 2027,14:00,16:00\nLaw,15 May 2027,09:00,12:00\n'

test('times people really write', () => {
  for (const [s, m] of [['9:00', 540], ['09.30', 570], ['9am', 540], ['12 PM', 720], ['12am', 0], ['14h30', 870], ['1400', 840], ['2:30 p.m.', 870], ['9:00 - 11:00', 540], ['08:00:00', 480]] as const) assert.equal(readTime(s), m, s)
  for (const s of ['', 'morning', '25:00', '9:75', '13pm']) assert.ok(Number.isNaN(readTime(s)), s)
})
test('dates people really write', () => {
  const d = Date.UTC(2027, 4, 14) / 864e5
  for (const s of ['2027-05-14', '14 May 2027', 'Fri 14 May 2027', '14th May, 2027', 'May 14, 2027', '14/05/2027', '14.5.27', '14-May-27']) assert.equal(readDay(s, true), d, s)
  assert.equal(readDay('05/14/2027', false), d)
  assert.ok(readDay('Tuesday', true) > readDay('Monday', true)); assert.equal(readDay('Week 2 Monday', true), 7); assert.equal(readDay('Day 3', true), 3)
  for (const s of ['', 'soon', '31 Feb 2027', '2027-13-01']) assert.ok(Number.isNaN(readDay(s, true)), s)
})
test('works out which way round the dates are', () => {
  assert.equal(readWeek('Exam,Date,Start\nA,05/03/2027,9:00\nB,05/14/2027,9:00').slots[1].day - readWeek('Exam,Date,Start\nA,05/03/2027,9:00\nB,05/14/2027,9:00').slots[0].day, 11)
  assert.equal(readWeek('Exam,Date,Start\nA,03/05/2027,9:00\nB,04/05/2027,9:00').unsureDates, true)
  assert.equal(readWeek(WEEK).unsureDates, false)
})
test('reads a timetable from Excel, a CSV file and a semicolon CSV file', () => {
  for (const mark of [',', '\t', ';']) { const w = readWeek('\uFEFF' + WEEK.replaceAll(',', mark).replaceAll('\n', '\r\n')); assert.equal(w.slots.length, 3); assert.equal(w.exams.length, 3); assert.equal(w.slots[0].end, 660) }
})
test('quoted cells keep their commas and line breaks', () => { assert.deepEqual(cells('a,b\n"x, ""y""\nz",2').map((r) => r.row), [['a', 'b'], ['x, "y"\nz', '2']]) })
test('reads classes and students, and forgives spaces and dashes in codes', () => {
  const w = readWeek(WEEK), a = readTakers('Class,Students,Exams\nYear 1,120,math101; BIO 2\nYear 2,80,Law', w)
  assert.equal(a.kind, 'classes'); assert.deepEqual(a.takers.map((t) => [t.count, t.exams.length]), [[120, 2], [80, 1]])
  const b = readTakers('Student,Exam\n1,MATH 101\n1,BIO-2\n2,Law\n2,Art', w)
  assert.equal(b.kind, 'students'); assert.deepEqual(b.takers.map((t) => t.exams), [[0, 1], [2]]); assert.equal(b.unknown.get('Art'), 1)
  assert.deepEqual(readTakers('Class\tNumber\tExam 1\tExam 2\nX\t10\tLaw\tBIO-2', w).takers[0].exams, [2, 1])
})
test('bad input gets a line number and a way forward', () => {
  for (const [text, says] of [['', /heading row/], ['Exam,Date\nA,1 May', /Missing: Start/], ['Exam,Date,Start\nA,soon,9:00', /Line 2: "soon" is not a date/], ['Exam,Date,Start\nA,1 May,late', /Line 2: "late" is not a time/], ['Exam,Date,Start\nA,1 May,9:00\nA,2 May,9:00', /Line 3: A is already/], ['Exam,Date,Start\nA,,9:00', /date is missing/]] as const) assert.throws(() => readWeek(text), says)
  const w = readWeek(WEEK)
  assert.throws(() => readTakers('Class,Students,Exams\nA,lots,Law', w), /Line 2: "lots" is not a number/)
  assert.throws(() => readTakers('Class,Students,Exams\nA,5,Chemistry', w), /None of the exams/)
})
test('a big student list is read quickly', () => {
  const w = readWeek(WEEK), t0 = Date.now(), r = readTakers('Student,Exam\n' + Array.from({ length: 120000 }, (_, i) => `${i >> 2},${['MATH 101', 'BIO-2', 'Law'][i % 3]}`).join('\n'), w)
  assert.equal(r.takers.length, 30000); assert.ok(Date.now() - t0 < 3000)
})
