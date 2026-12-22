import { expect, type Page, test } from '@playwright/test'

/** Muda a anotação direto no aparelho, como faria outra aba. */
const outraAba = (page: Page, texto: string) =>
  page.evaluate(async (texto) => {
    const r = indexedDB.open('graoagrao')
    await new Promise((ok) => (r.onsuccess = ok))
    const t = r.result.transaction(['notas'], 'readwrite')
    t.objectStore('notas').put({ ref: 'JHN.3.16', texto, em: Date.now() })
    await new Promise((ok) => (t.oncomplete = ok))
    r.result.close()
  }, texto)
const guardada = (page: Page) =>
  page.evaluate(async () => {
    const r = indexedDB.open('graoagrao')
    await new Promise((ok) => (r.onsuccess = ok))
    const q = r.result.transaction(['notas']).objectStore('notas').get('JHN.3.16')
    await new Promise((ok) => (q.onsuccess = ok))
    r.result.close()
    return (q.result as { texto: string } | undefined)?.texto
  })

test('a mesma anotação aberta em duas abas: nenhum dos dois textos se perde', async ({ page }) => {
  // A pessoa continua digitando no instante exato em que a gravação automática acontece.
  await page.addInitScript(() => {
    const put = IDBObjectStore.prototype.put
    const w = window as unknown as { digitar?: boolean }
    IDBObjectStore.prototype.put = function (...a: Parameters<typeof put>) {
      const campo = document.querySelector<HTMLTextAreaElement>('dialog textarea')
      if (this.name === 'notas' && w.digitar && campo) {
        w.digitar = false
        Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(campo, campo.value + ' e mais')
        campo.dispatchEvent(new Event('input', { bubbles: true }))
      }
      return put.apply(this, a)
    }
  })
  await page.goto('/ler?l=JHN&c=3&v=16')
  await page.locator('[data-v="16"]').getByRole('button').first().click({ timeout: 25_000 })
  await page.getByRole('button', { name: 'Anotar', exact: true }).click()
  const campo = page.getByRole('textbox', { name: 'Anotação em João 3:16' })
  await expect(campo).toBeVisible()
  await outraAba(page, 'escrito na outra aba')
  await page.evaluate(() => ((window as unknown as { digitar: boolean }).digitar = true))
  await campo.pressSequentially('escrito nesta aba')
  await expect.poll(() => guardada(page)).toContain('escrito nesta aba')
  await page.getByRole('button', { name: 'Guardar', exact: true }).click()
  await expect(campo).toHaveCount(0)
  const fim = await guardada(page)
  for (const texto of ['escrito na outra aba', 'escrito nesta aba', 'e mais']) expect(fim).toContain(texto)
})

test('em Nova anotação, escrever "João 15:5-7" abre o trecho inteiro', async ({ page }) => {
  await page.goto('/guardados?ver=anotacoes')
  await page.getByRole('button', { name: 'Nova anotação' }).click({ timeout: 25_000 })
  const folha = page.getByRole('dialog')
  await folha.getByRole('searchbox').or(folha.getByRole('textbox')).first().fill('João 15:5-7')
  await page.keyboard.press('Enter')
  await expect(folha.getByRole('heading', { name: 'Anotação em João 15:5-7' })).toBeVisible()
})
