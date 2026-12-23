import { readFileSync } from 'node:fs'
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { versiculo } from './texto'

/** Grava direto no banco do aparelho, com o esquema de src/dados/banco.ts. O app precisa ter aberto uma vez. */
const semear = (page: Page, dados: Record<string, object[]>) =>
  page.evaluate(
    (dados) =>
      new Promise<void>((ok, falha) => {
        const r = indexedDB.open('graoagrao')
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

const itens = (page: Page) => page.locator('main li[data-item]:visible')
const referencias = (page: Page) => itens(page).locator(':is(h2, h3):has(a)')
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

test('dois toques em Apagar apagam um item só, e Desfazer traz ele de volta', async ({ page }) => {
  const refs = ['JHN.3.16', 'JHN.3.17', 'JHN.3.18', 'JHN.3.19', 'JHN.3.20']
  const quatro = (mais: object) => refs.map((ref, i) => ({ ref, em: 90 - i, ...mais }))
  await abrir(page, '', { marcacoes: quatro({ cor: 'verde' }), favoritos: quatro({}), notas: quatro({ texto: 'minha' }) })
  for (const lista of ['Marcações', 'Favoritos', 'Anotações']) {
    await aba(page, lista).click()
    // Até a lista trocar, o botão da lista de antes ainda está na tela, com um nome parecido.
    await expect(aba(page, lista)).toHaveAttribute('aria-current', 'page')
    const apagar = page.getByRole('button', { name: /^(Apagar .* de|Tirar) João 3:16( dos favoritos)?$/ })
    for (const vao of [120, 220, 320]) {
      await expect(apagar).toBeVisible()
      // Com o item no meio da tela, o seguinte sobe para o lugar dele.
      await apagar.evaluate((b) => b.scrollIntoView({ block: 'center', behavior: 'instant' }))
      const { x, y, width, height } = (await apagar.boundingBox())!
      await page.touchscreen.tap(x + width / 2, y + height / 2)
      await page.waitForTimeout(vao)
      await page.touchscreen.tap(x + width / 2, y + height / 2)
      await page.waitForTimeout(400)
      await expect(referencias(page), `${lista}, ${vao} ms`).toHaveText(['João 3:17', 'João 3:18', 'João 3:19', 'João 3:20'])
      await page.getByRole('button', { name: 'Desfazer' }).click()
      await expect(referencias(page)).toHaveText(['João 3:16', 'João 3:17', 'João 3:18', 'João 3:19', 'João 3:20'])
    }
  }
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

test('versículos guardados no mesmo toque aparecem na ordem de leitura', async ({ page }) => {
  const juntos = [11, 9, 8, 10].map((v) => ({ ref: `1CO.13.${v}`, em: 500 }))
  await abrir(page, '', { marcacoes: [...juntos.map((x) => ({ ...x, cor: 'azul' })), { ref: 'JHN.3.16', cor: 'rosa', em: 900 }], favoritos: juntos })
  const certo = ['1 Coríntios 13:8', '1 Coríntios 13:9', '1 Coríntios 13:10', '1 Coríntios 13:11']
  await expect(referencias(page)).toHaveText(['João 3:16', ...certo])
  await aba(page, 'Favoritos').click()
  await expect(referencias(page)).toHaveText(certo)
})

test('apagar pelo teclado leva ao Desfazer, que espera, e devolve a pessoa ao lugar', async ({ page }) => {
  await abrir(page, '?ver=anotacoes', { notas: [1, 2, 3].map((c) => ({ ref: `PSA.${c}.1`, texto: `Nota ${c}`, em: 100 - c })) })
  const desfazer = page.getByRole('button', { name: 'Desfazer' })
  const apagar = async () => {
    await page.getByRole('button', { name: 'Apagar anotação de Salmo 1:1' }).focus()
    await page.keyboard.press('Enter')
    await expect(desfazer).toBeFocused()
  }
  await apagar()
  // Com o foco no botão, o aviso não some. Sem ninguém nele, ficaria 8 segundos.
  await page.waitForTimeout(9000)
  await expect(desfazer).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(referencias(page)).toHaveText(['Salmo 1:1', 'Salmo 2:1', 'Salmo 3:1'])
  await expect(page.getByRole('link', { name: 'Salmo 2:1' })).toBeFocused()

  // Esc fecha o aviso, e Tab volta para a lista sem fechar.
  await apagar()
  await page.keyboard.press('Escape')
  await expect(desfazer).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'Salmo 2:1' })).toBeFocused()
  await page.getByRole('button', { name: 'Apagar anotação de Salmo 3:1' }).focus()
  await page.keyboard.press('Enter')
  await expect(desfazer).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('link', { name: 'Salmo 2:1' })).toBeFocused()
  await expect(desfazer).toBeVisible()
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
  // O convite cabe inteiro no celular pequeno, acima do menu.
  await page.setViewportSize({ width: 360, height: 640 })
  const [botao, menu] = [await page.getByRole('button', { name: 'Nova anotação' }).boundingBox(), await page.getByRole('navigation', { name: 'Principal' }).boundingBox()]
  expect(botao!.y + botao!.height).toBeLessThanOrEqual(menu!.y)
  // Sem anotação, não há o que procurar.
  await expect(page.getByRole('searchbox')).toHaveCount(0)
})

/* ---------- o caderno: todas as anotações ---------- */

const DIA = 86_400_000
const AGORA = new Date('2026-12-22T15:00:00-03:00')
const CADERNO = {
  notas: [
    { ref: 'JHN.15.5-7', texto: 'Conversar sobre a videira no grupo.', em: +AGORA - 1000 },
    { ref: 'PSA.23', texto: 'Meu capítulo favorito. A GRAÇA de ler devagar.', em: +AGORA - DIA },
    { ref: 'GEN.1.1-3,5', texto: 'Anotei na aula.', em: +AGORA - 10 * DIA },
    { ref: 'PSA.1.1', texto: 'Gracioso começo.', em: +AGORA - 400 * DIA },
  ],
}
const campo = (page: Page) => page.getByRole('searchbox', { name: 'Procurar nas suas anotações' })
const escrever = (page: Page) => page.getByRole('dialog').getByRole('textbox')

async function abrirCaderno(page: Page, busca = '', dados: Record<string, object[]> = CADERNO) {
  await page.clock.setFixedTime(AGORA)
  await abrir(page, `?ver=anotacoes${busca}`, dados)
}

test('no caderno, o texto da pessoa vem primeiro, com a data, e o trecho da Bíblia depois, curto', async ({ page }) => {
  await abrirCaderno(page)
  await expect(referencias(page)).toHaveText(['João 15:5-7', 'Salmo 23', 'Gênesis 1:1-3, 5', 'Salmo 1:1'])
  for (const [i, dia] of ['Hoje', 'Ontem', '12 de dezembro', '17 de novembro de 2025'].entries()) await expect(itens(page).nth(i)).toContainText(dia)

  const joao = itens(page).first()
  await expect(joao.locator('blockquote')).toContainText(`${versiculo('JHN', 15, 5)} ${versiculo('JHN', 15, 6)}`)
  const [dela, daBiblia] = [await joao.getByText('Conversar sobre a videira').boundingBox(), await joao.locator('blockquote').boundingBox()]
  expect(dela!.y + dela!.height).toBeLessThan(daBiblia!.y)
  // três linhas, mesmo com três versículos
  expect(daBiblia!.height).toBeLessThan(80)

  // Do capítulo inteiro, só o nome.
  await expect(itens(page).nth(1).locator('blockquote')).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'Salmo 23' })).toHaveAttribute('href', '/ler?l=PSA&c=23')

  await page.getByRole('link', { name: 'João 15:5-7' }).click()
  await expect(page).toHaveURL('/ler?l=JHN&c=15&v=5-7', { timeout: 25_000 })
})

