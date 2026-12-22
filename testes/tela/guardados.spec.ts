import { readFileSync } from 'node:fs'
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { versiculo } from './texto'

/** Grava direto no banco do aparelho, com o esquema de src/dados/banco.ts. O app precisa ter aberto uma vez. */
const semear = (page: Page, dados: Record<string, object[]>) =>
  page.evaluate(
    (dados) =>
      new Promise<void>((ok, falha) => {
        const r = indexedDB.open('graoagrao', 10)
        r.onerror = () => falha(r.error)
        r.onsuccess = () => {
          const t = r.result.transaction(Object.keys(dados), 'readwrite')
          for (const [k, lista] of Object.entries(dados)) for (const x of lista) t.objectStore(k).put(x)
          t.oncomplete = () => {
            r.result.close()
            ok()
          }
          t.onerror = () => falha(t.error)
        }
      }),
    dados,
  )

const NOTA = 'Conversar sobre isto no grupo.\n\n1. O que muda no meu dia?\n<b>2. Comparar</b>'
const DADOS = {
  marcacoes: [
    { ref: 'JHN.15.5', cor: 'amarelo', em: 60 },
    { ref: 'PSA.23.2', cor: 'verde', em: 50 },
    { ref: 'MRK.5.19', cor: 'azul', em: 40 },
    { ref: 'GEN.1.1', cor: 'azul', em: 30 },
    // Estragados: não aparecem nem contam.
    { ref: 'XXX.1.1', cor: 'azul', em: 90 },
    { ref: 'JHN.99.1', cor: 'azul', em: 91 },
    { ref: 'qualquer coisa', cor: 'azul', em: 92 },
  ],
  favoritos: [{ ref: 'PSA.23.1', em: 20 }],
  notas: [
    { ref: 'JHN.15.5', texto: NOTA, em: 10 },
    { ref: 'ROM.8.28', texto: 'Decorar.', em: 5 },
  ],
}

const itens = (page: Page) => page.locator('main li').filter({ has: page.getByRole('heading', { level: 2 }) })
const referencias = (page: Page) => itens(page).getByRole('heading', { level: 2 })
const aba = (page: Page, nome: string) => page.getByRole('navigation', { name: 'Listas' }).getByRole('link', { name: nome })

async function abrir(page: Page, busca = '', dados: Record<string, object[]> = DADOS) {
  await page.goto('/guardados')
  await expect(page.getByRole('link', { name: 'Ler na Bíblia' })).toBeVisible({ timeout: 25_000 })
  await semear(page, dados)
  await page.goto('/guardados' + busca)
  await expect(itens(page).first()).toBeVisible({ timeout: 25_000 })
}

test('três listas com o total de cada uma, o texto da Bíblia, a cor e a anotação inteira', async ({ page }) => {
  await abrir(page)
  await expect(aba(page, 'Marcações')).toContainText('4')
  await expect(aba(page, 'Favoritos')).toContainText('1')
  await expect(aba(page, 'Anotações')).toContainText('2')

  await expect(referencias(page)).toHaveText(['João 15:5', 'Salmo 23:2', 'Marcos 5:18-19', 'Gênesis 1:1'])
  await expect(itens(page).nth(0)).toContainText(versiculo('JHN', 15, 5))
  await expect(itens(page).nth(0)).toContainText('Amarelo')
  await expect(itens(page).nth(2)).toContainText(versiculo('MRK', 5, 19))

  await aba(page, 'Favoritos').click()
  await expect(page).toHaveURL(/ver=favoritos/)
  await expect(referencias(page)).toHaveText(['Salmo 23:1'])
  await expect(itens(page)).toContainText(versiculo('PSA', 23, 1))

  await aba(page, 'Anotações').click()
  await expect(referencias(page)).toHaveText(['João 15:5', 'Romanos 8:28'])
  // O que a pessoa escreveu aparece como texto, com as quebras de linha.
  expect(await itens(page).first().innerText()).toContain(NOTA)
})

