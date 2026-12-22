/** Desenha os ícones do app em PNG, com o navegador do Playwright. Uso: npm run icones */
import { mkdirSync, writeFileSync } from 'node:fs'
import { chromium } from '@playwright/test'

const grao = (escala) => {
  const d = 32 - 32 * escala
  return `<g transform="translate(${d} ${d}) scale(${escala})"><clipPath id="g"><path d="M32 6C49 17 51 41 32 58 13 41 15 17 32 6Z"/></clipPath><g clip-path="url(#g)"><path d="M13 0h8.2v64H13z" fill="#A81E57"/><path d="M21 0h4.2v64H21z" fill="#FBFCFB"/><path d="M25 0h7v64h-7z" fill="#12313A"/><path d="M34 0h5.2v64H34z" fill="#A81E57"/><path d="M39 0h12v64H39z" fill="#F5814A"/></g></g>`
}
const svg = (escala, raio = 0) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="${raio}" fill="#F5B82E"/>${grao(escala)}</svg>`

mkdirSync('public/icones', { recursive: true })
writeFileSync('public/icones/icone.svg', svg(1, 14))
const navegador = await chromium.launch()
// nome, tamanho, escala do grão, canto. O "mascara" deixa folga para o recorte do Android.
for (const [nome, lado, escala, raio] of [
  ['icone-192', 192, 1, 14],
  ['icone-512', 512, 1, 14],
  ['mascara-512', 512, 0.74, 0],
  ['apple-180', 180, 0.86, 0],
]) {
  const p = await navegador.newPage({ viewport: { width: lado, height: lado } })
  await p.setContent(`<style>*{margin:0}svg{display:block;width:100vw;height:100vh}</style>${svg(escala, raio)}`)
  await p.screenshot({ path: `public/icones/${nome}.png`, omitBackground: true })
  await p.close()
}
await navegador.close()
