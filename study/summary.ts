/** node study/summary.ts : one table from the results of all nine terms */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
const dir = new URL('results/', import.meta.url), rows = readdirSync(dir).filter((f) => /^(fal|spr)/.test(f)).flatMap((f) => JSON.parse(readFileSync(new URL(f, dir), 'utf8')))
const sorted = (a: number[]) => [...a].sort((x, y) => x - y), mid = (a: number[]) => { const s = sorted(a), n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2 }
const range = (a: number[]) => ({ low: Math.min(...a), typical: +mid(a).toFixed(1), high: Math.max(...a) }), sum = (a: number[], k = a.length) => a.slice(0, k).reduce((x, y) => x + y, 0), pct = (a: number[]) => range(a.map((x) => +(x * 100).toFixed(1)))
const out: Record<string, unknown> = {}
for (const kind of ['ordinary', 'careful']) for (const rule of ['day', 'h24']) {
  const all = rows.filter((x) => x.kind === kind), r = all.map((x) => x[rule]), moves = (k: number) => ({ fewer: range(r.map((x) => x.left[0] - x.left[Math.min(k, x.left.length - 1)])), percent: pct(r.map((x) => 1 - x.left[Math.min(k, x.left.length - 1)] / x.left[0])), seatsChanged: range(r.map((x) => sum(x.seats, k))), newlyOverloaded: range(r.map((x) => sum(x.hurt, k))) })
  out[`${kind} ${rule}`] = { timetables: r.length, terms: new Set(all.map((x) => x.term)).size, before: range(r.map((x) => x.left[0])), oneMove: moves(1), fiveMoves: moves(5), tenMoves: moves(10), oneSwap: { fewer: range(r.map((x) => x.left[0] - x.swap.after)), percent: pct(r.map((x) => 1 - x.swap.after / x.left[0])), exams: range(r.map((x) => x.swap.exams)), seatsChanged: range(r.map((x) => x.swap.seats)), newlyOverloaded: range(r.map((x) => x.swap.hurt)) } }
}
writeFileSync(new URL('summary.json', dir), JSON.stringify(out, null, 1))
for (const [k, v] of Object.entries(out)) console.log(k, JSON.stringify(v).replaceAll('"', ''))