test('a busca acha no texto e no nome do trecho, sem ligar para acento, e destaca', async ({ page }) => {
  await abrirCaderno(page)
  const total = page.getByRole('status').filter({ hasText: 'anotaç' })
  await campo(page).fill('graca')
  await expect(referencias(page)).toHaveText(['Salmo 23'])
  await expect(total).toHaveText('1 anotação com “graca”')
  await expect(page.locator('main mark:visible')).toHaveText(['GRAÇA'])

  // Pelo nome do livro e pela referência, mesmo abreviada e no meio do trecho.
  await campo(page).fill('SALMO')
  await expect(referencias(page)).toHaveText(['Salmo 23', 'Salmo 1:1'])
  await expect(total).toHaveText('2 anotações com “SALMO”')
  await campo(page).fill('jo 15:6')
  await expect(referencias(page)).toHaveText(['João 15:5-7'])
  await expect(page.locator('main mark:visible')).toHaveText(['João 15:5-7'])
  await campo(page).fill('sl 23:4')
  await expect(referencias(page)).toHaveText(['Salmo 23'])

  await campo(page).fill('g')
  await expect(page.getByText('Digite pelo menos duas letras.')).toBeVisible()
  await expect(referencias(page)).toHaveCount(4)

  await campo(page).fill('zebra')
  await expect(page.getByText('Nenhuma anotação com “zebra”')).toBeVisible()
  await expect(referencias(page)).toHaveCount(0)
  await page.getByRole('button', { name: 'Ver todas' }).click()
  await expect(referencias(page)).toHaveCount(4)
  await expect(campo(page)).toHaveValue('')
  await expect(page).toHaveURL('/guardados?ver=anotacoes')
})

