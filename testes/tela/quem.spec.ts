import { readFileSync } from 'node:fs'
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import type { Personagem } from '../../src/nucleo/jogos'
import { infoLivro } from '../../src/nucleo/livros'
import { palavrasInteiras, semSobraDeLado, teclaNaChegada } from './palavras'

const TODOS = JSON.parse(readFileSync('conteudo/jogos/personagens.json', 'utf8')) as Personagem[]
const VALE = [10, 8, 6, 4, 2]
/** GEN.21.2-5 vira Gênesis 21:2-5. */
const nomeDaRef = (ref: string) => {
  const [l, c, v] = ref.split('.')
  return `${infoLivro(l)!.singular} ${c}:${v.replaceAll(',', ', ')}`
}

const mais = (page: Page) => page.getByRole('button', { name: /^Mais uma dica/ })
/** O nome inteiro, com o selo ou sem ele: "Arão" também está em "Eleazar, filho de Arão". */
const nome = (page: Page, n: string) => page.getByRole('group', { name: 'Quem é?' }).getByRole('button', { name: new RegExp(`^${n}( Não foi esse)?$`) })
const resposta = (page: Page) => page.getByRole('group', { name: 'Resposta' })
/** As dicas já abertas. */
const abertas = (page: Page) => page.getByRole('list', { name: 'Dicas' }).getByRole('listitem').filter({ hasNotText: 'fechada' })

async function abrir(page: Page) {
  await page.goto('/quem-sou-eu')
  await expect(mais(page)).toBeVisible({ timeout: 25_000 })
}
/** Dois toques seguidos contam um só. O teste toca no ritmo de uma pessoa. */
const respiro = (page: Page) => page.waitForTimeout(400)

/** Descobre o personagem da vez só pelo que está na tela. */
async function daVez(page: Page): Promise<{ q: Personagem; errados: string[] }> {
  const dica = await abertas(page).first().textContent()
  const nomes = (await page.getByRole('group', { name: 'Quem é?' }).getByRole('button').allTextContents()).map((n) => n.replace('Não foi esse', ''))
  const achados = TODOS.filter((q) => dica!.includes(q.dicas[0].texto) && [q.nome, ...q.outros].every((n) => nomes.includes(n)))
  expect(achados).toHaveLength(1)
  return { q: achados[0], errados: nomes.filter((n) => n !== achados[0].nome) }
}
async function descobrir(page: Page) {
  const { q } = await daVez(page)
  await respiro(page)
  await nome(page, q.nome).click()
  await expect(page.getByRole('heading', { level: 1, name: q.nome })).toBeVisible()
  return q
}
async function seguir(page: Page, qual = 'Próximo personagem') {
  await respiro(page)
  await page.getByRole('button', { name: qual }).click()
}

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

