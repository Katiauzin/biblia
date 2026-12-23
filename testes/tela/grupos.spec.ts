import { readFileSync } from 'node:fs'
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import type { Quadro } from '../../src/nucleo/jogos'
import { palavrasInteiras, semSobraDeLado } from './palavras'

const TODOS = JSON.parse(readFileSync('conteudo/jogos/quadros.json', 'utf8')) as Quadro[]
const NIVEIS = ['facil', 'medio', 'dificil']
const CHAVE = 'graoagrao.grupos'
const itens = (q: Quadro) => q.grupos.flatMap((g) => g.itens)

const mesa = (page: Page) => page.getByRole('group', { name: 'Retalhos' })
const retalho = (page: Page, nome: string) => mesa(page).getByRole('button', { name: nome, exact: true })
const botao = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const prontos = (page: Page) => page.getByRole('list', { name: 'Grupos prontos' }).locator(':scope > li')
const diz = (page: Page) => page.locator('main').getByRole('status')
/** Dois toques seguidos no mesmo lugar contam um só. O teste toca no ritmo de uma pessoa. */
const respiro = (page: Page) => page.waitForTimeout(400)

async function abrir(page: Page) {
  await page.goto('/grupos-de-quatro')
  await expect(mesa(page).getByRole('button').first()).toBeVisible({ timeout: 25_000 })
}
/** O quadro da vez, só pelo que está na tela. */
async function daVez(page: Page) {
  await expect(mesa(page).getByRole('button')).toHaveCount(16)
  const nomes = (await mesa(page).getByRole('button').allTextContents()).sort().join('|')
  const achados = TODOS.filter((q) => itens(q).sort().join('|') === nomes)
  expect(achados).toHaveLength(1)
  return achados[0]
}
async function escolher(page: Page, nomes: readonly string[]) {
  for (const n of nomes) await retalho(page, n).click()
}
async function achar(page: Page, g: Quadro['grupos'][number]) {
  await escolher(page, g.itens)
  await respiro(page)
  await botao(page, 'Conferir').click()
  await expect(prontos(page).filter({ hasText: g.nome })).toHaveCount(1)
  await respiro(page)
}
/** Deixa a aba com um quadro escolhido no meio do jogo. */
const comQuadro = (page: Page, q: Quadro) =>
  page.evaluate(([chave, id, ordem]) => sessionStorage.setItem(chave as string, JSON.stringify({ inicio: Date.now(), id, ordem, escolhidos: [], faixas: [], enganos: [], fim: false })), [CHAVE, q.id, itens(q)] as const)

const noBanco = (page: Page, tabela: string) =>
  page.evaluate(
    (tabela) =>
      new Promise<Record<string, unknown>[]>((ok, falha) => {
        const r = indexedDB.open('graoagrao')
        r.onerror = () => falha(r.error)
        r.onsuccess = () => {
          const t = r.result.transaction(tabela).objectStore(tabela).getAll()
          t.onsuccess = () => {
            r.result.close()
            // As missões do dia entram na mesma tabela e têm os próprios testes.
            ok(t.result.filter((x: { jogo?: string }) => x.jogo !== 'missao'))
          }
        }
      }),
    tabela,
  )
const verVistos = (page: Page, vistos: { item: string; em: number }[]) =>
  page.evaluate(
    (vistos) =>
      new Promise<void>((ok) => {
        const r = indexedDB.open('graoagrao')
        r.onsuccess = () => {
          const t = r.result.transaction('vistos', 'readwrite')
          for (const x of vistos) t.objectStore('vistos').put(x)
          t.oncomplete = () => {
            r.result.close()
            ok()
          }
        }
      }),
    vistos,
  )