test('a busca e a ordem ficam no endereço, e a volta da leitura cai no mesmo lugar', async ({ page }) => {
  const notas = Array.from({ length: 60 }, (_, i) => ({ ref: `PSA.${i + 1}.1-2`, texto: `Oração número ${i + 1}, para ler com calma.`, em: +AGORA - i * DIA }))
  await abrirCaderno(page, '', { notas: [...notas, ...CADERNO.notas.slice(0, 1)] })
  await page.getByLabel('Ordem').selectOption('Ordem da Bíblia')
  await campo(page).fill('oracao')
  await expect(page.getByText('60 anotações com “oracao”')).toBeVisible()
  // Sai antes de o endereço acompanhar a busca.
  const link = page.getByRole('link', { name: 'Salmo 41:1-2' })
  await link.scrollIntoViewIfNeeded()
  const y = await page.evaluate(() => scrollY)
  expect(y).toBeGreaterThan(5000)
  await link.click()
  await expect(page).toHaveURL('/ler?l=PSA&c=41&v=1-2', { timeout: 25_000 })
  await expect(page.locator('[data-v="1"]').first()).toBeVisible({ timeout: 25_000 })
  await page.goBack()
  await expect(page).toHaveURL('/guardados?ver=anotacoes&ordem=biblia&q=oracao')
  await expect(campo(page)).toHaveValue('oracao')
  await expect(link).toBeInViewport()
  expect(Math.abs((await page.evaluate(() => scrollY)) - y)).toBeLessThan(5)

  // Tocar em "Anotações" outra vez limpa a busca.
  await aba(page, 'Anotações').click()
  await expect(campo(page)).toHaveValue('')
  await expect(itens(page)).toHaveCount(61)
})

test('na ordem da Bíblia, o nome do livro separa as anotações', async ({ page }) => {
  await abrirCaderno(page, '&ordem=biblia')
  await expect(page.locator('main section h2')).toHaveText(['Gênesis', 'Salmos', 'João'])
  await expect(page.locator('main section h3')).toHaveText(['Gênesis 1:1-3, 5', 'Salmo 1:1', 'Salmo 23', 'João 15:5-7'])
  await expect(page.getByRole('region', { name: 'Salmos' })).toContainText('2 anotações')
  await campo(page).fill('graca')
  await expect(page.getByRole('region')).toHaveCount(1)
  await expect(page.getByRole('region', { name: 'Salmos' })).toContainText('1 anotação')

  // O foco passa de um livro para o outro.
  await campo(page).fill('')
  await page.getByRole('button', { name: 'Apagar anotação de Gênesis 1:1-3, 5' }).click()
  await expect(page.getByRole('link', { name: 'Salmo 1:1' })).toBeFocused()
  await expect(page.locator('main section h2')).toHaveText(['Salmos', 'João'])
})