test('filtro por cor e ordem ficam no endereço, e voltar da leitura mantém o recorte', async ({ page }) => {
  await abrir(page)
  await page.getByRole('navigation', { name: 'Filtrar por cor' }).getByRole('link', { name: 'Azul 2' }).click()
  await expect(page).toHaveURL('/guardados?ver=marcacoes&cor=azul')
  await expect(referencias(page)).toHaveText(['Marcos 5:18-19', 'Gênesis 1:1'])
  await page.getByLabel('Ordem').selectOption('Ordem da Bíblia')
  await expect(page).toHaveURL(/cor=azul&ordem=biblia/)
  await expect(referencias(page)).toHaveText(['Gênesis 1:1', 'Marcos 5:18-19'])

  await page.getByRole('link', { name: 'Marcos 5:18-19' }).click()
  await expect(page).toHaveURL('/ler?l=MRK&c=5&v=19', { timeout: 25_000 })
  await page.goBack()
  await expect(page).toHaveURL(/cor=azul&ordem=biblia/)
  await expect(referencias(page)).toHaveText(['Gênesis 1:1', 'Marcos 5:18-19'])
  await page.goBack()
  await expect(referencias(page)).toHaveCount(4)
})

test('uma cor sem marcações mostra como ver todas', async ({ page }) => {
  await page.goto('/guardados')
  await expect(page.getByRole('link', { name: 'Ler na Bíblia' })).toBeVisible({ timeout: 25_000 })
  await semear(page, DADOS)
  await page.goto('/guardados?ver=marcacoes&cor=rosa')
  await expect(page.getByText('Nenhuma marcação em rosa.')).toBeVisible()
  await page.getByRole('link', { name: 'Ver todas' }).click()
  await expect(referencias(page)).toHaveCount(4)
})

test('apagar e desfazer, nas três listas', async ({ page }) => {
  await abrir(page)
  await page.getByRole('button', { name: 'Apagar marcação de Salmo 23:2' }).click()
  await expect(page.getByText('Marcação apagada')).toBeVisible()
  await expect(referencias(page)).toHaveText(['João 15:5', 'Marcos 5:18-19', 'Gênesis 1:1'])
  await expect(aba(page, 'Marcações')).toContainText('3')
  // Quem usa o teclado continua no item seguinte.
  await expect(page.getByRole('link', { name: 'Marcos 5:18-19' })).toBeFocused()
  await page.getByRole('button', { name: 'Desfazer' }).click()
  await expect(referencias(page)).toHaveText(['João 15:5', 'Salmo 23:2', 'Marcos 5:18-19', 'Gênesis 1:1'])

  await aba(page, 'Anotações').click()
  await page.getByRole('button', { name: 'Apagar anotação de João 15:5' }).click()
  await expect(referencias(page)).toHaveText(['Romanos 8:28'])
  await page.getByRole('button', { name: 'Desfazer' }).click()
  await expect(itens(page).first()).toContainText('O que muda no meu dia?')

  await aba(page, 'Favoritos').click()
  await page.getByRole('button', { name: 'Tirar Salmo 23:1 dos favoritos' }).click()
  await expect(page.getByRole('heading', { name: 'Seus favoritos ficam aqui' })).toBeVisible()
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
  await page.getByRole('button', { name: 'Desfazer' }).click()
  await expect(referencias(page)).toHaveText(['Salmo 23:1'])
  await page.reload()
  await expect(referencias(page)).toHaveText(['Salmo 23:1'])
})

