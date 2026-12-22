import { readFileSync } from 'node:fs'
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Download, type Page } from '@playwright/test'
import { desligar, desligarTodos, ligar } from './servidor'
import { versiculo } from './texto'

const JOAO = versiculo('JHN', 3, 16)
const seguidos = (l: string, c: number, de: number, ate: number) => Array.from({ length: ate - de + 1 }, (_, i) => versiculo(l, c, de + i)).join(' ')
const previa = (page: Page) => page.getByRole('img', { name: /^Imagem com o texto/ })
const radio = (page: Page, name: string) => page.getByRole('radio', { name })
const botao = (page: Page, name: string) => page.getByRole('button', { name })
const FUNDOS = ['Rede', 'Trama', 'Franja', 'Novelo']
const FORMATOS = [
  ['Quadrado', 1080, 1080],
  ['Retrato', 1080, 1350],
  ['Status', 1080, 1920],
] as const

type Espiao = { enviados: { nome?: string; tipo?: string; texto?: string }[]; resposta?: string }
/** Um aparelho que compartilha arquivos. `resposta` é o erro que ele devolve. */
const comEnvio = (page: Page, resposta?: string) =>
  page.addInitScript((resposta) => {
    const w = window as unknown as Espiao
    w.enviados = []
    navigator.canShare = () => true
    navigator.share = async (d) => {
      w.enviados.push({ nome: d?.files?.[0].name, tipo: d?.files?.[0].type, texto: d?.text })
      await new Promise((ok) => setTimeout(ok, 150))
      if (resposta) throw new DOMException('', resposta)
    }
  }, resposta)
const semEnvio = (page: Page) =>
  page.addInitScript(() => {
    for (const k of ['share', 'canShare']) Object.defineProperty(navigator, k, { value: undefined })
  })
const enviados = (page: Page) => page.evaluate(() => (window as unknown as Espiao).enviados)

async function abrir(page: Page, ref: string) {
  await page.goto(`/compartilhar?ref=${ref}`)
  await expect(previa(page)).toBeVisible({ timeout: 25_000 })
}
async function baixar(page: Page): Promise<Download> {
  const [d] = await Promise.all([page.waitForEvent('download'), botao(page, 'Baixar imagem').click()])
  return d
}
/** Escolhe e espera a imagem nova aparecer: ela vem um quadro depois do toque. */
async function escolher(page: Page, name: string) {
  await radio(page, name).check()
  await page.evaluate(async () => {
    for (let i = 0; i < 3; i++) await new Promise((ok) => requestAnimationFrame(() => setTimeout(ok)))
  })
}
/** Largura, altura e as cores de algumas linhas do arquivo, aberto de verdade pelo navegador. */
async function abrirArquivo(page: Page, d: Download, linhas: number[]) {
  const dados = readFileSync(await d.path()).toString('base64')
  return page.evaluate(
    async ([dados, linhas]) => {
      const img = new Image()
      img.src = `data:image/jpeg;base64,${dados}`
      await img.decode()
      const c = document.createElement('canvas')
      c.width = img.naturalWidth
      c.height = img.naturalHeight
      const t = c.getContext('2d')!
      t.drawImage(img, 0, 0)
      const cores = linhas.map((y) => {
        const p = t.getImageData(0, y, c.width, 1).data
        return new Set(Array.from({ length: c.width }, (_, x) => p.slice(x * 4, x * 4 + 3).join())).size
      })
      return { w: c.width, h: c.height, cores }
    },
    [dados, linhas] as const,
  )
}

test('baixa um JPEG com nome legível, igual à prévia', async ({ page }) => {
  await semEnvio(page)
  await abrir(page, 'JHN.3.16')
  await expect(page.getByRole('heading', { level: 1, name: 'Compartilhar' })).toBeVisible()
  await expect(previa(page)).toHaveAccessibleName(`Imagem com o texto: ${JOAO} João 3:16, Bíblia Livre.`)
  await expect(botao(page, 'Compartilhar imagem')).toHaveCount(0)
  await page.waitForTimeout(900)
  const d = await baixar(page)
  expect(d.suggestedFilename()).toBe('joao-3-16.jpg')
  await expect(page.getByText('Imagem baixada: joao-3-16.jpg')).toBeVisible()
  // O arquivo saiu antes da animação, já inteiro: tem de ser a mesma imagem que ficou na tela.
  const naTela = await previa(page).evaluate((c: HTMLCanvasElement) => c.toDataURL('image/jpeg', 0.92).split(',')[1])
  expect(readFileSync(await d.path()).toString('base64')).toBe(naTela)
  // O começo de todo JPEG.
  expect(readFileSync(await d.path()).subarray(0, 3).toString('hex')).toBe('ffd8ff')
  const { w, h, cores } = await abrirArquivo(page, d, [20])
  expect([w, h]).toEqual([1080, 1080])
  expect(cores[0]).toBeGreaterThan(3)
})

