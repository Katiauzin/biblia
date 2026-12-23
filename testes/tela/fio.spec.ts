import { readFileSync } from 'node:fs'
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { fraseDe } from '../../src/componentes/fio/regras'
import { fioDoDia, type Passagem } from '../../src/nucleo/fio'
import { palavrasDe } from '../../src/nucleo/jogos'
import { lerCodigo } from '../../src/nucleo/referencia'
import { lerTrecho, nomeTrecho } from '../../src/nucleo/trecho'
import { BASE, EXTRAS, type IdVersao, infoVersao } from '../../src/nucleo/versoes'
import { palavrasInteiras, semSobraDeLado } from './palavras'
import { livrosDa, versiculo } from './texto'

const OUTRA = EXTRAS[0]

const json = (f: string) => JSON.parse(readFileSync(`conteudo/${f}.json`, 'utf8'))
const PASSAGENS = json('fio-do-dia') as Passagem[]
const doDia = (d: Date) => {
  const x = fioDoDia(d, PASSAGENS, json('perguntas-abertas'))
  const { l, c, v } = lerCodigo(x.ref) as { l: string; c: number; v: number }
  return { ...x, nome: nomeTrecho(lerTrecho(x.ref)!), noTrecho: nomeTrecho(lerTrecho(x.trecho)!), texto: (id?: IdVersao) => versiculo(l, c, v, id), leitura: `/ler?l=${l}&c=${c}&v=${v}` }
}
const HOJE = doDia(new Date(2026, 11, 22))
const NOVE_DA_MANHA = new Date('2026-12-22T09:00:00-03:00')
const pedaco = (texto: string, de: number, ate: number) => palavrasDe(texto).slice(de, ate + 1).join(' ')
/** Sem a vírgula que sobra na ponta. */
const levada = (texto: string, de: number, ate: number) => pedaco(texto, de, ate).replace(/^[“‘"'(]+|[,;:”’"')]+$/gu, '')

const cartao = (page: Page) => page.getByRole('region', { name: 'Versículo do dia' })
const h1 = (page: Page, name: string | RegExp) => page.getByRole('heading', { level: 1, name })
const passo = (page: Page) => page.getByRole('list', { name: 'Os três passos' }).locator('[aria-current="step"]')
const botao = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' })
const palavra = (page: Page, i: number) => page.locator(`[data-p="${i}"]`)
/** A tela não aceita um segundo toque logo depois de trocar de passo. */
const respiro = (page: Page) => page.waitForTimeout(600)
const guardado = (page: Page, tabela: string) =>
  page.evaluate(
    (tabela) =>
      new Promise<Record<string, unknown>[]>((ok, falha) => {
        const r = indexedDB.open('graoagrao')
        r.onerror = () => falha(r.error)
        r.onsuccess = () => {
          const p = r.result.transaction(tabela).objectStore(tabela).getAll()
          p.onsuccess = () => {
            r.result.close()
            ok(p.result)
          }
        }
      }),
    tabela,
  )
const abrirInicio = async (page: Page) => {
  await page.goto('/')
  await expect(cartao(page).getByRole('blockquote')).toBeVisible({ timeout: 25_000 })
}
async function abrirFio(page: Page) {
  await page.goto('/fio')
  await expect(h1(page, HOJE.noTrecho)).toBeVisible({ timeout: 25_000 })
}
async function seguir(page: Page, ate: 'pensar' | 'orar' | 'fim') {
  await botao(page, 'Continuar').click()
  await expect(passo(page)).toHaveText('Pensar')
  await respiro(page)
  if (ate === 'pensar') return
  await botao(page, 'Continuar').click()
  await expect(h1(page, 'Um momento para orar')).toBeVisible()
  await respiro(page)
  if (ate === 'orar') return
  await botao(page, 'Terminar').click()
  await expect(h1(page, 'Leve esta frase com você')).toBeVisible()
  await respiro(page)
}

test.beforeEach(({ page }) => page.clock.setFixedTime(NOVE_DA_MANHA))

test('o caminho inteiro: do Início, ler, pensar, orar e voltar com a frase', async ({ page }) => {
  test.setTimeout(60_000)
  await abrirInicio(page)
  await cartao(page).getByRole('link', { name: 'Ler, pensar e orar uns 3 minutos' }).click()

  // A passagem inteira, com quem fala e o versículo do dia em destaque.
  await expect(h1(page, HOJE.noTrecho)).toBeFocused({ timeout: 25_000 })
  await expect(page).toHaveTitle(/Ler, pensar e orar/)
  await expect(page.getByText(HOJE.quem, { exact: true })).toBeVisible()
  const { l, c, vs } = lerTrecho(HOJE.trecho)!
  const lido = (await page.locator('[data-v]').allTextContents()).join(' ')
  for (const v of vs) expect(lido).toContain(versiculo(l, c, v))
  await expect(page.locator('[data-realce="true"]')).toHaveCount(1)
  await expect(page.locator('[data-realce="true"]')).toContainText(HOJE.texto())
  // Só abrir ainda não é começar.
  expect(await guardado(page, 'fios')).toEqual([])
  await respiro(page)
  await botao(page, 'Continuar').click()

  // Duas palavras marcam a parte, na ordem que for.
  await expect(h1(page, 'Toque onde começa e onde termina a parte que chamou sua atenção.')).toBeFocused()
  await expect(page.getByRole('heading', { name: HOJE.pergunta })).toBeVisible()
  await respiro(page)
  await palavra(page, 5).click()
  await expect(page.getByText('Agora, onde termina?')).toBeVisible()
  await palavra(page, 2).click()
  await expect(page.locator('mark')).toHaveText(pedaco(HOJE.texto(), 2, 5))
  await expect(page.getByText(`Parte escolhida: ${levada(HOJE.texto(), 2, 5)}`)).toBeAttached()
  await expect.poll(async () => (await guardado(page, 'fios')).map(({ ref, passo, versao, de, ate }) => ({ ref, passo, versao, de, ate }))).toEqual([{ ref: HOJE.ref, passo: 'pensar', versao: BASE, de: 2, ate: 5 }])
  await respiro(page)
  await botao(page, 'Continuar').click()

  await expect(h1(page, 'Um momento para orar')).toBeFocused()
  await expect(page.getByRole('blockquote')).toHaveText(levada(HOJE.texto(), 2, 5))
  for (const x of ['Obrigado por...', 'Me ajuda com...', 'Hoje quero lembrar de...']) await expect(page.getByText(x)).toBeVisible()
  await expect(page.getByRole('textbox')).toHaveCount(0)
  await respiro(page)
  await botao(page, 'Terminar').click()

  await expect(h1(page, 'Leve esta frase com você')).toBeFocused()
  await expect(page.getByRole('blockquote')).toHaveText(levada(HOJE.texto(), 2, 5))
  await expect(page.getByRole('link', { name: 'Guardar de cor' })).toHaveAttribute('href', `/de-cor?ref=${HOJE.ref}&de=fio`)
  await expect(page.getByRole('link', { name: 'Compartilhar' })).toHaveAttribute('href', `/compartilhar?ref=${HOJE.ref}&de=fio`)
  // Conta o dia e a missão de ler, e não vale pontos por orar nem por pensar.
  await expect.poll(async () => (await guardado(page, 'fios'))[0].passo).toBe('pronto')
  await expect.poll(async () => (await guardado(page, 'dias')).length).toBe(1)
  await respiro(page)
  await page.getByRole('link', { name: 'Voltar ao Início' }).click()

  await expect(cartao(page).getByText('Feito hoje')).toBeVisible()
  await expect(cartao(page).getByRole('blockquote')).toHaveText(levada(HOJE.texto(), 2, 5))
  await expect(cartao(page).getByRole('link', { name: 'Reler' })).toBeVisible()
  await expect(cartao(page).getByRole('link', { name: /Ler, pensar/ })).toHaveCount(0)
})

test('sem escolher nem escrever, segue igual e leva o versículo inteiro', async ({ page }) => {
  await abrirFio(page)
  await seguir(page, 'orar')
  await expect(page.getByRole('blockquote')).toHaveText(HOJE.texto())
  await botao(page, 'Terminar').click()
  await expect(page.getByRole('blockquote')).toHaveText(HOJE.texto())
  await respiro(page)
  await page.getByRole('link', { name: 'Voltar ao Início' }).click()
  await expect(cartao(page).getByText('Feito hoje')).toBeVisible()
  await expect(cartao(page).getByRole('blockquote')).toHaveText(HOJE.texto())
  expect(await guardado(page, 'notas')).toEqual([])
})

test('só com o teclado, do Início ao fim', async ({ page }) => {
  test.setTimeout(60_000)
  const tab = async (alvo: ReturnType<Page['locator']>) => {
    for (let i = 0; i < 40; i++) {
      await page.keyboard.press('Tab')
      if (await alvo.evaluate((e) => e === document.activeElement)) return
    }
    throw new Error('o teclado não chega lá')
  }
  await abrirInicio(page)
  await tab(cartao(page).getByRole('link', { name: /Ler, pensar e orar/ }))
  await page.keyboard.press('Enter')
  await expect(h1(page, HOJE.noTrecho)).toBeFocused({ timeout: 25_000 })
  await respiro(page)
  await tab(botao(page, 'Continuar'))
  await page.keyboard.press('Enter')
  await expect(h1(page, /^Toque onde começa/)).toBeFocused()
  await respiro(page)
  // A lista das partes só aparece para quem chega nela pelo teclado.
  const lista = page.getByRole('group', { name: 'Escolher uma parte' })
  await expect(lista.locator('..')).toHaveCSS('clip-path', 'inset(50%)')
  await tab(lista.getByRole('radio', { name: 'O versículo inteiro' }))
  await expect(lista.locator('..')).toHaveCSS('clip-path', 'none')
  await expect(lista).toBeInViewport()
  await page.keyboard.press('ArrowDown')
  const primeira = lista.getByRole('radio').nth(1)
  await expect(primeira).toBeChecked()
  const parte = (await lista.locator('label').nth(1).textContent())!
  await expect(page.locator('mark')).toHaveText(parte)
  await tab(botao(page, 'Continuar'))
  await page.keyboard.press('Enter')
  await expect(h1(page, 'Um momento para orar')).toBeFocused()
  await expect(page.getByRole('blockquote')).toHaveText(levada(parte, 0, 99))
  await respiro(page)
  await tab(botao(page, 'Terminar'))
  await page.keyboard.press('Enter')
  await expect(h1(page, 'Leve esta frase com você')).toBeFocused()
  await respiro(page)
  await tab(page.getByRole('link', { name: 'Voltar ao Início' }))
  await page.keyboard.press('Enter')
  await expect(cartao(page).getByText('Feito hoje')).toBeVisible()
})

test('um toque só leva a frase inteira. Quem quer uma palavra só toca nela duas vezes', async ({ page }) => {
  await abrirFio(page)
  await seguir(page, 'pensar')
  const total = palavrasDe(HOJE.texto()).length
  await palavra(page, 1).click()
  await expect(page.getByText('Agora, onde termina?')).toBeVisible()
  await expect(page.locator('mark')).toHaveText(pedaco(HOJE.texto(), 1, 1))
  // O que fica guardado já faz sentido, mesmo que a pessoa saia agora.
  const { de, ate } = fraseDe(HOJE.texto(), 1)
  expect(ate - de).toBeGreaterThan(3)
  await expect.poll(async () => (await guardado(page, 'fios')).map((f) => [f.de, f.ate])).toEqual([[de, ate]])
  await respiro(page)
  await botao(page, 'Continuar').click()
  await expect(page.getByRole('blockquote')).toHaveText(levada(HOJE.texto(), de, ate))
  await respiro(page)
  await botao(page, 'Pensar, voltar a este passo').click()
  await expect(page.locator('mark')).toHaveText(pedaco(HOJE.texto(), de, ate))

  await respiro(page)
  await palavra(page, total - 1).click()
  await respiro(page)
  await palavra(page, total - 1).click()
  await expect(botao(page, 'Escolher de novo')).toBeVisible()
  await respiro(page)
  await botao(page, 'Continuar').click()
  await expect(page.getByRole('blockquote')).toHaveText(levada(HOJE.texto(), total - 1, total - 1))
})

test('"Escolher de novo" pelo teclado leva o foco para o pedido, com as partes logo depois', async ({ page }) => {
  await abrirFio(page)
  await seguir(page, 'pensar')
  await palavra(page, 1).click()
  await palavra(page, 3).click()
  await botao(page, 'Escolher de novo').focus()
  await page.keyboard.press('Enter')
  await expect(page.locator('mark')).toHaveCount(0)
  await expect(h1(page, /^Toque onde começa/)).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('radio', { name: 'O versículo inteiro' })).toBeFocused()
})

test('sair no meio e voltar continua de onde parou, com a parte escolhida', async ({ page }) => {
  await abrirFio(page)
  await seguir(page, 'pensar')
  await palavra(page, 1).click()
  await palavra(page, 3).click()
  await page.reload()
  await expect(page.locator('mark')).toHaveText(pedaco(HOJE.texto(), 1, 3), { timeout: 25_000 })
  await page.getByRole('link', { name: 'Sair' }).click()
  await expect(cartao(page).getByRole('link', { name: 'Continuar de onde você parou' })).toBeVisible()
  // O Início mostra o versículo inteiro até o fim do fio.
  await expect(cartao(page).getByRole('blockquote')).toHaveText(HOJE.texto())
  // O app pode ter sido fechado: a aba esquece, o aparelho não.
  await page.evaluate(() => sessionStorage.clear())
  await page.reload()
  await cartao(page).getByRole('link', { name: /^Continuar/ }).click()
  await expect(page.locator('mark')).toHaveText(pedaco(HOJE.texto(), 1, 3), { timeout: 25_000 })
  await expect(passo(page)).toHaveText('Pensar')
})

test('os pontos já costurados levam de volta, e Reler não desfaz o que foi feito', async ({ page }) => {
  await abrirFio(page)
  await seguir(page, 'orar')
  await botao(page, 'Ler, voltar a este passo').click()
  await expect(h1(page, HOJE.noTrecho)).toBeFocused()
  await respiro(page)
  await seguir(page, 'fim')
  await page.getByRole('link', { name: 'Voltar ao Início' }).click()
  await cartao(page).getByRole('link', { name: 'Reler' }).click()
  await expect(h1(page, HOJE.noTrecho)).toBeVisible({ timeout: 25_000 })
  await expect(page).toHaveURL(/\/fio$/)
  await respiro(page)
  await seguir(page, 'pensar')
  await page.getByRole('link', { name: 'Sair' }).click()
  await expect(cartao(page).getByText('Feito hoje')).toBeVisible()
  expect((await guardado(page, 'fios'))[0].passo).toBe('pronto')
})

test('a escolha vale só na versão em que foi feita', async ({ page }) => {
  const usar = (versao: string) => page.evaluate((versao) => localStorage.setItem('graoagrao.ajustes', JSON.stringify({ versao })), versao)
  await abrirFio(page)
  await seguir(page, 'pensar')
  await palavra(page, 0).click()
  await palavra(page, 1).click()
  await expect(page.locator('mark')).toBeVisible()
  await usar(OUTRA.id)
  await page.reload()
  await expect(page.getByRole('blockquote').locator('p').first()).toHaveText(HOJE.texto(OUTRA.id), { timeout: 25_000 })
  await expect(page.locator('mark')).toHaveCount(0)
  // De volta à primeira versão, a escolha está lá.
  await usar(BASE)
  await page.reload()
  await expect(page.locator('mark')).toHaveText(pedaco(HOJE.texto(), 0, 1), { timeout: 25_000 })
  // Seguir em outra versão leva o versículo dela.
  await usar(OUTRA.id)
  await page.reload()
  await expect(page.getByRole('blockquote').locator('p').first()).toHaveText(HOJE.texto(OUTRA.id), { timeout: 25_000 })
  await palavra(page, 1).click()
  await palavra(page, 4).click()
  await botao(page, 'Continuar').click()
  await expect(page.getByRole('blockquote')).toHaveText(levada(HOJE.texto(OUTRA.id), 1, 4))
  await respiro(page)
  await botao(page, 'Terminar').click()
  await expect(page.getByRole('link', { name: 'Compartilhar' })).toHaveAttribute('href', `/compartilhar?ref=${HOJE.ref}&versao=${OUTRA.id}&de=fio`)
  await respiro(page)
  await page.getByRole('link', { name: 'Voltar ao Início' }).click()
  await expect(cartao(page).getByRole('blockquote')).toHaveText(levada(HOJE.texto(OUTRA.id), 1, 4))
  await expect(cartao(page).getByRole('link', { name: 'Compartilhar' })).toHaveAttribute('href', `/compartilhar?ref=${HOJE.ref}&versao=${OUTRA.id}&de=inicio`)
})

test('feito em uma versão que saiu do app: continua feito, com o versículo inteiro da principal', async ({ page }) => {
  await abrirFio(page)
  await seguir(page, 'pensar')
  await palavra(page, 1).click()
  await palavra(page, 4).click()
  await expect.poll(async () => (await guardado(page, 'fios'))[0]?.ate).toBe(4)
  await page.evaluate(
    () =>
      new Promise<void>((ok, falha) => {
        const r = indexedDB.open('graoagrao')
        r.onsuccess = () => {
          const t = r.result.transaction('fios', 'readwrite')
          const lista = t.objectStore('fios')
          const p = lista.getAll()
          p.onsuccess = () => p.result.forEach((x) => lista.put({ ...x, passo: 'pronto', versao: 'blivre' }))
          t.onerror = () => falha(t.error)
          t.oncomplete = () => {
            r.result.close()
            ok()
          }
        }
      }),
  )
  await abrirInicio(page)
  await expect(cartao(page).getByText('Feito hoje')).toBeVisible()
  await expect(cartao(page).getByRole('blockquote')).toHaveText(HOJE.texto())
  await cartao(page).getByRole('link', { name: 'Reler' }).click()
  await expect(h1(page, HOJE.noTrecho)).toBeVisible({ timeout: 25_000 })
  await respiro(page)
  await seguir(page, 'pensar')
  await expect(page.locator('mark')).toHaveCount(0)
})

test('escrever guarda uma anotação da passagem', async ({ page }) => {
  await abrirFio(page)
  await seguir(page, 'pensar')
  await botao(page, 'Escrever').click()
  const folha = page.getByRole('dialog', { name: `Anotação em ${HOJE.noTrecho}` })
  await expect(folha.getByText(HOJE.pergunta)).toBeVisible()
  await folha.getByRole('textbox').fill('Uma ideia minha')
  await folha.getByRole('button', { name: 'Guardar' }).click()
  await expect(page.getByRole('region', { name: HOJE.pergunta }).getByText('Uma ideia minha')).toBeVisible()
  await expect(botao(page, 'Mudar o que escrevi')).toBeVisible()
  expect((await guardado(page, 'notas')).map(({ texto }) => texto)).toEqual(['Uma ideia minha'])
})

test('o Desfazer da anotação fica enquanto a pessoa está em Pensar e não cobre os passos seguintes', async ({ page }) => {
  const escrever = async (texto: string) => {
    await botao(page, /^(Escrever|Mudar o que escrevi)$/).click()
    await page.getByRole('dialog').getByRole('textbox').fill(texto)
    await page.getByRole('dialog').getByRole('button', { name: 'Guardar' }).click()
    await expect(desfazer).toBeVisible()
  }
  const desfazer = botao(page, 'Desfazer')
  await abrirFio(page)
  await seguir(page, 'pensar')
  await escrever('Uma ideia minha')
  await desfazer.click()
  await expect.poll(() => guardado(page, 'notas')).toEqual([])
  await escrever('Outra ideia')
  await respiro(page)
  await botao(page, 'Continuar').click()
  await expect(h1(page, 'Um momento para orar')).toBeVisible()
  // Sem demora: sozinho, o aviso some em 8 segundos, e o teste passaria à toa.
  await expect(page.locator('[data-aviso]')).toHaveCount(0, { timeout: 1000 })
  await respiro(page)
  await botao(page, 'Terminar').click()
  await expect(h1(page, 'Leve esta frase com você')).toBeVisible()
  await expect(page.locator('[data-aviso]')).toHaveCount(0)
  expect((await guardado(page, 'notas')).map(({ texto }) => texto)).toEqual(['Outra ideia'])
})

test('abrir o capítulo e voltar', async ({ page }) => {
  await abrirFio(page)
  await page.getByRole('link', { name: 'Abrir o capítulo' }).click()
  await expect(page).toHaveURL(new RegExp(`${HOJE.leitura.replace('?', '\\?')}&de=fio$`))
  await botao(page, 'Voltar ao versículo de hoje').first().click({ timeout: 25_000 })
  await expect(page).toHaveURL(/\/fio$/)
  await expect(h1(page, HOJE.noTrecho)).toBeVisible()
})

test.describe('quando o dia vira', () => {
  const AMANHA = doDia(new Date(2026, 11, 23))
  const MEIA_NOITE_E_CINCO = new Date('2026-12-23T00:05:00-03:00')
  const olhar = (page: Page) => page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))

  test('quem está no meio termina o mesmo fio, e o dia que conta é o dele', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-12-22T23:50:00-03:00'))
    await abrirFio(page)
    await seguir(page, 'orar')
    await page.clock.setFixedTime(MEIA_NOITE_E_CINCO)
    await olhar(page)
    await respiro(page)
    await expect(page.getByRole('blockquote')).toHaveText(HOJE.texto())
    await page.reload()
    await expect(page.getByRole('blockquote')).toHaveText(HOJE.texto(), { timeout: 25_000 })
    await botao(page, 'Terminar').click()
    await expect(h1(page, 'Leve esta frase com você')).toBeVisible()
    await expect.poll(async () => (await guardado(page, 'fios')).map((f) => [f.dia, f.passo])).toEqual([[HOJE.dia, 'pronto']])
    // No Início, o de hoje está por fazer.
    await respiro(page)
    await page.getByRole('link', { name: 'Voltar ao Início' }).click()
    await expect(cartao(page).getByRole('blockquote')).toHaveText(AMANHA.texto())
    await cartao(page).getByRole('link', { name: /Ler, pensar e orar/ }).click()
    await expect(h1(page, AMANHA.noTrecho)).toBeVisible({ timeout: 25_000 })
  })

  test('quem deixou o app aberto a noite toda encontra o de hoje', async ({ page }) => {
    await abrirFio(page)
    await seguir(page, 'pensar')
    await page.clock.setFixedTime(new Date('2026-12-23T07:00:00-03:00'))
    await olhar(page)
    await expect(h1(page, AMANHA.noTrecho)).toBeVisible()
    await page.goto('/')
    await expect(cartao(page).getByRole('link', { name: /Ler, pensar e orar/ })).toBeVisible({ timeout: 25_000 })
  })
})

