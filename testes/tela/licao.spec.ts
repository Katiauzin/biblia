import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { lerTrecho, nomeTrecho } from '../../src/nucleo/trecho'
import { fiosDe, QUANTOS_NA_REVISAO, type Licao, type Passo } from '../../src/nucleo/trilha'
import { palavrasInteiras, semSobraDeLado } from './palavras'
import { chegarAosExercicios, daVez, deixarFeitas, guardadas, LICOES, PRIMEIRAS, responder, respiro, resposta, revisao, seguir, terminar, todas, UNIDADES } from './licoes'
import { versiculo } from './texto'

const nome = (ref: string) => nomeTrecho(lerTrecho(ref)!)
const h1 = (page: Page, name: string | RegExp) => page.getByRole('heading', { level: 1, name })
const textoDe = (ref: string) => {
  const { l, c, vs } = lerTrecho(ref)!
  return versiculo(l, c, vs[0])
}
/** Uma lição já aberta que tenha todos estes tipos. */
const comTipos = (...t: Passo['t'][]): Licao => PRIMEIRAS.find((l) => t.every((x) => l.passos.some((p) => p.t === x)))!
const [U] = UNIDADES
const [L1, L2] = U.licoes

test('uma lição inteira: abrir, ler, errar, acertar de novo, guardar e seguir', async ({ page }) => {
  test.setTimeout(90_000)
  const n = L1.passos.length
  await page.goto(`/licao?l=${L1.id}`)
  await expect(h1(page, L1.titulo)).toBeVisible({ timeout: 25_000 })
  await expect(page.getByText(L1.abertura)).toBeVisible()
  await page.getByRole('button', { name: `Ler ${nome(L1.ref)}` }).click()

  // O texto é o da Bíblia do app, inteiro.
  await expect(h1(page, nome(L1.ref))).toBeFocused()
  const { l, c, vs } = lerTrecho(L1.ref)!
  const lido = (await page.locator('[data-v]').allTextContents()).join(' ')
  for (const v of vs) expect(lido).toContain(versiculo(l, c, v))
  await page.getByRole('button', { name: 'Ir para os exercícios' }).click()

  // O primeiro sai errado e volta no fim.
  const errado = await responder(page, [L1], false)
  await expect(resposta(page)).toBeFocused()
  await expect(resposta(page)).toContainText('Este exercício volta no fim.')
  await seguir(page)
  for (let i = 1; i < n; i++) {
    await expect(page.getByText('Vamos de novo nesta.')).toHaveCount(0)
    await responder(page, [L1])
    await expect(resposta(page).getByRole('button', { name: 'Continuar' })).toBeVisible()
    await seguir(page)
  }
  expect(await guardadas(page)).toEqual([])
  await expect(page.getByText('Vamos de novo nesta.')).toBeVisible()
  expect(await responder(page, [L1])).toEqual(errado)
  // Fica guardada no último acerto: quem sai daqui não perde a lição.
  const certas = n - 1
  const pontos = 40 + 2 * certas
  await expect.poll(async () => (await guardadas(page)).map(({ modo, pontos, certas, total }) => ({ modo, pontos, certas, total }))).toEqual([{ modo: L1.id, pontos, certas, total: n }])
  await resposta(page).getByRole('button', { name: 'Terminar' }).click({ delay: 450 })

  await expect(h1(page, 'Lição terminada')).toBeFocused()
  const fios = fiosDe(certas, n)
  await expect(page.getByText(`Você acertou ${certas} de ${n} de primeira, e ${fios === 1 ? 'mais um fio entrou' : `mais ${['', '', 'dois', 'três'][fios]} fios entraram`} no tecido. Você ganhou ${pontos} pontos.`)).toBeVisible()
  await expect(page.getByRole('blockquote')).toContainText(textoDe(L1.levar).replace(/^[“‘]|[”’]$/g, ''))
  await expect(page.getByRole('link', { name: new RegExp(`^Próxima lição ?${L2.titulo.replace('?', '\\?')}$`) })).toHaveAttribute('href', `/licao?l=${L2.id}`)

  // Favoritar guarda e desfaz.
  await page.getByRole('button', { name: 'Favoritar' }).click()
  await expect(page.getByRole('button', { name: 'Nos favoritos' })).toHaveAttribute('aria-pressed', 'true')

  // Ir ler e voltar: o fim continua lá, e nada conta de novo.
  await respiro(page)
  await page.getByRole('link', { name: 'Ler o capítulo inteiro' }).click()
  await expect(page).toHaveURL(new RegExp(`/ler\\?l=${l}&c=${c}&de=licao\\.${L1.id}$`))
  await page.getByRole('button', { name: 'Voltar à lição' }).first().click({ timeout: 25_000 })
  await expect(page).toHaveURL(new RegExp(`/licao\\?l=${L1.id}$`))
  await expect(h1(page, 'Lição terminada')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Nos favoritos' })).toBeVisible()
  // Guardar de cor também volta para o fim da lição.
  await respiro(page)
  await page.getByRole('link', { name: 'Guardar de cor' }).click()
  await expect(page).toHaveURL(new RegExp(`/de-cor\\?ref=${L1.levar.replaceAll('.', '\\.')}$`))
  await page.getByRole('link', { name: 'Sair' }).click({ timeout: 25_000 })
  await expect(h1(page, 'Lição terminada')).toBeVisible()
  await page.reload()
  await expect(h1(page, 'Lição terminada')).toBeVisible({ timeout: 25_000 })
  await page.waitForTimeout(500)
  expect(await guardadas(page)).toHaveLength(1)

  // A próxima abre, e a que acabou recomeça para quem voltar a ela.
  await page.getByRole('link', { name: /^Próxima lição/ }).click()
  await expect(h1(page, L2.titulo)).toBeFocused()
  await page.goto(`/licao?l=${L1.id}`)
  await expect(page.getByText('Você já fez esta lição. Fazer de novo vale 10 pontos', { exact: false })).toBeVisible({ timeout: 25_000 })
})

// Lições que juntas têm os seis tipos: em cada uma, todo exercício sai errado e depois certo.
const TIPOS: Passo['t'][] = ['escolha', 'vf', 'lacuna', 'ordem', 'disse', 'pares']
const cobrem = PRIMEIRAS.reduce<Licao[]>((l, x) => (x.passos.some((p) => !l.some((y) => y.passos.some((q) => q.t === p.t))) ? [...l, x] : l), [])
test('há lições abertas com todos os tipos de exercício', () => {
  expect(TIPOS.filter((t) => !cobrem.some((l) => l.passos.some((p) => p.t === t)))).toEqual([])
})
for (const licao of cobrem)
  test(`todos os exercícios, errados e depois certos: ${licao.id}`, async ({ page }) => {
    test.setTimeout(120_000)
    await chegarAosExercicios(page, licao.id)
    for (const p of licao.passos) {
      if (p.t === 'disse') await expect(page.locator('main')).not.toContainText(nome(p.ref))
      expect(await responder(page, [licao], false)).toEqual(p)
      if (p.t === 'escolha' || p.t === 'vf') await expect(resposta(page)).toContainText(p.explicacao)
      if (p.t === 'lacuna') await expect(resposta(page)).toContainText(p.palavra)
      if (p.t === 'disse') await expect(resposta(page)).toContainText(p.contexto)
      if ('ref' in p) await expect(resposta(page)).toContainText(nome(p.ref))
      // A certa aparece com palavras, e não só com a cor.
      if (todas(p).length) await expect(page.getByRole('group', { name: 'Alternativas' }).getByText('Não foi essa')).toHaveCount(1)
      if (p.t === 'ordem') expect(await page.locator('main ol li small').allTextContents()).toEqual(p.eventos.map((e) => nome(e.ref)))
      await seguir(page)
    }
    // Voltam todos, na mesma sequência.
    for (const p of licao.passos) {
      expect(await responder(page, [licao])).toEqual(p)
      await seguir(page)
    }
    await expect(h1(page, 'Lição terminada')).toBeVisible()
    await expect(page.getByText(`Você fez os ${licao.passos.length} exercícios, e mais um fio entrou no tecido. Você ganhou 40 pontos.`)).toBeVisible()
  })

test('sair, recarregar e ir ler no meio: a lição continua de onde estava', async ({ page }) => {
  await chegarAosExercicios(page, L1.id)
  await responder(page, [L1])
  await seguir(page)
  await responder(page, [L1], false)
  const antes = await page.locator('main').innerText()

  await page.reload()
  await expect(resposta(page)).toBeVisible({ timeout: 25_000 })
  expect(await page.locator('main').innerText()).toBe(antes)

  await page.getByRole('link', { name: 'Voltar à Trilha' }).click()
  await page.getByRole('link', { name: 'Continuar' }).click()
  await expect(resposta(page)).toBeVisible()
  expect(await page.locator('main').innerText()).toBe(antes)

  // Uma lição de outra parte não mexe nesta.
  await page.goto(`/licao?l=${PRIMEIRAS[1].id}`)
  await expect(h1(page, PRIMEIRAS[1].titulo)).toBeVisible({ timeout: 25_000 })
  await page.goto(`/licao?l=${L1.id}`)
  await expect(resposta(page)).toBeVisible({ timeout: 25_000 })
  await seguir(page)
  await expect(page.getByRole('img', { name: `2 de ${L1.passos.length} respondidas` })).toBeVisible()
})

test('o trecho e o versículo abrem por cima, e o exercício continua no lugar', async ({ page }) => {
  const licao = comTipos('escolha')
  await chegarAosExercicios(page, licao.id)
  const p = await daVez(page, [licao])
  const antes = await page.locator('main').innerText()
  await page.getByRole('button', { name: 'Trecho' }).click()
  const folha = page.getByRole('dialog', { name: nome(licao.ref) })
  await expect(folha).toBeVisible()
  await expect(folha.locator('[data-v]')).toHaveCount(lerTrecho(licao.ref)!.vs.length)
  // Com o trecho aberto, os números do teclado não respondem.
  await page.keyboard.press('1')
  await page.keyboard.press('Escape')
  await expect(folha).toHaveCount(0)
  expect(await page.locator('main').innerText()).toBe(antes)

  await respiro(page)
  await responder(page, [licao], false)
  if (!('ref' in p)) throw new Error('A primeira lição começa por um exercício com referência')
  await page.getByRole('button', { name: 'Ver o versículo' }).click()
  const destaque = folha.locator('[data-realce]').first()
  await expect(destaque).toBeInViewport()
  await expect(destaque).toContainText(textoDe(p.ref))
  await page.getByRole('button', { name: 'Fechar' }).click()
  await expect(resposta(page)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Ver o versículo' })).toBeFocused()
})

test('endereço errado e lição que ainda não abriu: explica e leva à Trilha', async ({ page }) => {
  for (const l of ['?l=nada', '', '?l=__proto__']) {
    await page.goto(`/licao${l}`)
    await expect(h1(page, 'Não achamos esta lição')).toBeVisible({ timeout: 25_000 })
    await expect(page.getByRole('link', { name: 'Ir para a Trilha' })).toHaveAttribute('href', '/trilha')
  }
  await page.goto(`/licao?l=${U.licoes[2].id}`)
  await expect(h1(page, 'Esta lição ainda não abriu')).toBeVisible({ timeout: 25_000 })
  await expect(page.locator('main')).toContainText(`Agora é a vez de ${L1.titulo}.`)
  await page.goto(`/licao?l=${revisao(U)}`)
  await expect(h1(page, 'A revisão ainda não abriu')).toBeVisible({ timeout: 25_000 })
  await page.getByRole('link', { name: 'Fazer esta agora' }).click()
  await expect(h1(page, L1.titulo)).toBeVisible()
})

test('a revisão mistura a parte toda, vale como lição e leva à parte seguinte', async ({ page }) => {
  test.setTimeout(90_000)
  await deixarFeitas(page, U.licoes.map((l) => [l.id, 10]))
  await page.goto(`/licao?l=${revisao(U)}`)
  await expect(h1(page, U.titulo)).toBeVisible({ timeout: 25_000 })
  await page.getByRole('button', { name: 'Começar a revisão' }).click()
  await terminar(page, U.licoes)
  await expect(h1(page, 'Tudo certo de primeira')).toBeVisible()
  const total = Math.min(QUANTOS_NA_REVISAO, U.licoes.flatMap((l) => l.passos).length)
  await expect(page.getByText(`Foram ${total} exercícios, e mais três fios entraram no tecido. Você ganhou ${40 + 2 * total} pontos.`)).toBeVisible()
  await expect(page.getByRole('link', { name: /^Próxima lição/ })).toHaveAttribute('href', `/licao?l=${UNIDADES[1].licoes[0].id}`)
  await expect(page.getByRole('link', { name: /^Próxima lição/ })).toContainText(`Parte 2, ${UNIDADES[1].titulo}`)
})

test('fazer de novo vale 10 pontos, e a melhor vez continua na Trilha', async ({ page }) => {
  test.setTimeout(90_000)
  await deixarFeitas(page, [[L1.id, 10]])
  await page.goto(`/licao?l=${L1.id}`)
  await page.getByRole('button', { name: 'Ir direto para os exercícios' }).click({ timeout: 25_000 })
  for (let i = 0; i < L1.passos.length; i++) {
    await responder(page, [L1], false)
    await seguir(page)
  }
  await terminar(page, [L1])
  await expect(page.getByText(/, o que dá um fio\. Fazer de novo valeu 10 pontos\.$/)).toBeVisible()
  await expect(page.getByText('Na Trilha continuam os três fios da sua melhor vez.')).toBeVisible()
  expect((await guardadas(page)).map((x) => x.pontos).sort()).toEqual([10, 40])
})

test('a última lição da parte leva à revisão', async ({ page }) => {
  test.setTimeout(60_000)
  const ultima = U.licoes.at(-1)!
  await deixarFeitas(page, U.licoes.slice(0, -1).map((l) => [l.id, 8]))
  await chegarAosExercicios(page, ultima.id)
  await terminar(page, [ultima])
  await expect(page.getByRole('link', { name: /^Revisão da parte/ })).toHaveAttribute('href', `/licao?l=${revisao(U)}`)
})

test('só com o teclado: números, setas da lista e Enter', async ({ page }) => {
  test.setTimeout(90_000)
  const licao = comTipos('ordem', 'pares')
  await chegarAosExercicios(page, licao.id)
  for (let i = 0; i < licao.passos.length; i++) {
    const p = await daVez(page, [licao])
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
    if (p.t === 'ordem') {
      const subir = page.getByRole('button', { name: `Subir: ${p.eventos[0].texto}`, exact: true })
      while (await subir.isEnabled()) {
        await subir.press('Enter')
        // O foco fica no mesmo acontecimento, mesmo quando ele chega ao alto.
        await expect(page.locator('main ol li').filter({ hasText: p.eventos[0].texto }).locator('button:focus')).toHaveCount(1)
      }
      await page.getByRole('button', { name: 'Conferir' }).press('Enter')
    } else if (p.t === 'pares') {
      for (const [n, x] of p.pares.entries()) {
        await page.locator('[data-lado="a"]').getByRole('button', { name: x.a, exact: true }).press('Enter')
        await page.locator('[data-lado="b"]').getByRole('button', { name: x.b, exact: true }).press('Enter')
        if (n < p.pares.length - 1) await expect(page.locator('[data-lado="a"] button').first()).toBeFocused()
      }
    } else await page.keyboard.press('1')
    await expect(resposta(page)).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(resposta(page)).toHaveCount(0)
  }
})

test('pôr na ordem arrastando pelo número', async ({ page }) => {
  const licao = comTipos('ordem')
  await chegarAosExercicios(page, licao.id)
  while ((await daVez(page, [licao])).t !== 'ordem') {
    await responder(page, [licao])
    await seguir(page)
  }
  const itens = page.locator('main ol li')
  const antes = await itens.locator('div > span:first-child').allTextContents()
  const centro = async (i: number) => {
    const b = (await itens.nth(i).locator('> span').first().boundingBox())!
    return [b.x + b.width / 2, b.y + b.height / 2] as const
  }
  const [de, para] = [await centro(0), await centro(1)]
  await page.mouse.move(...de)
  await page.mouse.down()
  await page.mouse.move(para[0], para[1] + 6, { steps: 8 })
  await page.mouse.up()
  await expect.poll(() => itens.locator('div > span:first-child').allTextContents()).toEqual([antes[1], antes[0], ...antes.slice(2)])
})

test('dois toques rápidos contam um só', async ({ page }) => {
  await chegarAosExercicios(page, L1.id)
  await responder(page, [L1])
  await respiro(page)
  const b = (await resposta(page).getByRole('button', { name: 'Continuar' }).boundingBox())!
  await page.mouse.dblclick(b.x + b.width / 2, b.y + b.height / 2)
  await respiro(page)
  await expect(resposta(page)).toHaveCount(0)
  await expect(page.getByRole('img', { name: `1 de ${L1.passos.length} respondidas` })).toBeVisible()
})

test('sem internet e sem o livro: explica, e tentar de novo abre a lição', async ({ page }) => {
  await page.route('**/biblia/**', (r) => r.abort())
  await page.goto(`/licao?l=${L1.id}`)
  await expect(h1(page, 'Falta baixar o texto desta lição')).toBeVisible({ timeout: 25_000 })
  await expect(page.getByRole('link', { name: 'Ir para a Trilha' })).toBeVisible()
  await page.unroute('**/biblia/**')
  await page.getByRole('button', { name: 'Tentar de novo' }).click()
  await expect(h1(page, L1.titulo)).toBeVisible()
})

test('se o aparelho não guarda, a lição avisa e a próxima abre assim mesmo', async ({ page }) => {
  test.setTimeout(60_000)
  await page.addInitScript(() => Object.defineProperty(window, 'indexedDB', { value: undefined }))
  await chegarAosExercicios(page, L1.id)
  await terminar(page, [L1])
  await expect(page.getByText('Este aparelho não deixou guardar esta lição. Ela vale só até você fechar o app.')).toBeVisible()
  await page.getByRole('link', { name: /^Próxima lição/ }).click()
  await expect(h1(page, L2.titulo)).toBeVisible()
  await page.getByRole('link', { name: 'Voltar à Trilha' }).click()
  await expect(page.getByText(/^1 de \d+ lições$/)).toBeVisible()
})

test('aula estragada na aba: começa outra', async ({ page }) => {
  await page.addInitScript((id) => sessionStorage.setItem(`graoagrao.licao.${id}`, '{"id":"x","etapa":"fazer","itens":[]}'), L1.id)
  await page.goto(`/licao?l=${L1.id}`)
  await expect(page.getByRole('button', { name: /^Ler / })).toBeVisible({ timeout: 25_000 })
})

test('com "Reduzir animações", nada se move', async ({ page }) => {
  test.setTimeout(60_000)
  await page.addInitScript(() => localStorage.setItem('graoagrao.ajustes', '{"animacoes":"reduzir"}'))
  const licao = comTipos('ordem', 'pares')
  const parado = async () => expect(await page.evaluate(() => document.getAnimations().length)).toBe(0)
  await chegarAosExercicios(page, licao.id)
  for (let i = 0; i < licao.passos.length; i++) {
    await parado()
    await responder(page, [licao])
    await parado()
    await seguir(page)
  }
  await expect(h1(page, 'Tudo certo de primeira')).toBeVisible()
  await parado()
})

for (const tema of ['claro', 'escuro'])
  test(`acessível e sem rolagem para o lado, tema ${tema}`, async ({ page }) => {
    test.setTimeout(180_000)
    await page.addInitScript((t) => localStorage.setItem('graoagrao.ajustes', JSON.stringify({ tema: t, animacoes: 'reduzir' })), tema)
    const conferir = async (onde: string) => {
      expect((await new AxeBuilder({ page }).exclude('nextjs-portal').analyze()).violations, onde).toEqual([])
      for (const [width, height] of [
        [320, 568],
        [844, 390],
        [1280, 800],
        [390, 844],
      ]) {
        await page.setViewportSize({ width, height })
        await semSobraDeLado(page)
        const baixos = await page.locator('main :is(a, button)').evaluateAll((l) => l.filter((e) => e.getBoundingClientRect().height < 44).map((e) => e.textContent))
        expect(baixos, `${onde} ${width}`).toEqual([])
      }
    }
    // As partes têm cores diferentes: cada tema confere duas, e as outras cores entram pela Trilha.
    const licao = comTipos('ordem', 'pares')
    await page.goto(`/licao?l=${licao.id}`)
    await expect(h1(page, licao.titulo)).toBeVisible({ timeout: 25_000 })
    await conferir('abertura')
    await page.getByRole('button', { name: /^Ler / }).click()
    await conferir('trecho')
    await page.getByRole('button', { name: 'Ir para os exercícios' }).click()
    const vistos = new Set<string>()
    for (let i = 0; i < licao.passos.length; i++) {
      const { t } = await daVez(page, [licao])
      const novo = !vistos.has(t)
      vistos.add(t)
      if (novo) await conferir(t)
      await responder(page, [licao], !novo)
      if (novo) await conferir(`${t} respondido`)
      if (vistos.size === 1 && novo) {
        await page.getByRole('button', { name: /^Ver o/ }).click()
        await expect(page.getByRole('dialog')).toBeVisible()
        expect((await new AxeBuilder({ page }).exclude('nextjs-portal').analyze()).violations).toEqual([])
        await page.getByRole('button', { name: 'Fechar' }).click()
      }
      await seguir(page)
    }
    await terminar(page, [licao])
    await conferir('fim')
  })

test('com a letra do navegador a 200%, nenhuma palavra quebra e tudo cabe', async ({ page }) => {
  test.setTimeout(120_000)
  await page.setViewportSize({ width: 195, height: 422 })
  for (const licao of cobrem) {
    await page.goto(`/licao?l=${licao.id}`)
    await expect(h1(page, licao.titulo)).toBeVisible({ timeout: 25_000 })
    await palavrasInteiras(page)
    await page.getByRole('button', { name: /^Ler / }).click()
    await page.getByRole('button', { name: 'Ir para os exercícios' }).click()
    for (let i = 0; i < licao.passos.length; i++) {
      await palavrasInteiras(page)
      await responder(page, [licao])
      await palavrasInteiras(page)
      await seguir(page)
    }
    await expect(h1(page, 'Tudo certo de primeira')).toBeVisible()
    await palavrasInteiras(page)
  }
})

test('toda lição tem o versículo de guardar dentro do trecho dela', () => {
  for (const l of LICOES) expect(lerTrecho(l.ref)!.vs, l.id).toContain(lerTrecho(l.levar)!.vs[0])
})
