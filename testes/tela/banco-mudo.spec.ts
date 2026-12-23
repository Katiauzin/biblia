import { expect, test, type Page } from '@playwright/test'

/** O banco do aparelho pode não existir ou nunca responder. As telas abrem mesmo assim, só sem o que estava guardado. */

const CASOS = {
  'nunca responde': () => {
    IDBFactory.prototype.open = () => new EventTarget() as IDBOpenDBRequest
  },
  'não existe': () => Object.defineProperty(window, 'indexedDB', { value: undefined }),
}
const abre = async (page: Page, onde: string) => {
  await page.goto(onde)
  return page.getByRole('main')
}

for (const [nome, estragar] of Object.entries(CASOS))
  test.describe(`banco que ${nome}`, () => {
    test.beforeEach(({ page }) => page.addInitScript(estragar))

    test('os jogos abrem', async ({ page }) => {
      await abre(page, '/palavra-do-dia')
      await expect(page.getByRole('group', { name: 'Teclado' })).toBeVisible()
      await abre(page, '/verdadeiro-ou-falso')
      await expect(page.getByRole('group', { name: 'A frase é' })).toBeVisible()
      await abre(page, '/quiz')
      await expect(page.getByRole('button', { name: /^Começar/ }).first()).toBeVisible()
    })

    test('o Início, a Trilha, os planos e o progresso abrem', async ({ page }) => {
      const inicio = await abre(page, '/')
      await expect(inicio.getByText('Por onde começar')).toBeVisible()
      await expect(inicio.locator('#missoes')).toHaveAttribute('data-pronto', 'true')
      const trilha = await abre(page, '/trilha')
      await expect(trilha.getByRole('link', { name: /Haja luz/ }).first()).toBeVisible()
      const planos = await abre(page, '/planos')
      await expect(planos.getByText('Bíblia em 1 ano').first()).toBeVisible()
      await abre(page, '/jogar')
      await expect(page.locator('[aria-labelledby="desafio"]')).toHaveAttribute('data-lido', 'true')
      await expect(page.locator('[aria-labelledby="palavra-do-dia"]')).toHaveAttribute('data-lido', 'true')
    })
  })