test('o chão da imagem é pano, e em nenhum fio o texto perde contraste', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('graoagrao.ajustes', '{"animacoes":"reduzir"}'))
  await abrir(page, 'JHN.3.16')
  for (const [fundo, letra] of [
    ['Rede', '#fbfcfb'],
    ['Trama', '#fbfcfb'],
    ['Franja', '#12313a'],
    ['Novelo', '#12313a'],
  ]) {
    await escolher(page, fundo)
    // Embaixo do crédito só há o chão.
    const { cores, pior } = await previa(page).evaluate((c: HTMLCanvasElement, letra) => {
      const luz = (cor: number[]) => cor.map((x) => (x / 255 <= 0.04045 ? x / 255 / 12.92 : ((x / 255 + 0.055) / 1.055) ** 2.4)).reduce((s, x, i) => s + x * [0.2126, 0.7152, 0.0722][i], 0)
      const l = luz([1, 3, 5].map((i) => parseInt(letra.slice(i, i + 2), 16)))
      const d = c.getContext('2d')!.getImageData(0, 1015, 1080, 60).data
      const cores = new Map<string, number>()
      for (let i = 0; i < d.length; i += 4) {
        const cor = [d[i], d[i + 1], d[i + 2]]
        if (!cores.has(cor.join())) cores.set(cor.join(), luz(cor))
      }
      return { cores: cores.size, pior: Math.min(...[...cores.values()].map((x) => (Math.max(x, l) + 0.05) / (Math.min(x, l) + 0.05))) }
    }, letra)
    expect(cores, fundo).toBeGreaterThan(10)
    expect(pior, fundo).toBeGreaterThanOrEqual(4.5)
  }
})

test('se as peças do pano não chegarem, a imagem sai lisa, mas sai', async ({ page }) => {
  await semEnvio(page)
  await page.route('**/pano/**', (r) => r.abort())
  await abrir(page, 'JHN.3.16')
  await page.waitForTimeout(500)
  const { w, cores } = await abrirArquivo(page, await baixar(page), [20, 1070])
  expect([w, cores[1]]).toEqual([1080, 1])
  expect(cores[0]).toBeGreaterThan(3)
})

test.describe('sem internet', () => {
  test.use({ serviceWorkers: 'allow' })
  test.afterEach(async () => void (await desligarTodos()))

  test('com o servidor desligado, a imagem sai igual, com o pano', async ({ page }) => {
    const servidor = await ligar(4327)
    await page.addInitScript(() => localStorage.setItem('graoagrao.ajustes', '{"animacoes":"reduzir"}'))
    const imagem = () => previa(page).evaluate((c: HTMLCanvasElement) => c.toDataURL())
    await page.goto('http://localhost:4327/')
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => null))
    await page.goto('http://localhost:4327/compartilhar?ref=JHN.3.16')
    await expect(previa(page)).toBeVisible({ timeout: 25_000 })
    await page.waitForTimeout(800)
    const antes = await imagem()
    await desligar(servidor)
    await page.reload()
    await expect(previa(page)).toBeVisible({ timeout: 25_000 })
    await expect.poll(imagem).toBe(antes)
  })
})