test('uma partida inteira sem engano: quatro faixas, 50 pontos, guardada uma vez só', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-22T09:00:00-03:00'))
  await abrir(page)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ache quatro que combinam')
  await expect(diz(page)).toHaveText('Toque em quatro que têm algo em comum.')
  const q = await daVez(page)
  // Quem nunca jogou começa pelo mais fácil que existe.
  expect(q.nivel).toBe(NIVEIS.find((n) => TODOS.some((x) => x.nivel === n)))

  for (const [i, g] of q.grupos.entries()) {
    await escolher(page, g.itens.slice(0, 3))
    await expect(diz(page)).toHaveText('Falta escolher mais uma.')
    await expect(botao(page, 'Conferir')).toHaveAttribute('aria-disabled', 'true')
    await escolher(page, g.itens.slice(3))
    await expect(diz(page)).toHaveText('Já são quatro. Agora é só conferir.')
    await respiro(page)
    await botao(page, 'Conferir').click()
    const faixa = prontos(page).nth(i)
    await expect(faixa.getByRole('button').first()).toHaveAccessibleName(`${g.nome} ${g.itens.join(', ')}`)
    await expect(page.getByText(`${(i + 1) * 10 + (i === 3 ? 10 : 0)} pontos`, { exact: true })).toBeVisible()
    if (i < 3) {
      await expect(diz(page)).toHaveText(`Isso! ${g.nome}. Toque na faixa para saber mais.`)
      await expect(mesa(page).getByRole('button')).toHaveCount(12 - i * 4)
    }
    await respiro(page)
  }
  // Quem sai antes de ver o resultado não perde os pontos.
  await expect(diz(page)).toHaveText('Você achou os quatro grupos.')
  await expect.poll(() => noBanco(page, 'partidas')).toHaveLength(1)
  // Cada faixa tem a sua cor e o seu desenho.
  const panos = await prontos(page).evaluateAll((l) => l.map((e) => [getComputedStyle(e).getPropertyValue('--p'), e.querySelector('pattern path')!.getAttribute('d')]))
  for (const lado of [0, 1]) expect(new Set(panos.map((x) => x[lado])).size).toBe(4)

  await botao(page, 'Ver resultado').click()
  await expect(page.getByRole('heading', { level: 1, name: 'Você achou os quatro grupos' })).toBeFocused()
  await expect(page.getByText('Você ganhou 50 pontos. 10 deles são por não ter nenhum engano.')).toBeVisible()
  for (const g of q.grupos) await expect(page.getByText(`${g.nome}: ${g.itens.join(', ')}`)).toBeVisible()
  await page.reload()
  await expect(page.getByRole('heading', { level: 1, name: 'Você achou os quatro grupos' })).toBeVisible({ timeout: 25_000 })
  const dia = Date.UTC(2026, 11, 22) / 86_400_000
  expect(await noBanco(page, 'partidas')).toEqual([{ jogo: 'grupos', em: expect.any(Number), dia, pontos: 50, certas: 4, total: 4 }])
  expect((await noBanco(page, 'vistos')).map((x) => x.item)).toEqual([`grupos/${q.id}`])

  await respiro(page)
  await botao(page, 'Outro quadro').click()
  await expect(page.getByRole('heading', { level: 1, name: 'Ache quatro que combinam' })).toBeFocused()
  expect((await daVez(page)).id).not.toBe(q.id)
})

test('engano não acaba com o jogo: falta uma, não foi essa, já conferida, e sem os 10 a mais', async ({ page }) => {
  await abrir(page)
  const q = await daVez(page)
  const [a, b, c, d] = q.grupos.map((g) => g.itens)
  const conferir = async () => {
    await respiro(page)
    await botao(page, 'Conferir').click()
  }
  await escolher(page, [...a.slice(0, 3), b[0]])
  // Um quinto toque não entra, e a tela diz por quê.
  await retalho(page, c[0]).click()
  await expect(diz(page)).toHaveText('Já são quatro. Solte uma para trocar.')
  await expect(mesa(page).locator('[aria-pressed="true"]')).toHaveCount(4)
  await conferir()
  await expect(diz(page)).toHaveText('Falta uma. Três destas combinam.')
  await conferir()
  await expect(diz(page)).toHaveText('Estas quatro você já conferiu.')
  // As escolhas ficam: basta trocar uma.
  await escolher(page, [b[0], a[3]])
  await conferir()
  await expect(prontos(page)).toHaveCount(1)

  // Muitos enganos, e o jogo continua igual.
  for (let i = 0; i < 4; i++) {
    await escolher(page, [b[i], b[(i + 1) % 4], c[i], d[i]])
    await conferir()
    await expect(diz(page)).toHaveText('Não foi essa. Tente outra combinação.')
    await respiro(page)
    await botao(page, 'Limpar').click()
    await expect(mesa(page).locator('[aria-pressed="true"]')).toHaveCount(0)
  }
  for (const g of q.grupos.slice(1)) await achar(page, g)
  await botao(page, 'Ver resultado').click()
  await expect(page.getByRole('heading', { level: 1, name: 'Você achou os quatro grupos' })).toBeVisible()
  await expect(page.getByText('Você ganhou 40 pontos.')).toBeVisible()
  await expect(page.getByText('nenhum engano')).toHaveCount(0)
  expect((await noBanco(page, 'partidas')).map((x) => [x.pontos, x.certas])).toEqual([[40, 4]])
})

