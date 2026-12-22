import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { versiculo } from './texto'

const numero = (page: Page, v: number) => page.getByRole('button', { name: `Versículo ${v}`, exact: true })
const verso = (page: Page, v: number) => page.locator(`[data-v="${v}"]`)
const titulo = (page: Page, nome: string) => page.getByRole('heading', { level: 1, name: nome, exact: true })

/** A primeira abertura da rota no servidor de desenvolvimento é lenta. */
async function abrir(page: Page, endereco: string, nome: string) {
  await page.goto(endereco)
  await expect(titulo(page, nome)).toBeVisible({ timeout: 25_000 })
  await expect(page.locator('[data-v]').first()).toBeVisible()
}
/** Espera o banco do aparelho confirmar, para poder recarregar sem corrida. */
const noBanco = (page: Page, tabela: string, chave: string) =>
  page.evaluate(
    ([t, k]) =>
      new Promise((ok) => {
        const abrir = indexedDB.open('graoagrao')
        abrir.onsuccess = () => {
          const r = abrir.result.transaction(t).objectStore(t).get(k)
          r.onsuccess = () => {
            abrir.result.close()
            ok(r.result ?? null)
          }
        }
      }),
    [tabela, chave],
  )

async function conferir(page: Page, onde: string) {
  const { violations } = await new AxeBuilder({ page }).exclude('nextjs-portal').analyze()
  expect(violations.map((v) => `${onde}: ${v.id} ${v.nodes.map((n) => n.html.slice(0, 120)).join(' | ')}`)).toEqual([])
}

test.beforeEach(({ page }) => {
  page.on('pageerror', (e) => {
    throw e
  })
})

test.describe('abrir no lugar certo', () => {
  test('João 3:16 pelo endereço', async ({ page }) => {
    await abrir(page, '/ler?l=JHN&c=3&v=16', 'João 3')
    await expect(verso(page, 16)).toBeInViewport({ ratio: 1 })
    await expect(verso(page, 16)).toContainText(versiculo('JHN', 3, 16))
    await expect(page).toHaveTitle('João 3 | Grão a Grão')
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
  })

  test('Marcos 5:19 abre o bloco 18-19', async ({ page }) => {
    await abrir(page, '/ler?l=MRK&c=5&v=19', 'Marcos 5')
    await expect(verso(page, 18)).toBeInViewport({ ratio: 1 })
    await expect(verso(page, 18)).toContainText('18-19')
    await page.getByRole('button', { name: 'Versículos 18 e 19' }).click()
    await expect(page.getByRole('heading', { name: 'Marcos 5:18-19' })).toBeVisible()
  })

  test('capítulo, livro e versículo que não existem', async ({ page }) => {
    await page.goto('/ler?l=JHN&c=99')
    await expect(titulo(page, 'João tem 21 capítulos')).toBeVisible({ timeout: 25_000 })
    await expect(page.getByRole('link', { name: 'Escolher outro capítulo' })).toHaveAttribute('href', '/biblia?l=JHN')
    await page.goto('/ler?l=XYZ&c=1')
    await expect(titulo(page, 'Não achamos esse livro')).toBeVisible()
    await page.goto('/ler')
    await expect(titulo(page, 'Qual livro você quer ler?')).toBeVisible()
    await expect(page.getByRole('link', { name: 'Escolher um livro' })).toHaveAttribute('href', '/biblia')
    await abrir(page, '/ler?l=JHN&c=3&v=80', 'João 3')
    await expect(page.getByText('João 3 tem 36 versículos.')).toBeVisible()
  })

  test('sem capítulo no endereço, continua de onde parou no livro', async ({ page }) => {
    await abrir(page, '/ler?l=RUT', 'Rute 1')
    await abrir(page, '/ler?l=RUT&c=2&v=11', 'Rute 2')
    await expect.poll(() => noBanco(page, 'posicoes', 'RUT')).toMatchObject({ c: 2, v: 11 })
    await abrir(page, '/ler?l=RUT', 'Rute 2')
    await expect(page).toHaveURL(/l=RUT&c=2$/)
    await expect(verso(page, 11)).toBeInViewport()
  })

  test('recarregar mantém o lugar', async ({ page }) => {
    await abrir(page, '/ler?l=PSA&c=119', 'Salmo 119')
    await verso(page, 90).evaluate((e) => e.scrollIntoView({ block: 'center' }))
    await expect.poll(() => page.evaluate(() => history.state?.verso)).toBeGreaterThan(80)
    await page.reload()
    await expect(verso(page, 90)).toBeInViewport({ timeout: 25_000 })
  })
})