test('uma partida inteira: descobre de primeira, com erro e sem descobrir', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-22T09:00:00-03:00'))
  await abrir(page)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Quem sou eu?')
  await expect(page.getByText('Vale 10 pontos', { exact: true })).toBeVisible()
  await expect(abertas(page)).toHaveCount(1)
  await expect(mais(page)).toHaveAccessibleName('Mais uma dica Passa a valer 8 pontos')

  const a = await descobrir(page)
  await expect(resposta(page)).toContainText('Isso! Com 1 dica, você ganhou 10 pontos.')
  await expect(resposta(page)).toContainText(nomeDaRef(a.dicas[4].ref))
  await expect(resposta(page)).toBeFocused()
  await expect(page.getByText(a.resumo)).toBeVisible()
  // As cinco dicas ficam abertas, cada uma com a sua referência.
  for (const d of a.dicas) await expect(page.getByRole('link', { name: `${d.texto} ${nomeDaRef(d.ref)}` })).toHaveAttribute('href', new RegExp(`^/ler\\?l=${d.ref.slice(0, 3)}&.*de=quem-sou-eu`))
  await expect(page.getByRole('img', { name: '1 de 3 respondidas' })).toBeVisible()

  // O segundo: uma dica a mais e um nome errado.
  await seguir(page)
  await expect(page.getByRole('heading', { level: 1, name: 'Quem sou eu?' })).toBeFocused()
  const b = await daVez(page)
  await respiro(page)
  await mais(page).click()
  await expect(page.getByText('Vale 8 pontos', { exact: true })).toBeVisible()
  await respiro(page)
  await nome(page, b.errados[0]).click()
  await expect(nome(page, b.errados[0])).toContainText('Não foi esse')
  await expect(nome(page, b.errados[0])).toHaveAttribute('aria-disabled', 'true')
  await expect(page.getByText('Vale 6 pontos', { exact: true })).toBeVisible()
  await expect(abertas(page)).toHaveCount(3)
  await expect(page.getByRole('status').filter({ hasText: 'Não foi esse. Dica 3' })).toHaveText(`Não foi esse. Dica 3: ${b.q.dicas[2].texto} Vale 6 pontos.`)
  // Tocar de novo no que já saiu não muda nada.
  await respiro(page)
  await nome(page, b.errados[0]).click({ force: true })
  await expect(abertas(page)).toHaveCount(3)
  await nome(page, b.q.nome).click({ timeout: 2000, delay: 400 })
  await expect(resposta(page)).toContainText('Com 3 dicas, você ganhou 6 pontos.')

  // O terceiro: cinco nomes errados, e a resposta aparece com calma.
  await seguir(page)
  const c = await daVez(page)
  for (const [i, n] of c.errados.entries()) {
    await expect(page.getByText(`Vale ${VALE[i]} pontos`, { exact: true })).toBeVisible()
    await respiro(page)
    await nome(page, n).click()
  }
  await expect(page.getByRole('heading', { level: 1, name: c.q.nome })).toBeVisible()
  await expect(resposta(page)).toContainText(`Você escolheu ${c.errados.at(-1)}. Era ${c.q.nome}.`)
  // Quem vai ler e não volta não perde os pontos: a partida já está guardada.
  await expect.poll(() => noBanco(page, 'partidas')).toHaveLength(1)

  await seguir(page, 'Ver resultado')
  await expect(page.getByRole('heading', { level: 1, name: 'Você descobriu 2 de 3' })).toBeFocused()
  await expect(page.getByText('Você ganhou 16 pontos.')).toBeVisible()
  for (const q of [a, b.q, c.q]) {
    await expect(page.getByText(q.nome, { exact: true })).toBeVisible()
    await expect(page.getByRole('link', { name: `Ler ${nomeDaRef(q.dicas[4].ref)}` }).first()).toBeVisible()
  }
  await expect(page.getByText('Ficou para a próxima.')).toHaveCount(1)
  // Recarregar não conta de novo.
  await page.reload()
  await expect(page.getByRole('heading', { level: 1, name: 'Você descobriu 2 de 3' })).toBeVisible({ timeout: 25_000 })
  const dia = Date.UTC(2026, 11, 22) / 86_400_000
  expect(await noBanco(page, 'partidas')).toEqual([{ jogo: 'quem', em: expect.any(Number), dia, pontos: 16, certas: 2, total: 3, poucasDicas: 1 }])
  expect((await noBanco(page, 'vistos')).map((x) => x.item).sort()).toEqual([a, b.q, c.q].map((q) => `quem/${q.id}`).sort())
  expect((await noBanco(page, 'dias')).map((x) => x.dia)).toEqual([dia])

  // Jogar de novo traz três que ainda não apareceram.
  await seguir(page, 'Jogar de novo')
  await expect(page.getByRole('heading', { level: 1, name: 'Quem sou eu?' })).toBeFocused()
  expect([a.id, b.q.id, c.q.id]).not.toContain((await daVez(page)).q.id)
})

