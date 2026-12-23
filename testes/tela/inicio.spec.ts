import { readFileSync } from 'node:fs'
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { infoLivro } from '../../src/nucleo/livros'
import { desligar, desligarTodos, ligar } from './servidor'
import { versiculo } from './texto'

const DIAS = JSON.parse(readFileSync('conteudo/versiculos-do-dia.json', 'utf8')) as string[]
/** O versículo esperado em uma data, com a conta feita aqui, à parte do código do app. */
function doDia(ano: number, mes: number, dia: number) {
  const [l, c, v] = DIAS[(Date.UTC(ano, mes - 1, dia) / 86_400_000) % DIAS.length].split('.')
  return { l, c, v, nome: `${infoLivro(l)!.singular} ${c}:${v}`, texto: versiculo(l, Number(c), Number(v)) }
}
const HOJE = doDia(2026, 12, 22)
const NOVE_DA_MANHA = new Date('2026-12-22T09:00:00-03:00')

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

const dia = (page: Page) => page.getByRole('region', { name: 'Versículo do dia' })
/** Espera o app ficar pronto para o toque: o texto só chega depois que ele abre no aparelho. */
async function abrir(page: Page) {
  await page.goto('/')
  await expect(dia(page).getByRole('blockquote')).toBeVisible({ timeout: 25_000 })
  await expect(page.getByRole('link', { name: 'Guardados' })).toContainText(/fica aqui|marca|favorit|anota/)
}
async function comDados(page: Page, dados: Record<string, object[]>) {
  await abrir(page)
  await semear(page, dados)
  await abrir(page)
}
const convidar = (page: Page) =>
  page.evaluate(() => {
    const e = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
      prompt: async () => void ((window as unknown as { pediu: boolean }).pediu = true),
      userChoice: Promise.resolve({ outcome: 'accepted' }),
    })
    dispatchEvent(e)
  })

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(NOVE_DA_MANHA)
})