test.describe('guardar', () => {
  test('marcar, recarregar, trocar a cor e tirar', async ({ page }) => {
    await abrir(page, '/ler?l=JHN&c=3', 'João 3')
    const cor = (nome: string) => page.getByRole('group', { name: 'Marcar' }).getByRole('button', { name: nome })
    await numero(page, 2).click()
    await cor('Amarelo').click()
    await expect(verso(page, 2)).toHaveAttribute('data-cor', 'amarelo')
    await expect(verso(page, 2)).toHaveCSS('text-decoration-line', 'underline')
    await page.reload()
    await expect(verso(page, 2)).toHaveAttribute('data-cor', 'amarelo', { timeout: 25_000 })

    await verso(page, 2).click()
    await expect(cor('Amarelo')).toHaveAttribute('aria-pressed', 'true')
    await cor('Azul').click()
    await expect(verso(page, 2)).toHaveAttribute('data-cor', 'azul')
    await numero(page, 2).click()
    await cor('Azul').click()
    await expect(verso(page, 2)).not.toHaveAttribute('data-cor')
    await expect(page.getByRole('dialog')).toHaveCount(0)
  })

  test('escolher dois versículos e copiar com a referência', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    await abrir(page, '/ler?l=JHN&c=3', 'João 3')
    await verso(page, 3).click()
    await verso(page, 2).click()
    await expect(page.getByRole('dialog', { name: 'João 3:2-3' })).toBeVisible()
    await expect(numero(page, 2)).toHaveAttribute('aria-pressed', 'true')
    await page.getByRole('button', { name: 'Copiar' }).click()
    await expect(page.getByText('Versículos copiados.')).toBeVisible()
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(`${versiculo('JHN', 3, 2)} ${versiculo('JHN', 3, 3)}\n\nJoão 3:2-3 (Bíblia Livre)`)
    await expect(numero(page, 2)).toHaveAttribute('aria-pressed', 'false')
  })

  test('compartilhar manda o mesmo texto', async ({ page }) => {
    await page.addInitScript(() => {
      navigator.share = async (d) => void ((window as unknown as { mandou: unknown }).mandou = d)
    })
    await abrir(page, '/ler?l=MRK&c=5&v=19', 'Marcos 5')
    await page.getByRole('button', { name: 'Versículos 18 e 19' }).click()
    await page.getByRole('button', { name: 'Compartilhar' }).click()
    await expect.poll(() => page.evaluate(() => (window as unknown as { mandou: unknown }).mandou)).toEqual({ text: `${versiculo('MRK', 5, 19)}\n\nMarcos 5:18-19 (Bíblia Livre)` })
  })

  test('favoritar e tirar dos favoritos', async ({ page }) => {
    await abrir(page, '/ler?l=RUT&c=1', 'Rute 1')
    await numero(page, 1).click()
    await page.getByRole('button', { name: 'Favoritar' }).click()
    await expect(verso(page, 1).getByText('Favorito')).toBeAttached()
    await numero(page, 1).click()
    await expect(page.getByRole('button', { name: 'Favoritar' })).toHaveAttribute('aria-pressed', 'true')
    await page.getByRole('button', { name: 'Favoritar' }).click()
    await expect(verso(page, 1).getByText('Favorito')).toHaveCount(0)
  })

  test('anotar, fechar sem querer, recarregar, apagar e desfazer', async ({ page }) => {
    await abrir(page, '/ler?l=RUT&c=1', 'Rute 1')
    await numero(page, 3).click()
    await numero(page, 4).click()
    await page.getByRole('button', { name: 'Anotar' }).click()
    await expect(page.getByText('Você escolheu 2 versículos. A anotação fica no primeiro, Rute 1:3.')).toBeVisible()
    await page.getByRole('textbox', { name: 'Anotação em Rute 1:3' }).fill('Ler de novo\ncom calma <b>hoje</b>')
    await page.keyboard.press('Escape')
    await expect(page.getByText('Anotação guardada.')).toBeVisible()

    await page.reload()
    const sinal = page.getByRole('button', { name: 'Sua anotação no versículo 3' })
    await sinal.click({ timeout: 25_000 })
    await expect(page.getByRole('textbox')).toHaveValue('Ler de novo\ncom calma <b>hoje</b>')
    await page.getByRole('button', { name: 'Apagar' }).click()
    await expect(sinal).toHaveCount(0)
    await page.getByRole('button', { name: 'Desfazer' }).last().click()
    await expect(sinal).toBeVisible()
  })

  test('voltar no navegador com a anotação aberta não perde o texto', async ({ page }) => {
    await abrir(page, '/ler?l=RUT&c=1', 'Rute 1')
    await page.getByRole('link', { name: 'Próximo Rute 2' }).click()
    await expect(titulo(page, 'Rute 2')).toBeVisible()
    await numero(page, 1).click()
    await page.getByRole('button', { name: 'Anotar' }).click()
    await page.getByRole('textbox').fill('quase perdi')
    await page.goBack()
    await expect(titulo(page, 'Rute 1')).toBeVisible()
    await expect.poll(() => noBanco(page, 'notas', 'RUT.2.1')).toMatchObject({ texto: 'quase perdi' })
  })

  test('chegar ao fim marca como lido, e dá para desfazer', async ({ page }) => {
    await abrir(page, '/ler?l=PSA&c=117', 'Salmo 117')
    await expect(page.getByText('Capítulo lido')).toBeVisible()
    expect(await noBanco(page, 'leituras', 'PSA.117')).toMatchObject({ cap: 'PSA.117' })
    await page.getByRole('button', { name: 'Desfazer' }).click()
    await expect(page.getByRole('button', { name: 'Marcar como lido' })).toBeVisible()
    expect(await noBanco(page, 'leituras', 'PSA.117')).toBeNull()
  })

  test('com os dados bloqueados, avisa uma vez e a leitura continua', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, 'indexedDB', { value: undefined })
    })
    await abrir(page, '/ler?l=JHN&c=3', 'João 3')
    const aviso = page.getByText('Este aparelho não está deixando guardar')
    await expect(aviso).toBeVisible()
    await page.getByRole('button', { name: 'Entendi' }).click()
    await numero(page, 2).click()
    await page.getByRole('button', { name: 'Anotar' }).click()
    await page.getByRole('textbox').fill('não sumir')
    await page.getByRole('button', { name: 'Guardar' }).click()
    await expect(page.getByText('Este aparelho não deixou guardar a anotação.')).toBeVisible()
    await expect(page.getByRole('textbox')).toHaveValue('não sumir')
    await page.getByRole('button', { name: 'Fechar sem guardar' }).click()
    await page.getByRole('link', { name: 'Próximo João 4' }).click()
    await expect(titulo(page, 'João 4')).toBeVisible()
    await expect(verso(page, 1)).toContainText(versiculo('JHN', 4, 1))
    await expect(aviso).toHaveCount(0)
  })
})