test('versículo incompleto na fonte: avisa antes, sem impedir nem mudar os botões de lugar', async ({ page }) => {
  const aviso = page.getByText(/^Nesta edição, falta o fim de/)
  await comEnvio(page)
  for (const [width, height] of [
    [390, 844],
    [320, 568],
    [844, 390],
    [195, 422],
  ]) {
    await page.setViewportSize({ width, height })
    await abrir(page, 'JHN.3.16')
    await expect(aviso).toHaveCount(0)
    const lugar = await botao(page, 'Compartilhar imagem').boundingBox()
    for (const [ref, nome] of [
      ['1KI.12.32', '1 Reis 12:32'],
      ['2CH.28.8-9', '2 Crônicas 28:9'],
      ['DEU.5.14', 'Deuteronômio 5:14'],
    ]) {
      await abrir(page, ref)
      await expect(aviso).toHaveText(`Nesta edição, falta o fim de ${nome}.`)
      if (width > 320) await expect(aviso).toBeInViewport({ ratio: 1 })
      expect(await botao(page, 'Compartilhar imagem').boundingBox()).toEqual(lugar)
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
      const [i, a] = [(await previa(page).boundingBox())!, (await aviso.boundingBox())!]
      expect(i.y + i.height).toBeLessThanOrEqual(a.y)
    }
  }
  await botao(page, 'Compartilhar imagem').click()
  await expect.poll(async () => (await enviados(page)).length).toBe(1)
})

test('os 4 fundos nos 3 formatos dão 12 imagens diferentes, no tamanho certo e leves', async ({ page }) => {
  await semEnvio(page)
  await abrir(page, 'PSA.23.1')
  const vistas = new Set<string>()
  for (const [formato, w, h] of FORMATOS) {
    await radio(page, formato).check()
    for (const fundo of FUNDOS) {
      await radio(page, fundo).check()
      await page.waitForTimeout(800)
      const d = await baixar(page)
      const arquivo = readFileSync(await d.path())
      expect(arquivo.length, `${fundo} ${formato}`).toBeLessThan(1_000_000)
      vistas.add(arquivo.toString('base64'))
      expect(await abrirArquivo(page, d, [0]), `${fundo} ${formato}`).toMatchObject({ w, h })
    }
  }
  expect(vistas.size).toBe(12)
})

test('compartilha o arquivo, e dois toques contam um só', async ({ page }) => {
  await comEnvio(page)
  await abrir(page, 'JHN.3.16-17')
  await page.waitForTimeout(500)
  await botao(page, 'Compartilhar imagem').dblclick()
  await expect(page.getByText('Imagem compartilhada.')).toBeVisible()
  expect(await enviados(page)).toEqual([{ nome: 'joao-3-16-17.jpg', tipo: 'image/jpeg', texto: undefined }])
})

test('cancelar não é erro; recusa explica o que fazer', async ({ page, browser }) => {
  await comEnvio(page, 'AbortError')
  await abrir(page, 'JHN.3.16')
  await page.waitForTimeout(500)
  await botao(page, 'Compartilhar imagem').click()
  await page.waitForTimeout(500)
  await expect(page.locator('[data-aviso]')).toHaveCount(0)

  const outra = await browser.newPage()
  await comEnvio(outra, 'NotAllowedError')
  await abrir(outra, 'JHN.3.16')
  await outra.waitForTimeout(500)
  await botao(outra, 'Compartilhar imagem').click()
  await expect(outra.getByText('Não deu para compartilhar. Tente de novo ou baixe a imagem.')).toBeVisible()
  await outra.close()
})

test('se o aparelho não avisa que o compartilhamento fechou, os botões continuam respondendo', async ({ page }) => {
  await page.addInitScript(() => {
    navigator.canShare = () => true
    navigator.share = () => new Promise(() => {})
  })
  await abrir(page, 'JHN.3.16')
  await page.waitForTimeout(500)
  await botao(page, 'Compartilhar imagem').click()
  await page.waitForTimeout(1700)
  expect((await baixar(page)).suggestedFilename()).toBe('joao-3-16.jpg')
})

test('quem baixa antes de a imagem ficar pronta recebe a imagem inteira', async ({ page, browser }) => {
  const bytes = async (p: Page) => {
    await semEnvio(p)
    await abrir(p, 'EST.8.9')
    await radio(p, 'Status').check()
    const d = await baixar(p)
    expect(await abrirArquivo(p, d, [])).toMatchObject({ w: 1080, h: 1920 })
    return readFileSync(await d.path())
  }
  const lenta = await browser.newPage()
  await lenta.addInitScript(() => (HTMLCanvasElement.prototype.toBlob = () => {}))
  const naHora = await bytes(lenta)
  await page.addInitScript(() => localStorage.setItem('graoagrao.ajustes', '{"animacoes":"reduzir"}'))
  expect(naHora.equals(await bytes(page))).toBe(true)
  await lenta.close()
})