test.describe('versículo do dia', () => {
  test('mostra o versículo da data da pessoa e troca quando o dia vira', async ({ page }) => {
    // 23h30 em São Paulo já é dia 23 em Londres. Vale a data daqui.
    await page.clock.setFixedTime(new Date('2026-12-22T23:30:00-03:00'))
    await comDados(page, { posicoes: [{ livro: 'JHN', c: 15, v: 9, em: 400 }] })
    await expect(page.getByText('terça-feira, 22 de dezembro')).toBeVisible()
    await expect(page.getByText('Boa noite')).toBeVisible()
    await expect(dia(page).getByRole('blockquote')).toHaveText(HOJE.texto)
    await expect(dia(page).getByText(HOJE.nome, { exact: true })).toBeVisible()

    await page.clock.setFixedTime(new Date('2026-12-23T00:01:00-03:00'))
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
    await expect(page.getByText('quarta-feira, 23 de dezembro')).toBeVisible()
    await expect(dia(page).getByRole('blockquote')).toHaveText(doDia(2026, 12, 23).texto)
  })

  test('leva ao versículo na Bíblia', async ({ page }) => {
    await abrir(page)
    await expect(dia(page).getByRole('link', { name: 'Ler na Bíblia' })).toHaveAttribute('href', `/ler?l=${HOJE.l}&c=${HOJE.c}&v=${HOJE.v}`)
  })

  test('o texto chega sem empurrar o resto da tela', async ({ page }) => {
    let soltar = () => {}
    const espera = new Promise<void>((ok) => (soltar = ok))
    await page.route(`**/${HOJE.l}.json`, async (r) => {
      await espera
      await r.continue()
    })
    await page.goto('/')
    await expect(page.getByRole('heading', { name: 'Por onde começar' })).toBeVisible({ timeout: 25_000 })
    const antes = await dia(page).boundingBox()
    soltar()
    await expect(dia(page).getByRole('blockquote')).toHaveText(HOJE.texto)
    expect(await dia(page).boundingBox()).toEqual(antes)
  })

  test('sem internet, explica e tenta de novo', async ({ page }) => {
    await page.route('**/biblia/blivre/**', (r) => r.abort())
    await page.goto('/')
    await expect(dia(page).getByText('Não deu para abrir o versículo de hoje.')).toBeVisible({ timeout: 25_000 })
    await page.unroute('**/biblia/blivre/**')
    await dia(page).getByRole('button', { name: 'Tentar de novo' }).click()
    await expect(dia(page).getByRole('blockquote')).toHaveText(HOJE.texto)
  })

  test('com uma internet que não responde, não espera para sempre', async ({ page }) => {
    await page.clock.install({ time: NOVE_DA_MANHA })
    await page.route('**/biblia/blivre/**', () => {})
    const pedido = page.waitForRequest(`**/${HOJE.l}.json`)
    await page.goto('/')
    await pedido
    await page.clock.runFor(16_000)
    await expect(dia(page).getByText('Não deu para abrir o versículo de hoje.')).toBeVisible({ timeout: 25_000 })
    await page.unroute('**/biblia/blivre/**')
    await dia(page).getByRole('button', { name: 'Tentar de novo' }).click()
    await expect(dia(page).getByRole('blockquote')).toHaveText(HOJE.texto)
  })

  test('favoritar guarda e desmarca', async ({ page }) => {
    await abrir(page)
    const botao = dia(page).getByRole('button', { name: 'Favoritar' })
    await expect(botao).toHaveAttribute('aria-pressed', 'false')
    await botao.click()
    await expect(botao).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByText('Guardado nos favoritos')).toBeVisible()
    await expect(page.getByRole('link', { name: 'Guardados' })).toContainText('1 favorito')
    await botao.click()
    await expect(botao).toHaveAttribute('aria-pressed', 'false')
  })

  test('compartilhar leva o versículo de hoje para a imagem', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    await page.addInitScript(() => Object.defineProperty(navigator, 'share', { value: undefined }))
    await abrir(page)
    await dia(page).getByRole('link', { name: 'Compartilhar' }).click()
    await expect(page.getByRole('img', { name: `Imagem com o texto: ${HOJE.texto} ${HOJE.nome}, Bíblia Livre.` })).toBeVisible({ timeout: 25_000 })
    // Só o texto continua a dois toques.
    await page.getByRole('button', { name: 'Enviar só o texto' }).click()
    await expect(page.getByText('Texto copiado. Cole onde quiser.')).toBeVisible()
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(`${HOJE.texto}\n\n${HOJE.nome} (Bíblia Livre)`)
  })
})