test('nota do tradutor abre em folha própria e o ajuste esconde os sinais', async ({ page }) => {
  await abrir(page, '/ler?l=MRK&c=12', 'Marcos 12')
  const comum = page.getByRole('button', { name: 'Nota do versículo 1', exact: true })
  const avisado = page.getByRole('button', { name: 'Nota do versículo 36' })
  const antes = await page.getByRole('button', { name: /^Nota do versículo/ }).count()
  expect(antes).toBeGreaterThan(3)
  await avisado.last().click()
  await expect(page.getByRole('dialog', { name: 'Nota de Marcos 12:36' })).toContainText('revisão anterior')
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Letra e tema' }).click()
  await page.getByRole('switch', { name: 'Notas do tradutor' }).click()
  await expect(comum).toHaveCount(0)
  // Versículo com aviso mostra a nota sempre.
  await expect(page.getByRole('button', { name: /^Nota do versículo/ })).toHaveCount(2)
  await expect(avisado).toHaveCount(2)
})

test.describe('mudar de capítulo', () => {
  test('de Malaquias 4 para Mateus 1, e voltar', async ({ page }) => {
    await abrir(page, '/ler?l=MAL&c=4', 'Malaquias 4')
    await page.getByRole('link', { name: 'Próximo Mateus 1' }).click()
    await expect(titulo(page, 'Mateus 1')).toBeFocused()
    await expect(page).toHaveURL(/l=MAT&c=1$/)
    await expect(page).toHaveTitle('Mateus 1 | Grão a Grão')
    expect(await page.evaluate(() => scrollY)).toBe(0)
    await expect(page.getByRole('link', { name: 'Anterior Malaquias 4' })).toBeVisible()
    await page.goBack()
    await expect(titulo(page, 'Malaquias 4')).toBeVisible()
  })

  test('começo e fim da Bíblia', async ({ page }) => {
    await abrir(page, '/ler?l=GEN&c=1', 'Gênesis 1')
    await expect(page.getByRole('navigation', { name: 'Outros capítulos' }).getByRole('link')).toHaveCount(1)
    await abrir(page, '/ler?l=REV&c=22', 'Apocalipse 22')
    await expect(page.getByText('Você chegou ao fim do último livro')).toBeAttached()
  })

  test('setas do teclado, menos com folha aberta', async ({ page }) => {
    await abrir(page, '/ler?l=JHN&c=3', 'João 3')
    await page.keyboard.press('ArrowRight')
    await expect(titulo(page, 'João 4')).toBeVisible()
    await page.keyboard.press('ArrowLeft')
    await expect(titulo(page, 'João 3')).toBeVisible()
    await page.getByRole('button', { name: 'Letra e tema' }).click()
    await page.getByRole('radio', { name: 'Claro' }).check()
    await page.keyboard.press('ArrowRight')
    await expect(page.getByRole('radio', { name: 'Escuro' })).toBeChecked()
    await expect(titulo(page, 'João 3')).toBeVisible()
  })

  test('voltar no meio de um capítulo retoma o versículo', async ({ page }) => {
    await abrir(page, '/ler?l=JHN&c=3', 'João 3')
    await verso(page, 25).evaluate((e) => e.scrollIntoView({ block: 'start' }))
    await expect.poll(() => page.evaluate(() => history.state?.verso)).toBeGreaterThan(20)
    await page.keyboard.press('ArrowRight')
    await expect(titulo(page, 'João 4')).toBeVisible()
    await page.goBack()
    await expect(titulo(page, 'João 3')).toBeVisible()
    await expect(verso(page, 26)).toBeInViewport()
  })

  test('escolher outro capítulo pelo título, sem sair da leitura', async ({ page }) => {
    await abrir(page, '/ler?l=JHN&c=3', 'João 3')
    await titulo(page, 'João 3').getByRole('button').click()
    await page.getByRole('dialog').getByRole('button', { name: /^(Capítulo )?15\b/ }).click()
    await expect(titulo(page, 'João 15')).toBeFocused()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(page).toHaveURL(/l=JHN&c=15$/)
  })

  test('"Voltar" sai da leitura, mesmo depois de vários capítulos', async ({ page }) => {
    await page.goto('/biblia')
    await abrir(page, '/ler?l=JHN&c=3', 'João 3')
    await page.keyboard.press('ArrowRight')
    await expect(titulo(page, 'João 4')).toBeFocused()
    await page.keyboard.press('ArrowRight')
    await expect(titulo(page, 'João 5')).toBeVisible()
    await page.getByRole('button', { name: 'Voltar', exact: true }).click()
    await expect(page).toHaveURL(/\/biblia$/)
  })

  test('"Voltar" de quem abriu direto na leitura leva aos capítulos do livro', async ({ page }) => {
    await abrir(page, '/ler?l=JHN&c=3', 'João 3')
    await page.getByRole('button', { name: 'Voltar', exact: true }).click()
    await expect(page).toHaveURL(/\/biblia\?l=JHN$/)
    await page.goBack()
    await expect(titulo(page, 'João 3')).toBeVisible()
  })

  test('o título abre e fecha a escolha, e o foco volta', async ({ page }) => {
    await abrir(page, '/ler?l=JHN&c=3', 'João 3')
    await titulo(page, 'João 3').getByRole('button').click()
    const folha = page.getByRole('dialog', { name: 'Escolher capítulo' })
    await expect(folha).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(folha).toHaveCount(0)
    await expect(titulo(page, 'João 3').getByRole('button')).toBeFocused()
  })
})