test('nova anotação: escolhe o trecho e escreve sem sair do caderno', async ({ page }) => {
  await page.goto('/guardados?ver=anotacoes')
  const nova = page.getByRole('button', { name: 'Nova anotação' })
  const folha = page.getByRole('dialog')
  await expect(nova).toBeVisible({ timeout: 25_000 })

  await nova.click()
  await expect(folha.getByRole('heading', { name: 'Onde você quer anotar?' })).toBeVisible()
  await folha.getByRole('button', { name: /^Marcos/ }).click()
  await folha.getByRole('button', { name: 'Capítulo 5', exact: true }).click()
  await folha.getByRole('button', { name: 'Versículo 19', exact: true }).click()
  // Marcos 5:18-19 é um bloco só no original.
  await expect(folha.getByRole('heading', { name: 'Anotação em Marcos 5:18-19' })).toBeVisible()
  await expect(folha).toContainText(versiculo('MRK', 5, 19).slice(0, 40))
  await escrever(page).fill('Contar em casa.')
  // A lista já mostra a anotação, e a folha continua aberta.
  await expect(itens(page)).toHaveCount(1)
  await expect(escrever(page)).toHaveValue('Contar em casa.')
  await page.getByRole('button', { name: 'Guardar', exact: true }).click()
  await expect(folha).toHaveCount(0)
  await expect(referencias(page)).toHaveText(['Marcos 5:18-19'])
  await expect(page.getByRole('link', { name: 'Marcos 5:18-19' })).toBeFocused()

  // O capítulo inteiro. A busca que estava no campo não esconde a anotação nova.
  await campo(page).fill('casa')
  await expect(page.getByText('1 anotação com “casa”')).toBeVisible()
  await nova.click()
  await folha.getByRole('button', { name: /^João/ }).click()
  await folha.getByRole('button', { name: 'Capítulo 15' }).click()
  await folha.getByRole('button', { name: /capítulo inteiro/ }).click()
  await expect(folha.getByRole('heading', { name: 'Anotação em João 15' })).toBeVisible()
  await escrever(page).fill('Ler outra vez no domingo.')
  await page.keyboard.press('Escape')
  await expect(folha).toHaveCount(0)
  await expect(referencias(page)).toHaveText(['João 15', 'Marcos 5:18-19'])
  await expect(page.getByRole('link', { name: 'João 15' })).toBeFocused()
  await expect(campo(page)).toHaveValue('')

  // Onde já há anotação, ela abre para continuar.
  await nova.click()
  await folha.getByRole('button', { name: /^Marcos/ }).click()
  await folha.getByRole('button', { name: 'Capítulo 5', exact: true }).click()
  await folha.getByRole('button', { name: 'Versículo 18', exact: true }).click()
  await expect(escrever(page)).toHaveValue('Contar em casa.')
  await page.keyboard.press('Escape')

  // Quem desiste volta para o botão.
  await nova.click()
  await expect(folha.getByRole('heading', { name: 'Onde você quer anotar?' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(folha).toHaveCount(0)
  await expect(nova).toBeFocused()
  await expect(referencias(page)).toHaveCount(2)
  // Sair da lista e voltar não leva de novo à anotação feita antes.
  await aba(page, 'Marcações').click()
  await aba(page, 'Anotações').click()
  await expect(referencias(page)).toHaveCount(2)
  await expect(page.getByRole('link', { name: 'Marcos 5:18-19' })).not.toBeFocused()
})

test('limpar o campo da única anotação não fecha a folha, e só fechar apaga', async ({ page }) => {
  await abrirCaderno(page, '', { notas: CADERNO.notas.slice(0, 1) })
  await page.getByRole('button', { name: 'Editar anotação em João 15:5-7' }).click()
  await escrever(page).fill('')
  await page.waitForTimeout(1200)
  await expect(escrever(page)).toBeVisible()
  await escrever(page).fill('Outra ideia.')
  await page.getByRole('button', { name: 'Guardar', exact: true }).click()
  await expect(itens(page)).toContainText('Outra ideia.')

  // Apagada em outra aba, a folha também fica, com o que está escrito.
  await page.getByRole('button', { name: 'Editar anotação em João 15:5-7' }).click()
  await escrever(page).fill('Mais uma')
  await expect(itens(page)).toContainText('Mais uma')
  const outra = await page.context().newPage()
  await outra.goto('/guardados?ver=anotacoes')
  await outra.getByRole('button', { name: 'Apagar anotação de João 15:5-7' }).click()
  await expect(page.getByRole('heading', { name: 'Suas anotações ficam aqui', includeHidden: true })).toBeAttached()
  await expect(escrever(page)).toHaveValue('Mais uma')
  await page.bringToFront()
  await escrever(page).fill('')
  await page.getByRole('button', { name: 'Guardar', exact: true }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Suas anotações ficam aqui' })).toBeVisible()
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
})

test('compartilhar envia o texto da pessoa com a referência, ou copia', async ({ page }) => {
  await page.addInitScript(() => {
    navigator.share = async (d) => void ((window as unknown as { enviado?: string }).enviado = d?.text)
  })
  await abrirCaderno(page)
  await page.getByRole('button', { name: 'Compartilhar anotação em João 15:5-7' }).click()
  await expect.poll(() => page.evaluate(() => (window as unknown as { enviado?: string }).enviado)).toBe('Conversar sobre a videira no grupo.\n\nJoão 15:5-7')
  await page.evaluate(() => {
    ;(navigator as { share?: unknown }).share = undefined
    navigator.clipboard.writeText = async () => {}
  })
  await page.getByRole('button', { name: 'Compartilhar anotação em Salmo 23' }).click()
  await expect(page.getByText('Texto copiado. Cole onde quiser.')).toBeVisible()
})

test('anotação comprida aparece curta, abre inteira e mostra o que a busca achou no fim dela', async ({ page }) => {
  const longa = `${'Uma linha para lembrar depois, com calma. '.repeat(40)}Fim com jabuticaba.`
  await abrirCaderno(page, '', { notas: [{ ref: 'JHN.3.16', texto: longa, em: 5 }] })
  const texto = page.getByText('Uma linha para lembrar')
  const altura = async () => (await texto.boundingBox())!.height
  const curta = await altura()
  expect(curta).toBeLessThan(320)
  await campo(page).fill('jabuticaba')
  await expect(page.locator('main mark')).toBeVisible()
  expect(await altura()).toBeGreaterThan(curta * 2)
  await campo(page).fill('')
  await page.getByRole('button', { name: 'Ver a anotação toda' }).click()
  expect(await altura()).toBeGreaterThan(curta * 2)
  await expect(page.getByRole('button', { name: 'Ver a anotação toda' })).toHaveCount(0)
})

test('o versículo marcado mostra também a anotação do trecho de que ele faz parte', async ({ page }) => {
  await abrir(page, '', {
    marcacoes: [
      { ref: 'JHN.15.6', cor: 'rosa', em: 9 },
      { ref: 'JHN.15.8', cor: 'rosa', em: 8 },
      { ref: 'MRK.5.18', cor: 'azul', em: 7 },
    ],
    notas: [
      { ref: 'JHN.15.5-7', texto: 'Para o grupo.', em: 3 },
      { ref: 'JHN.15.6', texto: 'Só deste.', em: 2 },
      { ref: 'JHN.15', texto: 'Do capítulo.', em: 1 },
      { ref: 'MRK.5.18-19', texto: 'Do bloco.', em: 1 },
    ],
  })
  const [seis, oito, bloco] = [itens(page).nth(0), itens(page).nth(1), itens(page).nth(2)]
  await expect(seis).toContainText(/Só deste\..*Anotação em João 15:5-7.*Para o grupo\./s)
  await expect(seis).not.toContainText('Do capítulo.')
  await expect(oito).not.toContainText('Anotação')
  // É o mesmo trecho: não precisa repetir o nome.
  await expect(bloco).toContainText('Do bloco.')
  await expect(bloco).not.toContainText('Anotação em')

  await seis.getByRole('button', { name: 'Editar anotação em João 15:5-7' }).click()
  await escrever(page).fill('Para o grupo de quinta.')
  await page.getByRole('button', { name: 'Guardar', exact: true }).click()
  await expect(seis).toContainText('Para o grupo de quinta.')
})

test('500 anotações: abrir, procurar e trocar a ordem sem travar', async ({ page }) => {
  const { livros } = JSON.parse(readFileSync('src/conteudo/blivre.json', 'utf8')) as { livros: { id: string; versiculos: number[] }[] }
  const refs = livros.flatMap((l) => l.versiculos.map((v, i) => `${l.id}.${i + 1}.${v - 1}-${v}`)).slice(-500)
  await abrirCaderno(page, '', { notas: refs.map((ref, i) => ({ ref, texto: `Anotação ${i}. ${'Mais uma linha. '.repeat(i % 9)}${i % 50 ? '' : 'Gratidão.'}`, em: +AGORA - i * 60_000 })) })
  const vistas = itens(page)
  await expect(vistas).toHaveCount(500)
  await campo(page).pressSequentially('gratidao')
  await expect(vistas).toHaveCount(10)
  await campo(page).fill('')
  await expect(vistas).toHaveCount(500)
  await page.getByLabel('Ordem').selectOption('Ordem da Bíblia')
  await expect(page.locator('main section h2').last()).toHaveText('Apocalipse')
  await expect(vistas.last()).toContainText('Apocalipse 22:20-21')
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

test('se desfazer uma anotação apagada não dá certo, dá para tentar de novo, e ela volta igual', async ({ page }) => {
  await abrirCaderno(page)
  await itens(page).last().getByRole('button', { name: 'Apagar' }).click()
  await expect(itens(page)).toHaveCount(3)
  // O aparelho para de aceitar gravação.
  await page.evaluate(() => {
    const loja = IDBObjectStore.prototype
    const { add, put } = loja
    Object.assign(window, { voltarAGravar: () => Object.assign(loja, { add, put }) })
    loja.add = loja.put = () => {
      throw new DOMException('cheio', 'QuotaExceededError')
    }
  })
  await page.getByRole('button', { name: 'Desfazer' }).click()
  const deNovo = page.getByRole('button', { name: 'Tentar de novo', description: 'Não deu para voltar atrás.' })
  // Dois toques seguidos no mesmo ponto contam um só nesta tela.
  await page.waitForTimeout(600)
  await deNovo.click()
  await expect(page.getByText('Não deu para voltar atrás.')).toBeVisible()
  await page.waitForTimeout(600)
  await page.evaluate(() => (window as unknown as { voltarAGravar: () => void }).voltarAGravar())
  await deNovo.click()
  await expect(itens(page)).toHaveCount(4)
  await expect(itens(page).last()).toContainText('Gracioso começo.')
  await expect(itens(page).last()).toContainText('17 de novembro de 2025')
  await expect(deNovo).toHaveCount(0)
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
    await page.goto('/guardados?ver=anotacoes')
    await expect(page.getByRole('link', { name: 'Ler na Bíblia' })).toBeVisible({ timeout: 25_000 })
    await conferir()
    await semear(page, { ...DADOS, notas: [...DADOS.notas, { ref: 'JHN.15.4-6', texto: 'Longa. '.repeat(120), em: 4 }] })
    await page.goto('/guardados?ver=marcacoes&cor=azul')
    await expect(itens(page)).toHaveCount(2)
    await conferir()
    await page.goto('/guardados?ver=marcacoes')
    await expect(page.getByText('Anotação em João 15:4-6')).toBeVisible()
    await conferir()
    expect(erros).toEqual([])
  })

  test(`caderno acessível e com alvos de 44 px no tema ${tema}`, async ({ page }) => {
    const erros: string[] = []
    page.on('pageerror', (e) => erros.push(String(e)))
    page.on('console', (m) => m.type() === 'error' && erros.push(m.text()))
    await page.emulateMedia({ colorScheme: tema, reducedMotion: 'reduce' })
    const conferir = async () => expect((await new AxeBuilder({ page }).exclude('nextjs-portal').analyze()).violations).toEqual([])
    const texto = 'Uma linha comprida. '.repeat(50)
    await abrir(page, '?ver=anotacoes', { notas: [...CADERNO.notas, { ref: 'ROM.8.28', texto, em: 4 }] })
    await conferir()
    for (const b of await page.locator('main').getByRole('button').all()) {
      const { width, height } = (await b.boundingBox())!
      expect(Math.min(width, height), await b.innerText()).toBeGreaterThanOrEqual(44)
    }
    await page.goto('/guardados?ver=anotacoes&ordem=biblia&q=salmo')
    await expect(page.locator('main mark:visible')).toHaveCount(2)
    await conferir()
    await page.getByRole('button', { name: 'Apagar anotação de Salmo 23' }).focus()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('button', { name: 'Desfazer' })).toBeFocused()
    await conferir()
    await page.getByRole('button', { name: 'Nova anotação' }).click()
    await expect(page.getByRole('heading', { name: 'Onde você quer anotar?' })).toBeVisible()
    await conferir()
    await page.getByRole('dialog').getByRole('button', { name: /^Rute/ }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Capítulo 1', exact: true }).click()
    await conferir()
    await page.getByRole('dialog').getByRole('button', { name: 'Versículo 16', exact: true }).click()
    await expect(escrever(page)).toBeVisible()
    await conferir()
    expect(erros).toEqual([])
  })
}