test('ir ler e voltar, recarregar ou sair no meio não muda a partida', async ({ page }) => {
  await abrir(page)
  await mais(page).click()
  const { q, errados } = await daVez(page)
  await respiro(page)
  await nome(page, errados[2]).click()
  await expect(abertas(page)).toHaveCount(3)
  const nomes = await page.getByRole('group', { name: 'Quem é?' }).getByRole('button').allTextContents()

  await page.reload()
  await expect(mais(page)).toBeVisible({ timeout: 25_000 })
  await expect(abertas(page)).toHaveCount(3)
  await respiro(page)
  await page.getByRole('link', { name: 'Sair do jogo' }).click()
  await expect(page).toHaveURL(/\/jogar$/)
  await page.getByRole('link', { name: 'Quem sou eu?' }).click()
  await expect(abertas(page)).toHaveCount(3)
  expect(await page.getByRole('group', { name: 'Quem é?' }).getByRole('button').allTextContents()).toEqual(nomes)

  await descobrir(page)
  await respiro(page)
  await resposta(page).getByRole('link', { name: 'Ler na Bíblia' }).click()
  await expect(page).toHaveURL(new RegExp(`/ler\\?l=${q.dicas[4].ref.slice(0, 3)}`))
  await page.getByRole('button', { name: 'Voltar ao jogo' }).click()
  await expect(page.getByRole('heading', { level: 1, name: q.nome })).toBeVisible()
  await expect(resposta(page)).toContainText('Com 3 dicas, você ganhou 6 pontos.')
  // Ninguém terminou a partida ainda.
  expect(await noBanco(page, 'partidas')).toEqual([])
  await seguir(page)
  await expect(page.getByRole('img', { name: '1 de 3 respondidas' })).toBeVisible()
  await expect(abertas(page)).toHaveCount(1)
})

