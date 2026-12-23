import { readFileSync } from 'node:fs'
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { comSemente, embaralhar } from '../../src/nucleo/acaso'
import { ler, montarCruzada, type Montada, type Posta } from '../../src/nucleo/cruzada'
import { naGrade, type Pista } from '../../src/nucleo/jogos'
import { lerTrecho, nomeTrecho } from '../../src/nucleo/trecho'
import { palavrasInteiras, semSobraDeLado } from './palavras'

const PISTAS = JSON.parse(readFileSync('conteudo/jogos/pistas.json', 'utf8')) as Pista[]
const pistaDe = (palavra: string) => PISTAS.find((x) => x.palavra === palavra)!
const comMaiuscula = (s: string) => s[0].toLocaleUpperCase('pt-BR') + s.slice(1)
const CHAVE = 'graoagrao.cruzada'

const teclado = (page: Page) => page.getByRole('group', { name: 'Teclado' })
const tecla = (page: Page, x: string) => teclado(page).getByRole('button', { name: x, exact: true })
const umaLetra = (page: Page) => teclado(page).getByRole('button', { name: /^Uma letra/ })
const casa = (page: Page, k: number) => page.locator(`[data-k="${k}"]`)
const campo = (page: Page, n: number) => page.locator(`input[data-n="${n}"]`)
const falou = (page: Page) => page.getByRole('main').getByRole('status').last()
const resposta = (page: Page) => page.getByRole('group', { name: 'Resposta' })
const prontas = (page: Page, n: number) => expect(page.getByRole('banner').or(page.getByRole('main'))).toContainText(`${n} de 7`)
const respiro = (page: Page) => page.waitForTimeout(400)

interface NaAba {
  postas: Posta[]
  letras: Record<number, string>
  dicas: string[]
  etapa: string
}
const naAba = (page: Page) => page.evaluate((k) => JSON.parse(sessionStorage.getItem(k)!) as NaAba, CHAVE)
async function abrir(page: Page): Promise<Montada> {
  await page.goto('/cruzadinha')
  await expect(casa(page, 0).or(page.locator('[data-k]')).first()).toBeVisible({ timeout: 25_000 })
  await expect.poll(() => page.evaluate((k) => sessionStorage.getItem(k), CHAVE)).toBeTruthy()
  return ler((await naAba(page)).postas)
}
const letra = (m: Montada, k: number) => m.casas.get(k)!.letra
const outraLetra = (x: string) => (x === 'W' ? 'K' : 'W')
/** Escolhe a palavra pela lista e escreve o que falta pelo teclado de verdade. */
async function escrever(page: Page, m: Montada, n: number) {
  await page.locator('li').filter({ has: campo(page, n) }).locator('button').click()
  const { letras } = await naAba(page)
  for (const k of m.palavras[n].casas) if (letras[k] !== letra(m, k)) await page.keyboard.press(letra(m, k))
}
async function completar(page: Page, m: Montada, menos: number[] = []) {
  for (let n = 0; n < m.palavras.length; n++) if (!menos.includes(n)) await escrever(page, m, n)
}
const partidas = (page: Page) =>
  page.evaluate(async () => {
    const pedido = indexedDB.open('graoagrao')
    await new Promise((ok) => (pedido.onsuccess = ok))
    const r = pedido.result.transaction('partidas').objectStore('partidas').getAll()
    await new Promise((ok) => (r.onsuccess = ok))
    pedido.result.close()
    // As missões do dia entram na mesma tabela e têm os próprios testes.
    return (r.result as { jogo: string; pontos: number; certas: number; total: number }[]).filter((x) => x.jogo !== 'missao').map(({ jogo, pontos, certas, total }) => ({ jogo, pontos, certas, total }))
  })
const calmo = (page: Page) => page.emulateMedia({ reducedMotion: 'reduce' })

