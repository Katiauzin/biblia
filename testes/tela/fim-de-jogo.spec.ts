import { expect, test, type Page } from '@playwright/test'

/** O fim de um jogo mostra só o que é dele, e nunca os pontos do jogo de antes. */

const nivel = (page: Page) => page.getByRole('region', { name: 'Seu nível' })
const partidas = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<{ jogo: string; pontos: number }[]>((ok, nao) => {
        const r = indexedDB.open('graoagrao')
        r.onerror = () => nao(r.error)
        r.onsuccess = () => {
          const q = r.result.transaction('partidas').objectStore('partidas').getAll()
          q.onsuccess = () => {
            r.result.close()
            ok(q.result)
          }
        }
      }),
  )

/** Uma rodada de Verdadeiro ou falso até o fim, e volta para Jogar sem recarregar. */
async function jogarAntes(page: Page) {
  await page.goto('/jogar')
  await page.getByRole('link', { name: /Verdadeiro ou falso/ }).first().click()
  const lados = page.getByRole('group', { name: 'A frase é' }).getByRole('button')
  for (let i = 0; i < 40 && !(await nivel(page).count()); i++) {
    if (await lados.first().isEnabled().catch(() => false)) await lados.first().click({ timeout: 2000 }).catch(() => {})
    await page.waitForTimeout(420)
    await page.getByRole('button', { name: /^(Próxima|Ver resultado)$/ }).click({ timeout: 2000 }).catch(() => {})
    await page.waitForTimeout(120)
  }
  await expect(nivel(page)).toHaveAttribute('data-pronto', 'true')
  await expect(nivel(page).getByText(/^\+\d/)).toBeVisible()
  // Um toque colado na chegada do resultado é tratado como toque duplo.
  await page.waitForTimeout(600)
  await page.getByRole('link', { name: 'Escolher outro jogo' }).click()
  await expect(page).toHaveURL(/\/jogar$/)
}
const semNumero = async (page: Page) => {
  await expect(nivel(page)).toHaveAttribute('data-pronto', 'true', { timeout: 10_000 })
  await expect(nivel(page).getByText(/^\+\d/)).toHaveCount(0)
  await expect(nivel(page).getByText(/para o nível/)).toBeVisible()
}

test('quem só pediu para ver as palavras não ganha os pontos do jogo de antes', async ({ page }) => {
  test.slow()
  await jogarAntes(page)
  const antes = await partidas(page)
  await page.getByRole('link', { name: /Caça-palavras/ }).first().click()
  await page.getByRole('main').getByRole('button').first().click()
  await page.getByRole('button', { name: 'Mostrar o que falta' }).click({ timeout: 25_000 })
  await page.getByRole('button', { name: 'Ver resultado' }).click()
  await semNumero(page)
  expect(await partidas(page)).toEqual(antes)
})

test('a Palavra do dia aberta de novo mostra os pontos dela', async ({ page }) => {
  test.slow()
  // A palavra de hoje já feita em outro aparelho, trazida por um backup.
  await page.goto('/jogar')
  await expect(page.locator('[aria-labelledby="palavra-do-dia"]')).toHaveAttribute('data-lido', 'true')
  await page.evaluate(
    () =>
      new Promise<void>((ok) => {
        const r = indexedDB.open('graoagrao')
        r.onsuccess = () => {
          const d = new Date()
          const dia = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000
          const t = r.result.transaction('partidas', 'readwrite')
          t.objectStore('partidas').put({ jogo: 'palavra', em: Date.now() - 3_600_000, dia, modo: 'dia', pontos: 30, certas: 1, total: 1 })
          t.oncomplete = () => {
            r.result.close()
            ok()
          }
        }
      }),
  )
  await jogarAntes(page)
  await page.locator('[aria-labelledby="palavra-do-dia"]').getByRole('link').click()
  await expect(nivel(page)).toHaveAttribute('data-pronto', 'true', { timeout: 25_000 })
  await expect(nivel(page).getByText('+30', { exact: true })).toBeVisible()
})