test('letra, tema e texto corrido continuam depois de recarregar', async ({ page }) => {
  await abrir(page, '/ler?l=JHN&c=3&v=16', 'João 3')
  await page.getByRole('button', { name: 'Letra e tema' }).click()
  const maior = page.getByRole('button', { name: 'Letra maior' })
  for (let i = 0; i < 7; i++) await maior.click()
  await expect(maior).toHaveAttribute('aria-disabled', 'true')
  await page.getByRole('radio', { name: 'Escuro' }).check()
  await page.getByRole('switch', { name: 'Texto corrido' }).click()
  // Mudar a letra não tira a pessoa do versículo.
  await expect(verso(page, 16)).toBeInViewport()
  await page.reload()
  await expect(verso(page, 16)).toBeInViewport({ timeout: 25_000 })
  await expect(verso(page, 16)).toHaveCSS('font-size', '34px')
  await expect(verso(page, 16)).toHaveCSS('display', 'inline')
  await expect(page.locator('html')).toHaveAttribute('data-tema', 'escuro')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

test.describe('escolher', () => {
  test('pelo teclado, com o foco de volta ao fechar', async ({ page }) => {
    await abrir(page, '/ler?l=JHN&c=3', 'João 3')
    await numero(page, 2).focus()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('dialog', { name: 'João 3:2' })).toBeVisible()
    // A folha fica no caminho do teclado: voltar um passo leva ao texto e dá para somar outro versículo.
    await page.keyboard.press('Shift+Tab')
    await expect(numero(page, 2)).toBeFocused()
    await numero(page, 3).focus()
    await page.keyboard.press('Space')
    await expect(page.getByRole('dialog', { name: 'João 3:2-3' })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(numero(page, 2)).toHaveAttribute('aria-pressed', 'false')
  })

  test('o versículo escolhido não fica atrás da folha', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 640 })
    await abrir(page, '/ler?l=PSA&c=117', 'Salmo 117')
    await numero(page, 2).click()
    const folha = page.getByRole('dialog', { name: 'Salmo 117:2' })
    await expect(folha).toBeVisible()
    await expect.poll(async () => (await verso(page, 2).boundingBox())!.y + (await verso(page, 2).boundingBox())!.height).toBeLessThanOrEqual((await folha.boundingBox())!.y)
  })

  test('selecionar texto com o mouse não escolhe o versículo', async ({ browser }) => {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } })
    await abrir(page, '/ler?l=JHN&c=3', 'João 3')
    const c = (await verso(page, 2).boundingBox())!
    await page.mouse.move(c.x + 60, c.y + 14)
    await page.mouse.down()
    await page.mouse.move(c.x + 260, c.y + 16, { steps: 5 })
    await page.mouse.up()
    expect(await page.evaluate(() => getSelection()!.toString().length)).toBeGreaterThan(5)
    await expect(numero(page, 2)).toHaveAttribute('aria-pressed', 'false')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await page.close()
  })
})