test('ver um grupo: pergunta antes, mostra o que a pessoa estava montando e não vale pontos', async ({ page }) => {
  await abrir(page)
  const q = await daVez(page)
  await escolher(page, q.grupos[2].itens.slice(0, 2))
  await botao(page, 'Ver um grupo').click()
  await expect(diz(page)).toHaveText('Um grupo aparece pronto. Ele não vale pontos, e o jogo continua.')
  await respiro(page)
  await botao(page, 'Agora não').click()
  await expect(botao(page, 'Ver um grupo')).toBeFocused()
  await expect(prontos(page)).toHaveCount(0)
  await respiro(page)
  await botao(page, 'Ver um grupo').click()
  await expect(botao(page, 'Mostrar o grupo')).toBeFocused()
  await respiro(page)
  await botao(page, 'Mostrar o grupo').click()
  const faixa = prontos(page).first()
  await expect(faixa.getByRole('button').first()).toContainText(q.grupos[2].nome)
  await expect(page.getByText('0 pontos', { exact: true })).toBeVisible()
  await respiro(page)
  await faixa.getByRole('button').first().click()
  await expect(faixa).toContainText('Este grupo foi mostrado e não vale pontos.')
  await faixa.getByRole('button').first().click()
  for (const g of [0, 1, 3]) await achar(page, q.grupos[g])
  await expect(diz(page)).toHaveText('Os quatro grupos estão prontos.')
  await botao(page, 'Ver resultado').click()
  await expect(page.getByRole('heading', { level: 1, name: 'Você achou 3 de 4' })).toBeVisible()
  await expect(page.getByText('Você ganhou 40 pontos.')).toBeVisible()
  expect((await noBanco(page, 'partidas')).map((x) => [x.pontos, x.certas])).toEqual([[40, 3]])
})

test('quem pede para ver todos conhece os quatro, sem pontos e sem bronca', async ({ page }) => {
  await abrir(page)
  await daVez(page)
  for (let i = 1; i <= 4; i++) {
    await botao(page, 'Ver um grupo').click()
    await respiro(page)
    await botao(page, 'Mostrar o grupo').click()
    await expect(prontos(page)).toHaveCount(i)
    await respiro(page)
  }
  await botao(page, 'Ver resultado').click()
  await expect(page.getByRole('heading', { level: 1, name: 'Quatro grupos para conhecer' })).toBeVisible()
  await expect(page.getByText('Vale a pena ler sobre cada um.')).toBeVisible()
})

test('embaralhar troca os lugares e mantém as escolhas; limpar solta todas', async ({ page }) => {
  await abrir(page)
  const q = await daVez(page)
  const ordem = () => mesa(page).getByRole('button').allTextContents()
  await expect(botao(page, 'Limpar')).toHaveAttribute('aria-disabled', 'true')
  await escolher(page, q.grupos[0].itens.slice(0, 2))
  const antes = await ordem()
  await botao(page, 'Embaralhar').click()
  await expect.poll(ordem).not.toEqual(antes)
  expect((await ordem()).sort()).toEqual([...antes].sort())
  await expect(mesa(page).locator('[aria-pressed="true"]')).toHaveCount(2)
  await botao(page, 'Limpar').click()
  await expect(mesa(page).locator('[aria-pressed="true"]')).toHaveCount(0)
  await expect(diz(page)).toHaveText('Toque em quatro que têm algo em comum.')
})

