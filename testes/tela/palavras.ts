import { expect, type Page } from '@playwright/test'

/** Palavras da tela que quebram no meio, saem da tela ou saem do botão em que estão. */
const quebradas = (page: Page, largura: number) =>
  page.evaluate((largura) => {
    const ruins: string[] = []
    const passo = document.createTreeWalker(document.querySelector('main')!, NodeFilter.SHOW_TEXT)
    for (let n = passo.nextNode(); n; n = passo.nextNode()) {
      const dono = n.parentElement!
      if (dono.closest('.so, [aria-hidden="true"]')) continue
      const caixa = dono.closest('a, button')?.getBoundingClientRect() ?? { left: 0, right: largura }
      for (const m of n.textContent!.matchAll(/[\p{L}\p{N}]+/gu)) {
        const r = document.createRange()
        r.setStart(n, m.index)
        r.setEnd(n, m.index + m[0].length)
        const l = [...r.getClientRects()]
        if (new Set(l.map((x) => Math.round(x.top))).size > 1 || l.some((x) => x.left < caixa.left - 1 || x.right > Math.min(caixa.right, largura) + 1)) ruins.push(m[0])
      }
    }
    return ruins
  }, largura)
/** No celular de mentira, innerWidth cresce junto com o que sobra para o lado: vale a largura pedida. */
export const semSobraDeLado = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width)
export const palavrasInteiras = async (page: Page) => {
  expect(await quebradas(page, page.viewportSize()!.width)).toEqual([])
  await semSobraDeLado(page)
}

/** Depois da resposta: a certa e a escolhida inteiras acima do retorno, e a barra do alto inteira ou fora da tela, nunca cortada ao meio. */
export async function respostaAVista(page: Page, onde: string) {
  await page.waitForTimeout(400)
  const { ruins, marcadas, barra } = await page.evaluate(() => {
    const ver = (e: Element) => e.getBoundingClientRect()
    const teto = ver(document.querySelector('[role="group"][aria-label="Resposta"]')!).top
    const marcadas = [...document.querySelectorAll('main [role="group"]:not([aria-label="Resposta"]) button')].filter((b) => /(Certo|Resposta|Não foi essa)$/.test(b.textContent!))
    const sair = ver(document.querySelector('[aria-label="Sair do jogo"]')!)
    return { marcadas: marcadas.length, ruins: marcadas.filter((b) => ver(b).top < 0 || ver(b).bottom > teto + 1).map((b) => b.textContent), barra: [Math.round(sair.top), Math.round(sair.bottom)] }
  })
  expect(marcadas, onde).toBeGreaterThan(0)
  expect(ruins, onde).toEqual([])
  expect(barra[0] >= 0 || barra[1] <= 0, `${onde}: barra em ${barra}`).toBe(true)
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
