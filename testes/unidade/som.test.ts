import { readdirSync, readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CHAVE_AJUSTES, limparAjustes, PADRAO } from '@/nucleo/ajustes'
import { SONS } from '@/dados/som'

type Modulo = typeof import('@/dados/som')

/** Um navegador de mentira, com o que o som usa. */
let contextos: Contexto[]
let tocados: string[]
let baixados: string[]
let acordadas: number
let pedidos: string[]
let ajustes: string | null
let fala: { speaking: boolean; pending: boolean }
let tela: EventTarget & { hidden: boolean }
let sessao: { type: string }
let gesto: { hasBeenActive: boolean }
let libera: boolean

class Contexto {
  state = 'suspended'
  destination = {}
  constructor() {
    contextos.push(this)
  }
  currentTime = 0
  createGain = () => ({ gain: { value: 1, setTargetAtTime: () => {} }, connect: (x: unknown) => x })
  decodeAudioData = async (b: ArrayBuffer) => new TextDecoder().decode(b) as unknown as AudioBuffer
  createBufferSource() {
    const f = { buffer: '' as unknown, onended: () => {}, connect: (x: unknown) => x, start: () => (tocados.push(f.buffer as string), setTimeout(() => f.onended(), 2000)), stop: () => baixados.push(f.buffer as string) }
    return f
  }
  resume = () => {
    acordadas++
    return libera ? Promise.resolve().then(() => void (this.state = 'running')) : new Promise<void>(() => {})
  }
  suspend = () => Promise.resolve().then(() => void (this.state = 'suspended'))
}

const tudo = () => vi.advanceTimersByTimeAsync(100)
const toqueNaTela = () => dispatchEvent(new Event('pointerup'))