test('a faixa abre a explicação; ir ler e voltar, recarregar ou sair no meio não muda a partida', async ({ page }) => {
  await abrir(page)
  const q = await daVez(page)
  const g = q.grupos[1]
  await achar(page, g)
  const alto = prontos(page).first().getByRole('button').first()
  await expect(alto).toHaveAttribute('aria-expanded', 'false')
  await alto.click()
  await expect(alto).toHaveAttribute('aria-expanded', 'true')
  await expect(page.getByText(g.explicacao)).toBeVisible()
  const ler = page.getByRole('group', { name: 'Ler na Bíblia' }).getByRole('link')
  await expect(ler).toHaveCount(g.refs.length)
  await escolher(page, [q.grupos[0].itens[0]])
  const ordem = await mesa(page).getByRole('button').allTextContents()
  await respiro(page)
  await ler.first().click()
  await expect(page).toHaveURL(new RegExp(`/ler\\?l=${g.refs[0].slice(0, 3)}&.*de=grupos-de-quatro`))
  await page.getByRole('button', { name: 'Voltar ao jogo' }).click()
  const igual = async () => {
    await expect(mesa(page).getByRole('button').first()).toBeVisible({ timeout: 25_000 })
    expect(await mesa(page).getByRole('button').allTextContents()).toEqual(ordem)
    await expect(mesa(page).locator('[aria-pressed="true"]')).toHaveText([q.grupos[0].itens[0]])
    await expect(page.getByText(g.explicacao)).toBeVisible()
    await expect(page.getByText('10 pontos', { exact: true })).toBeVisible()
  }
  await igual()
  await page.reload()
  await igual()
  await respiro(page)
  await page.getByRole('link', { name: 'Sair do jogo' }).click()
  await expect(page).toHaveURL(/\/jogar$/)
  await page.getByRole('link', { name: 'Grupos de quatro' }).click()
  await igual()
  // Ninguém terminou ainda.
  expect(await noBanco(page, 'partidas')).toEqual([])
})

test('quem sai do resultado encontra outro quadro ao voltar', async ({ page }) => {
  await abrir(page)
  const q = await daVez(page)
  for (const g of q.grupos) await achar(page, g)
  await botao(page, 'Ver resultado').click()
  await expect(page.getByRole('heading', { level: 1, name: 'Você achou os quatro grupos' })).toBeVisible()
  // Ir ler e voltar mantém o resultado.
  await respiro(page)
  await page.getByRole('link', { name: /^Ler / }).first().click()
  await page.getByRole('button', { name: 'Voltar ao jogo' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Você achou os quatro grupos' })).toBeVisible()
  await respiro(page)
  await page.getByRole('link', { name: 'Escolher outro jogo' }).click()
  // Na aba Jogar ele aparece também em "Jogar de novo".
  await page.getByRole('region', { name: 'Palavras' }).getByRole('link', { name: 'Grupos de quatro' }).click()
  expect((await daVez(page)).id).not.toBe(q.id)
  expect(await noBanco(page, 'partidas')).toHaveLength(1)
})

test('escolhe o quadro menos visto, do fácil ao difícil', async ({ page }) => {
  await abrir(page)
  const outra = async (vistos: { item: string; em: number }[]) => {
    await verVistos(page, vistos)
    await page.evaluate(() => sessionStorage.clear())
    await page.reload()
    await expect(mesa(page).getByRole('button').first()).toBeVisible({ timeout: 25_000 })
    return daVez(page)
  }
  const como = (l: Quadro[]) => l.map((q, i) => ({ item: `grupos/${q.id}`, em: 1000 + i }))
  const presentes = NIVEIS.filter((n) => TODOS.some((q) => q.nivel === n))
  for (const [i, n] of presentes.entries()) {
    const q = await outra(como(TODOS.filter((x) => presentes.indexOf(x.nivel) < i)))
    expect(q.nivel).toBe(n)
  }
  // Todos vistos: volta o que apareceu há mais tempo.
  expect((await outra(como([...TODOS].reverse()))).id).toBe(TODOS.at(-1)!.id)
})

test('partida estragada na aba: começa outra', async ({ page }) => {
  await page.addInitScript((c) => sessionStorage.setItem(c, '{"id":"nenhum","ordem":["Fulano"],"faixas":[{"g":9}]}'), CHAVE)
  await abrir(page)
  await daVez(page)
})

test('se o aparelho não guarda, joga do mesmo jeito e a tela avisa no fim', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window, 'indexedDB', { value: undefined }))
  await abrir(page)
  for (const g of (await daVez(page)).grupos) await achar(page, g)
  await botao(page, 'Ver resultado').click()
  await expect(page.getByText('Este aparelho não deixou guardar os pontos desta partida.')).toBeVisible()
})