test('dois toques seguidos não pulam um passo', async ({ page }) => {
  await abrirFio(page)
  await respiro(page)
  const { x, y, width, height } = (await botao(page, 'Continuar').boundingBox())!
  await page.mouse.dblclick(x + width / 2, y + height / 2)
  await respiro(page)
  await expect(passo(page)).toHaveText('Pensar')
})

test('sem o texto no aparelho e sem internet, explica e tenta de novo', async ({ page }) => {
  await page.route('**/biblia/**', (r) => r.abort())
  await page.goto('/fio')
  await expect(h1(page, 'O texto de hoje ainda não chegou')).toBeVisible({ timeout: 25_000 })
  await expect(page.getByRole('link', { name: 'Sair' })).toBeVisible()
  await page.unroute('**/biblia/**')
  await botao(page, 'Tentar de novo').click()
  await expect(h1(page, HOJE.noTrecho)).toBeVisible()
})

test('a versão da pessoa não abre: dá para ler na principal', async ({ page }) => {
  await page.addInitScript((versao) => localStorage.getItem('graoagrao.ajustes') ?? localStorage.setItem('graoagrao.ajustes', JSON.stringify({ versao })), OUTRA.id)
  await page.route(livrosDa(OUTRA.id), (r) => r.abort())
  await page.goto('/fio')
  await expect(page.getByRole('main').getByRole('alert')).toContainText('a internet não respondeu', { timeout: 25_000 })
  await botao(page, `Ler na ${infoVersao(BASE).curto}`).click()
  await expect(h1(page, HOJE.noTrecho)).toBeVisible({ timeout: 25_000 })
  await expect(page.getByText(`Texto da ${infoVersao(BASE).nome}.`)).toBeVisible()
})