test('editar a anotação sem sair da lista', async ({ page }) => {
  await abrir(page, '?ver=anotacoes')
  await page.getByRole('button', { name: 'Editar anotação em Romanos 8:28' }).click()
  await page.getByRole('textbox').fill('Decorar até sexta.')
  await page.getByRole('button', { name: 'Guardar', exact: true }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(itens(page).filter({ hasText: 'Romanos 8:28' })).toContainText('Decorar até sexta.')
  await expect(aba(page, 'Anotações')).toContainText('2')
})

test('sem nada guardado, ensina a guardar e leva à leitura', async ({ page }) => {
  await page.goto('/guardados?ver=anotacoes')
  await expect(page.getByRole('heading', { name: 'Suas anotações ficam aqui' })).toBeVisible({ timeout: 25_000 })
  await expect(page.getByText('toque em um versículo')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Ler na Bíblia' })).toHaveAttribute('href', /^\/ler\?l=/)
})

test('livro que não abre ainda mostra a referência, e dá para tentar de novo', async ({ page }) => {
  await page.goto('/guardados')
  await expect(page.getByRole('link', { name: 'Ler na Bíblia' })).toBeVisible({ timeout: 25_000 })
  await semear(page, DADOS)
  await page.evaluate(async () => {
    for (const n of await caches.keys()) await caches.delete(n)
  })
  await page.route('**/PSA.json', (r) => r.abort())
  await page.goto('/guardados')
  const salmo = itens(page).filter({ hasText: 'Salmo 23:2' })
  await expect(salmo).toContainText('Este texto ainda não está no aparelho.', { timeout: 25_000 })
  await expect(itens(page).first()).toContainText(versiculo('JHN', 15, 5))
  await page.unroute('**/PSA.json')
  await page.getByRole('button', { name: 'Tentar de novo' }).click()
  await expect(salmo).toContainText(versiculo('PSA', 23, 2))
})

test('500 itens abrem, filtram e apagam sem travar', async ({ page }) => {
  const cores = ['amarelo', 'laranja', 'rosa', 'azul', 'verde']
  const { livros } = JSON.parse(readFileSync('src/conteudo/blivre.json', 'utf8')) as { livros: { id: string; versiculos: number[] }[] }
  // Um versículo de cada um dos 500 últimos capítulos: 38 livros.
  const refs = livros.flatMap((l) => l.versiculos.map((v, i) => [l.id, i + 1, v] as const)).slice(-500)
  await abrir(page, '', {
    marcacoes: refs.map(([l, c, v], i) => ({ ref: `${l}.${c}.${v}`, cor: cores[i % 5], em: 1000 - i })),
  })
  await expect(itens(page)).toHaveCount(500)
  await expect(itens(page).last()).toContainText(versiculo('REV', 22, 21))
  await page.getByRole('link', { name: 'Azul 100' }).click()
  await expect(itens(page)).toHaveCount(100)
  await itens(page).last().getByRole('button').click()
  await expect(itens(page)).toHaveCount(99)
})

test('sem acesso ao banco do aparelho, explica o que houve', async ({ page }) => {
  await page.addInitScript(() => {
    IDBFactory.prototype.open = () => {
      throw new DOMException('Bloqueado', 'SecurityError')
    }
  })
  await page.goto('/guardados')
  await expect(page.getByRole('heading', { name: 'Não deu para abrir seus guardados' })).toBeVisible({ timeout: 25_000 })
  await expect(page.getByRole('button', { name: 'Tentar de novo' })).toBeVisible()
})

for (const tema of ['light', 'dark'] as const) {
  test(`acessível e sem erros no tema ${tema}`, async ({ page }) => {
    const erros: string[] = []
    page.on('pageerror', (e) => erros.push(String(e)))
    page.on('console', (m) => m.type() === 'error' && erros.push(m.text()))
    await page.emulateMedia({ colorScheme: tema, reducedMotion: 'reduce' })
    const conferir = async () => expect((await new AxeBuilder({ page }).exclude('nextjs-portal').analyze()).violations).toEqual([])
    await page.goto('/guardados')
    await expect(page.getByRole('link', { name: 'Ler na Bíblia' })).toBeVisible({ timeout: 25_000 })
    await conferir()
    await semear(page, DADOS)
    for (const ver of ['marcacoes&cor=azul', 'anotacoes']) {
      await page.goto(`/guardados?ver=${ver}`)
      await expect(itens(page)).toHaveCount(2)
      await conferir()
    }
    expect(erros).toEqual([])
  })
}
