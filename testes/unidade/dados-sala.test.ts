// @vitest-environment happy-dom
import { renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { banco } from '@/dados/banco'
import type * as DadosDaSala from '@/dados/sala'
import type { Lugar } from '@/nucleo/naSala'
import { CONTAGEM, FOLGA, PAUSA, type Visao } from '@/nucleo/sala'
import { naMemoria } from '@/servidor/cofre'
import { criarSalas } from '@/servidor/salas'

/** O aparelho de uma pessoa falando com o servidor de verdade, os dois com o mesmo relógio de mentira. */

const CHAVE = 'graoagrao.sala'
const MINUTO = 60_000
let servidor: ReturnType<typeof criarSalas>
let olhadas = 0
let semRede = false

/** O que a tela usa. Carregado de novo, é o app aberto outra vez, com o que ficou guardado no aparelho. */
async function abrirApp() {
  vi.resetModules()
  const d = (await import('@/dados/sala')) as typeof DadosDaSala
  const tela = renderHook(() => d.useSala())
  return { ...d, estado: () => tela.result.current, fechar: () => tela.unmount() }
}
type App = Awaited<ReturnType<typeof abrirApp>>
const outra = async (acao: string, corpo: object) => (await servidor.POST(new Request('http://x/api/sala', { method: 'POST', body: JSON.stringify({ acao, ...corpo }) }))).json() as Promise<{ sala: Visao; eu: { id: string; chave: string } }>
const passa = (ms: number) => vi.advanceTimersByTimeAsync(ms)
const esconder = (sim: boolean) => {
  Object.defineProperty(document, 'hidden', { configurable: true, value: sim })
  document.dispatchEvent(new Event('visibilitychange'))
}
/** As partidas da sala guardadas no aparelho. O banco responde fora do relógio de mentira. */
async function partidas() {
  for (let k = 0; k < 20; k++) await new Promise((ok) => setImmediate(ok))
  return (await banco.partidas.toArray()).filter((p) => p.jogo === 'sala')
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date', 'performance'], now: new Date(2026, 11, 22, 15) })
  localStorage.clear()
  await Promise.all(banco.tables.map((t) => t.clear()))
  servidor = criarSalas(naMemoria())
  olhadas = 0
  semRede = false
  vi.stubGlobal('fetch', async (url: string, o: RequestInit = {}) => {
    if (o.method !== 'POST') olhadas++
    if (semRede) throw new TypeError('sem rede')
    return o.method === 'POST' ? servidor.POST(new Request(`http://x${url}`, { method: 'POST', body: o.body as string })) : servidor.GET(new Request(`http://x${url}`))
  })
})
let app: App
afterEach(() => {
  app.fechar()
  esconder(false)
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

/** Ana cria a sala por fora, e a pessoa deste aparelho, Bia, entra. */
async function comAna(config: object = { quantas: 5, segundos: 15, tipo: 'vf' }) {
  const { sala, eu } = await outra('criar', { nome: 'Ana', config })
  app = await abrirApp()
  expect(await app.entrar(sala.codigo, 'Bia')).toBeNull()
  return { codigo: sala.codigo, ...eu }
}
/** Bia responde as cinco, e Ana também. Fica na resposta da última. */
async function jogar(ana: { codigo: string }) {
  await outra('comecar', ana)
  await passa(CONTAGEM + 1500)
  for (let i = 0; i < 5; i++) {
    const { sala } = app.estado()
    expect(sala!.momento).toMatchObject({ fase: 'pergunta', i })
    app.responder(0)
    await outra('responder', { ...ana, partida: sala!.partida, i, alternativa: 1 })
    await passa(1100)
    expect(app.estado().sala!.momento.fase).toBe('resposta')
    if (i < 4) await passa(PAUSA)
  }
  return app.estado().sala!
}

describe('a partida de quem não estava olhando no fim', () => {
  it('é guardada com o resumo da sala, uma vez só, e a tela conta quantas a pessoa acertou', async () => {
    const ana = await comAna()
    const ultima = await jogar(ana)
    const { certas } = ultima.placar.find((x) => x.id === app.estado().lugar!.id)!
    esconder(true)
    await passa(PAUSA + 3000)
    expect(await partidas()).toEqual([])
    await outra('comecar', ana)
    await passa(2000)
    esconder(false)
    await passa(100)
    const guardada = expect.objectContaining({ em: ultima.comecou, certas, total: 5, pontos: 10 + 3 * certas })
    expect(await partidas()).toEqual([guardada])
    expect(app.estado().sala!.partida).toBe(2)
    expect(app.estado().passada).toMatchObject({ certas, total: 5, guardou: true })
    expect(app.estado().lugar).toMatchObject({ partida: 2, respostas: {} })
    // Se a primeira pergunta fecha logo, o recado continua: o aviso de medalha nova, de 7 segundos, pode ter ficado por cima dele.
    await passa(7000)
    app.responder(0)
    await outra('responder', { ...ana, partida: 2, i: 0, alternativa: 1 })
    await passa(1100)
    expect(app.estado().sala!.momento.fase).toBe('resposta')
    expect(app.estado().passada).toBeDefined()
    // Depois ele sai quando a tela muda.
    await passa(CONTAGEM + 15_000 + FOLGA + 2000)
    expect(app.estado().passada).toBeUndefined()
    // Aberto de novo no meio da outra partida, o app não guarda outra vez nem repete o recado.
    app.fechar()
    app = await abrirApp()
    await passa(100)
    expect(app.estado().sala!.partida).toBe(2)
    expect(await partidas()).toEqual([guardada])
    expect(app.estado().passada).toBeUndefined()
  })

  it('também é guardada quando o app foi fechado antes do fim', async () => {
    const ana = await comAna()
    const { comecou } = await jogar(ana)
    app.fechar()
    await passa(PAUSA + 3000)
    await outra('comecar', ana)
    app = await abrirApp()
    await passa(100)
    expect(await partidas()).toEqual([expect.objectContaining({ em: comecou })])
    expect(app.estado().passada).toMatchObject({ guardou: true })
  })

  it('e quando a pessoa saiu no meio e voltou com o código depois que outra partida começou', async () => {
    const ana = await comAna()
    const caio = await outra('entrar', { codigo: ana.codigo, nome: 'Caio' })
    await outra('comecar', ana)
    await passa(CONTAGEM + 1500)
    const { comecou } = app.estado().sala!
    app.responder(0)
    await passa(100)
    app.sair()
    app.fechar()
    await passa(5 * (15_000 + FOLGA + PAUSA))
    await outra('comecar', { codigo: ana.codigo, ...caio.eu })
    app = await abrirApp()
    expect(await app.entrar(ana.codigo, 'Bia')).toBeNull()
    await passa(100)
    expect(await partidas()).toEqual([expect.objectContaining({ em: comecou, total: 5 })])
  })

  it('e quando a pessoa fica fora por mais de uma partida', async () => {
    const ana = await comAna()
    const caio = { codigo: ana.codigo, ...(await outra('entrar', { codigo: ana.codigo, nome: 'Caio' })).eu }
    await outra('comecar', ana)
    await passa(CONTAGEM + 1500)
    const { comecou } = app.estado().sala!
    app.responder(0)
    await passa(100)
    esconder(true)
    // Ana e Caio jogam outras duas partidas enquanto ela atende o telefone.
    for (const partida of [2, 3]) {
      await passa(5 * (15_000 + FOLGA + PAUSA))
      await outra('comecar', ana)
      await passa(CONTAGEM + 100)
      for (const e of [ana, caio]) await outra('responder', { ...e, partida, i: 0, alternativa: 0 })
    }
    esconder(false)
    await passa(100)
    expect(app.estado().sala!.partida).toBe(3)
    expect(await partidas()).toEqual([expect.objectContaining({ em: comecou, total: 5 })])
    expect(app.estado().passada).toMatchObject({ guardou: true })
  })

  it('quem viu o fim não guarda de novo nem recebe recado, mesmo reabrindo o app na partida seguinte', async () => {
    const ana = await comAna()
    const { comecou } = await jogar(ana)
    await passa(PAUSA + 1000)
    expect(app.estado().sala!.momento.fase).toBe('fim')
    expect(await partidas()).toEqual([expect.objectContaining({ em: comecou })])
    app.fechar()
    await outra('comecar', ana)
    app = await abrirApp()
    await passa(100)
    expect(app.estado().sala!.partida).toBe(2)
    expect(await partidas()).toHaveLength(1)
    expect(app.estado().passada).toBeUndefined()
  })

  it('quem não respondeu nada não guarda nada', async () => {
    const ana = await comAna()
    await outra('comecar', ana)
    await passa(CONTAGEM + 1500)
    esconder(true)
    await passa(5 * (15_000 + FOLGA + PAUSA))
    await outra('comecar', ana)
    esconder(false)
    await passa(100)
    expect(app.estado().sala!.partida).toBe(2)
    expect(await partidas()).toEqual([])
    expect(app.estado().passada).toBeUndefined()
  })
})

describe('quem não respondeu nada na partida anterior', () => {
  /** Ana joga a primeira partida sozinha, e Bia está com o celular guardado. */
  async function semBia() {
    const ana = await comAna()
    esconder(true)
    await outra('comecar', ana)
    await passa(CONTAGEM + 5 * (15_000 + FOLGA + PAUSA) + 500)
    return ana
  }
  /** Ana responde em 1 segundo. */
  async function anaResponde(ana: { codigo: string }, i: number) {
    await passa(1000)
    return (await outra('responder', { ...ana, partida: 2, i, alternativa: 0 })).sala.momento.fase
  }
  it('mas já voltou para o app tem o tempo dela quando outra começa', async () => {
    const ana = await semBia()
    esconder(false)
    await passa(3000)
    expect(app.estado().sala!.momento.fase).toBe('fim')
    await outra('comecar', ana)
    await passa(CONTAGEM + 100)
    expect(await anaResponde(ana, 0)).toBe('pergunta')
    await passa(8000)
    app.responder(0)
    await passa(100)
    expect(app.estado().envio).toMatchObject({ i: 0, como: 'valeu' })
    expect(app.estado().lugar!.nome).toBe('Bia')
    expect(app.estado().sala!.placar.map((x) => x.nome)).toEqual(['Ana', 'Bia'])
  })
  it('e voltou no meio da outra também', async () => {
    const ana = await semBia()
    await outra('comecar', ana)
    await passa(CONTAGEM + 100)
    expect(await anaResponde(ana, 0)).toBe('resposta')
    esconder(false)
    await passa(PAUSA + 200)
    expect(await anaResponde(ana, 1)).toBe('pergunta')
  })
  it('e deixou a tela acesa em cima da mesa não segura os outros, até tocar nela', async () => {
    const ana = await comAna()
    await outra('comecar', ana)
    await passa(CONTAGEM + 5 * (15_000 + FOLGA + PAUSA) + MINUTO)
    expect(app.estado().sala!.momento.fase).toBe('fim')
    await outra('comecar', ana)
    await passa(CONTAGEM + 1200)
    expect(await anaResponde(ana, 0)).toBe('resposta')
    dispatchEvent(new Event('pointerdown'))
    await passa(PAUSA + 200)
    expect(await anaResponde(ana, 1)).toBe('pergunta')
  })
})

describe('a tela esquecida na sala', () => {
  const em = async (ms: number) => {
    olhadas = 0
    await passa(ms)
    return olhadas
  }
  it('olha a cada 2 segundos, depois de 5 minutos a cada 15, e para depois de 30', async () => {
    const ana = await comAna()
    expect(await em(MINUTO)).toBeGreaterThan(25)
    await passa(4 * MINUTO)
    expect(await em(MINUTO)).toBeLessThanOrEqual(5)
    await passa(23 * MINUTO)
    expect(app.estado().parada).toBeUndefined()
    await passa(MINUTO + 20_000)
    expect(app.estado().parada).toBe(true)
    expect(await em(60 * MINUTO)).toBe(0)
    // Nem a internet que volta acorda uma tela esquecida.
    dispatchEvent(new Event('online'))
    expect(await em(MINUTO)).toBe(0)
    // Parado, um toque na tela espera o dedo sair: quem tira o aviso é o botão dele.
    await outra('entrar', { codigo: ana.codigo, nome: 'Caio' })
    app.continuar()
    await passa(50)
    expect(app.estado().parada).toBeUndefined()
    expect(app.estado().sala!.placar).toHaveLength(3)
    expect(await em(MINUTO)).toBeGreaterThan(25)
  })

  it('um toque ou uma novidade na sala traz o ritmo de volta na hora', async () => {
    const ana = await comAna()
    await passa(6 * MINUTO)
    olhadas = 0
    dispatchEvent(new Event('pointerdown'))
    await passa(50)
    expect(olhadas).toBe(1)
    expect(await em(MINUTO)).toBeGreaterThan(25)
    await passa(6 * MINUTO)
    await outra('entrar', { codigo: ana.codigo, nome: 'Caio' })
    await passa(15_100)
    expect(app.estado().sala!.placar).toHaveLength(3)
    expect(await em(MINUTO)).toBeGreaterThan(25)
  })

  it('voltar para o app também', async () => {
    await comAna()
    await passa(32 * MINUTO)
    expect(app.estado().parada).toBe(true)
    esconder(true)
    await passa(MINUTO)
    olhadas = 0
    esconder(false)
    await passa(50)
    expect(olhadas).toBe(1)
    expect(app.estado().parada).toBeUndefined()
  })

  it('sem internet, a tela esquecida também insiste menos', async () => {
    await comAna()
    semRede = true
    expect(await em(MINUTO)).toBeGreaterThan(15)
    await passa(5 * MINUTO)
    expect(await em(MINUTO)).toBeLessThanOrEqual(5)
  })

  it('durante a partida, ninguém é esquecido', async () => {
    const ana = await comAna({ quantas: 15, segundos: 30 })
    await outra('comecar', ana)
    await passa(8 * MINUTO)
    expect(app.estado().sala!.momento.fase).not.toBe('fim')
    expect(await em(MINUTO)).toBeGreaterThan(50)
  })

  it('o lugar guardado diz que o fim já foi visto', async () => {
    const ana = await comAna()
    await jogar(ana)
    await passa(PAUSA + 1000)
    await partidas()
    expect((JSON.parse(localStorage.getItem(CHAVE)!) as Lugar).guardada).toBe(true)
  })
})