for (const [nome, estragar] of Object.entries({
  'nunca responde': () => {
    IDBFactory.prototype.open = () => new EventTarget() as IDBOpenDBRequest
  },
  'não existe': () => Object.defineProperty(window, 'indexedDB', { value: undefined }),
}))
  test(`com um banco que ${nome}, dá para ir até o fim`, async ({ page }) => {
    test.setTimeout(60_000)
    await page.addInitScript(estragar)
    await abrirFio(page)
    await seguir(page, 'fim')
    await page.goto('/')
    await expect(cartao(page).getByRole('link', { name: /Ler, pensar e orar/ })).toBeVisible({ timeout: 25_000 })
  })

test('ouvir lê a passagem, marca o versículo da vez e para ao seguir', async ({ page }) => {
  await page.addInitScript(() => {
    type Fala = { text: string; onstart?: () => void; onend?: () => void }
    const w = window as unknown as { falas: string[]; atual: Fala | null }
    w.falas = []
    w.atual = null
    const voz = { name: 'Brasil', lang: 'pt-BR', localService: true }
    Object.defineProperty(window, 'SpeechSynthesisUtterance', {
      value: class {
        constructor(readonly text: string) {}
      },
    })
    Object.defineProperty(window, 'speechSynthesis', {
      value: {
        getVoices: () => [voz],
        addEventListener() {},
        removeEventListener() {},
        speaking: false,
        pending: false,
        speak(u: Fala) {
          w.falas.push(u.text)
          w.atual = u
          setTimeout(() => u.onstart?.())
        },
        cancel: () => (w.atual = null),
        resume() {},
        pause() {},
      },
    })
  })
  await abrirFio(page)
  await botao(page, 'Ouvir').click()
  const { l, c, vs } = lerTrecho(HOJE.trecho)!
  const falas = () => page.evaluate(() => (window as unknown as { falas: string[] }).falas)
  const terminarFala = () =>
    page.evaluate(() => {
      const w = window as unknown as { atual: { onend?: () => void } | null }
      const u = w.atual
      w.atual = null
      u?.onend?.()
    })
  // O versículo comprido vai em pedaços, uma frase de cada vez, e continua marcado até o último.
  const inteiro = versiculo(l, c, vs[0])
  await expect.poll(async () => (await falas())[0]).toBeTruthy()
  for (let n = 1; ; n++) {
    await expect.poll(async () => (await falas()).length).toBe(n)
    await expect(page.locator('[data-realce="true"]')).toHaveAttribute('data-v', String(vs[0]))
    const dito = (await falas()).join(' ')
    expect(inteiro.startsWith(dito), dito).toBe(true)
    await terminarFala()
    if (dito === inteiro) break
  }
  await expect(page.locator('[data-realce="true"]')).toHaveAttribute('data-v', String(vs[1]))
  await respiro(page)
  await botao(page, 'Pausar').click()
  await expect(botao(page, /^Ouvir/)).toBeVisible()
  await respiro(page)
  const antes = (await falas()).length
  await botao(page, 'Continuar').click()
  await expect(passo(page)).toHaveText('Pensar')
  expect(await page.evaluate(() => (window as unknown as { atual: unknown }).atual)).toBeNull()
  expect((await falas()).length).toBe(antes)
})