test('do começo ao fim: cada palavra trava, o resultado leva à leitura e a partida vale uma vez', async ({ page }) => {
  test.setTimeout(60_000)
  await calmo(page)
  const m = await abrir(page)
  await expect(page.getByRole('heading', { level: 1, name: 'Cruzadinha' })).toBeFocused()
  await prontas(page, 0)
  // A primeira palavra pelas teclas da tela, com letra dobrada e tudo.
  for (const k of m.palavras[0].casas) await tecla(page, letra(m, k)).click()
  await prontas(page, 1)
  await expect(falou(page)).toContainText(`Isso! ${comMaiuscula(m.palavras[0].palavra)}. Faltam 6 palavras.`)
  // Travou: tocar nela e escrever por cima não muda nada.
  await casa(page, m.palavras[0].casas.find((k) => m.casas.get(k)!.empe === undefined)!).click()
  const antes = (await naAba(page)).letras
  await page.keyboard.press('Backspace')
  await page.keyboard.press('W')
  await expect(page.getByText('Esta palavra já está certa.').first()).toBeVisible()
  await umaLetra(page).click()
  const depois = await naAba(page)
  expect([depois.letras, depois.dicas]).toEqual([antes, []])
  await completar(page, m)
  await expect(resposta(page)).toContainText('Isso! As 7 palavras estão no lugar.')
  await expect(resposta(page)).toBeFocused()
  await expect(teclado(page)).toHaveCount(0)
  await expect.poll(() => partidas(page)).toEqual([{ jogo: 'cruzada', pontos: 35, certas: 7, total: 7 }])
  await respiro(page)
  await page.getByRole('button', { name: 'Ver resultado' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Cruzadinha completa' })).toBeVisible()
  await expect(page.getByText('Você ganhou 35 pontos. As 7 palavras saíram sem ajuda.')).toBeVisible()
  for (const { palavra } of m.palavras) {
    const { pista, ref } = pistaDe(palavra)
    const item = page.getByRole('link', { name: new RegExp(`Ler ${nomeTrecho(lerTrecho(ref)!)}`) }).filter({ hasText: pista })
    await expect(item).toContainText(comMaiuscula(palavra))
  }
  // Ler uma delas e voltar, e recarregar: o mesmo resultado, sem contar de novo.
  await page.getByRole('link', { name: new RegExp(`Ler ${nomeTrecho(lerTrecho(pistaDe(m.palavras[0].palavra).ref)!)}`) }).first().click()
  await page.getByRole('button', { name: 'Voltar ao jogo' }).click()
  await expect(page.getByText(/Você ganhou 35 pontos/)).toBeVisible()
  await page.reload()
  await expect(page.getByText(/Você ganhou 35 pontos/)).toBeVisible()
  await respiro(page)
  await page.getByRole('button', { name: 'Outra cruzadinha' }).click()
  await expect(page.locator('[data-k]').first()).toBeVisible()
  await prontas(page, 0)
  // As que acabaram de sair não voltam logo.
  const segunda = (await naAba(page)).postas.map((w) => w.palavra)
  expect(segunda.filter((w) => m.palavras.some((x) => x.palavra === w))).toEqual([])
  expect(await partidas(page)).toHaveLength(1)
})

test('tocar escolhe a palavra, tocar de novo troca a direção, e a pista acompanha', async ({ page }) => {
  const m = await abrir(page)
  const painel = page.locator('p', { has: page.locator('b', { hasText: /^\d+ (horizontal|vertical), \d+ letras/ }) })
  const [cruz, c] = [...m.casas].find(([, x]) => x.deitada !== undefined && x.empe !== undefined)!
  const mostra = async (n: number) => {
    const w = m.palavras[n]
    await expect(painel).toHaveText(`${w.numero} ${w.deitada ? 'horizontal' : 'vertical'}, ${w.casas.length} letras${pistaDe(w.palavra).pista}`)
    expect(new Set(await page.locator('[data-da-palavra="true"]').evaluateAll((l) => l.map((e) => Number((e as HTMLElement).dataset.k))))).toEqual(new Set(w.casas))
  }
  const so = m.palavras[c.deitada!].casas.find((k) => m.casas.get(k)!.empe === undefined)!
  await casa(page, so).click()
  await mostra(c.deitada!)
  // Só passa uma palavra por ali: tocar de novo não muda.
  await casa(page, so).click()
  await mostra(c.deitada!)
  await casa(page, cruz).click()
  await mostra(c.deitada!)
  await casa(page, cruz).click()
  await mostra(c.empe!)
  // Dois toques rápidos são dois toques: vai e volta.
  await casa(page, cruz).dblclick()
  await mostra(c.empe!)
  await expect(casa(page, cruz)).toHaveAttribute('data-aqui', 'true')
  // Anterior e próxima dão a volta por todas.
  const vistas = new Set<string>()
  for (let i = 0; i < 7; i++) {
    await page.getByRole('button', { name: 'Próxima pista' }).click()
    vistas.add(await painel.innerText())
  }
  expect(vistas.size).toBe(7)
  await mostra(c.empe!)
  await page.getByRole('button', { name: 'Pista anterior' }).click()
  await mostra((c.empe! + 6) % 7)
  // Pela lista, também.
  await page.getByText(pistaDe(m.palavras[6].palavra).pista).last().click()
  await mostra(6)
})

test('escrever anda pela palavra, apagar volta, as setas passeiam, e nada abre o teclado do celular', async ({ page }) => {
  const m = await abrir(page)
  const [a, b, c] = m.palavras[0].casas
  const x = outraLetra(letra(m, a))
  await tecla(page, x).click()
  await expect(casa(page, a)).toContainText(x)
  await expect(casa(page, b)).toHaveAttribute('data-aqui', 'true')
  await tecla(page, x).click()
  await expect(casa(page, c)).toHaveAttribute('data-aqui', 'true')
  await teclado(page).getByRole('button', { name: 'Apagar' }).click()
  await expect(casa(page, b)).not.toContainText(x)
  await expect(casa(page, b)).toHaveAttribute('data-aqui', 'true')
  await page.keyboard.press('ArrowLeft')
  await expect(casa(page, a)).toHaveAttribute('data-aqui', 'true')
  // Escrever em cima troca a letra. O acento não conta.
  const y = x === 'W' ? 'á' : 'ç'
  await page.evaluate((key) => document.body.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true })), y)
  await expect(casa(page, a)).toContainText(naGrade(y))
  expect(await page.evaluate(() => document.activeElement?.tagName)).not.toBe('INPUT')
  await page.locator('li').filter({ has: campo(page, 3) }).locator('button').click()
  expect(await page.evaluate(() => document.activeElement?.tagName)).not.toBe('INPUT')
  // Enter vai para a próxima pista.
  await page.keyboard.press('Enter')
  await expect(casa(page, m.palavras[4].casas[0])).toHaveAttribute('data-da-palavra', 'true')
})