let som: Modulo
let mudarAjustes: typeof import('@/dados/ajustes').mudarAjustes
beforeEach(async () => {
  vi.useFakeTimers()
  vi.resetModules()
  contextos = []
  tocados = []
  pedidos = []
  baixados = []
  acordadas = 0
  ajustes = null
  libera = true
  fala = { speaking: false, pending: false }
  sessao = { type: 'auto' }
  gesto = { hasBeenActive: true }
  tela = Object.assign(new EventTarget(), { hidden: false, documentElement: { dataset: {}, style: { setProperty() {} } }, querySelector: () => null })
  const janela = new EventTarget()
  vi.stubGlobal('addEventListener', janela.addEventListener.bind(janela))
  vi.stubGlobal('removeEventListener', janela.removeEventListener.bind(janela))
  vi.stubGlobal('dispatchEvent', janela.dispatchEvent.bind(janela))
  vi.stubGlobal('AudioContext', Contexto)
  vi.stubGlobal('document', tela)
  vi.stubGlobal('navigator', { audioSession: sessao, userActivation: gesto })
  vi.stubGlobal('speechSynthesis', fala)
  vi.stubGlobal('localStorage', { getItem: (k: string) => (k === CHAVE_AJUSTES ? ajustes : null) })
  vi.stubGlobal('fetch', async (url: string) => {
    pedidos.push(url)
    return new Response(url.match(/(\w+)\.m4a$/)![1])
  })
  som = await import('@/dados/som')
  mudarAjustes = (await import('@/dados/ajustes')).mudarAjustes
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('ajuste dos sons', () => {
  it('nasce ligado, guarda a escolha e não aceita valor estranho', () => {
    expect(PADRAO.sons).toBe(true)
    expect(limparAjustes({}).sons).toBe(true)
    expect(limparAjustes({ sons: false }).sons).toBe(false)
    expect(limparAjustes({ sons: 'não' }).sons).toBe(true)
  })
})

describe('arquivos', () => {
  it('cada som tem o seu, leve e em m4a, e não sobra nenhum', () => {
    expect(readdirSync('public/sons').sort()).toEqual(SONS.map((n) => `${n}.m4a`).sort())
    for (const nome of SONS) {
      const b = readFileSync(`public/sons/${nome}.m4a`)
      expect(b.length, nome).toBeLessThanOrEqual(20 * 1024)
      expect(b.toString('latin1', 4, 8), nome).toBe('ftyp')
      // duração, que fica no cabeçalho
      const i = b.indexOf('mvhd') + 16
      const segundos = b.readUInt32BE(i + 4) / b.readUInt32BE(i)
      expect(segundos, nome).toBeGreaterThan(0.1)
      expect(segundos, nome).toBeLessThan(3.1)
    }
  })
})

describe('tocar', () => {
  it('usa um contexto só, busca cada som uma vez e, com ele pronto, toca na hora', async () => {
    som.tocar('certo')
    await tudo()
    expect(tocados).toEqual(['certo'])
    som.tocar('certo')
    expect(tocados).toEqual(['certo', 'certo'])
    som.tocar('junta')
    await tudo()
    expect(tocados).toEqual(['certo', 'certo', 'junta'])
    expect(contextos).toHaveLength(1)
    expect(pedidos).toEqual(['/sons/certo.m4a', '/sons/junta.m4a'])
  })
  it('o mesmo som pedido duas vezes no mesmo instante toca uma vez', async () => {
    som.tocar('certo')
    som.tocar('certo')
    await tudo()
    expect(tocados).toEqual(['certo'])
  })
  it('desligado nos ajustes, não abre o áudio nem busca nada', async () => {
    ajustes = '{"sons":false}'
    som.prepararSons()
    toqueNaTela()
    som.tocar('certo')
    await tudo()
    expect([contextos, pedidos, tocados]).toEqual([[], [], []])
  })
  it('fica calado com a leitura em voz alta, com a tela escondida e quando pedem', async () => {
    fala.speaking = true
    som.tocar('certo')
    fala = Object.assign(fala, { speaking: false, pending: true })
    som.tocar('certo')
    fala.pending = false
    tela.hidden = true
    som.tocar('certo')
    tela.hidden = false
    som.calarSons(true)
    som.tocar('certo')
    await tudo()
    expect(tocados).toEqual([])
    som.calarSons(false)
    som.tocar('certo')
    await tudo()
    expect(tocados).toEqual(['certo'])
  })
  it.each([
    ['sair do app', () => (tela.hidden = true) && tela.dispatchEvent(new Event('visibilitychange'))],
    [
      'desligar os sons',
      () => {
        mudarAjustes({ sons: false })
        // o botão dos ajustes pede um som depois de cada mudança
        som.tocar('certo')
      },
    ],
  ])('%s cala o que está tocando, e na volta não sobra resto', async (_, sair) => {
    som.tocar('nivel')
    await tudo()
    sair()
    expect(baixados).toEqual(['nivel'])
    await vi.advanceTimersByTimeAsync(300)
    expect(contextos[0].state).toBe('suspended')
    expect(sessao.type).toBe('auto')
    tela.hidden = false
    tela.dispatchEvent(new Event('visibilitychange'))
    mudarAjustes({ sons: true })
    som.tocar('licao')
    await tudo()
    expect(tocados).toEqual(['nivel', 'licao'])
  })
  it('calar para na hora o que está tocando e solta o áudio do aparelho', async () => {
    som.tocar('nivel')
    await tudo()
    expect(sessao.type).toBe('ambient')
    som.calarSons(true)
    expect(baixados).toEqual(['nivel'])
    await vi.advanceTimersByTimeAsync(300)
    expect(contextos[0].state).toBe('suspended')
    expect(sessao.type).toBe('auto')
  })
  it('sons de festa tocam um de cada vez, e vale o maior', async () => {
    const pedir = async (nome: (typeof SONS)[number]) => {
      som.tocar(nome)
      await tudo()
    }
    await pedir('licao')
    await pedir('fim')
    expect(tocados).toEqual(['licao'])
    await pedir('certo')
    await pedir('nivel')
    expect(tocados).toEqual(['licao', 'certo', 'nivel'])
    expect(baixados).toEqual(['licao'])
    await pedir('medalha')
    expect(tocados).toHaveLength(3)
    await vi.advanceTimersByTimeAsync(3000)
    await pedir('medalha')
    expect(tocados.at(-1)).toBe('medalha')
  })
  it('se a leitura começou enquanto o som chegava, ele não toca', async () => {
    som.tocar('certo')
    fala.speaking = true
    await tudo()
    expect(tocados).toEqual([])
  })
  it('som que chega tarde não toca, mas fica pronto para a próxima', async () => {
    vi.stubGlobal('fetch', () => new Promise((ok) => setTimeout(() => ok(new Response('certo')), 900)))
    som.tocar('certo')
    await vi.advanceTimersByTimeAsync(1000)
    expect(tocados).toEqual([])
    som.tocar('certo')
    expect(tocados).toEqual(['certo'])
  })
  it('sem internet não dá erro, e tenta de novo depois', async () => {
    const bom = fetch
    vi.stubGlobal('fetch', async () => Promise.reject(new TypeError('sem internet')))
    som.tocar('certo')
    await tudo()
    vi.stubGlobal('fetch', async () => new Response('', { status: 404 }))
    som.tocar('certo')
    await tudo()
    vi.stubGlobal('fetch', bom)
    som.tocar('certo')
    await tudo()
    expect(tocados).toEqual(['certo'])
  })
  it.each([
    ['não tem Web Audio', () => vi.stubGlobal('AudioContext', undefined)],
    [
      'recusa o contexto',
      () =>
        vi.stubGlobal(
          'AudioContext',
          class {
            constructor() {
              throw new Error('não')
            }
          },
        ),
    ],
    ['não libera o som', () => (libera = false)],
    ['não deixa ler os ajustes nem mexer na sessão', () => {
      vi.stubGlobal('localStorage', undefined)
      vi.stubGlobal('navigator', { get audioSession() { throw new Error('não') } })
    }],
  ])('quando o navegador %s, nada quebra', async (_, preparar) => {
    preparar()
    som.prepararSons()
    toqueNaTela()
    expect(() => som.tocar('certo')).not.toThrow()
    await vi.advanceTimersByTimeAsync(60_000)
  })
})

describe('primeiro toque na tela', () => {
  it('antes dele, não abre o contexto', async () => {
    gesto.hasBeenActive = false
    som.prepararSons()
    som.tocar('comeca')
    await tudo()
    expect(contextos).toEqual([])
  })
  it('libera o som, carrega todos, volta a dormir e para de escutar', async () => {
    som.prepararSons()
    toqueNaTela()
    await vi.advanceTimersByTimeAsync(2000)
    expect(pedidos).toEqual(SONS.map((n) => `/sons/${n}.m4a`))
    expect(contextos[0].state).toBe('suspended')
    expect(sessao.type).toBe('auto')
    toqueNaTela()
    await tudo()
    expect(contextos).toHaveLength(1)
    expect(acordadas).toBe(1)
    som.tocar('toque')
    await tudo()
    expect(tocados).toEqual(['toque'])
    expect(sessao.type).toBe('ambient')
  })
  it('se o toque não valeu, espera o próximo', async () => {
    libera = false
    som.prepararSons()
    toqueNaTela()
    await tudo()
    libera = true
    toqueNaTela()
    await tudo()
    som.tocar('certo')
    await tudo()
    expect(tocados).toEqual(['certo'])
    expect(contextos).toHaveLength(1)
  })
  it('quem desmonta a tela antes solta a escuta', async () => {
    som.prepararSons()()
    toqueNaTela()
    await tudo()
    expect(contextos).toEqual([])
  })
})

describe('descanso', () => {
  it('sem som por um tempo, solta o áudio, e acorda sozinho no próximo', async () => {
    som.tocar('certo')
    await tudo()
    await vi.advanceTimersByTimeAsync(31_000)
    expect(contextos[0].state).toBe('suspended')
    expect(sessao.type).toBe('auto')
    som.tocar('certo')
    await tudo()
    expect(tocados).toEqual(['certo', 'certo'])
  })
  it('som pedido enquanto o contexto ainda está parando espera ele voltar', async () => {
    som.tocar('certo')
    await tudo()
    // no instante em que o descanso começa, o contexto ainda diz que está acordado
    vi.advanceTimersByTime(30_000)
    expect(contextos[0].state).toBe('running')
    som.tocar('certo')
    expect(tocados).toEqual(['certo'])
    await tudo()
    expect(contextos[0].state).toBe('running')
    expect(tocados).toEqual(['certo', 'certo'])
  })
  it('não mexe na sessão que outra parte do app escolheu', async () => {
    sessao.type = 'playback'
    som.tocar('certo')
    await vi.advanceTimersByTimeAsync(31_000)
    expect(sessao.type).toBe('playback')
  })
})