test('ao tocar em um formato, o botão muda primeiro, a imagem vem depois, e o arquivo por último', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('graoagrao.ajustes', '{"animacoes":"reduzir"}'))
  await abrir(page, 'JHN.3.16')
  await page.waitForTimeout(1500)
  const ordem = await page.evaluate(async () => {
    const ordem: string[] = []
    const anotar = (o: string) => void (o !== ordem.at(-1) && ordem.push(o))
    const { fillText } = CanvasRenderingContext2D.prototype
    CanvasRenderingContext2D.prototype.fillText = function (...a) {
      anotar('pintou')
      fillText.apply(this, a)
    }
    const { toBlob } = HTMLCanvasElement.prototype
    HTMLCanvasElement.prototype.toBlob = function (...a) {
      anotar('fez o arquivo')
      toBlob.apply(this, a)
    }
    // Um quadro só aparece depois do que foi pedido para ele.
    const quadro = () => requestAnimationFrame(() => (anotar('mostrou'), quadro()))
    quadro()
    const status = [...document.querySelectorAll('input')].find((e) => e.closest('label')!.textContent === 'Status')!
    status.click()
    anotar(status.checked ? 'marcou' : 'não marcou')
    await new Promise((ok) => setTimeout(ok, 2000))
    return ordem
  })
  expect(ordem).toEqual(['marcou', 'mostrou', 'pintou', 'mostrou', 'fez o arquivo', 'mostrou'])
})

test('quem escolhe e compartilha em seguida manda a imagem que escolheu, no próprio toque', async ({ page }) => {
  await comEnvio(page)
  await abrir(page, 'JHN.3.16')
  await page.waitForTimeout(1500)
  const tamanhos = await page.evaluate(async () => {
    const mandados: File[] = []
    navigator.share = async (d) => void mandados.push(d!.files![0])
    const tocar = (nome: string) => [...document.querySelectorAll<HTMLElement>('input, button')].find((e) => (e.closest('label') ?? e).textContent === nome)!.click()
    const tamanhos = []
    for (const formato of ['Status', 'Retrato', 'Quadrado']) {
      tocar(formato)
      tocar('Compartilhar imagem')
      const { width, height } = await createImageBitmap(mandados.pop()!)
      tamanhos.push([width, height])
      await new Promise((ok) => setTimeout(ok, 100))
    }
    return tamanhos
  })
  expect(tamanhos).toEqual([
    [1080, 1920],
    [1080, 1350],
    [1080, 1080],
  ])
})

test('envia só o texto, com a referência', async ({ page, browser }) => {
  await comEnvio(page)
  await abrir(page, 'MRK.5.19')
  await expect(previa(page)).toHaveAccessibleName(/ Marcos 5:18-19, Bíblia Livre\.$/)
  await botao(page, 'Enviar só o texto').click()
  const texto = `${versiculo('MRK', 5, 19)}\n\nMarcos 5:18-19 (Bíblia Livre)`
  await expect.poll(() => enviados(page)).toEqual([{ texto }])

  const semNada = await browser.newContext({ permissions: ['clipboard-read', 'clipboard-write'] })
  const outra = await semNada.newPage()
  await semEnvio(outra)
  await abrir(outra, 'MRK.5.19')
  await botao(outra, 'Enviar só o texto').click()
  await expect(outra.getByText('Texto copiado. Cole onde quiser.')).toBeVisible()
  expect(await outra.evaluate(() => navigator.clipboard.readText())).toBe(texto)
  await semNada.close()
})

test('fundo e formato mudam pelo teclado e ficam lembrados', async ({ page }) => {
  await abrir(page, 'JHN.3.16')
  await expect(radio(page, 'Rede')).toBeChecked()
  await radio(page, 'Rede').focus()
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowRight')
  await expect(radio(page, 'Franja')).toBeChecked()
  await page.keyboard.press('Tab')
  await expect(radio(page, 'Quadrado')).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await expect(previa(page)).toHaveAttribute('height', '1350')
  await page.reload()
  await expect(radio(page, 'Franja')).toBeChecked({ timeout: 25_000 })
  await expect(radio(page, 'Retrato')).toBeChecked()
  await expect(previa(page)).toHaveAttribute('height', '1350')
})

test('escolha guardada que não existe mais não quebra a tela', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('graoagrao.imagem', '{"fundo":"mar","formato":7}'))
  await abrir(page, 'JHN.3.16')
  await expect(radio(page, 'Rede')).toBeChecked()
  await expect(radio(page, 'Quadrado')).toBeChecked()
})