test('uma letra: mostra a certa, avisa que a palavra vale 2 e conta assim no fim', async ({ page }) => {
  test.setTimeout(60_000)
  await calmo(page)
  const m = await abrir(page)
  const [a, b] = m.palavras[0].casas
  await tecla(page, letra(m, a)).click()
  await umaLetra(page).click()
  await expect(casa(page, b)).toContainText(letra(m, b))
  await expect(falou(page)).toContainText(`Entrou a letra ${letra(m, b)}. Esta palavra vale 2 pontos.`)
  await expect(page.locator('b', { hasText: 'vale 2 pontos' })).toBeVisible()
  await expect(umaLetra(page)).toHaveAccessibleName('Uma letra. A palavra já vale 2 pontos.')
  // A letra que o app deu não se apaga.
  await casa(page, b).click()
  await page.keyboard.press(outraLetra(letra(m, b)))
  await expect(casa(page, b)).toContainText(letra(m, b))
  // O que se escreve em cima dela vai para a casa seguinte.
  await page.keyboard.press('Backspace')
  // Mais uma na mesma palavra não custa mais.
  await respiro(page)
  await umaLetra(page).click()
  expect((await naAba(page)).dicas).toEqual([m.palavras[0].palavra])
  await completar(page, m)
  await expect.poll(() => partidas(page)).toEqual([{ jogo: 'cruzada', pontos: 32, certas: 6, total: 7 }])
  await respiro(page)
  await page.getByRole('button', { name: 'Ver resultado' }).click()
  await expect(page.getByText('Você ganhou 32 pontos. 6 palavras saíram sem ajuda.')).toBeVisible()
})

test('tudo preenchido e algo não bate: diz com calma quantas faltam', async ({ page }) => {
  const m = await abrir(page)
  const n = 6
  await completar(page, m, [n])
  await prontas(page, 6)
  const faltam = m.palavras[n].casas.filter((k) => m.casas.get(k)!.deitada === undefined || m.casas.get(k)!.empe === undefined)
  await casa(page, faltam[0]).click()
  for (const k of faltam) await page.keyboard.press(outraLetra(letra(m, k)))
  await expect(page.getByText('Tudo preenchido. Falta acertar 1 palavra.').first()).toBeVisible()
  await expect(falou(page)).toHaveText('Tudo preenchido. Falta acertar 1 palavra.')
  await expect(resposta(page)).toHaveCount(0)
  await casa(page, faltam[0]).click()
  for (const k of faltam) await page.keyboard.press(letra(m, k))
  await expect(resposta(page)).toBeVisible()
})