test.describe('continuar lendo', () => {
  test('quem abre pela primeira vez vê o nome do app e o que há nele. Depois, a saudação e a data', async ({ page }) => {
    await abrir(page)
    await expect(page.getByText('Grão a Grão', { exact: true })).toBeVisible()
    await expect(page.getByText('A Bíblia, lições e jogos, um pouco por dia')).toBeVisible()
    await comDados(page, { leituras: [{ cap: 'JHN.3', em: 400 }] })
    await expect(page.getByText('Bom dia', { exact: true })).toBeVisible()
    await expect(page.getByText('Grão a Grão', { exact: true })).toHaveCount(0)
  })

  test('quem só joga ou faz lições não vê todo dia a apresentação dos livros', async ({ page }) => {
    await comDados(page, { partidas: [{ jogo: 'vf', em: 400, dia: 1, pontos: 40, certas: 5, total: 10 }] })
    await expect(page.getByRole('link', { name: 'Ler a Bíblia Escolha um livro para começar' })).toHaveAttribute('href', '/biblia')
    await expect(page.getByText('Por onde começar')).toHaveCount(0)
  })

  test('quem nunca leu vê por onde começar', async ({ page }) => {
    await abrir(page)
    await expect(page.getByRole('heading', { name: 'Por onde começar' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Marcos' })).toHaveAttribute('href', '/ler?l=MRK&c=1')
    await expect(page.getByRole('link', { name: 'Ver os 66 livros desta edição' })).toHaveAttribute('href', '/biblia')
    await expect(page.getByText('Continuar em')).toHaveCount(0)
  })

  test('volta ao ponto em que parou e mostra até 3 livros, do mais recente ao mais antigo', async ({ page }) => {
    await comDados(page, {
      posicoes: [
        { livro: 'GEN', c: 1, v: 12, em: 100 },
        { livro: 'JHN', c: 15, v: 9, em: 400 },
        { livro: 'PSA', c: 23, v: 2, em: 300 },
        { livro: 'ROM', c: 8, v: 1, em: 200 },
        { livro: 'XXX', c: 1, v: 1, em: 900 },
      ],
    })
    await expect(page.getByRole('heading', { name: 'Continuar em João 15' })).toBeVisible()
    await expect(page.getByText('versículo 9')).toBeVisible()
    await expect(page.getByRole('link', { name: 'Continuar lendo' })).toHaveAttribute('href', '/ler?l=JHN&c=15&v=9')
    const outros = page.getByRole('list', { name: 'Outros livros em andamento' }).getByRole('link')
    await expect(outros).toHaveText([/Salmo 23/, /Romanos 8/])
    await expect(page.getByText('Por onde começar')).toHaveCount(0)
  })

  test('o salmo pede "no", e os outros livros, "em"', async ({ page }) => {
    await comDados(page, { posicoes: [{ livro: 'PSA', c: 1, v: 5, em: 2 }], leituras: [{ cap: 'PSA.1', em: 3 }] })
    await expect(page.getByRole('heading', { name: 'Continuar no Salmo 2', exact: true })).toBeVisible()
    await semear(page, { posicoes: [{ livro: 'ACT', c: 2, v: 5, em: 9 }] })
    await page.reload()
    await expect(page.getByRole('heading', { name: 'Continuar em Atos 2', exact: true })).toBeVisible()
  })

  // A leitura guarda o versículo do topo da tela: no fim de João 15, é um dos últimos, e não o 27.
  test('capítulo terminado leva ao próximo', async ({ page }) => {
    await comDados(page, { posicoes: [{ livro: 'JHN', c: 15, v: 21, em: 5 }], leituras: [{ cap: 'JHN.15', em: 1 }] })
    await expect(page.getByRole('heading', { name: 'Continuar em João 16' })).toBeVisible()
    await expect(page.getByText('João 15 lido')).toBeVisible()
    await expect(page.getByRole('link', { name: 'Continuar lendo' })).toHaveAttribute('href', '/ler?l=JHN&c=16')
  })

  test('quem já leu o capítulo e voltou para reler continua nele', async ({ page }) => {
    await comDados(page, { posicoes: [{ livro: 'JHN', c: 15, v: 4, em: 5 }], leituras: [{ cap: 'JHN.15', em: 1 }] })
    await expect(page.getByRole('link', { name: 'Continuar lendo' })).toHaveAttribute('href', '/ler?l=JHN&c=15&v=4')
  })

  test('lendo de verdade até o fim, o Início oferece o capítulo seguinte', async ({ page }) => {
    await page.goto('/ler?l=JHN&c=15')
    await expect(page.getByText(versiculo('JHN', 15, 1))).toBeVisible({ timeout: 25_000 })
    await page.getByRole('link', { name: 'João 16' }).scrollIntoViewIfNeeded()
    await expect(page.getByText('Capítulo lido')).toBeVisible()
    await abrir(page)
    await expect(page.getByRole('heading', { name: 'Continuar em João 16' })).toBeVisible()
  })

  test('livro terminado leva ao seguinte, e o último convida a escolher outro', async ({ page }) => {
    await comDados(page, { posicoes: [{ livro: 'JHN', c: 21, v: 25, em: 1 }], leituras: [{ cap: 'JHN.21', em: 1 }] })
    await expect(page.getByRole('heading', { name: 'Continuar em Atos 1' })).toBeVisible()
    await comDados(page, { posicoes: [{ livro: 'REV', c: 22, v: 21, em: 2 }], leituras: [{ cap: 'REV.22', em: 2 }] })
    await expect(page.getByRole('heading', { name: 'Você terminou Apocalipse' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Escolher outro livro' })).toHaveAttribute('href', '/biblia')
  })
})

test.describe('guardados', () => {
  const linha = (page: Page) => page.getByRole('link', { name: 'Guardados' })

  test('só com anotações, leva a elas, e conta as de trecho e as de capítulo', async ({ page }) => {
    await comDados(page, {
      notas: ['JHN.3', 'JHN.3.16', 'JHN.3.16-18,20', 'XXX.1'].map((ref, em) => ({ ref, texto: 'uma ideia', em })),
    })
    await expect(linha(page)).toContainText('3 anotações')
    await linha(page).click()
    await expect(page).toHaveURL(/\/guardados\?ver=anotacoes$/)
    await expect(page.getByRole('link', { name: /Anotações/ })).toHaveAttribute('aria-current', 'page')
  })

  test('abre a primeira lista que tem algo', async ({ page }) => {
    await abrir(page)
    await expect(linha(page)).toHaveAttribute('href', '/guardados')
    await semear(page, { favoritos: [{ ref: 'JHN.3.16', em: 1 }], notas: [{ ref: 'JHN.3', texto: 'uma ideia', em: 1 }] })
    await abrir(page)
    await expect(linha(page)).toContainText('1 favorito e 1 anotação')
    await expect(linha(page)).toHaveAttribute('href', '/guardados?ver=favoritos')
  })
})

test.describe('convite para instalar', () => {
  const convite = (page: Page) => page.getByRole('region', { name: 'Instale o Grão a Grão' })

  test('aparece quando o navegador deixa, e "Agora não" esconde por 30 dias', async ({ page }) => {
    await abrir(page)
    await expect(convite(page)).toHaveCount(0)
    await convidar(page)
    await convite(page).getByRole('button', { name: 'Agora não' }).click()
    await expect(convite(page)).toHaveCount(0)

    await page.clock.setFixedTime(new Date('2027-01-20T09:00:00-03:00'))
    await abrir(page)
    await convidar(page)
    await expect(convite(page)).toHaveCount(0)

    await page.clock.setFixedTime(new Date('2027-01-22T09:00:00-03:00'))
    await abrir(page)
    await convidar(page)
    await expect(convite(page)).toBeVisible()
  })

  test('instalar abre a janela do aparelho e depois some', async ({ page }) => {
    await abrir(page)
    await convidar(page)
    await convite(page).getByRole('button', { name: 'Instalar' }).click()
    await expect(convite(page)).toHaveCount(0)
    expect(await page.evaluate(() => (window as unknown as { pediu?: boolean }).pediu)).toBe(true)
  })

  test.describe('no iPhone', () => {
    test.use({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1' })

    test('mostra o passo a passo e avisa que os dados ficam em separado', async ({ page }) => {
      await abrir(page)
      await convite(page).getByRole('button', { name: 'Ver como instalar' }).click()
      const folha = page.getByRole('dialog', { name: 'Como instalar' })
      await expect(folha.getByRole('listitem')).toHaveText([/Compartilhar/, /Adicionar à Tela de Início/, /Adicionar/])
      await expect(folha).toContainText('guarda os dados em separado')
      await expect(folha.getByRole('link', { name: 'Ir para Você' })).toHaveAttribute('href', '/voce')
      await page.keyboard.press('Escape')
      await expect(folha).toHaveCount(0)
    })

    test('não aparece no app já instalado', async ({ page }) => {
      await page.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true }))
      await abrir(page)
      await expect(convite(page)).toHaveCount(0)
    })
  })
})

test.describe('uso sem internet', () => {
  const linha = (page: Page) => page.getByRole('region', { name: 'Uso sem internet' })

  test('mostra o andamento real, diz quando a internet parou e continua depois', async ({ page }) => {
    let cair = false
    let baixados = 0
    let soltar = () => {}
    const espera = new Promise<void>((ok) => (soltar = ok))
    await page.route('**/biblia/blivre/**', async (r) => {
      if (!r.request().url().endsWith(`/${HOJE.l}.json`) && ++baixados > 30) await espera
      return cair ? r.abort() : r.continue()
    })
    await abrir(page)
    await expect(linha(page)).toContainText(/Guardando a Bíblia no aparelho: 3\d de 66 livros/, { timeout: 15_000 })
    cair = true
    soltar()
    await expect(linha(page)).toContainText(/A internet parou .* 3\d de 66 livros/)
    // Quem está em uma versão velha do app não resolve tentando de novo.
    await expect(linha(page)).toContainText('Se aparecer o aviso de nova versão, toque em Atualizar.')
    cair = false
    await linha(page).getByRole('button', { name: 'Tentar de novo' }).click()
    await expect(linha(page)).toHaveCount(0, { timeout: 15_000 })
  })

  test('em economia de dados, pergunta antes', async ({ page }) => {
    await page.addInitScript(() => Object.defineProperty(navigator, 'connection', { value: { saveData: true } }))
    await abrir(page)
    await expect(linha(page)).toContainText('economizando dados')
    await linha(page).getByRole('button', { name: 'Guardar agora' }).click()
    await expect(linha(page)).toHaveCount(0, { timeout: 15_000 })
  })
})

test.describe('versão nova do app', () => {
  test.use({ serviceWorkers: 'allow' })
  test.afterEach(desligarTodos)
  const aviso = (page: Page) => page.getByText('Nova versão disponível')

  /** Abre o app já guardado no aparelho e publica outra versão. A pessoa ainda não voltou a ele. */
  async function comVersaoNova(page: Page, porta: number, rota: string) {
    const servidor = await ligar(porta)
    await page.goto(`http://localhost:${porta}/`)
    await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller)), { timeout: 20_000 }).toBe(true)
    await page.goto(`http://localhost:${porta}${rota}`)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await desligar(servidor)
    await ligar(porta, 'versao-2')
  }
  const chegou = (page: Page) => expect.poll(() => page.evaluate(async () => Boolean((await navigator.serviceWorker.getRegistration())?.waiting)), { timeout: 20_000 }).toBe(true)
  /** Sai do app, passa um tempo fora e volta. */
  async function sairEVoltar(page: Page, volta: string) {
    const estado = (e: string) =>
      page.evaluate((e) => {
        Object.defineProperty(document, 'visibilityState', { value: e, configurable: true })
        document.dispatchEvent(new Event('visibilitychange'))
      }, e)
    await estado('hidden')
    await page.clock.setFixedTime(new Date(volta))
    await estado('visible')
  }

  test('no jogo e no modo grupo o aviso não aparece, e chega quando a pessoa sai', async ({ page }) => {
    test.setTimeout(60_000)
    await comVersaoNova(page, 4341, '/jogar')
    await page.getByRole('link', { name: 'Quem sou eu?' }).click()
    await expect(page).toHaveURL(/quem-sou-eu/)
    await sairEVoltar(page, '2026-12-22T09:05:00-03:00')
    await chegou(page)
    await page.waitForTimeout(800)
    await expect(aviso(page)).toHaveCount(0)
    await page.goBack()
    await expect(aviso(page)).toBeVisible()
    await page.getByRole('link', { name: 'Modo grupo' }).click()
    await expect(page).toHaveURL(/grupo/)
    await expect(aviso(page)).toHaveCount(0)
    // Abrir o app direto em um jogo também não o traz, e nem por isso ele se perde.
    await page.reload()
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await page.waitForTimeout(800)
    await expect(aviso(page)).toHaveCount(0)
    await page.goBack()
    await expect(aviso(page)).toBeVisible()
  })

  test('fechado, não incomoda mais, volta na próxima abertura e ainda atualiza', async ({ page }) => {
    test.setTimeout(60_000)
    await comVersaoNova(page, 4342, '/voce')
    await sairEVoltar(page, '2026-12-22T09:05:00-03:00')
    const fechar = page.getByRole('button', { name: 'Fechar aviso' })
    await expect(aviso(page)).toBeVisible({ timeout: 20_000 })
    await fechar.click()
    await expect(aviso(page)).toHaveCount(0)
    // Nem ao trocar de tela, nem ao voltar logo depois.
    await page.getByRole('link', { name: 'Jogar', exact: true }).last().click()
    await expect(page).toHaveURL(/jogar/)
    await sairEVoltar(page, '2026-12-22T09:20:00-03:00')
    await page.waitForTimeout(800)
    await expect(aviso(page)).toHaveCount(0)
    // O app instalado pode ficar dias aberto por trás: depois de um tempo fora, voltar é abrir de novo.
    await sairEVoltar(page, '2026-12-22T12:00:00-03:00')
    await expect(aviso(page)).toBeVisible()
    await fechar.click()
    await page.reload()
    await expect(aviso(page)).toBeVisible({ timeout: 15_000 })
    const recarregou = page.waitForEvent('load')
    await page.getByRole('button', { name: 'Atualizar' }).click()
    await recarregou
    expect(await page.evaluate(async () => (await navigator.serviceWorker.getRegistration())?.waiting ?? null)).toBeNull()
    await expect(aviso(page)).toHaveCount(0)
  })

  test('sair de uma tela, receber outra versão e nunca atualizar: o aviso está lá em toda abertura', async ({ page }) => {
    test.setTimeout(60_000)
    await comVersaoNova(page, 4343, '/')
    for (const rota of ['/', '/voce', '/planos', '/']) {
      await page.goto(`http://localhost:4343${rota}`)
      await expect(aviso(page)).toBeVisible({ timeout: 20_000 })
      await page.getByRole('button', { name: 'Fechar aviso' }).click()
      await expect(aviso(page)).toHaveCount(0)
    }
  })
})

test('endereço que não existe: explica em português e leva de volta', async ({ page }) => {
  for (const rota of ['/quizz', '/ler/joao/3']) {
    const r = await page.goto(rota)
    expect(r!.status()).toBe(404)
    await expect(page.getByRole('heading', { level: 1, name: 'Esta página não existe' })).toBeVisible()
    await expect(page).toHaveTitle('Página não encontrada | Grão a Grão')
    await expect(page.getByRole('navigation', { name: 'Principal' })).toBeVisible()
    await expect(page.locator('main').getByRole('link', { name: 'Ler na Bíblia' })).toHaveAttribute('href', '/biblia')
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
    }
    await page.locator('main').getByRole('link', { name: 'Ir para o Início' }).click()
    await expect(page).toHaveURL('/')
    await expect(page.getByRole('heading', { level: 1, name: 'Início' })).toBeAttached()
  }
})

test('sem acesso ao banco do aparelho, o Início continua funcionando', async ({ page }) => {
  await page.addInitScript(() => {
    IDBFactory.prototype.open = () => {
      throw new DOMException('Bloqueado', 'SecurityError')
    }
  })
  await abrir(page)
  await expect(page.getByRole('heading', { name: 'Por onde começar' })).toBeVisible()
  await dia(page).getByRole('button', { name: 'Favoritar' }).click()
  await expect(page.getByText('Não deu para guardar neste aparelho.')).toBeVisible()
})

for (const tema of ['light', 'dark'] as const) {
  test(`acessível e sem erros no tema ${tema}`, async ({ page }) => {
    const erros: string[] = []
    page.on('pageerror', (e) => erros.push(String(e)))
    page.on('console', (m) => m.type() === 'error' && erros.push(m.text()))
    await page.emulateMedia({ colorScheme: tema, reducedMotion: 'reduce' })
    await comDados(page, { posicoes: [{ livro: 'JHN', c: 15, v: 9, em: 2 }, { livro: 'PSA', c: 23, v: 2, em: 1 }] })
    await convidar(page)
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
    await expect(page.getByRole('button', { name: 'Instalar' })).toBeVisible()
    expect((await new AxeBuilder({ page }).exclude('nextjs-portal').analyze()).violations).toEqual([])
    expect(erros).toEqual([])
  })
}