test('trocar o formato não tira os botões do lugar', async ({ page }) => {
  await abrir(page, 'JHN.3.16')
  const antes = await botao(page, 'Baixar imagem').boundingBox()
  for (const [formato, w, h] of FORMATOS) {
    await radio(page, formato).check()
    await page.waitForTimeout(400)
    expect(await botao(page, 'Baixar imagem').boundingBox()).toEqual(antes)
    const r = (await previa(page).boundingBox())!
    expect(r.width / r.height).toBeCloseTo(w / h, 1)
  }
})

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1'
test.describe('no iPhone', () => {
  test.use({ userAgent: IPHONE })
  const dica = (page: Page) => page.getByText('Para guardar em Fotos, use Compartilhar imagem.')

  test('compartilhar já guarda em Fotos: baixar só aparece se o envio for recusado', async ({ page }) => {
    await comEnvio(page, 'NotAllowedError')
    await abrir(page, 'JHN.3.16')
    await expect(dica(page)).toBeVisible()
    await expect(botao(page, 'Baixar imagem')).toHaveCount(0)
    await page.waitForTimeout(500)
    await botao(page, 'Compartilhar imagem').click()
    await expect(page.getByText('Não deu para compartilhar. Tente de novo ou baixe a imagem.')).toBeVisible()
    await expect(dica(page)).toHaveCount(0)
    expect((await baixar(page)).suggestedFilename()).toBe('joao-3-16.jpg')
  })

  test('quem salvou em Fotos não lê que a imagem foi compartilhada', async ({ page }) => {
    await comEnvio(page)
    await abrir(page, 'JHN.3.16')
    await page.waitForTimeout(500)
    await botao(page, 'Compartilhar imagem').click()
    await expect(page.locator('[data-aviso]')).toHaveText('Pronto.')
  })

  test('o que não compartilha arquivo continua baixando', async ({ page }) => {
    await semEnvio(page)
    await abrir(page, 'JHN.3.16')
    await expect(dica(page)).toHaveCount(0)
    await expect(botao(page, 'Baixar imagem')).toBeVisible()
  })

  for (const [quando, demora] of [
    ['com a imagem já pronta', false],
    ['mesmo antes de a imagem ficar pronta', true],
  ] as const)
    test(`o envio acontece no próprio toque, ${quando}`, async ({ page }) => {
      await comEnvio(page)
      await page.addInitScript((demora) => {
        const w = window as unknown as { noToque: boolean; veio: boolean[] }
        w.veio = []
        const mc = new MessageChannel()
        mc.port1.onmessage = () => (w.noToque = false)
        addEventListener('click', () => ((w.noToque = true), mc.port2.postMessage(0)), true)
        const share = navigator.share
        navigator.share = (d) => (w.veio.push(w.noToque), share.call(navigator, d))
        if (demora) HTMLCanvasElement.prototype.toBlob = () => {}
      }, demora)
      await abrir(page, 'JHN.3.16')
      for (const [i, formato] of ['Status', 'Retrato'].entries()) {
        await radio(page, formato).check()
        await botao(page, 'Compartilhar imagem').click()
        await expect.poll(() => page.evaluate(() => (window as unknown as { veio: boolean[] }).veio)).toEqual([true, true].slice(0, i + 1))
        await page.waitForTimeout(400)
      }
      expect(await enviados(page)).toEqual(Array(2).fill({ nome: 'joao-3-16.jpg', tipo: 'image/jpeg', texto: undefined }))
    })

  test('com o relógio em cima e a barra embaixo, tudo cabe e o aviso não tapa botão', async ({ page }) => {
    await comEnvio(page)
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 47, topMax: 47, bottom: 34, bottomMax: 34 } })
    await abrir(page, 'JHN.3.16')
    expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBeLessThanOrEqual(0)
    await expect(dica(page)).toBeInViewport({ ratio: 1 })
    await botao(page, 'Enviar só o texto').click()
    expect(await tapados(page)).toEqual([])
  })
})

test('navegador sem as funções novas do canvas faz a mesma imagem', async ({ page, browser }) => {
  const imagem = async (p: Page) => {
    await p.addInitScript(() => localStorage.setItem('graoagrao.ajustes', '{"animacoes":"reduzir"}'))
    await abrir(p, 'JHN.3.16')
    return previa(p).evaluate((c: HTMLCanvasElement) => c.toDataURL())
  }
  const outra = await browser.newPage()
  await outra.addInitScript(() => {
    for (const k of ['letterSpacing', 'wordSpacing', 'filter', 'fontKerning', 'fontStretch', 'fontVariantCaps', 'textRendering', 'roundRect', 'createConicGradient', 'reset']) delete (CanvasRenderingContext2D.prototype as unknown as Record<string, unknown>)[k]
  })
  expect(await imagem(outra)).toBe(await imagem(page))
  await outra.close()
})

test.describe('o que fica escrito na imagem', () => {
  type Linha = { s: string; x: number; y: number; w: number; letra: number }
  /** Anota cada linha escrita no canvas da prévia desde a última vez em que ele foi pintado inteiro. */
  const anotar = (page: Page) =>
    page.addInitScript(() => {
      const w = window as unknown as { linhas: Linha[] }
      const { fillRect, fillText } = CanvasRenderingContext2D.prototype
      CanvasRenderingContext2D.prototype.fillRect = function (x, y, l, a) {
        if (this.canvas.role === 'img' && !x && !y && l === this.canvas.width && a === this.canvas.height) w.linhas = []
        fillRect.call(this, x, y, l, a)
      }
      CanvasRenderingContext2D.prototype.fillText = function (s, x, y) {
        if (this.canvas.role === 'img') w.linhas.push({ s, x, y, w: this.measureText(s).width, letra: Number(/(\d+)px/.exec(this.font)![1]) })
        fillText.call(this, s, x, y)
      }
    })

  for (const [qual, ref, texto, referencia] of [
    ['o versículo mais curto', 'JHN.11.35', versiculo('JHN', 11, 35), 'João 11:35'],
    ['o mais comprido', 'EST.8.9', versiculo('EST', 8, 9), 'Ester 8:9'],
    ['um com aviso de que está incompleto na fonte', 'DEU.5.14', versiculo('DEU', 5, 14), 'Deuteronômio 5:14'],
    ['um com aviso da revisão', 'ACT.28.29', versiculo('ACT', 28, 29), 'Atos 28:29'],
    ['salteados', 'PSA.23.1,3-4', `${versiculo('PSA', 23, 1)} [...] ${seguidos('PSA', 23, 3, 4)}`, 'Salmo 23:1, 3-4'],
  ] as const)
    test(`${qual}: inteiro, com a referência e o nome da tradução, nos 12 jeitos`, async ({ page }) => {
      await anotar(page)
      await page.addInitScript(() => localStorage.setItem('graoagrao.ajustes', '{"animacoes":"reduzir"}'))
      await abrir(page, ref)
      for (const [formato, w, h] of FORMATOS) {
        await escolher(page, formato)
        for (const fundo of FUNDOS) {
          await escolher(page, fundo)
          const l = await page.evaluate(() => (window as unknown as { linhas: Linha[] }).linhas)
          const onde = `${fundo} ${formato}`
          expect(l.map((x) => x.s).join(' '), onde).toBe(`${texto} ${referencia} Bíblia Livre (BLIVRE)`)
          expect(Math.min(...l.map((x) => x.letra)), onde).toBeGreaterThanOrEqual(38)
          for (const x of l) expect(x.x >= 70 && x.x + x.w <= w - 70, `${onde}: ${x.s}`).toBe(true)
          for (const [i, x] of l.entries()) expect(x.y - (l[i - 1]?.y ?? 0), `${onde}: ${x.s}`).toBeGreaterThanOrEqual(x.letra)
          // No Status, os botões do aplicativo cobrem o alto e o pé.
          expect(l.at(-1)!.y, onde).toBeLessThanOrEqual(formato === 'Status' ? h - 300 : h - 70)
          if (formato === 'Status') expect(l[0].y, onde).toBeGreaterThan(300)
        }
      }
    })
})

/** Os botões e as escolhas que ficam embaixo do aviso. */
async function tapados(page: Page) {
  const aviso = page.locator('[data-aviso]')
  await expect(aviso).toBeVisible()
  await page.waitForTimeout(300)
  return aviso.evaluate((a) => {
    const r = a.getBoundingClientRect()
    return [...document.querySelectorAll('main button, main label')]
      .filter((e) => {
        const b = e.getBoundingClientRect()
        return b.left < r.right && b.right > r.left && b.top < r.bottom && b.bottom > r.top
      })
      .map((e) => e.textContent)
  })
}

for (const [width, height] of [
  [320, 568],
  [390, 664],
  [390, 844],
  [844, 390],
  [1280, 800],
])
  test(`em ${width}x${height}, o aviso não tapa nenhum botão`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await comEnvio(page)
    await abrir(page, 'JHN.3.16')
    await botao(page, 'Enviar só o texto').click()
    expect(await tapados(page)).toEqual([])
  })

test.describe('texto comprido', () => {
  test('não cabe no Quadrado: explica e oferece o Status', async ({ page }) => {
    await comEnvio(page)
    await page.goto('/compartilhar?ref=JHN.15.1-7')
    await expect(page.getByRole('heading', { name: 'Não cabe no formato Quadrado' })).toBeVisible({ timeout: 25_000 })
    await expect(botao(page, 'Compartilhar imagem')).toHaveCount(0)
    await expect(botao(page, 'Baixar imagem')).toHaveCount(0)
    await expect(botao(page, 'Enviar só o texto')).toBeVisible()
    await botao(page, 'Mudar para Status').click()
    await expect(radio(page, 'Status')).toBeChecked()
    await expect(previa(page)).toBeFocused()
    await expect(previa(page)).toHaveAccessibleName(`Imagem com o texto: ${seguidos('JHN', 15, 1, 7)} João 15:1-7, Bíblia Livre.`)
    await expect(botao(page, 'Compartilhar imagem')).toBeVisible()
  })

  test('nem no Status: pede menos versículos e o texto continua disponível', async ({ page }) => {
    await comEnvio(page)
    await page.goto('/compartilhar?ref=JHN.3.1-21')
    await expect(page.getByRole('heading', { name: 'É texto demais para uma imagem' })).toBeVisible({ timeout: 25_000 })
    await expect(page.getByRole('radio')).toHaveCount(0)
    await botao(page, 'Enviar só o texto').click()
    await expect.poll(() => enviados(page)).toEqual([{ texto: `${seguidos('JHN', 3, 1, 21)}\n\nJoão 3:1-21 (Bíblia Livre)` }])
    await botao(page, 'Escolher menos versículos').click()
    await expect(page.getByRole('heading', { level: 1, name: 'João 3' })).toBeVisible({ timeout: 25_000 })
  })
})

test.describe('endereço', () => {
  for (const [ref, texto] of [
    ['', 'O endereço não diz um versículo que exista'],
    ['?ref=JHN.3.99', 'O endereço não diz um versículo que exista'],
    ['?ref=XYZ.1.1', 'O endereço não diz um versículo que exista'],
    ['?ref=JHN.3', 'Um capítulo inteiro não cabe em uma imagem'],
  ])
    test(`/compartilhar${ref} explica e leva à Bíblia`, async ({ page }) => {
      await page.goto(`/compartilhar${ref}`)
      await expect(page.getByRole('heading', { level: 1, name: 'Qual versículo você quer compartilhar?' })).toBeVisible({ timeout: 25_000 })
      await expect(page.getByText(texto)).toBeVisible()
      await expect(page.getByRole('link', { name: 'Escolher na Bíblia' })).toHaveAttribute('href', /^\/biblia/)
    })

  test('sem internet e sem o livro: explica e tenta de novo', async ({ page }) => {
    await page.route('**/biblia/blivre/**', (r) => r.abort())
    await page.goto('/compartilhar?ref=JHN.3.16')
    await expect(page.getByRole('heading', { level: 1, name: 'Não deu para abrir João' })).toBeVisible({ timeout: 25_000 })
    await page.unroute('**/biblia/blivre/**')
    await botao(page, 'Tentar de novo').click()
    await expect(previa(page)).toBeVisible()
  })
})

