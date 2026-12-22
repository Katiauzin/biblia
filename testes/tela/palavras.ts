import { expect, type Page } from '@playwright/test'

/** Palavras da tela que quebram no meio, saem da tela ou saem do botão em que estão. */
const quebradas = (page: Page) =>
  page.evaluate(() => {
    const ruins: string[] = []
    const passo = document.createTreeWalker(document.querySelector('main')!, NodeFilter.SHOW_TEXT)
    for (let n = passo.nextNode(); n; n = passo.nextNode()) {
      const dono = n.parentElement!
      if (dono.closest('.so, [aria-hidden="true"]')) continue
      const caixa = dono.closest('a, button')?.getBoundingClientRect() ?? { left: 0, right: innerWidth }
      for (const m of n.textContent!.matchAll(/[\p{L}\p{N}]+/gu)) {
        const r = document.createRange()
        r.setStart(n, m.index)
        r.setEnd(n, m.index + m[0].length)
        const l = [...r.getClientRects()]
        if (new Set(l.map((x) => Math.round(x.top))).size > 1 || l.some((x) => x.left < caixa.left - 1 || x.right > Math.min(caixa.right, innerWidth) + 1)) ruins.push(m[0])
      }
    }
    return ruins
  })
export const palavrasInteiras = async (page: Page) => {
  expect(await quebradas(page)).toEqual([])
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
}

/** Aperta a tecla no mesmo instante em que o primeiro botão do grupo aparece, antes de qualquer pausa da tela. */
export const teclaNaChegada = (page: Page, grupo: string, tecla: string) =>
  page.addInitScript(
    ([grupo, tecla]) => {
      const olho = new MutationObserver(() => {
        if (!document.querySelector(`[role="group"][aria-label="${grupo}"] button`)) return
        olho.disconnect()
        document.dispatchEvent(new KeyboardEvent('keydown', { key: tecla, bubbles: true }))
      })
      olho.observe(document, { childList: true, subtree: true })
    },
    [grupo, tecla],
  )
