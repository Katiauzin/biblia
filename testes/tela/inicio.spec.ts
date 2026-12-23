import { readFileSync } from 'node:fs'
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { infoLivro } from '../../src/nucleo/livros'
import { desligar, desligarTodos, ligar } from './servidor'
import { DA_BASE, livrosDa, versiculo } from './texto'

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
  await expect(page.locator('#missoes[data-pronto=true]')).toBeVisible()
}
async function comDados(page: Page, dados: Record<string, object[]>) {
  await abrir(page)
  await semear(page, dados)
  await abrir(page)
}
const paraHoje = (page: Page) => page.getByRole('region', { name: 'Para hoje' })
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

  test('o bloco tem a mesma altura em todo dia, do versículo mais curto ao mais comprido', async ({ page }) => {
    const dias = DIAS.map((_, i) => new Date(Date.UTC(2027, 0, 1 + i, 12)))
    const letras = (d: Date) => doDia(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()).texto.length
    dias.sort((a, b) => letras(a) - letras(b))
    const alturas = new Set<number>()
    // Um de cada dez, e os dez mais compridos, que são os que apertam.
    for (const d of [...dias.filter((_, i) => i % 10 === 0), ...dias.slice(-10)]) {
      await page.clock.setFixedTime(d)
      await abrir(page)
      // Nas primeiras visitas, a frase que explica as listras ocupa uma linha a mais.
      const explica = await page.getByText('Cada listra é uma palavra do versículo.').isVisible()
      alturas.add(Math.round((await dia(page).boundingBox())!.height) - (explica ? 28 : 0))
    }
    expect([...alturas]).toHaveLength(1)
  })

  test('sem internet, explica e tenta de novo', async ({ page }) => {
    await page.route(livrosDa(), (r) => r.abort())
    await page.goto('/')
    await expect(dia(page).getByText('Não deu para abrir o versículo de hoje.')).toBeVisible({ timeout: 25_000 })
    await page.unroute(livrosDa())
    await dia(page).getByRole('button', { name: 'Tentar de novo' }).click()
    await expect(dia(page).getByRole('blockquote')).toHaveText(HOJE.texto)
  })

  test('com uma internet que não responde, não espera para sempre', async ({ page }) => {
    await page.clock.install({ time: NOVE_DA_MANHA })
    await page.route(livrosDa(), () => {})
    const pedido = page.waitForRequest(`**/${HOJE.l}.json`)
    await page.goto('/')
    await pedido
    await page.clock.runFor(16_000)
    await expect(dia(page).getByText('Não deu para abrir o versículo de hoje.')).toBeVisible({ timeout: 25_000 })
    await page.unroute(livrosDa())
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
    await expect(page.getByRole('img', { name: `Imagem com o texto: ${HOJE.texto} ${HOJE.nome}, ${DA_BASE.nome}.` })).toBeVisible({ timeout: 25_000 })
    // Só o texto continua a dois toques.
    await page.getByRole('button', { name: 'Enviar só o texto' }).click()
    await expect(page.getByText('Texto copiado. Cole onde quiser.')).toBeVisible()
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(`${HOJE.texto}\n\n${HOJE.nome} (${DA_BASE.nome})`)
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
    await expect(paraHoje(page).getByRole('heading', { name: 'Ler a Bíblia' })).toBeVisible()
    await expect(paraHoje(page).getByRole('link', { name: 'Ver os livros' })).toHaveAttribute('href', '/biblia')
    await expect(page.getByText('Por onde começar')).toHaveCount(0)
  })

  test('quem abre pela primeira vez vê três saídas, e nada de missão, semana ou plano', async ({ page }) => {
    await abrir(page)
    const comecar = page.getByRole('region', { name: 'Por onde começar' })
    await expect(comecar.getByRole('link')).toHaveText([/^Ler a Bíblia aos poucos.*Marcos/, /^Aprender com lições curtas.*Haja luz/, /^Brincar/, 'Ver os 66 livros'])
    for (const [i, href] of ['/ler?l=MRK&c=1', '/licao?l=comeco-1-luz', '/jogar', '/biblia'].entries()) await expect(comecar.getByRole('link').nth(i)).toHaveAttribute('href', href)
    for (const nome of ['Para hoje', 'Sua semana', 'Planos de leitura', 'Guardados']) await expect(page.locator('main').getByText(nome)).toHaveCount(0)
    await comecar.getByRole('link', { name: /^Aprender/ }).click()
    await expect(page).toHaveURL(/\/licao\?l=comeco-1-luz$/)
  })

  // Quem favorita na primeira visita não pode ver a tela trocar debaixo do dedo.
  test('guardar um versículo na primeira visita só acrescenta o caminho para ele', async ({ page }) => {
    await abrir(page)
    await dia(page).getByRole('button', { name: 'Favoritar' }).click()
    await expect(page.getByRole('link', { name: 'Guardados' })).toHaveAttribute('href', '/guardados?ver=favoritos')
    await expect(page.getByRole('heading', { name: 'Por onde começar' })).toBeVisible()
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
    await expect(page.getByText('João 15 já está lido')).toBeVisible()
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
    // A leitura cumpriu a missão de hoje: a linha fica pronta, e a lição é a próxima.
    await expect(paraHoje(page).getByRole('link', { name: /^Ler Próximo: João 16.*Feito/ })).toHaveAttribute('href', '/ler?l=JHN&c=16')
    await expect(paraHoje(page).getByRole('link', { name: 'Começar a lição' })).toBeVisible()
  })

  test('livro terminado leva ao seguinte, e o último convida a escolher outro', async ({ page }) => {
    await comDados(page, { posicoes: [{ livro: 'JHN', c: 21, v: 25, em: 1 }], leituras: [{ cap: 'JHN.21', em: 1 }] })
    await expect(page.getByRole('heading', { name: 'Continuar em Atos 1' })).toBeVisible()
    await comDados(page, { posicoes: [{ livro: 'REV', c: 22, v: 21, em: 2 }], leituras: [{ cap: 'REV.22', em: 2 }] })
    await expect(page.getByRole('heading', { name: 'Você terminou Apocalipse' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Escolher outro livro' })).toHaveAttribute('href', '/biblia')
  })
})

test.describe('para hoje', () => {
  const hoje = Date.UTC(2026, 11, 22) / 86_400_000
  const em = +NOVE_DA_MANHA - 3_600_000
  const POSICAO = { posicoes: [{ livro: 'JHN', c: 15, v: 9, em }] }
  const missao = (modo: string, i = 0) => ({ jogo: 'missao', modo, em: em + i, dia: hoje, pontos: 15, certas: 1, total: 1 })
  const TRES = ['ler', 'licao', 'jogar', 'todas'].map(missao)
  const REVER = { rever: [1, 2, 3].map((n) => ({ item: `quiz/reis-00${n}`, passo: 0, vence: hoje, em })) }
  /** As linhas de fora do bloco aberto, com o nome e o que dizem. */
  const linhas = (page: Page) => paraHoje(page).locator('ul').first().locator(':scope > li')
  const aberta = (page: Page) => paraHoje(page).locator('[data-vez=true]')

  test('a primeira por fazer fica aberta, e as outras, em uma linha', async ({ page }) => {
    await comDados(page, POSICAO)
    await expect(linhas(page)).toHaveCount(3)
    await expect(aberta(page)).toHaveCount(1)
    await expect(aberta(page).getByRole('heading')).toHaveText('Continuar em João 15')
    await expect(linhas(page).nth(1).getByRole('link', { name: /^Lição Haja luz/ })).toHaveAttribute('href', '/licao?l=comeco-1-luz')
    await expect(linhas(page).nth(2).getByRole('link', { name: /^Jogar/ })).toHaveAttribute('href', /^\/[a-z-]+/)
    // Nada fica travado: dá para começar por qualquer uma.
    await linhas(page).nth(1).getByRole('link').click()
    await expect(page).toHaveURL(/\/licao\?l=comeco-1-luz$/)
  })

  test('a feita vira um retalho pronto, continua aberta ao toque, e a próxima abre', async ({ page }) => {
    await comDados(page, { ...POSICAO, partidas: [missao('ler')] })
    await expect(linhas(page).nth(0)).toHaveAttribute('data-feita', 'true')
    await expect(linhas(page).nth(0).getByRole('link', { name: /^Ler Continuar em João 15.*Feito/ })).toHaveAttribute('href', '/ler?l=JHN&c=15&v=9')
    await expect(aberta(page).getByRole('heading')).toHaveText('Haja luz')
    await expect(aberta(page).getByRole('link', { name: 'Começar a lição' })).toHaveAttribute('href', '/licao?l=comeco-1-luz')
    await semear(page, { partidas: [missao('licao', 1)] })
    await abrir(page)
    await expect(aberta(page).getByRole('link')).toHaveText('Jogar')
  })

  test('com a leitura do dia feita, a linha diz o que vem depois, e não que aquele capítulo foi lido', async ({ page }) => {
    const ler = linhas(page).nth(0)
    // Quem só fez o Fio do dia ainda não começou livro nenhum.
    await comDados(page, { partidas: [missao('ler')] })
    await expect(ler).toHaveText('Ler Escolher um livroFeito')
    // Com um plano, o próximo é o dele, e nada dele foi lido.
    await semear(page, { planos: [{ id: 'salmos30', inicio: hoje, depois: [], em }] })
    await abrir(page)
    await expect(ler).toHaveText('Ler Próximo: Salmo 1, do seu planoFeito')
    await expect(ler.getByRole('link')).toHaveAttribute('href', /^\/ler\?l=PSA&c=1&de=planos/)
    await semear(page, { lidosNoPlano: [{ plano: 'salmos30', t: 'PSA.1', em }] })
    await abrir(page)
    await expect(ler).toHaveText('Ler Próximo: Salmo 2, do seu planoFeito')
  })

  test('terminado o último livro, a linha feita convida a escolher outro', async ({ page }) => {
    await comDados(page, { posicoes: [{ livro: 'REV', c: 22, v: 21, em }], leituras: [{ cap: 'REV.22', em }], partidas: [missao('ler')] })
    await expect(linhas(page).nth(0)).toHaveText('Ler Escolher outro livroFeito')
  })

  test('com as três, o dia está costurado, "Quero mais" leva a Jogar e amanhã começa de novo', async ({ page }) => {
    await comDados(page, { ...POSICAO, partidas: TRES })
    await expect(paraHoje(page)).toContainText(/Por hoje está costurado\.\s*Até amanhã\./)
    await expect(aberta(page)).toHaveCount(0)
    await expect(linhas(page).getByText(/^Feit[oa]$/)).toHaveCount(3)
    await expect(paraHoje(page).getByRole('link', { name: 'Quero mais' })).toHaveAttribute('href', '/jogar')
    // Com o app aberto na virada do dia, as de amanhã chegam sozinhas.
    await page.clock.setFixedTime(new Date('2026-12-23T00:01:00-03:00'))
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
    await expect(aberta(page).getByRole('heading')).toHaveText('Continuar em João 15')
    await expect(page.getByText('Por hoje está costurado')).toHaveCount(0)
  })

  test('Rever só aparece quando há o que rever, e nunca impede o fim do dia', async ({ page }) => {
    await comDados(page, POSICAO)
    await expect(paraHoje(page).getByRole('link', { name: /^Rever/ })).toHaveCount(0)
    await semear(page, { ...REVER, partidas: TRES })
    await abrir(page)
    await expect(linhas(page)).toHaveCount(4)
    await expect(paraHoje(page).getByRole('link', { name: /^Rever 3 coisas que você já viu/ })).toHaveAttribute('href', '/rever')
    await expect(page.getByText('Por hoje está costurado.')).toBeVisible()
  })

  test('com um plano, a leitura de hoje vem primeiro, e onde a pessoa parou continua à mão', async ({ page }) => {
    await comDados(page, { ...POSICAO, planos: [{ id: 'salmos30', inicio: hoje, depois: [], em }] })
    await expect(aberta(page)).toContainText('Do seu plano: dia 1 de 30')
    await expect(aberta(page).getByRole('link', { name: 'Ler Salmo 1' })).toHaveAttribute('href', /^\/ler\?l=PSA&c=1&de=planos/)
    await expect(aberta(page).getByRole('link', { name: 'João 15' })).toHaveAttribute('href', '/ler?l=JHN&c=15&v=9')
    await expect(page.getByRole('link', { name: /^Planos de leitura/ })).toContainText('Salmos e Provérbios em 30 dias: dia 1')
    await aberta(page).getByRole('link', { name: 'Ler Salmo 1' }).click()
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Salmo 1', { timeout: 25_000 })
  })

  test('quem parou no meio da lição continua dela', async ({ page }) => {
    await comDados(page, { ...POSICAO, partidas: [missao('ler')] })
    await expect(aberta(page).getByRole('link')).toHaveText('Começar a lição')
    await page.evaluate(() => sessionStorage.setItem('graoagrao.licao.comeco-1-luz', '{"id":"x","etapa":"fazer","itens":[]}'))
    await abrir(page)
    await expect(aberta(page).getByRole('link')).toHaveText('Continuar a lição')
    // Fechada, a linha também diz.
    await semear(page, { partidas: [missao('licao', 1)] })
    await abrir(page)
    await expect(linhas(page).nth(1)).toContainText('Continuar: Haja luz')
  })

  test('quem parou no meio do Desafio do dia continua dele', async ({ page }) => {
    await comDados(page, { ...POSICAO, partidas: [missao('ler'), missao('licao', 1)] })
    await page.goto('/quiz?modo=dia')
    const peca = page.getByRole('group', { name: 'Alternativas' }).getByRole('button').first()
    await expect(peca).toBeVisible({ timeout: 25_000 })
    // A tela ignora o toque que chega junto com a pergunta.
    await page.waitForTimeout(420)
    await peca.click()
    await expect(page.getByRole('group', { name: 'Resposta' })).toBeVisible()
    await abrir(page)
    await expect(aberta(page).getByRole('heading')).toHaveText('Desafio do dia')
    await aberta(page).getByRole('link', { name: 'Continuar o desafio' }).click()
    await expect(page).toHaveURL(/\/quiz/)
    await expect(page.getByRole('img', { name: '1 de 5 respondidas' })).toBeVisible({ timeout: 25_000 })
  })

  test('o teclado percorre o bloco na ordem em que se lê', async ({ page }) => {
    await comDados(page, { ...POSICAO, ...REVER, partidas: [missao('ler')] })
    const vistos: string[] = []
    await paraHoje(page).getByRole('link').first().focus()
    for (let i = 0; i < 4; i++) {
      vistos.push(await page.evaluate(() => document.activeElement!.textContent!.trim()))
      const contorno = await page.evaluate(() => getComputedStyle(document.activeElement!).outlineStyle)
      expect(contorno).not.toBe('none')
      await page.keyboard.press('Tab')
    }
    expect(vistos).toEqual([expect.stringMatching(/^Ler/), 'Começar a lição', expect.stringMatching(/^Jogar/), expect.stringMatching(/^Rever/)])
  })

  test('com o teclado, a tela inteira vai de cima a baixo, sem foco escondido atrás do menu', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    const notas = Array.from({ length: 10 }, (_, i) => ({ ref: `PSA.${i + 1}`, texto: 'uma ideia', em }))
    await comDados(page, { ...POSICAO, ...REVER, notas })
    await expect(page.getByRole('button', { name: 'Fazer backup' })).toBeEnabled()
    const vistos: string[] = []
    await page.locator('main').locator('a[href], button').filter({ visible: true }).first().focus()
    for (let i = 0; i < 40 && vistos.at(-1) !== 'Agora não'; i++) {
      const { nome, coberto } = await page.evaluate(() => {
        const e = document.activeElement as HTMLElement
        const r = e.getBoundingClientRect()
        const menu = document.querySelector('nav[aria-label="Principal"]')!.getBoundingClientRect()
        return { nome: e.getAttribute('aria-label') ?? e.textContent!.trim(), coberto: r.top >= menu.top && menu.top > innerHeight / 2 }
      })
      expect(coberto, nome).toBe(false)
      vistos.push(nome)
      await page.keyboard.press('Tab')
    }
    const ordem = ['Ler, pensar e orar', 'Continuar lendo', 'Lição', 'Jogar', 'Rever', 'Sequência|Sua semana|Vamos|Que bom', 'Planos de leitura', 'Guardados', 'Fazer backup', 'Agora não'].map((n) => vistos.findIndex((v) => new RegExp(`^(${n})`).test(v)))
    expect(ordem).not.toContain(-1)
    expect(ordem).toEqual([...ordem].sort((a, b) => a - b))
  })

  test('sem movimento, o pano do fim do dia já nasce pronto', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await comDados(page, { ...POSICAO, partidas: TRES })
    await expect(page.getByText('Por hoje está costurado.')).toBeVisible()
    expect(await page.evaluate(() => document.querySelector('#missoes')!.getAnimations({ subtree: true }).length)).toBe(0)
  })

  for (const [largura, altura] of [
    [160, 284],
    [195, 422],
    [320, 568],
    [390, 844],
    [844, 390],
    [1280, 800],
  ])
    test(`${largura}x${altura}: nada passa do lado, e todo alvo tem tamanho de dedo`, async ({ page }) => {
      await page.setViewportSize({ width: largura, height: altura })
      const conferir = async (quando: string) => {
        expect(await page.evaluate(() => document.documentElement.scrollWidth), quando).toBeLessThanOrEqual(largura)
        const cortados = await page.locator('main section, main nav').locator('*').evaluateAll((l) =>
          l.filter((e) => e instanceof HTMLElement && !e.closest('.so, [aria-labelledby="dia"]') && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline').map((e) => e.textContent),
        )
        expect(cortados, quando).toEqual([])
        for (const l of await page.locator('#missoes a, nav[aria-label="Atalhos"] a, section[aria-labelledby="copia"] button').all()) expect((await l.boundingBox())!.height, quando).toBeGreaterThanOrEqual(44)
      }
      await abrir(page)
      await conferir('primeira visita')
      const notas = Array.from({ length: 10 }, (_, i) => ({ ref: `PSA.${i + 1}`, texto: 'uma ideia', em }))
      await comDados(page, { posicoes: [{ livro: '1TH', c: 4, v: 7, em }, { livro: 'LAM', c: 3, v: 2, em: em - 1 }, { livro: 'ECC', c: 3, v: 2, em: em - 2 }], ...REVER, notas })
      await expect(page.getByRole('region', { name: /Quer fazer um backup/ })).toBeVisible()
      await conferir('por fazer')
      await semear(page, { partidas: TRES })
      await abrir(page)
      await conferir('três feitas')
    })

  test('quem volta vê tudo em até 1.300 px, em um celular de 390', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await comDados(page, { posicoes: [...POSICAO.posicoes, { livro: 'PSA', c: 23, v: 2, em: em - 5 }], dias: [1, 2, 4].map((n) => ({ dia: hoje - n, em })), favoritos: [{ ref: 'JHN.3.16', em }] })
    await expect(page.getByRole('region', { name: 'Uso sem internet' })).toHaveCount(0, { timeout: 60_000 })
    const altura = async () => {
      await expect(page.getByRole('link', { name: 'Guardados' })).toContainText('1 favorito')
      return page.evaluate(() => document.documentElement.scrollHeight)
    }
    expect(await altura(), 'por fazer').toBeLessThanOrEqual(1300)
    // Depois da terceira visita, o versículo não explica mais as listras.
    await semear(page, REVER)
    await abrir(page)
    await abrir(page)
    await expect(linhas(page)).toHaveCount(4)
    expect(await altura(), 'por fazer, com Rever').toBeLessThanOrEqual(1300)
    await semear(page, { partidas: TRES })
    await abrir(page)
    await expect(page.getByText('Por hoje está costurado.')).toBeVisible()
    expect(await altura(), 'tudo feito').toBeLessThanOrEqual(1300)
  })
})