test('quem sai do resultado encontra outra partida ao voltar', async ({ page }) => {
  await abrir(page)
  const quem: string[] = []
  for (let i = 0; i < 3; i++) {
    quem.push((await descobrir(page)).nome)
    await seguir(page, i < 2 ? 'Próximo personagem' : 'Ver resultado')
  }
  await expect(page.getByRole('heading', { level: 1, name: 'Você descobriu os três' })).toBeVisible()
  // Ir ler um deles e voltar mantém o resultado.
  await respiro(page)
  await page.getByRole('link', { name: /^Ler / }).first().click()
  await page.getByRole('button', { name: 'Voltar ao jogo' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Você descobriu os três' })).toBeVisible()
  await respiro(page)
  await page.getByRole('link', { name: 'Escolher outro jogo' }).click()
  await page.getByRole('region', { name: 'Perguntas' }).getByRole('link', { name: 'Quem sou eu?' }).click()
  await expect(mais(page)).toBeVisible()
  expect(quem).not.toContain((await daVez(page)).q.nome)
  expect(await noBanco(page, 'partidas')).toHaveLength(1)
})

test('quem sai do resultado pelo gesto de voltar também encontra outra partida', async ({ page }) => {
  await page.goto('/jogar')
  await page.getByRole('link', { name: 'Quem sou eu?' }).click()
  for (let i = 0; i < 3; i++) {
    await descobrir(page)
    await seguir(page, i < 2 ? 'Próximo personagem' : 'Ver resultado')
  }
  await expect(page.getByRole('heading', { level: 1, name: 'Você descobriu os três' })).toBeVisible()
  await page.goBack()
  await expect(page).toHaveURL(/\/jogar$/)
  await page.getByRole('link', { name: 'Quem sou eu?' }).click()
  await expect(mais(page)).toBeVisible()
  await expect(page.getByRole('img', { name: '0 de 3 respondidas' })).toBeVisible()
  expect(await noBanco(page, 'partidas')).toHaveLength(1)
})

test('a tecla vale desde o instante em que os nomes aparecem', async ({ page }) => {
  await teclaNaChegada(page, 'Quem é?', '3')
  await page.goto('/quem-sou-eu')
  await expect(page.getByRole('group', { name: 'Quem é?' }).getByRole('button', { name: 'Não foi esse' }).or(resposta(page))).toHaveCount(1)
})

test('com a letra a 200%, nenhuma palavra quebra no meio', async ({ page }) => {
  await page.setViewportSize({ width: 195, height: 422 })
  await page.addInitScript(() => localStorage.setItem('graoagrao.ajustes', '{"animacoes":"reduzir"}'))
  // O nome mais comprido e o jogo que o tem entre os outros.
  const maior = (q: Personagem) => Math.max(...[q.nome, ...q.outros].flatMap((n) => n.split(/[ -]/)).map((n) => n.length))
  const tres = [...TODOS].sort((a, b) => maior(b) - maior(a)).slice(0, 2)
  const nomeMaior = [...TODOS].sort((a, b) => Math.max(...b.nome.split(' ').map((n) => n.length)) - Math.max(...a.nome.split(' ').map((n) => n.length))).find((q) => !tres.includes(q))!
  await page.addInitScript(
    (l) => sessionStorage.getItem('graoagrao.quem') || sessionStorage.setItem('graoagrao.quem', JSON.stringify({ inicio: Date.now(), atual: 0, rodadas: l.map((q) => ({ id: q.id, nomes: [q.nome, ...q.outros], abertas: 1, fora: [], fim: false, achou: false })) })),
    [nomeMaior, ...tres],
  )
  await abrir(page)
  for (let i = 0; i < 3; i++) {
    await palavrasInteiras(page)
    await nome(page, [nomeMaior, ...tres][i].outros[0]).click()
    await palavrasInteiras(page)
    await descobrir(page)
    await palavrasInteiras(page)
    await seguir(page, i < 2 ? 'Próximo personagem' : 'Ver resultado')
  }
  await palavrasInteiras(page)
})

test('dois toques rápidos contam um só', async ({ page }) => {
  await abrir(page)
  await respiro(page)
  await mais(page).dblclick()
  await expect(abertas(page)).toHaveCount(2)
  await descobrir(page)
  await respiro(page)
  // O segundo toque cai onde os nomes aparecem.
  const { x, y, width, height } = (await page.getByRole('button', { name: 'Próximo personagem' }).boundingBox())!
  await page.mouse.dblclick(x + width / 2, y + height / 2, { delay: 40 })
  await expect(page.getByText('Vale 10 pontos', { exact: true })).toBeVisible()
  await expect(abertas(page)).toHaveCount(1)
})

test('os nomes não mudam de lugar no celular comum', async ({ page }) => {
  await abrir(page)
  const { q, errados } = await daVez(page)
  const topo = async () => Math.round((await nome(page, q.nome).boundingBox())!.y)
  const antes = await topo()
  for (let i = 0; i < 4; i++) {
    await respiro(page)
    await (i % 2 ? nome(page, errados[i]) : mais(page)).click()
    await page.waitForTimeout(400)
    expect(Math.abs((await topo()) - antes)).toBeLessThanOrEqual(1)
  }
})

for (const animacoes of ['auto', 'reduzir'])
  test(`deitado, com animações em ${animacoes}: depois da resposta, a barra do alto fica inteira ou sai inteira, e dá para seguir`, async ({ page }) => {
    await page.addInitScript((animacoes) => localStorage.setItem('graoagrao.ajustes', JSON.stringify({ animacoes })), animacoes)
    for (const [width, height] of [
      [844, 390],
      [740, 360],
      [667, 375],
    ]) {
      await page.setViewportSize({ width, height })
      await page.goto('/quem-sou-eu')
      await page.evaluate(() => sessionStorage.clear())
      await abrir(page)
      await descobrir(page)
      await page.waitForTimeout(500)
      const { y, height: alto } = (await page.locator('main').getByRole('link').or(page.locator('main').getByRole('button')).first().boundingBox())!
      expect(y >= 0 || y + alto <= 0, `${width}x${height}: a barra vai de ${y} a ${y + alto}`).toBe(true)
      await expect(page.getByRole('button', { name: 'Próximo personagem' })).toBeInViewport({ ratio: 1 })
      await semSobraDeLado(page)
    }
  })

test('a capa em Jogar é pano inteira, sem faixa lisa', async ({ page }) => {
  await page.goto('/jogar')
  const desenho = page.getByRole('link', { name: /Quem sou eu/ }).locator('svg').first()
  await desenho.scrollIntoViewIfNeeded()
  const capa = (await desenho.boundingBox())!
  // Um pedaço de dentro da primeira listra, à esquerda do busto.
  const foto = await page.screenshot({ clip: { x: capa.x + 6, y: capa.y + (capa.width / 166) * 16, width: 40, height: 6 } })
  /** Os fios da trama clareiam e escurecem de um ponto para o vizinho. Em faixa lisa, só as dobras mudam o tom, bem aos poucos. */
  const contraste = await page.evaluate(async (dados) => {
    const img = new Image()
    img.src = `data:image/png;base64,${dados}`
    await img.decode()
    const t = Object.assign(document.createElement('canvas'), { width: img.width, height: img.height }).getContext('2d')!
    t.drawImage(img, 0, 0)
    const d = t.getImageData(0, 0, img.width, img.height).data
    return Math.max(...Array.from({ length: img.width - 1 }, (_, x) => Math.abs(d[x * 4 + 1] - d[x * 4 + 5])))
  }, foto.toString('base64'))
  expect(contraste).toBeGreaterThan(7)
})

test('tudo pelo teclado', async ({ page }) => {
  await abrir(page)
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
  await page.keyboard.press('Tab')
  for (let i = 0; i < 4; i++) {
    await expect(mais(page)).toBeFocused()
    await respiro(page)
    await page.keyboard.press('Enter')
  }
  // O botão some na última dica, e o foco vai para o primeiro nome.
  await expect(mais(page)).toHaveCount(0)
  await expect(page.getByRole('group', { name: 'Quem é?' }).getByRole('button').first()).toBeFocused()
  await expect(page.getByRole('status').filter({ hasText: 'Dica 5' })).toContainText('Vale 2 pontos.')
  const { q } = await daVez(page)
  const nomes = await page.getByRole('group', { name: 'Quem é?' }).getByRole('button').allTextContents()
  await page.keyboard.press(String(nomes.indexOf(q.nome) + 1))
  await expect(resposta(page)).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { level: 1, name: 'Quem sou eu?' })).toBeFocused()
  await expect(abertas(page)).toHaveCount(1)
})

