/** A tiny helper to make elements. Text is always set as text, never as HTML, so pasted data can't run anything. */
type Kid = Node | string | number | null | undefined | false
type Props = Record<string, unknown>
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props = {}, ...kids: (Kid | Kid[])[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag)
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === false || v === null) continue
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v as EventListener)
    else if (k === 'style') el.setAttribute('style', String(v))
    else if (k in el && k !== 'list' && !k.startsWith('aria')) (el as unknown as Props)[k] = v
    else el.setAttribute(k, v === true ? '' : String(v))
  }
  el.append(...kids.flat().filter((x): x is Node | string | number => x !== null && x !== undefined && x !== false).map((x) => (x instanceof Node ? x : String(x))))
  return el
}
export const $ = <T extends HTMLElement>(q: string) => document.querySelector(q) as T
export const say = (text: string) => { $('#say').textContent = text }
export const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches
