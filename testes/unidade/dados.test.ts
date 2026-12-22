import { readFileSync } from 'node:fs'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { baixarTudo, carregarCapitulo, carregarLivro, esquecer, livrosGuardados, LivroIndisponivel, TRADUCAO } from '@/dados/biblia'
import { limparAjustes, PADRAO } from '@/dados/ajustes'
import * as b from '@/dados/banco'
import { guardarRascunho, recuperarRascunho } from '@/dados/rascunho'

/** Cache Storage mínimo, em memória. */
class CacheFalso {
  m = new Map<string, Response>()
  put = vi.fn(async (k: string, r: Response) => void this.m.set(k, r))
  match = async (k: string | Request) => this.m.get(typeof k === 'string' ? k : new URL(k.url).pathname)?.clone()
  delete = async (k: string) => this.m.delete(k)
  keys = async () => [...this.m.keys()].map((k) => new Request(`https://app.teste${k}`))
}
let guardados: Map<string, CacheFalso>
let rede: (url: string) => Promise<Response>
const arquivo = (url: string) => readFileSync(`public${url}`)

beforeEach(() => {
  esquecer()
  guardados = new Map()
  vi.stubGlobal('caches', {
    open: async (n: string) => guardados.get(n) ?? guardados.set(n, new CacheFalso()).get(n)!,
    keys: async () => [...guardados.keys()],
    delete: async (n: string) => guardados.delete(n),
  })
  rede = async (u) => new Response(arquivo(u))
  vi.stubGlobal('fetch', vi.fn((u: string) => rede(u)))
})

describe('livros no aparelho', () => {
  it('guarda ao abrir e depois lê sem internet', async () => {
    expect((await carregarCapitulo('JHN', 3)).versos).toHaveLength(36)
    esquecer()
    rede = async () => Promise.reject(new TypeError('sem rede'))
    expect((await carregarCapitulo('JHN', 3)).versos).toHaveLength(36)
    await expect(carregarLivro('ACT')).rejects.toBeInstanceOf(LivroIndisponivel)
  })
  it('não guarda página de erro nem arquivo cortado', async () => {
    rede = async () => new Response('<html>erro</html>')
    await expect(carregarLivro('JHN')).rejects.toBeInstanceOf(LivroIndisponivel)
    rede = async (u) => new Response(arquivo(u).subarray(0, 5000))
    await expect(carregarLivro('JHN')).rejects.toBeInstanceOf(LivroIndisponivel)
    expect((await livrosGuardados()).size).toBe(0)
    rede = async (u) => new Response(arquivo(u))
    expect((await carregarLivro('JHN')).id).toBe('JHN')
  })
  it('conserta um livro estragado no aparelho', async () => {
    await carregarLivro('RUT')
    const [c] = guardados.values()
    c.m.set([...c.m.keys()][0], new Response('{}'))
    esquecer()
    expect((await carregarLivro('RUT')).capitulos).toHaveLength(4)
  })
  it('sem espaço para guardar, ainda dá para ler', async () => {
    const c = new CacheFalso()
    c.put.mockRejectedValue(new DOMException('cheio', 'QuotaExceededError'))
    guardados.set(`biblia-blivre-${TRADUCAO.versao}`, c)
    expect((await carregarLivro('RUT')).id).toBe('RUT')
    expect(await baixarTudo(() => {})).toBe('sem-espaco')
  })
  it('a internet cai no meio: não diz pronto, e depois continua de onde parou', async () => {
    let n = 0
    rede = async (u) => (++n > 20 ? Promise.reject(new TypeError('caiu')) : new Response(arquivo(u)))
    const passos: number[] = []
    expect(await baixarTudo((x) => passos.push(x))).toBe('sem-internet')
    const antes = (await livrosGuardados()).size
    expect(antes).toBe(20)
    expect(passos.at(-1)).toBe(20)
    n = -100
    vi.mocked(fetch).mockClear()
    expect(await baixarTudo((x) => passos.push(x))).toBe('pronto')
    expect(fetch).toHaveBeenCalledTimes(46)
    expect((await livrosGuardados()).size).toBe(66)
  })
  it('texto novo: usa o antigo sem internet e só apaga quando o novo está inteiro', async () => {
    const velho = new CacheFalso()
    velho.m.set('/biblia/blivre/velha/RUT.json', new Response(arquivo(`/biblia/blivre/${TRADUCAO.versao}/RUT.json`)))
    guardados.set('biblia-blivre-velha', velho)
    rede = async () => Promise.reject(new TypeError('sem rede'))
    expect((await carregarLivro('RUT')).id).toBe('RUT')
    rede = async (u) => new Response(arquivo(u))
    expect(await baixarTudo(() => {})).toBe('pronto')
    expect([...guardados.keys()]).toEqual([`biblia-blivre-${TRADUCAO.versao}`])
  })
})