/** Voz de mentira: guarda o que mandaram falar e só termina quando o teste manda. */
interface VozFalsa {
  falas: { texto: string; ritmo: number; voz: string }[]
  acabar: () => void
  falhar: () => void
}
type ComVoz = Window & { vozFalsa: VozFalsa }
const vozFalsa = (page: Page, vozes: { name: string; lang: string; localService: boolean }[]) =>
  page.addInitScript((lista) => {
    let atual: { onend?: () => void; onerror?: () => void } | null = null
    const falas: VozFalsa['falas'] = []
    const s = {
      paused: false,
      pending: false,
      get speaking() {
        return atual !== null
      },
      getVoices: () => lista,
      speak(u: { text: string; rate: number; voice: { name: string }; onend?: () => void; onerror?: () => void }) {
        atual = u
        falas.push({ texto: u.text, ritmo: u.rate, voz: u.voice.name })
      },
      cancel: () => (atual = null),
      resume: () => {},
    }
    Object.defineProperty(window, 'speechSynthesis', { value: s })
    Object.defineProperty(window, 'SpeechSynthesisUtterance', {
      value: class {
        constructor(readonly text: string) {}
      },
    })
    ;(window as unknown as ComVoz).vozFalsa = {
      falas,
      acabar() {
        const u = atual
        atual = null
        u?.onend?.()
      },
      falhar() {
        const u = atual
        atual = null
        u?.onerror?.()
      },
    }
  }, vozes)
const falas = (page: Page) => page.evaluate(() => (window as unknown as ComVoz).vozFalsa.falas)
const falhar = (page: Page) => page.evaluate(() => (window as unknown as ComVoz).vozFalsa.falhar())
const acabar = (page: Page) => page.evaluate(() => (window as unknown as ComVoz).vozFalsa.acabar())

