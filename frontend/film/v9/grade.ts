// Final type pass on the editorial canvases, isolated from the earlier editions.
// The sources and the product screenshots retain their original pixels.
export * from '../ink'
import { sheet as makeSheet } from '../ink'
export function sheet(w?: number, h?: number) {
  const c = makeSheet(w, h)
  const render = c.fillText.bind(c)
  c.fillText = (text, x, y, width) => {
    if (/^(example|proposed pricing · annual estimates)$/i.test(text)) return
    if (text === 'Bulk discount') text = 'Bulk discount test'
    if (text === 'Supplier reply') text = 'Simulated reply'
    render(text, x, y, width)
  }
  return c
}