test('o que são as listras: aparece nas três primeiras visitas e, depois, ao tocar no pano', async ({ page }) => {
  const legenda = cartao(page).getByText('Cada listra é uma palavra do versículo.')
  for (let i = 0; i < 3; i++) {
    await abrirInicio(page)
    await expect(legenda, `visita ${i + 1}`).toBeVisible()
  }
  await abrirInicio(page)
  await expect(legenda).toBeHidden()
  const pano = cartao(page).getByRole('button', { name: 'O que são as listras' })
  await pano.click()
  await expect(legenda).toBeVisible()
  await expect(pano).toHaveAttribute('aria-expanded', 'true')
  await pano.click()
  await expect(legenda).toBeHidden()
})

/* ---------- em toda tela e em todo tema ---------- */

const TELAS = [
  { width: 390, height: 844, tema: 'claro' },
  { width: 390, height: 844, tema: 'escuro' },
  { width: 320, height: 568, tema: 'claro' },
  { width: 844, height: 390, tema: 'escuro' },
  { width: 1280, height: 800, tema: 'claro' },
  { width: 195, height: 422, tema: 'claro' },
]
/** Com menos de 44 px não dá para acertar com o dedo. A lista das partes é do teclado. */
const pequenos = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('main a, main button')]
      .filter((e) => e.checkVisibility({ visibilityProperty: true }) && !e.closest('.so'))
      .map((e) => [e.textContent || e.getAttribute('aria-label'), e.getBoundingClientRect()] as const)
      .filter(([, r]) => r.width < 44 || r.height < 44)
      .map(([nome, r]) => `${nome} ${Math.round(r.width)}x${Math.round(r.height)}`),
  )