test.describe('ouvir', () => {
  const BR = { name: 'Brasil', lang: 'pt-BR', localService: true }

  test('começa no versículo escolhido, acompanha, pausa, muda a velocidade e para', async ({ page }) => {
    await vozFalsa(page, [{ name: 'Rede', lang: 'pt-BR', localService: false }, BR])
    await abrir(page, '/ler?l=JHN&c=3', 'João 3')
    await numero(page, 5).click()
    await page.getByRole('button', { name: 'Ouvir' }).click()
    const controles = page.getByRole('region', { name: 'Leitura em voz alta' })
    await expect(controles.getByRole('button', { name: 'Versículo 5' })).toBeVisible()
    expect(await falas(page)).toEqual([{ texto: versiculo('JHN', 3, 5), ritmo: 1, voz: 'Brasil' }])
    await acabar(page)
    await expect(controles.getByRole('button', { name: 'Versículo 6' })).toBeVisible()
    await controles.getByRole('button', { name: 'Pausar' }).click()
    await controles.getByRole('radio', { name: 'Devagar' }).check()
    await controles.getByRole('button', { name: 'Continuar' }).click()
    await expect.poll(async () => (await falas(page)).at(-1)).toEqual({ texto: versiculo('JHN', 3, 6), ritmo: 0.8, voz: 'Brasil' })
    for (let v = 7; v <= 9; v++) {
      while (!(await controles.getByRole('button', { name: `Versículo ${v}` }).isVisible())) await acabar(page)
      await expect(verso(page, v)).toBeInViewport({ ratio: 1 })
    }
    await controles.getByRole('button', { name: 'Parar' }).click()
    await expect(controles).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Ouvir' })).toBeFocused()
    await acabar(page)
    await expect(controles).toHaveCount(0)
  })

  test('quem rola para outro lugar não é puxado de volta', async ({ page }) => {
    await vozFalsa(page, [BR])
    await abrir(page, '/ler?l=JHN&c=3', 'João 3')
    await page.getByRole('button', { name: 'Ouvir' }).click()
    const controles = page.getByRole('region', { name: 'Leitura em voz alta' })
    await expect(controles.getByRole('button', { name: 'Versículo 1' })).toBeVisible()
    await verso(page, 30).evaluate((e) => e.scrollIntoView({ block: 'center' }))
    const y = await page.evaluate(() => scrollY)
    await acabar(page)
    await expect(controles.getByRole('button', { name: 'Versículo 2' })).toBeVisible()
    expect(await page.evaluate(() => scrollY)).toBe(y)
    await controles.getByRole('button', { name: 'Versículo 2' }).click()
    await expect(verso(page, 2)).toBeInViewport()
  })

  test('sem voz em português, explica o que fazer', async ({ page }) => {
    await vozFalsa(page, [{ name: 'Inglês', lang: 'en-US', localService: true }])
    await abrir(page, '/ler?l=JHN&c=3', 'João 3')
    await page.getByRole('button', { name: 'Ouvir' }).click()
    await expect(page.getByRole('dialog', { name: 'Falta uma voz em português' })).toContainText('Android')
  })

  test('a voz que falha no meio avisa e continua do mesmo versículo', async ({ page }) => {
    await vozFalsa(page, [BR])
    await abrir(page, '/ler?l=JHN&c=3', 'João 3')
    await numero(page, 5).click()
    await page.getByRole('button', { name: 'Ouvir' }).click()
    const controles = page.getByRole('region', { name: 'Leitura em voz alta' })
    for (let i = 1; i <= 3; i++) {
      await expect.poll(async () => (await falas(page)).length).toBe(i)
      await falhar(page)
    }
    await expect(controles.getByRole('alert')).toHaveText('A voz parou')
    await conferir(page, 'voz parada')
    await controles.getByRole('button', { name: 'Continuar' }).click()
    await expect(controles.getByRole('button', { name: 'Versículo 5' })).toBeVisible()
    expect((await falas(page)).at(-1)?.texto).toBe(versiculo('JHN', 3, 5))
  })

  test('sair da tela para a voz', async ({ page }) => {
    await vozFalsa(page, [BR])
    await abrir(page, '/ler?l=JHN&c=3', 'João 3')
    await page.getByRole('button', { name: 'Ouvir' }).click()
    await expect.poll(async () => (await falas(page)).length).toBe(1)
    await page.keyboard.press('ArrowRight')
    await expect(titulo(page, 'João 4')).toBeVisible()
    expect(await page.evaluate(() => speechSynthesis.speaking)).toBe(false)
  })
})

