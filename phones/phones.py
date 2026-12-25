"""Serves a test copy of the app that walks through itself and reports back. Works for any phone, real or virtual, that can open http://localhost:8095.
Usage: python phones/phones.py <result file> [slowness]"""
import http.server, pathlib, re, shutil, sys, tempfile
out, slow = pathlib.Path(sys.argv[1]).resolve(), sys.argv[2] if len(sys.argv) > 2 else '1'
root = pathlib.Path(__file__).resolve().parent.parent; copy = pathlib.Path(tempfile.mkdtemp()) / 'app'; shutil.copytree(root / 'dist', copy); (copy / 'blank.html').write_text('<p>ready'); shutil.copy(root / 'phones/walkthrough.js', copy)
(copy / 'autorun.js').write_text('''const send = t => fetch('/result', { method: 'POST', body: t }), nap = t => new Promise(r => setTimeout(r, t));
addEventListener('error', e => send('PAGE ERROR ' + e.message)); addEventListener('unhandledrejection', e => send('PAGE ERROR ' + e.reason));
// Phones sometimes start a page twice. Only one copy may run.
if (location.search.includes('run')) navigator.locks.request('walk', { ifAvailable: true }, async only => {
  if (!only) return send('second copy, left alone');
  await send('started on ' + navigator.userAgent + ' ' + innerWidth + 'x' + innerHeight); await nap(500);
  await send('RESULT ' + await (await import('./walkthrough.js')).default(SLOW, n => send(`STEP ${n}`).catch(() => {})));
}).catch(e => send('RESULT FAILED ' + e.message + ' ' + e.stack));
else if (location.search) (async () => { // shows one screen for its picture, and says when it is showing
  const part = location.search.slice(1), press = (t) => [...document.querySelectorAll('button')].find(b => b.textContent.startsWith(t)).click(); while (!document.querySelector('h1')) await nap(200);
  press('Try a sample'); await nap(300); document.querySelectorAll('.dot')[2].click(); await nap(700);
  if (part === 'pick') { document.querySelector('.chip').click(); document.querySelector('.tool').scrollIntoView(); }
  if (part === 'letter') document.querySelector('.take').scrollIntoView();
  await nap(300); for (;;) try { await send(`SHOWN ${location.search} ${document.querySelector('h1').textContent}`); break; } catch { await nap(1000); }
})();'''.replace('SLOW', slow), encoding='utf8')
page = copy / 'index.html'; h = page.read_text(encoding='utf8'); i = h.rindex('</body>'); page.write_text(h[:i] + '<script type="module" src="autorun.js"></script>' + h[i:], encoding='utf8')
class H(http.server.SimpleHTTPRequestHandler):
    def __init__(s, *a): super().__init__(*a, directory=str(copy))
    def do_POST(s):
        t = s.rfile.read(int(s.headers['content-length'])).decode('utf8', 'replace'); open(out, 'a', encoding='utf8').write(t + '\n'); s.send_response(204); s.end_headers()
    def log_message(s, *a): pass
http.server.ThreadingHTTPServer(('127.0.0.1', 8095), H).serve_forever()