/** O versículo mais comprido do ano é o que mais aperta. */
const COMPRIDO = PASSAGENS.reduce((a, b) => {
  const conta = (p: Passagem) => {
    const { l, c, v } = lerCodigo(p.ref) as { l: string; c: number; v: number }
    return versiculo(l, c, v).length
  }
  return conta(b) > conta(a) ? b : a
})
const DIA_COMPRIDO = Array.from({ length: PASSAGENS.length }, (_, i) => new Date(2027, 0, 1 + i, 9)).find((d) => doDia(d).ref === COMPRIDO.ref)!

for (const { width, height, tema } of TELAS)
  for (const [qual, quando] of [
    ['de hoje', NOVE_DA_MANHA],
    ['mais comprido', DIA_COMPRIDO],
  ] as const)
    test(`cabe e é acessível em ${width}x${height}, tema ${tema}, com o versículo ${qual}`, async ({ page }) => {
      test.setTimeout(120_000)
      await page.setViewportSize({ width, height })
      await page.clock.setFixedTime(quando)
      await page.addInitScript((tema) => localStorage.setItem('graoagrao.ajustes', JSON.stringify({ tema, animacoes: 'reduzir' })), tema)
      const erros: string[] = []
      page.on('pageerror', (e) => erros.push(e.message))
      const conferir = async (onde: string) => {
        await respiro(page)
        await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
        await semSobraDeLado(page)
        expect(await pequenos(page), onde).toEqual([])
        expect((await new AxeBuilder({ page }).exclude('nextjs-portal').analyze()).violations, onde).toEqual([])
        // Com "Reduzir animações", nada se mexe.
        expect(await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running' && !(a.effect as KeyframeEffect).target?.closest('nextjs-portal')).length), onde).toBe(0)
      }
      await abrirInicio(page)
      await semSobraDeLado(page)
      await page.goto('/fio')
      await expect(page.locator('[data-v]').first()).toBeVisible({ timeout: 25_000 })
      await conferir('ler')
      // Na tela mais estreita, o texto da Bíblia é separado em sílabas.
      if (width >= 300) await palavrasInteiras(page)
      await botao(page, 'Continuar').click()
      await expect(passo(page)).toHaveText('Pensar')
      await conferir('pensar')
      const n = await page.locator('[data-p]').count()
      await palavra(page, 1).click()
      await palavra(page, n - 2).click()
      await conferir('pensar, com a parte escolhida')
      await botao(page, 'Continuar').click()
      await expect(h1(page, 'Um momento para orar')).toBeVisible()
      await conferir('orar')
      await botao(page, 'Terminar').click()
      await expect(h1(page, 'Leve esta frase com você')).toBeVisible()
      await conferir('fim')
      if (width >= 300) await palavrasInteiras(page)
      await page.getByRole('link', { name: 'Voltar ao Início' }).click()
      await expect(cartao(page).getByText('Feito hoje')).toBeVisible({ timeout: 25_000 })
      await semSobraDeLado(page)
      expect((await new AxeBuilder({ page }).include('section[aria-labelledby="dia"]').analyze()).violations).toEqual([])
      expect(erros).toEqual([])
    })