test.describe('lembrar de fazer um backup', () => {
  const em = +NOVE_DA_MANHA - 3_600_000
  const notas = (n: number) => Array.from({ length: n }, (_, i) => ({ ref: `PSA.${i + 1}`, texto: 'uma ideia', em }))
  const cartao = (page: Page) => page.getByRole('region', { name: 'Seu pano está grande. Quer fazer um backup?' })

  test('só com 10 anotações ou 30 dias, e fica no fim da tela', async ({ page }) => {
    await comDados(page, { posicoes: [{ livro: 'JHN', c: 15, v: 9, em }], notas: notas(9) })
    await expect(page.getByRole('link', { name: 'Guardados' })).toContainText('9 anotações')
    await page.waitForTimeout(400)
    await expect(cartao(page)).toHaveCount(0)
    await comDados(page, { notas: notas(10) })
    await expect(cartao(page)).toBeVisible()
    expect(await page.locator('main section').last().getAttribute('aria-labelledby')).toBe('copia')
    // A mesma palavra de Ajustes, e o caminho para trazer de volta.
    await expect(cartao(page)).toContainText('Para trazer de volta, vá em Você, toque em Ajustes e escolha “Trazer de um backup”.')
    await expect(cartao(page)).not.toContainText('cópia')
  })

  test('com 30 dias também, e "Agora não" some por 30 dias', async ({ page }) => {
    await comDados(page, { dias: Array.from({ length: 30 }, (_, i) => ({ dia: Date.UTC(2026, 11, 22) / 86_400_000 - i, em })) })
    await cartao(page).getByRole('button', { name: 'Agora não' }).click()
    await expect(cartao(page)).toHaveCount(0)
    await page.clock.setFixedTime(new Date('2027-01-20T09:00:00-03:00'))
    await abrir(page)
    await page.waitForTimeout(400)
    await expect(cartao(page)).toHaveCount(0)
    await page.clock.setFixedTime(new Date('2027-01-22T09:00:00-03:00'))
    await abrir(page)
    await expect(cartao(page)).toBeVisible()
  })

  test('guardar baixa o arquivo e o cartão some. Volta em 60 dias, e só com coisa nova', async ({ page }) => {
    await page.addInitScript(() => Object.defineProperty(navigator, 'canShare', { value: undefined }))
    await comDados(page, { posicoes: [{ livro: 'JHN', c: 15, v: 9, em }], notas: notas(12) })
    const baixou = page.waitForEvent('download')
    await cartao(page).getByRole('button', { name: 'Fazer backup' }).click()
    const arquivo = await baixou
    expect(arquivo.suggestedFilename()).toMatch(/^grao-a-grao/)
    expect(JSON.stringify(JSON.parse(readFileSync(await arquivo.path(), 'utf8')))).toContain('uma ideia')
    await expect(page.getByText(/^Backup baixado/)).toBeVisible()
    await expect(cartao(page)).toHaveCount(0)

    const depois = new Date('2027-02-25T09:00:00-03:00')
    await page.clock.setFixedTime(depois)
    await abrir(page)
    await page.waitForTimeout(400)
    await expect(cartao(page)).toHaveCount(0)
    await semear(page, { notas: [{ ref: 'GEN.1', texto: 'outra ideia', em: +depois - 1000 }] })
    await abrir(page)
    await expect(cartao(page)).toBeVisible()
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
    await comDados(page, { posicoes: [{ livro: 'JHN', c: 15, v: 9, em: 1 }] })
    await expect(linha(page)).toContainText('O que você marcar fica aqui')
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
      await expect(folha.getByRole('link', { name: 'Ir para o backup' })).toHaveAttribute('href', '/ajustes?ver=backup#backup')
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
    await page.route(livrosDa(), async (r) => {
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
    test.setTimeout(90_000)
    const erros: string[] = []
    page.on('pageerror', (e) => erros.push(String(e)))
    page.on('console', (m) => m.type() === 'error' && erros.push(m.text()))
    await page.emulateMedia({ colorScheme: tema, reducedMotion: 'reduce' })
    const conferir = async (quando: string) => {
      await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
      expect((await new AxeBuilder({ page }).exclude('nextjs-portal').analyze()).violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' ')}`), quando).toEqual([])
    }
    await abrir(page)
    await conferir('primeira visita')
    const em = +NOVE_DA_MANHA - 3_600_000
    const notas = Array.from({ length: 10 }, (_, i) => ({ ref: `PSA.${i + 1}`, texto: 'uma ideia', em }))
    await comDados(page, { posicoes: [{ livro: 'JHN', c: 15, v: 9, em: 2 }, { livro: 'PSA', c: 23, v: 2, em: 1 }], notas })
    await convidar(page)
    await expect(page.getByRole('button', { name: 'Instalar' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Fazer backup' })).toBeEnabled()
    await conferir('por fazer')
    // Cada missão feita abre a próxima, com outro pano.
    for (const [i, modo] of ['ler', 'licao', 'jogar'].entries()) {
      await semear(page, { partidas: [{ jogo: 'missao', modo, em: em + i, dia: Date.UTC(2026, 11, 22) / 86_400_000, pontos: 15, certas: 1, total: 1 }] })
      await abrir(page)
      await expect(paraHoje(page).getByText(/^Feit[oa]$/)).toHaveCount(i + 1)
      await conferir(modo)
    }
    expect(erros).toEqual([])
  })
}
