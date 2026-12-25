// node tools/visit.mjs [address] : one whole visit in Chrome at three sizes, on the built page or on the live one.
import { createServer } from 'node:http'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { open } from './browser.mjs'
const page = readFileSync(new URL('../dist/index.html', import.meta.url)), server = createServer((q, r) => { r.setHeader('content-type', 'text/html'); r.end(page) }).listen(8141, '127.0.0.1')
const url = process.argv[2] ?? 'http://127.0.0.1:8141/', code = readFileSync(new URL('../phones/walkthrough.js', import.meta.url), 'utf8').replace('export default ', ''); mkdirSync('shots', { recursive: true })
let bad = 0
await Promise.all([[1366, 820, 9351], [375, 812, 9352], [320, 640, 9353]].map(async ([width, height, port]) => {
  const b = await open(url, { width, height, port }), errors = []; b.on['Runtime.exceptionThrown'] = (e) => errors.push(e.exceptionDetails.exception?.description ?? e.exceptionDetails.text); let at = ''
  const outside = []; await b.send('Network.enable'); b.on['Network.requestWillBeSent'] = (e) => { if (!/^(data|blob):/.test(e.request.url) && !e.request.url.startsWith(url)) outside.push(e.request.url) }
  try { await b.until("!!document.querySelector('h1')"); const r = await b.run(`${code}; walk(1, (n) => { window.at = n })`); console.log(width, r) } catch (e) { bad++; at = await b.run('window.at').catch(() => ''); console.log(width, `FAILED at "${at}":`, e.message.split('\n')[0]) }
  if (errors.length || outside.length) { bad++; console.log(width, 'errors', errors, 'requests to elsewhere', outside) }
  writeFileSync(`shots/${width}.png`, Buffer.from((await b.send('Page.captureScreenshot')).data, 'base64')); await b.close()
}))
server.close(); process.exit(bad ? 1 : 0)