test('por texto: cada pista é um campo, com número, direção, tamanho e o que já tem', async ({ page }) => {
  test.setTimeout(60_000)
  await calmo(page)
  const m = await abrir(page)
  const w = m.palavras[0]
  const { pista } = pistaDe(w.palavra)
  const nome = `${w.numero} ${w.deitada ? 'horizontal' : 'vertical'}, ${w.casas.length} letras. ${pista}`
  const c = page.getByRole('textbox', { name: nome })
  await expect(c).toHaveAccessibleDescription('Ainda sem letras.')
  expect(await page.getByRole('textbox').count()).toBe(7)
  await c.focus()
  await page.keyboard.type('w')
  await expect(c).toHaveAccessibleDescription(`Já tem: W, ${w.casas.slice(1).map(() => 'vazia').join(', ')}.`)
  await page.keyboard.press('Backspace')
  await expect(c).toHaveAccessibleDescription('Ainda sem letras.')
  // Com acento, minúscula ou maiúscula, tanto faz.
  await page.keyboard.insertText(w.palavra)
  await expect(page.getByRole('textbox', { name: nome.replace(' letras.', ' letras, certa.') })).toHaveValue(naGrade(w.palavra))
  await expect(falou(page)).toContainText(`Isso! ${comMaiuscula(w.palavra)}. Faltam 6 palavras.`)
  await page.keyboard.press('Enter')
  await expect(campo(page, 1)).toBeFocused()
  // Quem escreve errado ouve que não bate, e pode trocar.
  await page.keyboard.type('w'.repeat(m.palavras[1].casas.length))
  await expect(falou(page)).toContainText('Ainda não bate com a pista.')
  for (let n = 1; n < 7; n++) {
    await campo(page, n).focus()
    await page.keyboard.press('ControlOrMeta+a')
    await page.keyboard.insertText(m.palavras[n].palavra)
  }
  await expect(resposta(page)).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { level: 1, name: 'Cruzadinha completa' })).toBeVisible()
})

test('o foco do teclado aparece na pista, acima do painel', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 700 })
  await abrir(page)
  for (const n of [0, 3, 6]) {
    await campo(page, n).focus()
    await page.keyboard.press('Shift')
    const item = page.locator('li').filter({ has: campo(page, n) })
    expect(await item.evaluate((e) => getComputedStyle(e).outlineStyle)).toBe('solid')
    const b = (await item.boundingBox())!
    const topo = (await page.getByRole('button', { name: 'Próxima pista' }).boundingBox())!.y
    expect(b.y + b.height, String(n)).toBeLessThanOrEqual(topo)
  }
})

test('recarregar, ir para outra tela e voltar mantém a partida no meio', async ({ page }) => {
  const m = await abrir(page)
  await escrever(page, m, 0)
  await page.keyboard.press('W')
  const antes = await naAba(page)
  await page.reload()
  await prontas(page, 1)
  expect(await naAba(page)).toEqual(antes)
  await page.goto('/jogar')
  await page.goto('/cruzadinha')
  await prontas(page, 1)
  expect((await naAba(page)).letras).toEqual(antes.letras)
})

test('quem sai do resultado encontra outra cruzadinha ao voltar', async ({ page }) => {
  test.setTimeout(60_000)
  await calmo(page)
  const m = await abrir(page)
  await completar(page, m)
  await respiro(page)
  await page.getByRole('button', { name: 'Ver resultado' }).click()
  await respiro(page)
  await page.getByRole('link', { name: 'Escolher outro jogo' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'O que vamos jogar hoje?' })).toBeVisible()
  await expect.poll(() => page.evaluate((k) => sessionStorage.getItem(k), CHAVE)).toBeNull()
  await page.goBack()
  await expect(page.locator('[data-k]').first()).toBeVisible()
  await prontas(page, 0)
  expect(await partidas(page)).toHaveLength(1)
})

test('partida estragada na aba: começa outra', async ({ page }) => {
  await page.addInitScript((k) => {
    if (sessionStorage.getItem('semeado')) return
    sessionStorage.setItem('semeado', '1')
    sessionStorage.setItem(k, '{"em":1,"postas":[{"palavra":"ninguém","l":0,"c":0,"deitada":true}],"letras":{},"reveladas":[],"dicas":[],"etapa":"jogo"}')
  }, CHAVE)
  await page.goto('/cruzadinha')
  await expect(page.locator('[data-k]').first()).toBeVisible({ timeout: 25_000 })
  await prontas(page, 0)
})

test('se o aparelho não guarda, joga do mesmo jeito e a tela avisa no fim', async ({ page }) => {
  await calmo(page)
  await page.addInitScript(() => {
    const nao = () => {
      throw new DOMException('bloqueado', 'SecurityError')
    }
    IDBFactory.prototype.open = nao
    Storage.prototype.setItem = nao
  })
  await page.goto('/cruzadinha')
  await expect(page.locator('[data-k]').first()).toBeVisible({ timeout: 25_000 })
  // Sem a aba para consultar, a ajuda resolve a grade inteira.
  for (let i = 0; i < 80 && (await teclado(page).count()); i++) {
    await umaLetra(page).click({ timeout: 2000 }).catch(() => {})
    await page.waitForTimeout(360)
  }
  await page.getByRole('button', { name: 'Ver resultado' }).click()
  await expect(page.getByText(/Você ganhou \d+ pontos/)).toBeVisible()
  await expect(page.getByText('Este aparelho não deixou guardar os pontos desta partida.')).toBeVisible()
})