test('dois toques rápidos contam um só', async ({ page }) => {
  await abrir(page)
  const q = await daVez(page)
  await respiro(page)
  await retalho(page, q.grupos[0].itens[0]).dblclick()
  await expect(retalho(page, q.grupos[0].itens[0])).toHaveAttribute('aria-pressed', 'true')
  await escolher(page, q.grupos[0].itens.slice(1))
  await respiro(page)
  await botao(page, 'Conferir').dblclick()
  await expect(prontos(page)).toHaveCount(1)
  await expect(page.getByText('10 pontos', { exact: true })).toBeVisible()
})

test('tudo pelo teclado, com o foco sempre em um lugar que faz sentido', async ({ page }) => {
  await abrir(page)
  const q = await daVez(page)
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(mesa(page).getByRole('button').first()).toBeFocused()
  for (const [i, g] of q.grupos.entries()) {
    for (const x of g.itens) {
      await retalho(page, x).focus()
      await page.keyboard.press(i % 2 ? 'Space' : 'Enter')
      await expect(retalho(page, x)).toHaveAttribute('aria-pressed', 'true')
    }
    await botao(page, 'Conferir').focus()
    await page.keyboard.press('Enter')
    // O foco vai para a faixa nova e, na última, para o botão que segue.
    if (i < 3) await expect(prontos(page).nth(i).getByRole('button').first()).toBeFocused()
  }
  await expect(botao(page, 'Ver resultado')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { level: 1, name: 'Você achou os quatro grupos' })).toBeFocused()
})

test('achar o próximo grupo enquanto a faixa ainda chega não atrapalha nenhuma das duas', async ({ page }) => {
  const erros: string[] = []
  page.on('pageerror', (e) => erros.push(e.message))
  await abrir(page)
  const { grupos } = await daVez(page)
  // Tudo de uma vez só, bem mais rápido que a chegada de uma faixa.
  for (const g of grupos)
    await page.evaluate(async (nomes) => {
      const l = () => [...document.querySelectorAll<HTMLElement>('main button')]
      const quadro = () => new Promise((ok) => requestAnimationFrame(ok))
      for (const n of nomes) {
        l().find((b) => b.dataset.d === n)!.click()
        await quadro()
      }
      l().find((b) => b.textContent === 'Conferir')!.click()
      await quadro()
    }, g.itens)
  await expect(prontos(page)).toHaveCount(4)
  await expect(botao(page, 'Ver resultado')).toBeVisible()
  // As quatro chegam ao fim e ficam inteiras.
  await expect(page.locator('main li[data-nova="true"]')).toHaveCount(0)
  expect(erros).toEqual([])
})

test('com "Reduzir animações", nada se move', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('graoagrao.ajustes', '{"animacoes":"reduzir"}'))
  await abrir(page)
  const parado = async () => expect(await page.evaluate(() => document.getAnimations().length)).toBe(0)
  const q = await daVez(page)
  await botao(page, 'Embaralhar').click()
  await parado()
  const [a, b] = q.grupos.map((g) => g.itens)
  await escolher(page, [...a.slice(0, 3), b[0]])
  await respiro(page)
  await botao(page, 'Conferir').click()
  await expect(diz(page)).toContainText('Falta uma.')
  await parado()
  await escolher(page, [b[0], a[3]])
  await respiro(page)
  await botao(page, 'Conferir').click()
  await expect(prontos(page)).toHaveCount(1)
  await parado()
})

/** Retalhos com a palavra cortada, partida em duas linhas ou para fora da tela, e os que encostam um no outro. */
const cortados = (page: Page) =>
  mesa(page)
    .getByRole('button')
    .evaluateAll((l) => {
      const caixas = l.map((e) => e.getBoundingClientRect())
      return l
        .filter((e, i) => {
          const r = document.createRange()
          r.selectNodeContents(e)
          const [t, c] = [r.getBoundingClientRect(), caixas[i]]
          const partida = r.getClientRects().length > 1 && !e.textContent!.includes(' ')
          return partida || t.left < c.left || t.right > c.right || t.top < c.top || t.bottom > c.bottom || c.left < 0 || c.right > document.documentElement.clientWidth || c.height < 44 || caixas.some((o, j) => j > i && o.left < c.right - 1 && c.left < o.right - 1 && o.top < c.bottom - 1 && c.top < o.bottom - 1)
        })
        .map((e) => e.textContent)
    })