test('livro que não chega: explica e tenta de novo', async ({ page }) => {
  await page.route('**/biblia/blivre/**/ROM.json', (r) => r.abort())
  await page.goto('/ler?l=ROM&c=8')
  await expect(titulo(page, 'Não deu para abrir Romanos')).toBeVisible({ timeout: 25_000 })
  await page.unroute('**/biblia/blivre/**/ROM.json')
  await page.getByRole('button', { name: 'Tentar de novo' }).click()
  await expect(titulo(page, 'Romanos 8')).toBeVisible()
  await expect(verso(page, 1)).toBeVisible()
})

test('sem internet e sem o livro no aparelho: explica e abre sozinho quando a internet volta', async ({ page, context }) => {
  await page.route('**/biblia/blivre/**/ROM.json', (r) => r.abort())
  await abrir(page, '/ler?l=ACT&c=28', 'Atos 28')
  await context.setOffline(true)
  await page.getByRole('link', { name: 'Próximo Romanos 1' }).click()
  await expect(titulo(page, 'Romanos ainda não está neste aparelho')).toBeVisible()
  await page.unroute('**/biblia/blivre/**/ROM.json')
  await context.setOffline(false)
  await expect(titulo(page, 'Romanos 1')).toBeVisible()
})

for (const tema of ['claro', 'escuro']) {
  test(`acessibilidade, tema ${tema}`, async ({ page }) => {
    await page.addInitScript((t) => localStorage.setItem('graoagrao.ajustes', JSON.stringify({ tema: t, animacoes: 'reduzir' })), tema)
    await vozFalsa(page, [{ name: 'Brasil', lang: 'pt-BR', localService: true }])
    await abrir(page, '/ler?l=PSA&c=22', 'Salmo 22')
    await conferir(page, 'texto')
    for (const [i, cor] of ['Amarelo', 'Laranja', 'Rosa', 'Azul', 'Verde'].entries()) {
      await numero(page, i + 1).click()
      await page.getByRole('button', { name: cor }).click()
    }
    await numero(page, 1).click()
    await page.getByRole('button', { name: 'Favoritar' }).click()
    await numero(page, 1).click()
    await conferir(page, 'marcado e folha de ações')
    await page.getByRole('button', { name: 'Anotar' }).click()
    await page.getByRole('textbox').fill('teste')
    await conferir(page, 'anotação')
    await page.getByRole('button', { name: 'Guardar' }).click()
    await page.getByRole('button', { name: 'Letra e tema' }).click()
    await conferir(page, 'letra e tema')
    await page.getByRole('switch', { name: 'Texto corrido' }).click()
    await page.getByRole('button', { name: 'Fechar' }).click()
    await page.getByRole('button', { name: 'Ouvir' }).click()
    await conferir(page, 'voz e texto corrido')
    await page.getByRole('button', { name: 'Parar' }).click()
    await page.getByRole('button', { name: 'Nota do versículo 16' }).first().click()
    await conferir(page, 'nota')
    await page.goto('/ler?l=JHN&c=99')
    await expect(titulo(page, 'João tem 21 capítulos')).toBeVisible()
    await conferir(page, 'capítulo que não existe')
  })

  test(`acessibilidade do que falta, tema ${tema}`, async ({ page }) => {
    await page.addInitScript((t) => localStorage.setItem('graoagrao.ajustes', JSON.stringify({ tema: t, animacoes: 'reduzir' })), tema)
    await vozFalsa(page, [{ name: 'Inglês', lang: 'en-US', localService: true }])
    await page.route('**/biblia/blivre/**/ROM.json', (r) => r.abort())
    await abrir(page, '/ler?l=ACT&c=28', 'Atos 28')
    await page.getByRole('button', { name: 'Ouvir' }).click()
    await expect(page.getByRole('dialog', { name: 'Falta uma voz em português' })).toBeVisible()
    await conferir(page, 'falta de voz')
    await page.getByRole('button', { name: 'Fechar' }).click()
    await titulo(page, 'Atos 28').getByRole('button').click()
    await expect(page.getByRole('dialog', { name: 'Escolher capítulo' })).toBeVisible()
    await conferir(page, 'escolher capítulo')
    await page.getByRole('button', { name: 'Fechar' }).click()
    await page.getByRole('link', { name: 'Próximo Romanos 1' }).click()
    await expect(titulo(page, 'Não deu para abrir Romanos')).toBeVisible()
    await conferir(page, 'livro que não abriu')
  })
}