describe('o que a pessoa guarda', () => {
  const r = (v: number, l = 'JHN', c = 3) => ({ l, c, v })
  beforeEach(() => Promise.all(b.banco.tables.map((t) => t.clear())))

  it('marca, troca a cor e desmarca vários de uma vez', async () => {
    expect(await b.marcar([r(16), r(17)], 'verde')).toBe(true)
    await b.marcar([r(17)], 'azul')
    expect((await b.doCapitulo('JHN', 3)).marcas).toEqual(new Map([[16, 'verde'], [17, 'azul']]))
    await b.marcar([r(16)], null)
    expect((await b.doCapitulo('JHN', 3)).marcas.size).toBe(1)
  })
  it('João 3 não se mistura com João 30, 1 João nem outro capítulo', async () => {
    await b.marcar([r(1, 'PSA', 3), r(1, 'PSA', 30), r(1, '1JN', 3), r(1, 'JHN', 3)], 'rosa')
    expect((await b.doCapitulo('PSA', 3)).marcas.size).toBe(1)
    expect((await b.doCapitulo('JHN', 3)).marcas.size).toBe(1)
  })
  const em316 = { l: 'JHN', c: 3, vs: [16] }
  it('anota um trecho e o capítulo inteiro, cada um com a sua', async () => {
    await b.anotar({ l: 'JHN', c: 3, vs: [18, 16, 17] }, 'trecho')
    await b.anotar(em316, 'versículo')
    await b.anotar({ l: 'JHN', c: 3, vs: [] }, 'capítulo')
    await b.anotar({ l: 'JHN', c: 4, vs: [] }, 'outro capítulo')
    await b.anotar({ l: 'JHN', c: 3, vs: [16, 17, 18] }, 'trecho, de novo')
    const { notas } = await b.doCapitulo('JHN', 3)
    expect(notas.map((n) => [n.ref, n.texto])).toEqual([
      ['JHN.3', 'capítulo'],
      ['JHN.3.16', 'versículo'],
      ['JHN.3.16-18', 'trecho, de novo'],
    ])
    expect(notas[2].trecho.vs).toEqual([16, 17, 18])
  })
  it('anotação mudada em outra aba não se perde: as duas são juntadas', async () => {
    const antes = (await b.anotar(em316, 'começo'))!
    await new Promise((ok) => setTimeout(ok, 5))
    await b.anotar(em316, 'começo, mais a outra aba', antes)
    await new Promise((ok) => setTimeout(ok, 5))
    const fim = await b.anotar(em316, 'começo, mais esta aba', antes)
    expect(fim!.texto).toBe('começo, mais a outra aba\n\ncomeço, mais esta aba')
    expect((await b.banco.notas.get('JHN.3.16'))!.texto).toBe(fim!.texto)
    // apagar o que já mudou em outro lugar também não apaga o de lá
    expect((await b.anotar(em316, '', antes))!.texto).toBe(fim!.texto)
    // e quem estava vendo a versão atual apaga de verdade
    expect((await b.anotar(em316, '', fim!))!.texto).toBe('')
    expect(await b.banco.notas.count()).toBe(0)
  })
  it('o rascunho volta depois de fechar no meio, sem apagar nada', async () => {
    const m = new Map<string, string>()
    vi.stubGlobal('localStorage', { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) })
    expect(await recuperarRascunho()).toBe(false)
    guardarRascunho({ l: 'JHN', c: 3, vs: [16, 17] }, 'quase perdi', b.SEM_NOTA)
    expect(await recuperarRascunho()).toBe(true)
    expect((await b.banco.notas.get('JHN.3.16-17'))!.texto).toBe('quase perdi')
    expect(await recuperarRascunho()).toBe(false)
    localStorage.setItem('graoagrao.rascunho', '{"ref":"XXX.1","texto":"x"}')
    expect(await recuperarRascunho()).toBe(false)
    expect(localStorage.getItem('graoagrao.rascunho')).toBeNull()
  })
  it('favorita e anota; anotação vazia apaga', async () => {
    await b.favoritar([r(16)], true)
    await b.anotar(em316, '  para lembrar  ')
    expect((await b.doCapitulo('JHN', 3)).notas.map((n) => n.texto)).toEqual(['para lembrar'])
    await b.anotar(em316, '   ')
    await b.favoritar([r(16)], false)
    expect(await b.doCapitulo('JHN', 3)).toEqual(b.VAZIO)
  })
  it('apaga e desfaz, com a data de antes', async () => {
    await b.anotar(em316, 'uma ideia')
    const antes = await b.banco.notas.get('JHN.3.16')
    const desfazer = await b.apagar('notas', 'JHN.3.16')
    expect(await b.banco.notas.count()).toBe(0)
    expect(await desfazer!()).toBe(true)
    expect(await b.banco.notas.get('JHN.3.16')).toEqual(antes)
    expect(await b.apagar('notas', 'GEN.1.1')).toBeNull()
  })
  it('lembra a posição de cada livro e a última de todas', async () => {
    vi.useFakeTimers({ now: 1000, toFake: ['Date'] })
    await b.guardarPosicao('JHN', 15, 9)
    vi.setSystemTime(2000)
    await b.guardarPosicao('PSA', 23, 1)
    vi.setSystemTime(3000)
    await b.guardarPosicao('JHN', 16, 2)
    vi.useRealTimers()
    expect(await b.ultimaPosicao()).toMatchObject({ livro: 'JHN', c: 16, v: 2 })
    expect(await b.banco.posicoes.count()).toBe(2)
  })
  it('capítulo lido guarda a primeira data', async () => {
    await b.marcarLido('JHN', 3)
    const um = await b.banco.leituras.get('JHN.3')
    await b.marcarLido('JHN', 3)
    expect(await b.banco.leituras.get('JHN.3')).toEqual(um)
    expect(await b.capitulosLidos('JHN')).toEqual(new Set([3]))
    await b.marcarLido('JHN', 3, false)
    expect((await b.capitulosLidos('JHN')).size).toBe(0)
  })
  it('põe na ordem da Bíblia, não na alfabética', () => {
    const refs = ['REV.1.1', 'JHN.3.16', 'JHN.3.2', 'GEN.50.1', '1CO.1.1', 'ACT.2.1'].map((ref) => ({ ref }))
    expect(refs.sort(b.naOrdem).map((x) => x.ref)).toEqual(['GEN.50.1', 'JHN.3.2', 'JHN.3.16', 'ACT.2.1', '1CO.1.1', 'REV.1.1'])
  })
})

describe('ajustes', () => {
  it('valores estranhos voltam ao padrão', () => {
    expect(limparAjustes(null)).toEqual(PADRAO)
    expect(limparAjustes({ tema: 'rosa', letra: 'x', corrido: 'sim', voz: 9 })).toEqual(PADRAO)
    expect(limparAjustes({ tema: 'escuro', letra: 999, corrido: true })).toMatchObject({ tema: 'escuro', letra: 34, corrido: true })
    expect(limparAjustes({ letra: NaN }).letra).toBe(20)
  })
})