for (const [width, height] of [
  [320, 568],
  [160, 284],
  [195, 422],
])
  test(`em ${width} px, todos os quadros do arquivo cabem sem cortar nem uma letra`, async ({ page }) => {
    test.setTimeout(60_000 + TODOS.length * 4000)
    await page.setViewportSize({ width, height })
    await page.addInitScript(() => localStorage.setItem('graoagrao.ajustes', '{"animacoes":"reduzir"}'))
    await abrir(page)
    const ruins: Record<string, unknown> = {}
    for (const q of TODOS) {
      await comQuadro(page, q)
      await page.reload()
      await expect(retalho(page, q.grupos[0].itens[0])).toBeVisible({ timeout: 25_000 })
      await page.evaluate(() => document.fonts.ready.then(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)))))
      const c = await cortados(page)
      if (c.length) ruins[q.id] = c
      await semSobraDeLado(page)
      // Com as quatro faixas prontas, os nomes dos grupos também cabem.
      await page.evaluate((chave) => {
        const p = JSON.parse(sessionStorage.getItem(chave)!)
        sessionStorage.setItem(chave, JSON.stringify({ ...p, ordem: [], faixas: [0, 1, 2, 3].map((g) => ({ g })), aberta: 0 }))
      }, CHAVE)
      await page.reload()
      await expect(prontos(page)).toHaveCount(4, { timeout: 25_000 })
      await palavrasInteiras(page)
    }
    expect(ruins).toEqual({})
  })

for (const tema of ['claro', 'escuro'])
  test(`acessível, com alvos de bom tamanho e sem rolagem para o lado, tema ${tema}`, async ({ page }) => {
    test.setTimeout(120_000)
    await page.addInitScript((t) => localStorage.setItem('graoagrao.ajustes', JSON.stringify({ tema: t, animacoes: 'reduzir' })), tema)
    await abrir(page)
    const q = await daVez(page)
    const conferir = async () => {
      expect((await new AxeBuilder({ page }).exclude('nextjs-portal').analyze()).violations).toEqual([])
      for (const [width, height] of [
        [320, 568],
        [844, 390],
        [1280, 800],
        [390, 844],
      ]) {
        await page.setViewportSize({ width, height })
        await semSobraDeLado(page)
        expect(await page.locator('main :is(a, button)').evaluateAll((l) => l.filter((e) => e.getClientRects().length && e.getBoundingClientRect().height < 44).map((e) => e.textContent))).toEqual([])
      }
    }
    await escolher(page, q.grupos[0].itens.slice(0, 2))
    await conferir()
    await escolher(page, q.grupos[0].itens.slice(2))
    await respiro(page)
    await botao(page, 'Conferir').click()
    for (const g of q.grupos.slice(1)) await achar(page, g)
    for (let i = 0; i < 4; i++) {
      await prontos(page).nth(i).getByRole('button').first().click()
      await conferir()
    }
    await respiro(page)
    await botao(page, 'Ver resultado').click()
    await conferir()
  })

test('no celular comum, os 16 retalhos e o botão de conferir aparecem sem rolar', async ({ page }) => {
  for (const [width, height] of [
    [390, 844],
    [390, 664],
    [1280, 800],
  ]) {
    await page.setViewportSize({ width, height })
    await abrir(page)
    await expect(botao(page, 'Conferir')).toBeInViewport({ ratio: 1 })
    const topo = (await page.getByRole('contentinfo').or(botao(page, 'Embaralhar')).first().boundingBox())!.y
    const fundo = await mesa(page).getByRole('button').evaluateAll((l) => Math.max(...l.map((e) => e.getBoundingClientRect().bottom)))
    expect(width > 700 || fundo <= topo, `${width}x${height}: ${fundo} e ${topo}`).toBe(true)
  }
})
