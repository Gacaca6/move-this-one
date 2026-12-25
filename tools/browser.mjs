// Drives a headless Chrome of its own, with its own empty profile.
import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
export async function open(url, { width = 1280, height = 720, scale = 1, port = 9333, native = false } = {}) {
  const home = mkdtempSync(join(tmpdir(), 'ss-chrome-'))
  const chrome = spawn(process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${home}`, '--hide-scrollbars', '--no-first-run', '--disable-extensions', ...(native ? [`--force-device-scale-factor=${scale}`] : []), `--window-size=${width},${height}`, 'about:blank'], { stdio: 'ignore' })
  let page
  for (let i = 0; i < 60 && !page; i++) { await new Promise((r) => setTimeout(r, 250)); page = await fetch(`http://127.0.0.1:${port}/json`).then((r) => r.json()).then((l) => l.find((p) => p.type === 'page')).catch(() => null) }
  const ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise((r) => { ws.onopen = r })
  let n = 0; const wait = new Map(), on = {}
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id) { const [ok, bad] = wait.get(d.id); wait.delete(d.id); d.error ? bad(new Error(d.error.message)) : ok(d.result) } else on[d.method]?.(d.params) }
  const send = (method, params = {}) => new Promise((ok, bad) => { wait.set(++n, [ok, bad]); ws.send(JSON.stringify({ id: n, method, params })) })
  const run = async (expression) => { const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text); return r.result.value }
  const until = async (expression, ms = 60000) => { const t = Date.now(); while (!(await run(expression).catch(() => false))) { if (Date.now() - t > ms) throw new Error('Never happened: ' + expression); await new Promise((r) => setTimeout(r, 100)) } }
  await send('Page.enable'); await send('Runtime.enable')
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: native ? 0 : scale, mobile: false })
  await send('Page.navigate', { url })
  return { send, run, until, on, close: async () => { await send('Browser.close').catch(() => {}); await Promise.race([new Promise((r) => chrome.once('exit', r)), new Promise((r) => setTimeout(r, 4000))]); chrome.kill(); for (let i = 0; i < 8; i++) try { rmSync(home, { recursive: true, force: true }); break } catch { await new Promise((r) => setTimeout(r, 400)) } } }
}