test('com todos já vistos, volta quem apareceu há mais tempo', async ({ page }) => {
  await abrir(page)
  await verVistos(page, TODOS.map((q, i) => ({ item: `quem/${q.id}`, em: 1000 + i })))
  await page.evaluate(() => sessionStorage.clear())
  await page.reload()
  await expect(mais(page)).toBeVisible({ timeout: 25_000 })
  expect((await daVez(page)).q.id).toBe(TODOS[0].id)
})

test('partida estragada na aba: começa outra', async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem('graoagrao.quem', '{"rodadas":[{"id":"ninguem"}],"atual":0}'))
  await abrir(page)
  await expect(abertas(page)).toHaveCount(1)
})

test('se o aparelho não guarda, joga do mesmo jeito e a tela avisa no fim', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window, 'indexedDB', { value: undefined }))
  await abrir(page)
  for (let i = 0; i < 3; i++) {
    await descobrir(page)
    await seguir(page, i < 2 ? 'Próximo personagem' : 'Ver resultado')
  }
  await expect(page.getByText('Você ganhou 30 pontos.')).toBeVisible()
  await expect(page.getByText('Este aparelho não deixou guardar os pontos desta partida.')).toBeVisible()
})

test('com "Reduzir animações", nada se move', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('graoagrao.ajustes', '{"animacoes":"reduzir"}'))
  await abrir(page)
  const parado = () => page.evaluate(() => document.getAnimations().length)
  await mais(page).click()
  await expect(abertas(page)).toHaveCount(2)
  expect(await parado()).toBe(0)
  await descobrir(page)
  expect(await parado()).toBe(0)
})

for (const tema of ['claro', 'escuro'])
  test(`acessível e sem rolagem para o lado, tema ${tema}`, async ({ page }) => {
    test.setTimeout(90_000)
    await page.addInitScript((t) => localStorage.setItem('graoagrao.ajustes', JSON.stringify({ tema: t, animacoes: 'reduzir' })), tema)
    await abrir(page)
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
        const baixos = await page.locator('main :is(a, button)').evaluateAll((l) => l.filter((e) => e.getBoundingClientRect().height < 44).map((e) => e.textContent))
        expect(baixos).toEqual([])
      }
    }
    await conferir()
    const { errados } = await daVez(page)
    await nome(page, errados[0]).click()
    await conferir()
    for (const n of errados.slice(1)) {
      await respiro(page)
      await nome(page, n).click()
    }
    await expect(resposta(page)).toBeVisible()
    await conferir()
    // Em qualquer tamanho, dá para rolar até ver a última dica inteira, acima do retorno.
    await page.setViewportSize({ width: 320, height: 568 })
    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight))
    const ultima = (await page.getByRole('list', { name: 'Dicas' }).getByRole('listitem').last().boundingBox())!
    expect(ultima.y + ultima.height).toBeLessThanOrEqual((await resposta(page).boundingBox())!.y + 1)
    await page.setViewportSize({ width: 390, height: 844 })
    for (let i = 0; i < 2; i++) {
      await seguir(page)
      await descobrir(page)
    }
    await seguir(page, 'Ver resultado')
    await conferir()
  })