/** Entre muitas grades possíveis, a mais larga, a mais alta e a que, sendo alta, tem menos colunas. */
function extremas(): Posta[][] {
  const todas = Array.from({ length: 200 }, (_, s) => montarCruzada(embaralhar(PISTAS, comSemente(s)), s)).map((postas) => ({ postas, ...ler(postas) }))
  const maior = (nota: (x: (typeof todas)[number]) => number) => todas.reduce((a, b) => (nota(b) > nota(a) ? b : a)).postas
  return [maior((x) => x.colunas * 100 - x.linhas), maior((x) => x.linhas * 100 + x.colunas), maior((x) => x.linhas * 100 - x.colunas)]
}

for (const [width, height] of [[390, 844], [375, 667], [320, 568], [844, 390], [1280, 800]] as const)
  test(`cabe em ${width}x${height}: a grade inteira, a pista e as letras juntas, sem rolar`, async ({ page }) => {
    test.setTimeout(60_000)
    await calmo(page)
    await page.setViewportSize({ width, height })
    // As mais altas e as mais estreitas pedem mais espaço para baixo; as mais largas, para o lado.
    await page.goto('/cruzadinha')
    for (const postas of extremas()) {
      await page.evaluate(([k, v]) => sessionStorage.setItem(k, v), [CHAVE, JSON.stringify({ em: 1, postas, letras: {}, reveladas: [], dicas: [], etapa: 'jogo' })] as const)
      await abrir(page)
      expect((await naAba(page)).postas).toEqual(postas)
      await palavrasInteiras(page)
      const casas = await page.locator('[data-k]').evaluateAll((l) => l.map((e) => e.getBoundingClientRect()).map(({ left, right, top, bottom, width: w }) => ({ left, right, top, bottom, w })))
      const painel = (await page.getByRole('button', { name: 'Próxima pista' }).boundingBox())!
      const aoLado = width >= 844
      for (const c of casas) {
        expect(c.left).toBeGreaterThanOrEqual(0)
        expect(c.right).toBeLessThanOrEqual(aoLado ? painel.x : width)
        expect(c.bottom).toBeLessThanOrEqual(aoLado ? height : painel.y)
        expect(c.w).toBeGreaterThanOrEqual(30)
      }
      for (const x of [tecla(page, 'Q'), tecla(page, 'M'), umaLetra(page), page.getByRole('button', { name: 'Pista anterior' })]) {
        const b = (await x.boundingBox())!
        expect(b.height).toBeGreaterThanOrEqual(44)
        expect(b.y + b.height).toBeLessThanOrEqual(height + 1)
      }
    }
  })

test('com a letra a 200%, nada sai da tela', async ({ page }) => {
  await page.setViewportSize({ width: 195, height: 422 })
  await calmo(page)
  const m = await abrir(page)
  await palavrasInteiras(page)
  await completar(page, m)
  await respiro(page)
  await page.getByRole('button', { name: 'Ver resultado' }).click()
  await expect(page.getByText(/Você ganhou/)).toBeVisible()
  await semSobraDeLado(page)
})

test('com "Reduzir animações", nada se move', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('graoagrao.ajustes', '{"animacoes":"reduzir"}'))
  const m = await abrir(page)
  await escrever(page, m, 0)
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0)
})

for (const tema of ['light', 'dark'] as const)
  test(`acessível e sem erros no tema ${tema}`, async ({ page }) => {
    test.setTimeout(90_000)
    const erros: string[] = []
    page.on('pageerror', (e) => erros.push(String(e)))
    await page.emulateMedia({ colorScheme: tema, reducedMotion: 'reduce' })
    const olhar = async () => {
      await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
      const { violations } = await new AxeBuilder({ page }).exclude('nextjs-portal').analyze()
      expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' ')}`)).toEqual([])
    }
    const m = await abrir(page)
    await olhar()
    await escrever(page, m, 0)
    await umaLetra(page).click()
    await olhar()
    await completar(page, m)
    await expect(resposta(page)).toBeVisible()
    await olhar()
    await respiro(page)
    await page.getByRole('button', { name: 'Ver resultado' }).click()
    await expect(page.getByText(/Você ganhou/)).toBeVisible()
    await olhar()
    expect(erros).toEqual([])
  })