test.describe('voltar', () => {
  test('da leitura e de volta ao mesmo versículo', async ({ page }) => {
    await page.goto('/ler?l=JHN&c=6')
    const verso = page.locator('[data-v="40"]')
    await expect(verso).toBeVisible({ timeout: 25_000 })
    await page.getByRole('button', { name: 'Versículo 40', exact: true }).click()
    await page.getByRole('button', { name: 'Versículo 41', exact: true }).click()
    await botao(page, 'Compartilhar').click()
    await expect(page).toHaveURL(/\/compartilhar\?ref=JHN\.6\.40-41$/)
    await expect(previa(page)).toHaveAccessibleName(`Imagem com o texto: ${seguidos('JHN', 6, 40, 41)} João 6:40-41, Bíblia Livre.`, { timeout: 25_000 })
    await botao(page, 'Voltar').click()
    await expect(page).toHaveURL(/\/ler\?l=JHN&c=6$/)
    await expect(verso).toBeInViewport({ timeout: 25_000 })
    await expect(page.getByRole('dialog')).toHaveCount(0)
  })

  test('do Início e de volta', async ({ page }) => {
    await page.goto('/')
    const dia = page.getByRole('region', { name: 'Versículo do dia' })
    await expect(dia.getByRole('blockquote')).toBeVisible({ timeout: 25_000 })
    await dia.getByRole('link', { name: 'Compartilhar' }).click()
    await expect(previa(page)).toBeVisible({ timeout: 25_000 })
    await botao(page, 'Voltar').click()
    await expect(page).toHaveURL(/:\d+\/$/)
  })

  // Safari antigo não conta por onde a pessoa passou, e quem abre o endereço direto não passou por lugar nenhum.
  for (const [de, destino] of [
    ['', /\/ler\?l=JHN&c=3&v=16$/],
    ['&de=quiz', /\/ler\?l=JHN&c=3&v=16&de=quiz$/],
    ['&de=inicio', /:\d+\/$/],
  ] as const)
    test(`sem saber de onde veio${de}`, async ({ page }) => {
      await page.addInitScript(() => Object.defineProperty(window, 'navigation', { value: undefined }))
      await abrir(page, `JHN.3.16${de}`)
      await botao(page, 'Voltar').click()
      await expect(page).toHaveURL(destino, { timeout: 25_000 })
    })
})

for (const tema of ['claro', 'escuro'])
  test(`acessível e sem rolar para o lado, no tema ${tema}`, async ({ page }) => {
    await comEnvio(page)
    await page.addInitScript((tema) => localStorage.setItem('graoagrao.ajustes', JSON.stringify({ tema })), tema)
    await abrir(page, 'JHN.3.16')
    for (const [width, height] of [
      [320, 568],
      [390, 844],
      [844, 390],
      [1280, 800],
      [195, 422],
    ]) {
      await page.setViewportSize({ width, height })
      await page.waitForTimeout(400)
      // No celular de mentira, innerWidth cresce junto com o que sobra. Vale a largura pedida.
      expect(await page.evaluate(() => document.documentElement.scrollWidth), `${width}`).toBeLessThanOrEqual(width)
      const ruins = await page.evaluate((width) => {
        const l = [...document.querySelectorAll('main button, main label')].filter((e) => e.scrollWidth > e.clientWidth || e.getBoundingClientRect().height < 44 || e.getBoundingClientRect().right > width).map((e) => e.textContent)
        // Nenhuma palavra quebra no meio.
        for (const e of document.querySelectorAll('main :is(h1, label, button)')) {
          const passo = document.createTreeWalker(e, NodeFilter.SHOW_TEXT)
          for (let n = passo.nextNode(); n; n = passo.nextNode())
            for (const m of n.textContent!.matchAll(/\S+/g)) {
              const r = document.createRange()
              r.setStart(n, m.index)
              r.setEnd(n, m.index + m[0].length)
              if (r.getClientRects().length > 1) l.push(m[0])
            }
        }
        return l
      }, width)
      expect(ruins, `${width}`).toEqual([])
      const { violations } = await new AxeBuilder({ page }).exclude('nextjs-portal').analyze()
      expect(violations.map((v) => `${width} ${v.id} ${v.nodes.map((n) => n.html.slice(0, 120)).join(' | ')}`)).toEqual([])
    }
  })

test('com "Reduzir animações", a imagem aparece pronta', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('graoagrao.ajustes', '{"animacoes":"reduzir"}'))
  await abrir(page, 'JHN.3.16')
  for (const nome of ['Status', 'Novelo']) {
    await radio(page, nome).check()
    const [a, b] = await previa(page).evaluate(async (c: HTMLCanvasElement) => {
      const a = c.toDataURL()
      await new Promise((ok) => setTimeout(ok, 300))
      return [a, c.toDataURL()]
    })
    expect(a).toBe(b)
  }
})
