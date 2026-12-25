import { defineConfig, type Plugin } from 'vite'

/** Puts everything into one HTML file, so the booth can run it from a USB stick with no internet. */
const oneFile: Plugin = {
  name: 'one-file', enforce: 'post',
  generateBundle(_, bundle) {
    const page = Object.values(bundle).find((f) => f.fileName.endsWith('.html'))
    if (page?.type !== 'asset') throw new Error('no page')
    let html = String(page.source)
    for (const [key, f] of Object.entries(bundle)) {
      if (f === page) continue
      const at = new RegExp(`\\s*<(script|link)[^>]*${f.fileName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[^>]*>(</script>)?`)
      if (f.type === 'chunk') { html = html.replace(at, ''); html = html.replace('</body>', () => `<script type="module">${f.code.replaceAll('</script', '<\\/script')}</script>\n</body>`) }
      else if (f.fileName.endsWith('.css')) html = html.replace(at, () => `\n<style>${String(f.source)}</style>`)
      else throw new Error(`not inlined: ${f.fileName}`)
      delete bundle[key]
    }
    page.source = html
  },
}
export default defineConfig({ base: './', build: { assetsInlineLimit: 1e8, cssCodeSplit: false, cssMinify: false /* the minifier writes a font rule that browsers reject */, chunkSizeWarningLimit: 2000 }, plugins: [oneFile] })
